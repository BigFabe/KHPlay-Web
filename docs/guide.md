# Storage and privacy

Settings, favorites and listening history stay in your browser profile. The service worker saves the interface, up to 50 album listings and fully streamed tracks. The default audio cache uses up to 4 GB of disk space. You can change the limit or clear the cache in Settings. Chrome may remove data when storage runs low.

The catalog service uses a fresh browser context with JavaScript disabled for each request. It intercepts the HTTP response before rendering and parses the HTML in Node.js. The browser exits after 15 idle minutes. Audio streams independently. Catalog availability depends on KHInsider. Offline album pages identify saved track lists.

Local weather is optional. With permission, the browser sends coordinates rounded to 0.1 degrees to [Open-Meteo](https://open-meteo.com/). KHPlay retains the weather report, hemisphere and update time.

## Optional accounts

To sync favorites with your KHInsider account, open Settings and download the extension under KHInsider favorites. Unzip it, enable Developer mode at `chrome://extensions`, choose **Load unpacked** and select the extracted directory. Reload KHPlay. The extension supports desktop Chrome on localhost or 127.0.0.1 at port 4173.

Sign in on KHInsider. The server never receives your KHInsider password or session cookies. **The first sync replaces local favorites with your account list.**

For Last.fm scrobbling, enter your [API key and shared secret](https://www.last.fm/api/account/create) in Settings, authorize access on Last.fm and confirm in KHPlay. Credentials are encrypted in IndexedDB. Code running on the same origin can still access them.

# Build locally

From the repository root, build both containers and use local tags.

```sh
docker compose -f compose.yaml -f compose.build.yaml up -d --build --wait
```

The catalog uses a [seccomp profile](../docker/seccomp.json) adapted from [Moby](https://github.com/moby/profiles/blob/main/seccomp/default.json) to permit Chromium sandbox namespaces. Both services run as non-root users with read-only root filesystems. Only the player publishes a port. Both services need outbound internet access.

# Develop without Docker

Local development runs Chromium as a child process on the host. Install Node.js 22.13 or newer, npm, zip and Chromium on Linux. Set `CHROMIUM_PATH` if Chromium is outside `/usr/bin/chromium`.

```sh
npm ci
npm test
npm run build
npm start
```

Use `npm run dev` for Vite on port 5173 without the service worker. Run `node tests/live.js` against a running server to check live search, albums, cover resizing, audio ranges and charts. It uses port 4173 unless you set `KHPLAY_URL`.
