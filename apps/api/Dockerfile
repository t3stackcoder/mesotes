# Build context is the repository root (see compose.yaml).
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY apps/api/go.mod apps/api/go.sum ./
RUN go mod download
COPY apps/api/ .
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /api .

FROM alpine:3.24
COPY --from=build /api /usr/local/bin/api
USER nobody
EXPOSE 8080
CMD ["api"]
