FROM debian:trixie-20261123-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0
USER root

ARG NODE_VERSION=24.21.0
ARG NODE_SHA256=fd8e59d5a511510f6a298afb548f18c7d2b1be404d8b4a27d94fbe49f56cb2d6
ARG GH_VERSION=2.106.1
ARG GH_SHA256=1bbab1a7006c882dcfb729ea48dd592958b0a681b38da26692018f941955266d
ARG CLAUDE_CODE_VERSION=2.1.318
ARG MOKLY_VERSION=0.27.0
ARG CHROME_HEADLESS_SHELL_VERSION=159.0.8154.59
ARG CHROME_HEADLESS_SHELL_SHA256=175781202ddace36fc99c5f7ea3d610bb43a6e0bebe318ac61fd4480b0d3f693
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        build-essential ca-certificates coreutils curl git libtool libtool-bin pkgconf python3 unzip xz-utils \
        fontconfig fonts-dejavu-core fonts-liberation fonts-noto-color-emoji \
        libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libdbus-1-3 libexpat1 libgbm1 \
        libglib2.0-0t64 libnspr4 libnss3 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 \
        libxkbcommon0 libxrandr2 \
    && rm -rf /var/lib/apt/lists/* \
    && curl --fail --show-error --location --proto '=https' --tlsv1.2 \
        "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
        --output /tmp/node.tar.xz \
    && echo "${NODE_SHA256}  /tmp/node.tar.xz" | sha256sum --check --strict \
    && tar --extract --xz --file /tmp/node.tar.xz --directory /usr/local --strip-components=1 --no-same-owner \
    && rm /tmp/node.tar.xz \
    && /usr/local/bin/corepack enable \
    && curl --fail --show-error --location --proto '=https' --tlsv1.2 \
        "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_amd64.tar.gz" \
        --output /tmp/gh.tar.gz \
    && echo "${GH_SHA256}  /tmp/gh.tar.gz" | sha256sum --check --strict \
    && tar --extract --gzip --file /tmp/gh.tar.gz --directory /usr/local/bin --strip-components=2 --no-same-owner \
        "gh_${GH_VERSION}_linux_amd64/bin/gh" \
    && rm /tmp/gh.tar.gz \
    && curl --fail --show-error --location --proto '=https' --tlsv1.2 \
        "https://storage.googleapis.com/chrome-for-testing-public/${CHROME_HEADLESS_SHELL_VERSION}/linux64/chrome-headless-shell-linux64.zip" \
        --output /tmp/chrome-headless-shell.zip \
    && echo "${CHROME_HEADLESS_SHELL_SHA256}  /tmp/chrome-headless-shell.zip" | sha256sum --check --strict \
    && unzip -q /tmp/chrome-headless-shell.zip -d /opt \
    && mv /opt/chrome-headless-shell-linux64 /opt/chrome-headless-shell \
    && ln -s /opt/chrome-headless-shell/chrome-headless-shell /usr/local/bin/chrome-headless-shell \
    && rm /tmp/chrome-headless-shell.zip \
    && /usr/local/bin/npm install --global --no-audit --no-fund --ignore-scripts \
        "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" "@mokly/mokly@${MOKLY_VERSION}" \
    && /usr/local/bin/npm rebuild --global --allow-scripts=@anthropic-ai/claude-code @anthropic-ai/claude-code \
    && check_home=$(mktemp -d) \
    && test "$(HOME="$check_home" /usr/local/bin/claude --version | cut -d ' ' -f 1)" = "${CLAUDE_CODE_VERSION}" \
    && test "$(HOME="$check_home" /usr/local/bin/mokly --version)" = "${MOKLY_VERSION}" \
    && test "$(HOME="$check_home" /usr/local/bin/gh --version | head -n 1 | cut -d ' ' -f 3)" = "${GH_VERSION}" \
    && test "$(HOME="$check_home" /usr/local/bin/chrome-headless-shell --version)" = \
        "Google Chrome for Testing ${CHROME_HEADLESS_SHELL_VERSION}" \
    && rm -rf "$check_home" /root/.npm /tmp/node-compile-cache \
    && (id user >/dev/null 2>&1 || useradd --create-home --shell /bin/bash user) \
    && mkdir -p /workspace /home/user \
    && chown user:user /workspace /home/user \
    && rm -rf /root/.aws /root/.config/gcloud /root/.docker /root/.ssh \
        /root/.git-credentials /root/.mokly-git-credentials /root/.netrc /root/.npmrc \
        /home/user/.aws /home/user/.config/gcloud /home/user/.docker /home/user/.ssh \
        /home/user/.git-credentials /home/user/.mokly-git-credentials /home/user/.netrc /home/user/.npmrc \
    && test ! -e /home/user/.mokly-git-credentials

ENV HOME=/home/user
WORKDIR /workspace
USER user
