# Build context is the repository root (see compose.yaml).
FROM rust:1.100-alpine AS build
WORKDIR /src
COPY apps/compute/ .
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked && cp target/release/compute /compute

FROM alpine:3.24
COPY --from=build /compute /usr/local/bin/compute
USER nobody
EXPOSE 8081
CMD ["compute"]
