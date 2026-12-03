# Running Remote in Docker

Docker is the easiest way to run Remote. The image `ghcr.io/woofson/remote` is small (Alpine Linux), runs Remote as an ordinary user and keeps everything it stores in one folder.

## Quick start with Docker Compose

1. Make a folder and put [`docker-compose.yml`](../docker-compose.yml) in it:

   ```bash
   mkdir remote && cd remote
   curl -fsSLO https://raw.githubusercontent.com/Woofson/remote/main/docker-compose.yml
   ```

2. Set `PUID` and `PGID` in the file to your own user (run `id` to see them), so the files Remote writes belong to you.
3. Start it:

   ```bash
   docker compose up -d
   docker compose logs remote    # shows the first admin password
   ```

4. Open `http://<server>:8088` and sign in as **admin** with that password. Remote asks you to choose your own right away, then shows a short tour and a setup list.

## The Compose file, line by line

```yaml
services:
  remote:
    image: ghcr.io/woofson/remote:latest   # or a fixed version, see "Updating"
    container_name: remote
    restart: unless-stopped                # comes back after a reboot or a crash
    ports:
      - "8088:8088"                        # host port : container port
    environment:
      - TZ=UTC                             # time zone for logs and recordings, e.g. Europe/Oslo
      - PUID=1000                          # the user Remote runs as (run `id`)
      - PGID=1000
    volumes:
      - ./remote:/remote                   # everything Remote keeps
    healthcheck:                           # Docker marks the container unhealthy if Remote stops answering
      test: ["CMD-SHELL", "curl -fs http://localhost:8088/api/version || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
    security_opt:
      - no-new-privileges:true
```

## The data folder

Everything Remote keeps is in the `./remote` folder next to the Compose file (`/remote` inside the container):

| Path | What it is |
| :--- | :--- |
| `config.toml` | Settings read at start (created from the example on first start). |
| `data/remote.db` | The database: users, connections, settings, activity log. |
| `data/secret.key` | The key that locks saved passwords and logins. **Without it, saved connection passwords cannot be read.** |
| `data/staging/` | Files: each user's own folder (`users/`) and the shared folder (`shared/`). |
| `data/recordings/` | Session recordings (can grow large; see below). |
| `data/tls/` | The self-signed certificate, when built-in https is on. |
| `data/icons/` | Uploaded connection icons. |
| `themes/` | Optional extra themes. |

Keep this folder on a disk that is backed up. Do not edit the database by hand.

## Backups

Back up the whole `./remote` folder. For a consistent copy of the database, stop Remote for the few seconds the copy takes:

```bash
docker compose stop remote
tar czf remote-backup-$(date +%F).tar.gz remote
docker compose start remote
```

To restore: stop Remote, put the folder back, start Remote. The key in `data/secret.key` must come back together with the database.

Recordings can be kept out of the backup if they are large and not needed; everything else belongs in it.

## Updating

```bash
docker compose pull
docker compose up -d
```

The database is updated automatically at start. Read the "Upgrading" notes of each release in the [changelog](../CHANGELOG.md) before updating, then reload open browser tabs once.

**Pinning a version**: instead of `:latest`, use a fixed version such as `ghcr.io/woofson/remote:0.31.0`, or `:0.31` for its fixes only. Then you update on purpose by changing the tag. Back up before a bigger jump.

## Ports and addresses

- `"8088:8088"` publishes Remote on every address of the host. To reach it only from the host itself (for example behind a reverse proxy on the same machine), use `"127.0.0.1:8088:8088"`.
- Another host port: `"443:8088"` or `"9000:8088"`; the container keeps 8088.
- **https**: put a reverse proxy in front (see [reverse-proxy.md](reverse-proxy.md)), or switch on Remote's built-in https in `config.toml` (see [https.md](https.md)). Browsers only allow the clipboard and the microphone over https.

## File ownership (PUID and PGID)

The container starts as root only to hand the `/remote` folder to `PUID:PGID` and then runs Remote as that user. If you change `PUID`, the folder is handed over again at the next start. Running as root is refused unless you set `REMOTE_RUN_AS_ROOT=true`, which is not recommended.

## Local shells

The *Local Host Terminal* connection opens a shell **inside the container**, not on the host. It is meant for quick checks with the tools in the image. To work on the host, add an SSH connection to it instead.

## Logs

```bash
docker compose logs -f remote
```

The log shows start-up, sign-ins that failed, sessions starting and ending, and errors. More detail: set `RUST_LOG=remoted=debug` in `environment` and restart (verbose; switch it back afterwards). Admin > Activity Log in Remote keeps the record of who did what.

## Recordings on another disk

Desktop recordings can take a lot of space. Mount a bigger disk or a NAS share over the recordings folder:

```yaml
    volumes:
      - ./remote:/remote
      - /mnt/nas/remote-recordings:/remote/data/recordings
```

How long recordings are kept and how much space they may use is set under `[recording]` in `config.toml`.

## Web apps: the browser next to Remote

Web apps need a headless browser running next to Remote. In `docker-compose.yml`, uncomment the `browser` service, run `docker compose up -d`, then enter `browser:9222` in Admin > Web apps. Do not publish its port: it has no password. See [web-apps.md](web-apps.md).

## Resource limits

Remote itself uses little memory (tens of MB idle, more per open remote desktop). To cap it anyway:

```yaml
    mem_limit: "1g"
    cpus: "2"
```

Give the optional browser service its own limit (for example `mem_limit: "2g"`), because each open web app uses roughly 100 to 150 MB there.

## Behind a reverse proxy or tunnel

Publish Remote only to the proxy (`"127.0.0.1:8088:8088"`, or a shared Docker network without `ports:`), and tell Remote which proxy to trust in `config.toml` (`trusted_proxies`), so the activity log shows real client addresses. Under a sub-path such as `https://example.com/remote/`, set `base_path`. Tested examples for common proxies are in [reverse-proxy.md](reverse-proxy.md).

## Moving to another host

1. Stop Remote on the old host and copy the whole `./remote` folder (with `data/secret.key`) and the Compose file.
2. Start it on the new host with `docker compose up -d`.
3. Update DNS or bookmarks. With built-in https, add the new name under `[tls] names`.

To move only some connections between two installations, use Admin > Connections, Export and Import (see [getting-started.md](getting-started.md#moving-connections-to-another-remote)).

## Without Compose

```bash
docker run -d --name remote --restart unless-stopped \
  -p 8088:8088 -e PUID=$(id -u) -e PGID=$(id -g) -e TZ=Europe/Oslo \
  -v ./remote:/remote ghcr.io/woofson/remote:latest
```

Update by pulling the image, removing the container and running the same command again; the data stays in `./remote`.

## Troubleshooting

| Problem | What to check |
| :--- | :--- |
| Lost the first admin password | It is in the log of the first start (`docker compose logs remote`) and in `remote/data/initial_admin_credentials.txt` until you change it. Or run `docker exec remote remoted reset-admin-password`. |
| *Permission denied* in the log, or files owned by another user | `PUID`/`PGID` do not match the folder's owner. Set them to your user and restart. |
| The container restarts again and again | `docker compose logs remote` shows why; usually a mistake in `config.toml`. |
| The container is *unhealthy* | Remote does not answer on 8088 inside the container: see the log. |
| Remote cannot reach a machine | The container reaches your network through the host. Check the address from the host, and firewalls between the host and the machine. |
| Saved connection passwords stopped working after a restore | `data/secret.key` is not the one that belongs to this database. Restore both from the same backup. |
| The page shows the old version after an update | Reload the browser tab (Ctrl+F5). |
