FROM kanboard/kanboard@sha256:b6f8947d588fdb71e2bd7bca22cd9f07ca8b04366265fa20b81ca41b2cd628ce
RUN apk add --no-cache chromium nodejs npm && npm install --prefix /opt/tools playwright-core@1.66.1 --ignore-scripts --no-fund --no-audit
ENV NODE_PATH=/opt/tools/node_modules
USER 1000:1000
