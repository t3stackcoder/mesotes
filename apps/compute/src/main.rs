use std::sync::Arc;

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::get,
};
use serde::Serialize;
use tokio::sync::Semaphore;

/// Largest accepted input: 2^53 - 1, the largest integer a JavaScript client
/// can represent exactly. Trial division up to its square root (~9.5e7) keeps
/// the worst case well under a second.
const MAX_N: u64 = (1 << 53) - 1;

/// Numbers from here up are heavy work. Below it, trial division takes at
/// most 2^15 steps, which is quick enough to do in place.
const HEAVY_FROM: u64 = 1 << 32;

#[derive(Serialize)]
struct Factorization {
    factors: Vec<u64>,
}

#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("PORT")
        .map_or(Ok(8081), |port| port.parse())
        .expect("PORT must be a port number");

    // At most one heavy job per core runs at a time, and the rest wait their
    // turn. Without the limit a burst of heavy jobs all run at once, each one
    // slower for it, and starve the light work too.
    let cores = std::thread::available_parallelism().map_or(1, usize::from);
    let heavy_lanes = Arc::new(Semaphore::new(cores));

    let app = Router::new()
        .route("/healthz", get(|| async { "ok" }))
        .route("/v1/factors/{n}", get(factors))
        .with_state(heavy_lanes);

    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port))
        .await
        .expect("failed to bind the listen port");
    println!("compute listening on :{port}");
    axum::serve(listener, app).await.expect("server error");
}

async fn factors(
    State(heavy_lanes): State<Arc<Semaphore>>,
    Path(n): Path<u64>,
) -> Result<Json<Factorization>, (StatusCode, String)> {
    if !(2..=MAX_N).contains(&n) {
        return Err((
            StatusCode::BAD_REQUEST,
            format!("n must be a whole number from 2 to {MAX_N}"),
        ));
    }
    // Light work never queues behind heavy work.
    if n < HEAVY_FROM {
        return Ok(Json(Factorization {
            factors: prime_factors(n),
        }));
    }
    let lane = heavy_lanes
        .acquire_owned()
        .await
        .expect("the semaphore is never closed");
    // Heavy work is CPU-bound, so it stays off the async worker threads. The
    // job keeps its lane until it ends, even if the caller has stopped waiting.
    let factors = tokio::task::spawn_blocking(move || {
        let _lane = lane;
        prime_factors(n)
    })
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
