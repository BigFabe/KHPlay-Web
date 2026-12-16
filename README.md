<p align="center">
  <img src="docs/seasons.png" width="880" alt="The pixel art lake at sunrise, on a summer afternoon and under autumn lanterns">
</p>

<p align="center">
  <strong>KHPlay Web</strong><br>
  Game soundtracks by a quiet pixel art lake.<br><br>
  <a href="#quick-start">Quick start</a> ·
  <a href="https://github.com/BigFabe/KHPlay-Web/releases/latest">Latest release</a> ·
  <a href="docs/guide.md">Player guide</a> ·
  <a href="https://github.com/BigFabe/KHPlay">Android app</a>
</p>

Put on a daily mix or find the soundtrack to a game you grew up with. KHPlay streams from [KHInsider](https://downloads.khinsider.com/) and runs on your own server. Install it in Chrome and let the lake follow the time of day, the seasons and your local weather.

# Quick start

You’ll need Docker Compose on a Linux x86-64 host with user namespaces enabled. The [setup ZIP](https://github.com/BigFabe/KHPlay-Web/releases/latest/download/khplay-web-docker.zip) includes the Compose file and Chromium sandbox profile.

```sh
mkdir -p khplay && cd khplay
curl -fLO https://github.com/BigFabe/KHPlay-Web/releases/latest/download/khplay-web-docker.zip
unzip khplay-web-docker.zip
docker compose pull
docker compose up -d --wait
```

Open [localhost:4173](http://localhost:4173/) in Chrome and choose **Settings → Install KHPlay**. No extension is required. Search, playback and local favorites work without an account. Sign in under **Settings → KHInsider favorites** to sync with KHInsider on a server you trust.

For a remote server, use an HTTPS reverse proxy with access control. The player binds to localhost and has no built-in authentication.

# At the lake

| To… | Try this |
| --- | --- |
| Find a soundtrack | Press `/` to search, browse new albums or explore either Top 100 chart. |
| Control playback | Press Space to pause. Click the title for the full player or the cover for the album. |
| Skip short jingles | Set a minimum track length for automatic playback. You can still play any track manually. |
| Save bandwidth | Switch from FLAC to MP3. If one format is unavailable, the player tries the other. |
| Set the mood | Pick a season or turn off animations. Weather and daylight follow your location automatically when you grant access. |

Settings, history and local favorites stay in your browser. The [player guide](docs/guide.md) covers offline listening, optional KHInsider favorites sync, Last.fm and local builds.

# Docker images and updates

| Service | Image | Role |
| --- | --- | --- |
| Player | `ghcr.io/bigfabe/khplay-web:latest` | Serves the PWA, streams audio and resizes covers. |
| Catalog | `ghcr.io/bigfabe/khplay-catalog:latest` | Parses listings and manages browser requests. |
| Browser | `ghcr.io/browserless/chromium:latest` | Runs sandboxed Chromium for the catalog and sign-in. |

The player connects to the catalog over a Unix socket. Browserless runs locally and shares the catalog’s loopback interface. Only the player publishes a port.

**Before pulling v2 on a two-service installation**, replace `compose.yaml` once with the three-service version and keep the matching `docker/` directory beside it. Check that `docker compose config --services` lists `browser`, `catalog` and `khplay`. Pulling images alone cannot add the browser service.

Run this from the installation directory to update all three services. Chromium updates follow [Browserless](https://github.com/browserless/browserless) releases independently of KHPlay releases.

```sh
docker compose pull && docker compose up -d
```

To pin KHPlay, set `KHPLAY_IMAGE` and `KHPLAY_CATALOG_IMAGE` in `.env` to full image names with matching release tags. Leave `KHPLAY_BROWSER_IMAGE` unset for automatic Browserless updates on pull, or set it to a full image reference with a known working digest.

<details>
<summary>Installing without registry access</summary>

Download the setup ZIP, the Linux archive and SHA256SUMS from the [v2.2.0 release](https://github.com/BigFabe/KHPlay-Web/releases/tag/v2.2.0). The archive contains both KHPlay images. On a connected Linux x86-64 Docker host, also save the upstream browser image.

```sh
docker pull ghcr.io/browserless/chromium:latest
docker save ghcr.io/browserless/chromium:latest | gzip > browser.tar.gz
```

Transfer all four files to the target host and run the following commands.

```sh
sha256sum -c SHA256SUMS
unzip khplay-web-docker.zip
docker load -i browser.tar.gz
docker load -i khplay-web-2.2.0-linux-amd64.tar.gz
KHPLAY_IMAGE=ghcr.io/bigfabe/khplay-web:2.2.0 \
KHPLAY_CATALOG_IMAGE=ghcr.io/bigfabe/khplay-catalog:2.2.0 \
docker compose up -d --pull never --wait
```

</details>

# Credits

KHPlay is an unofficial player. The lake illustrations and starter selection come from [KHPlay for Android](https://github.com/BigFabe/KHPlay). Music and artwork belong to their respective owners. [Nunito license](public/Nunito-OFL.txt) · [Seccomp profile license](docker/LICENSE)
