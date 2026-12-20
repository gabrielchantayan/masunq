FROM node:22-bookworm-slim AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY fonts ../fonts/
COPY web ./
RUN npm run build

FROM rust:1-bookworm AS server
WORKDIR /app
COPY Cargo.toml Cargo.lock LICENSE ./
COPY src src/
COPY db/*.sql db/
COPY styles styles/
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=server /app/target/release/masunq /usr/local/bin/masunq
COPY --from=web /app/web/dist/index.html web/dist/index.html
COPY LICENSE LICENSE
COPY fonts/OFL.txt fonts/OFL.txt
USER 10001:10001
EXPOSE 8181
CMD ["masunq"]
