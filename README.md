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
| Set the mood | Pick a season, change the weather or turn off animations for a still scene. |

Settings, history and local favorites stay in your browser. The [player guide](docs/guide.md) covers offline listening, optional KHInsider favorites sync, Last.fm and local builds.

# Docker images and updates

| Service | Image | Role |
| --- | --- | --- |
| Player | `ghcr.io/bigfabe/khplay-web:latest` | Serves the PWA, streams audio and resizes covers. |
| Catalog | `ghcr.io/bigfabe/khplay-catalog:latest` | Reads live listings in an isolated Chromium container. |

The two services communicate over a Unix socket. The catalog exposes no network port. Keep the `docker/` directory beside `compose.yaml`.

Run this from the installation directory whenever you want to update both services.

```sh
docker compose pull && docker compose up -d
```

To stay on a specific release, set `KHPLAY_IMAGE` and `KHPLAY_CATALOG_IMAGE` in `.env` to the full image names with a matching version tag such as `1.2.0`.

<details>
<summary>Upgrading from v1.0.0 or installing from a downloaded archive</summary>

Stop the old stack with `docker compose down` before replacing its Compose file. Extract the new setup ZIP in the same directory. Keep the same browser origin to retain your favorites and settings.

To install without registry access, download the Linux archive from the [v1.2.0 release](https://github.com/BigFabe/KHPlay-Web/releases/tag/v1.2.0) and run these commands next to the new Compose file.

```sh
docker load -i khplay-web-1.2.0-linux-amd64.tar.gz
KHPLAY_IMAGE=ghcr.io/bigfabe/khplay-web:1.2.0 \
KHPLAY_CATALOG_IMAGE=ghcr.io/bigfabe/khplay-catalog:1.2.0 \
docker compose up -d --pull never --wait
```

</details>

# Credits

KHPlay is an unofficial player. The lake illustrations and starter selection come from [KHPlay for Android](https://github.com/BigFabe/KHPlay). Music and artwork belong to their respective owners. [Nunito license](public/Nunito-OFL.txt) · [Seccomp profile license](docker/LICENSE)
