// Command api is the public HTTP API. It answers prime factorizations from
// the Redis cache, then Postgres, and asks the Rust compute service only when
// both miss. Responses are compressed when the client accepts it.
//
// Postgres is the record: the API needs it to start and to answer anything
// Redis doesn't hold. Redis is only a faster copy, so the API starts and
// answers without it.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/klauspost/compress/gzhttp"
	"github.com/redis/go-redis/v9"
)

const (
	// maxN is 2^53 - 1, the largest integer a JavaScript client can represent exactly.
	maxN     = 1<<53 - 1
	cacheTTL = time.Hour
	// cacheTimeout is the longest a request waits on Redis, which answers in
	// about a millisecond when it is well. Past this the request goes on without it.
	cacheTimeout = 100 * time.Millisecond
)

const schema = `CREATE TABLE IF NOT EXISTS factorizations (
	n       bigint PRIMARY KEY,
	factors bigint[] NOT NULL
)`

type factorization struct {
	N       int64   `json:"n"`
	Factors []int64 `json:"factors"`
	// Source is where the answer came from: "cache" (Redis),
	// "database" (Postgres) or "compute" (the Rust service).
	Source string `json:"source"`
}

type server struct {
	db         *pgxpool.Pool
	cache      *redis.Client
	computeURL *url.URL
	client     *http.Client
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

// The defaults match compose.yaml, so `go run .` works against the Docker
// Postgres and Redis.
func run() error {
	ctx := context.Background()

	db, err := pgxpool.New(ctx, env("DATABASE_URL", "postgres://mesotes:mesotes@localhost:5432/mesotes"))
	if err != nil {
		return fmt.Errorf("postgres: %w", err)
	}
	defer db.Close()
	if _, err := db.Exec(ctx, schema); err != nil {
		return fmt.Errorf("postgres: %w", err)
	}

	redisOptions, err := redis.ParseURL(env("REDIS_URL", "redis://localhost:6379"))
	if err != nil {
		return fmt.Errorf("redis: %w", err)
	}
	// Without this the client ignores a context's deadline while it reads and writes.
	redisOptions.ContextTimeoutEnabled = true
	cache := redis.NewClient(redisOptions)
	defer cache.Close()

	computeURL, err := url.Parse(env("COMPUTE_URL", "http://localhost:8081"))
	if err != nil {
		return fmt.Errorf("COMPUTE_URL: %w", err)
	}

	s := &server{
		db:         db,
		cache:      cache,
		computeURL: computeURL,
		client:     &http.Client{Timeout: 5 * time.Second},
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, "ok")
	})
	mux.HandleFunc("GET /v1/factors/{n}", s.handleFactors)

	srv := &http.Server{
		Addr:              ":" + env("PORT", "8080"),
		Handler:           gzhttp.GzipHandler(mux),
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Printf("api listening on %s", srv.Addr)
	return srv.ListenAndServe()
}

func (s *server) handleFactors(w http.ResponseWriter, r *http.Request) {
	n, err := strconv.ParseInt(r.PathValue("n"), 10, 64)
	if err != nil || n < 2 || n > maxN {
		writeJSON(w, http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("Enter a whole number from 2 to %d.", int64(maxN)),
		})
		return
	}

	result, err := s.factorize(r.Context(), n)
	if err != nil {
		log.Printf("factorize %d: %v", n, err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Internal error."})
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (s *server) factorize(ctx context.Context, n int64) (factorization, error) {
	key := "factors:" + strconv.FormatInt(n, 10)
	if factors, ok := s.cacheGet(ctx, key); ok {
		return factorization{N: n, Factors: factors, Source: "cache"}, nil
	}

	var factors []int64
	source := "database"
	err := s.db.QueryRow(ctx, `SELECT factors FROM factorizations WHERE n = $1`, n).Scan(&factors)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		source = "compute"
		if factors, err = s.computeFactors(ctx, n); err != nil {
			return factorization{}, err
		}
		// The answer is right whether or not it is saved, so a failed save
		// costs only the next request for n, which computes it again.
		_, err = s.db.Exec(ctx,
			`INSERT INTO factorizations (n, factors) VALUES ($1, $2) ON CONFLICT (n) DO NOTHING`,
			n, factors)
		if err != nil {
			log.Printf("postgres save %d: %v", n, err)
		}
	case err != nil:
		return factorization{}, fmt.Errorf("postgres: %w", err)
	}

	s.cacheSet(ctx, key, factors)
	return factorization{N: n, Factors: factors, Source: source}, nil
}

// cacheGet reports a miss when Redis fails or is slow, so a Redis outage
// costs each request at most cacheTimeout here and again in cacheSet.
func (s *server) cacheGet(ctx context.Context, key string) ([]int64, bool) {
	ctx, cancel := context.WithTimeout(ctx, cacheTimeout)
	defer cancel()
	cached, err := s.cache.Get(ctx, key).Bytes()
	if err != nil {
		if !errors.Is(err, redis.Nil) {
			log.Printf("redis get %s: %v", key, err)
		}
		return nil, false
	}
	var factors []int64
	if err := json.Unmarshal(cached, &factors); err != nil {
		log.Printf("redis get %s: %v", key, err)
		return nil, false
	}
	return factors, true
}

func (s *server) cacheSet(ctx context.Context, key string, factors []int64) {
	ctx, cancel := context.WithTimeout(ctx, cacheTimeout)
	defer cancel()
	encoded, err := json.Marshal(factors)
	if err == nil {
		err = s.cache.Set(ctx, key, encoded, cacheTTL).Err()
	}
	if err != nil {
		log.Printf("redis set %s: %v", key, err)
	}
}

func (s *server) computeFactors(ctx context.Context, n int64) ([]int64, error) {
	endpoint := s.computeURL.JoinPath("v1", "factors", strconv.FormatInt(n, 10))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint.String(), nil)
	if err != nil {
		return nil, fmt.Errorf("compute: %w", err)
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("compute: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("compute: unexpected status %s", resp.Status)
	}

	var body struct {
		Factors []int64 `json:"factors"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("compute: %w", err)
	}
	return body.Factors, nil
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		log.Printf("write response: %v", err)
	}
}

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
