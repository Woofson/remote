# Install on Proxmox or a Linux machine

Two scripts install Remote without Docker, from the ready-made Linux program attached to every release:

- **On a Proxmox host**: one command creates a small container and installs Remote in it.
- **On a Debian or Ubuntu machine, VM or container**: one command installs Remote as a service.

Running the same command again **updates** Remote and keeps all settings and data.

> Read a script before you run it as root. Both are short and commented: [proxmox-lxc.sh](../scripts/proxmox-lxc.sh) and [install.sh](../scripts/install.sh).

## On a Proxmox host

In the Proxmox web interface, open the host's **Shell** (or connect with SSH as root) and run:

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/proxmox-lxc.sh)"
```

It asks a few questions. Enter takes the value in brackets, which works for most setups:

| Question | Default | Notes |
| :--- | :--- | :--- |
| Include web apps? | no | Web apps open admin pages and dashboards from your network inside Remote. *Yes* adds a browser to the container and switches web apps on. |
| Container ID | next free | |
| Name | `remote` | The container's host name. |
| CPU cores | 1 | |
| Memory | 1024 MB (2048 with web apps) | |
| Disk | 4 GB (6 with web apps) | More if you keep many session recordings. |
| Storage | first one that can hold containers | |
| Network bridge | `vmbr0` | |
| Address | `dhcp` | Or a fixed one such as `192.168.1.50/24`, then the gateway. |

It then shows a summary and asks **Create it?** Nothing is created before that. After you confirm it:

1. Downloads the newest Debian template if it is not there yet.
2. Creates an **unprivileged** container (nesting on, starts with the host, tagged `remote`).
3. Installs Remote in it with `install.sh`.
4. Shows the address to open and the first admin password.

Open the address, sign in as **admin** with that password, and choose your own. A short tour and a setup list follow.

### Updating the container

Either:

```bash
pct exec <ID> -- remote-update
```

or run the Proxmox command again: it finds containers it made (tag `remote`) and offers to update one instead of creating a new one.

### Backups

Back up the container in Proxmox (Datacenter > Backup) like any other. Everything Remote keeps is in `/opt/remote` inside it.

## On a Debian or Ubuntu machine

On the machine (as root, or with sudo):

```bash
curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/install.sh | sudo bash
```

On a new install it asks once whether to include web apps (Debian only; see below), then:

- downloads the newest release and checks its checksum,
- creates a `remote` system user,
- puts the program in `/usr/local/bin/remoted` and its settings and data in `/opt/remote`,
- sets up the `remote` service (starts at boot, restarts if it stops),
- shows the address and the first admin password.

### Updating

```bash
sudo remote-update
```

or run the install command again. Only the program is replaced; `config.toml` and `data/` stay. If you already have the newest version, it says so and changes nothing.

### Options

| Option | What it does |
| :--- | :--- |
| `--yes` | No questions; defaults (for automation). |
| `--version 0.34.0` | Install this version instead of the newest. |
| `--web-apps` | Also install the browser and switch web apps on (also later, on an existing install). |
| `--no-web-apps` | Do not install the browser and do not ask. |
| `--binary FILE` | Install a `remoted` file you already have (offline machines). |
| `--uninstall` | Remove the program and services; `/opt/remote` stays. |

Pass options after `bash -s --`, for example:

```bash
curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/install.sh | sudo bash -s -- --yes --web-apps
```

## Web apps

Choosing web apps installs Chromium from Debian's packages as its own service (`remote-browser`, user `remote-browser`). It listens **only on 127.0.0.1:9222**, so only Remote on the same machine can reach it. The script then switches web apps on in Remote, with that browser host filled in.

To add web apps later: `remote-update --web-apps`. To switch them off: Admin > Web apps, or `cd /opt/remote && sudo -u remote remoted web-apps off`.

On Ubuntu, Chromium only comes as a snap, which does not work in containers. There, run the browser in Docker as described in [web-apps.md](web-apps.md), or use Debian.

## Where things are

| Path | What |
| :--- | :--- |
| `/usr/local/bin/remoted` | The program. |
| `/opt/remote/config.toml` | Settings (created on the first start). |
| `/opt/remote/data/` | Database, `secret.key`, files, recordings: **back this up**. |
| `/etc/systemd/system/remote.service` | The service. |
| `/usr/local/sbin/remote-update` | Updates to the newest version. |
| `/var/lib/remote-browser/` | The web apps browser's profile (only with web apps). |

Useful commands:

```bash
systemctl status remote             # is it running?
journalctl -u remote -f             # the log
systemctl restart remote            # after changing config.toml
cd /opt/remote && sudo -u remote remoted reset-admin-password   # lost the admin password
```

The *Local Host Terminal* connection opens a shell as the `remote` user on this machine.

## Uninstalling

```bash
curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/install.sh | sudo bash -s -- --uninstall
```

This removes the program and the services. The data in `/opt/remote` stays until you delete it yourself. On Proxmox you can also simply remove the container.

## Troubleshooting

| Problem | What to do |
| :--- | :--- |
| *This is not a Proxmox host* | Run the Proxmox command in the host's shell, not inside a container or VM. |
| *Container … has no internet connection* | Check the bridge and the address (DHCP on that network?). The container needs internet to download Remote. |
| *Ready-made files exist for x86_64 only* | On ARM machines, use Docker or `cargo install remoted`. |
| *Remote did not start* | `journalctl -u remote` shows why; often a mistake in `config.toml`. |
| *The browser did not start* | `journalctl -u remote-browser`. Give the container more memory. |
| Port 8088 is taken | Change `bind_address` in `/opt/remote/config.toml`, then `systemctl restart remote`. |
| https | See [https.md](https.md): built-in https or a reverse proxy. |
