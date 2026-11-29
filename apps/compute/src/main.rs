use axum::{Json, Router, extract::Path, http::StatusCode, routing::get};
use serde::Serialize;

/// Largest accepted input: 2^53 - 1, the largest integer a JavaScript client
/// can represent exactly. Trial division up to its square root (~9.5e7) keeps
/// the worst case well under a second.
const MAX_N: u64 = (1 << 53) - 1;

#[derive(Serialize)]
struct Factorization {
    factors: Vec<u64>,
}

#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("PORT")
        .map_or(Ok(8081), |port| port.parse())
        .expect("PORT must be a port number");

    let app = Router::new()
        .route("/healthz", get(|| async { "ok" }))
        .route("/v1/factors/{n}", get(factors));

    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port))
        .await
        .expect("failed to bind the listen port");
    println!("compute listening on :{port}");
    axum::serve(listener, app).await.expect("server error");
}

async fn factors(Path(n): Path<u64>) -> Result<Json<Factorization>, (StatusCode, String)> {
    if !(2..=MAX_N).contains(&n) {
        return Err((
            StatusCode::BAD_REQUEST,
            format!("n must be a whole number from 2 to {MAX_N}"),
        ));
    }
    // Factorizing is CPU-bound, so keep it off the async worker threads.
    let factors = tokio::task::spawn_blocking(move || prime_factors(n))
        .await
        .map_err(|err| (StatusCode::INTERNAL_SERVER_ERROR, err.to_string()))?;
    Ok(Json(Factorization { factors }))
}

/// Prime factors of `n` in ascending order, by trial division.
fn prime_factors(mut n: u64) -> Vec<u64> {
    let mut factors = Vec::new();
    while n.is_multiple_of(2) {
        factors.push(2);
        n /= 2;
    }
    let mut divisor = 3;
    while divisor * divisor <= n {
        while n.is_multiple_of(divisor) {
            factors.push(divisor);
            n /= divisor;
        }
        divisor += 2;
    }
    if n > 1 {
        factors.push(n);
    }
    factors
}
