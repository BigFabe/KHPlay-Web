KHPlay Web is a self-hosted game music player for [KHInsider](https://downloads.khinsider.com/). Put on a daily mix, watch the sun set over a pixel art lake, or search for a soundtrack you remember. It runs in Chrome and installs as a Progressive Web App.

[Download the latest release](https://github.com/BigFabe/KHPlay-Web/releases/latest) · [KHPlay for Android](https://github.com/BigFabe/KHPlay)

# Run the prebuilt image

On a Linux x86-64 machine with Docker and Docker Compose, download the image archive and the Docker setup ZIP from the [release page](https://github.com/BigFabe/KHPlay-Web/releases/latest). Save both in the same directory and run these commands for v1.0.0.

```sh
unzip khplay-web-1.0.0-docker.zip
docker load -i khplay-web-1.0.0-linux-amd64.tar.gz
docker compose up -d --no-build
```

Open [localhost:4173](http://localhost:4173/) in Chrome. Choose **Settings → Install KHPlay** or use Chrome’s install button in the address bar. Keep the container running for searches and new streams. To stop it, run `docker compose down`.

The image includes Node.js and Chromium. The server runs as a non-root user and needs Linux user namespaces for the Chromium sandbox. Keep the included `docker` directory next to `compose.yaml`. The [seccomp profile](docker/seccomp.json) adapts [Moby’s default profile](https://github.com/moby/profiles/blob/main/seccomp/default.json) to allow Chromium to use `clone` and `unshare`.

Compose binds to localhost. To install KHPlay on another device, use an HTTPS reverse proxy. Restrict access at the proxy because the app has no server-side authentication.

# Listen and explore

- Press `/` to search the live catalog. Browse new albums, two Top 100 charts and related soundtracks. Public browsing, playback and local favorites work without an extension.
- Press Space to play or pause. Click the artwork to open the album or the track title to expand the player. Set a minimum track length to skip short jingles during automatic playback.
- FLAC is preferred by default. Choose MP3 to save bandwidth. If one format is missing or fails to play, KHPlay tries the other.
- Change the time of day, season, weather and animations in Settings. English is the default. German and system language options are available.
- Large artwork uses the original cover at up to 720 × 720 pixels. Lists use smaller previews.

# Storage and privacy

Settings, favorites and listening history stay in your browser profile. The service worker saves the interface, up to 50 album listings and fully streamed tracks. The default audio cache uses up to 4 GB of disk space. You can change the limit or clear the cache in Settings. Chrome may remove data when storage runs low.

The server opens public catalog pages in isolated Chromium contexts with page scripts disabled. The catalog process exits after 12 idle seconds. Audio streams independently. Catalog availability depends on KHInsider. Offline album pages identify saved track lists.

Local weather is optional. With permission, the browser sends coordinates rounded to 0.1 degrees to [Open-Meteo](https://open-meteo.com/). KHPlay retains the weather report, hemisphere and update time.

## Optional accounts

To sync favorites with your KHInsider account, open Settings and download the extension under KHInsider favorites. Unzip it, enable Developer mode at `chrome://extensions`, choose **Load unpacked** and select the extracted directory. Reload KHPlay. The extension supports desktop Chrome on localhost or 127.0.0.1 at port 4173.

Sign in on KHInsider. The server never receives your KHInsider password or session cookies. **The first sync replaces local favorites with your account list.**

For Last.fm scrobbling, enter your [API key and shared secret](https://www.last.fm/api/account/create) in Settings, authorize access on Last.fm and confirm in KHPlay. Credentials are encrypted in IndexedDB. Code running on the same origin can still access them.

# Build from source

Clone this repository and run `docker compose up -d --build` from its root. To work without Docker, install Node.js 22.13 or newer, npm, zip and Chromium on Linux. Set `CHROMIUM_PATH` if Chromium is outside `/usr/bin/chromium`.

```sh
npm ci
npm test
npm run build
npm start
```

Use `npm run dev` for Vite on port 5173 without the service worker. Run `node tests/live.js` against a running server to check live search, albums, cover resizing, audio ranges and charts. It uses port 4173 unless you set `KHPLAY_URL`.

# Credits

The lake illustrations, Nunito and part of the starter selection come from [KHPlay for Android](https://github.com/BigFabe/KHPlay). See the [Nunito license](public/Nunito-OFL.txt) and the [seccomp profile license](docker/LICENSE). Music and artwork belong to their respective owners. KHPlay is an unofficial player.
