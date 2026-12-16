# Storage and privacy

Settings, favorites and listening history stay in your browser profile. The service worker saves the interface, up to 2,000 album listings and fully streamed tracks. The default audio cache uses up to 4 GB of disk space. You can change the limit or clear the cache in Settings. Chrome may remove data when storage runs low.

KHPlay opens saved album listings directly for 90 days. After that, the next visit requests a fresh copy. Album listings are separate from the audio cache and do not count toward its limit. Use **Refresh album** to check for changes sooner. If the network or catalog service is unavailable, KHPlay labels the saved copy. Search results and charts still load live.

The public catalog uses a fresh browser context with JavaScript disabled for each request. It intercepts the HTTP response before rendering and parses the HTML in Node.js. The browser exits after 15 idle minutes. Audio streams independently. Catalog availability depends on KHInsider.

The lake follows local time automatically. With location permission, the browser sends coordinates rounded to 0.1 degrees to [Open-Meteo](https://open-meteo.com/) for current conditions and sunrise and sunset times. The report stays in memory and refreshes hourly while the app is visible. Without location access or weather data, the lake shows clear skies and uses seasonal estimates for daylight. You can change location permission in your browser’s site settings.

## Optional accounts

Open **Settings → KHInsider favorites** and sign in with your username or email and password. Check the album count and select **Enable sync**. The heart now adds or removes favorites on KHInsider. Use **Refresh** to fetch changes made on the website. Signing out of KHPlay restores your separate local list. Existing favorites from the old extension remain in that local list.

Only sign in on a server you trust, over HTTPS or on localhost. A reverse proxy must preserve the original Host header. All three containers process your credentials during sign-in, including the third-party Browserless image. Chromium runs on your host. KHPlay does not use a hosted Browserless account. KHPlay does not save the password. The player keeps KHInsider session cookies in memory for up to 24 hours, and your browser receives an HttpOnly session cookie. Restarting the player ends the session. The last synced list remains in your browser until you sign out. Passkeys, additional verification and CAPTCHA prompts are not supported.

The sandboxed Chromium worker opens a separate private browser context per operation. The login form runs without JavaScript. The favorites controls use the website’s JavaScript. Each private context closes as soon as the operation finishes.

For Last.fm scrobbling, enter your [API key and shared secret](https://www.last.fm/api/account/create) in Settings, authorize access on Last.fm and confirm in KHPlay. Credentials are encrypted in IndexedDB. Code running on the same origin can still access them.

# Build locally

From the repository root, build the player and catalog and pull the upstream browser image.

```sh
docker compose pull browser
docker compose -f compose.yaml -f compose.build.yaml up -d --build --wait
```

The browser uses a [seccomp profile](../docker/seccomp.json) adapted from [Moby](https://github.com/moby/profiles/blob/main/seccomp/default.json) to permit Chromium sandbox namespaces. All three services run as non-root users with read-only root filesystems. Only the player publishes a port.

Browserless listens on loopback in the catalog’s network namespace. The catalog creates a random token in the shared `browser-auth` volume. The browser mounts this volume read-only. The player has no access to it. When it connects, the catalog checks Chromium’s PID and network namespaces and Seccomp-BPF status. If the check fails, the catalog closes the connection.

After updating Browserless, run the following check when troubleshooting a failed connection. It prints the Chromium version if the sandbox is active. Run it while the catalog is idle because Browserless accepts one connection at a time.

```sh
docker compose exec -T catalog node --input-type=module -e "import {connectBrowser} from './browser.js'; const b = await connectBrowser(); console.log(b.version()); await b.close()"
```

# Develop without Docker

Local development runs Chromium as a child process on the host. Install Node.js 22.13 or newer, npm and Chromium on Linux. Set `CHROMIUM_PATH` if Chromium is outside `/usr/bin/chromium`.

```sh
npm ci
npm test
npm run build
npm start
```

Use `npm run dev` for Vite on port 5173 without the service worker. Run `node tests/live.js` against a running server to check live search, albums, cover resizing, audio ranges and charts. It uses port 4173 unless you set `KHPLAY_URL`.
