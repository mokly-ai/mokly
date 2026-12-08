ARG RUST_VERSION=1.98.1
ARG NODE_VERSION=24.21.0
FROM node:${NODE_VERSION}-bookworm-slim AS probe
WORKDIR /build
# The server answers each publication's frame probe path with the probe of
# this commit, so the image builds @mokly/frame and the @mokly/model package
# that it reads. The install matches the app image's workspace install.
COPY package.json package-lock.json tsconfig.json ./
COPY packages ./packages
COPY apps ./apps
COPY docs/mockups/styles ./docs/mockups/styles
RUN npm install --global npm@11.21.0 && ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci
RUN npm run -s build --workspace @mokly/model \
    && npm run -s build --workspace @mokly/frame

FROM rust:${RUST_VERSION}-bookworm AS build
ARG RUST_VERSION
ARG MKC_BUILD_SHA
WORKDIR /build
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock rust-toolchain.toml ./
COPY crates ./crates
COPY xtask ./xtask
RUN test "$(sed -n 's/^channel = "\([^"]*\)"/\1/p' rust-toolchain.toml)" = "$RUST_VERSION"
RUN test -n "$MKC_BUILD_SHA" && MKC_BUILD_SHA="$MKC_BUILD_SHA" cargo build --locked --release -p mkc-api -p mkc-catalogue-server

FROM debian:bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libpq5 && rm -rf /var/lib/apt/lists/*
COPY --from=build /build/target/release/mkc-catalogue-server /usr/local/bin/mkc-catalogue-server
COPY --chmod=755 infra/docker/catalogue-entrypoint.sh /usr/local/bin/mkc-entrypoint
COPY --from=probe /build/packages/frame/dist/browser/frame-probe.js /usr/local/share/mokly/frame-probe.js
USER 65532:65532
ENV MKC_CATALOGUE_BIND=0.0.0.0:8080 \
    MKC_FRAME_PROBE_FILE=/usr/local/share/mokly/frame-probe.js
EXPOSE 8080
STOPSIGNAL SIGINT
ENTRYPOINT ["/usr/local/bin/mkc-entrypoint"]
CMD ["serve"]
