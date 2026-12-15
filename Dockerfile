FROM docker.io/library/node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates tini \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

FROM docker.io/library/node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends zip
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM runtime
LABEL org.opencontainers.image.source="https://github.com/BigFabe/KHPlay-Web"
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 CHROMIUM_PATH=/usr/bin/chromium
COPY --from=build /app/dist ./dist
COPY server.js catalog.js queue.js browser.js artwork.js ./
COPY src/library.js ./src/
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/').then(r=>process.exit(r.ok?0:1))"]
ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["node","server.js"]
