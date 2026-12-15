FROM docker.io/library/node:24-bookworm-slim AS browser-base
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates tini \
    && rm -rf /var/lib/apt/lists/*

FROM docker.io/library/node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM deps AS build
RUN apt-get update && apt-get install -y --no-install-recommends zip
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM browser-base AS catalog
LABEL org.opencontainers.image.source="https://github.com/BigFabe/KHPlay-Web"
WORKDIR /app
ENV NODE_ENV=production HOME=/tmp CHROMIUM_PATH=/usr/bin/chromium CATALOG_SOCKET=/run/khplay/catalog.sock
RUN install -d -o node -g node -m 0750 /run/khplay && touch /run/khplay/.keep
COPY --from=deps /app/node_modules ./node_modules
COPY package.json catalog.js queue.js browser.js catalog-service.js ./
COPY src/library.js ./src/
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node","-e","require('node:http').get({socketPath:process.env.CATALOG_SOCKET,path:'/health'},r=>process.exit(r.statusCode===204?0:1))"]
ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["node","catalog-service.js"]

FROM deps AS player
RUN install -d -o node -g node -m 0750 /run/khplay && touch /run/khplay/.keep
LABEL org.opencontainers.image.source="https://github.com/BigFabe/KHPlay-Web"
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 CATALOG_SOCKET=/run/khplay/catalog.sock
COPY --from=build /app/dist ./dist
COPY server.js catalog.js queue.js artwork.js ./
COPY src/library.js ./src/
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","server.js"]
