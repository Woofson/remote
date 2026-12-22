# Remote documentation

All guides are also built into Remote: **Help** in the profile menu, with search.

For everyone:

- **[Using Remote](using-remote.md)**: the Home page, sessions, panes, tabs, floating windows, clipboard, files, web apps, phones and tablets, settings and shortcuts.
- **[Troubleshooting](troubleshooting.md)**: common problems and what to do.

For administrators:

- **[Getting started](getting-started.md)**: install, first sign-in, first connection, https, securing it, adding people, updating, troubleshooting.
- **[Proxmox and Linux install](install-lxc.md)**: one command for a Proxmox container or a Debian/Ubuntu service, updates with the same command, optional web apps.
- **[Docker](docker.md)**: the Compose file explained, the data folder, backups, updates and version pinning, logs, reverse proxy, moving hosts, troubleshooting.
- **[Running Remote well](best-practices.md)**: security, backups, updates, monitoring and sizing, with a checklist.
- **[HTTPS](https.md)**: built-in https with a self-signed certificate or your own.
- **[Reverse proxy](reverse-proxy.md)**: running Remote behind a proxy, at its own address or under a sub-path, real client addresses, sign-in through the proxy.
- **[Virtual machines](virtual-machines.md)**: Proxmox VMs behind connections: power state, start on connect, shut down or pause when idle, users starting their own VM, pools of VMs.
- **[Video and graphics cards](video.md)**: smooth video in remote desktops, and switching on a Windows computer's graphics card for them.
- **[Single apps](single-apps.md)**: one Windows program instead of the whole desktop (RemoteApp), shown under Apps on the Home page.
- **[Web apps](web-apps.md)**: web pages on your network (admin pages, dashboards) opened in Remote through a browser host, without opening their ports to the internet.
- **[Configuration](../config.example.toml)**: every `config.toml` setting, explained in the example file.
- **[Changelog](../CHANGELOG.md)**: what changed in each release, with upgrade notes.
- **[Roadmap](../ROADMAP.md)** and **[issues](https://github.com/Woofson/remote/issues)**: what comes next.

For developers: [rdp-client.md](rdp-client.md) describes the built-in RDP client.
