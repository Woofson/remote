# Web apps

A web app is a web page on your network, such as the admin page of a hypervisor, a container manager, an inventory app or a monitoring dashboard, opened inside Remote. It gets a tile under **Apps** on the Home page and opens in a pane, a tab or a floating window, next to your desktops and terminals.

The page's own port never has to be reachable from the internet. Only Remote is. For example, the Proxmox web interface on `https://10.0.0.5:8006` can be used from anywhere through Remote, with port 8006 closed in the router.

## How it works

Remote does not include a browser, and it is not a reverse proxy. A **browser host** does the browsing:

1. A headless browser (Chromium without a window) runs next to Remote, in its own container or on another machine.
2. When someone opens a web app, Remote opens a new **private window** in that browser, loads the page there, and shows it in the pane as a picture, like a remote desktop. Mouse, keyboard, scrolling, copy and paste go back to the page.
3. When the session ends, the private window is thrown away, with its cookies and history.

What this means in practice:

- **Any web page works.** Nothing is rewritten, so pages that expect to live at the root of their own address work as they are.
- **Your Remote sign-in stays safe.** The web app's page never runs in your own browser, so it cannot reach Remote's sign-in.
- **Each session is separate.** Two people (or two tabs) opening the same web app each get their own private window. They do not share logins.
- **Only the connection's site opens.** Links to other sites are blocked, with a short notice. Pages a site opens in a new window are shown in the same pane; **Back** returns. Downloads are off.
- **The web app's own login stays.** You sign in to it as usual, in the pane.
- **Memory**: the browser uses about 40 MB while idle and roughly 100 to 150 MB more for each open page, only on the browser host. Remote itself stays as light as before.

## 1. Run a browser next to Remote

Any Chromium-based browser started with its remote-control port works. The easiest is the small, maintained image `chromedp/headless-shell`, which contains nothing but headless Chromium and is updated with every Chromium release.

> **Important: the browser's remote-control port has no password.** Whoever can reach it can use that browser to look around your network. Make sure only Remote can reach it: run both in the same Docker network and do **not** publish the port, or publish it only on `127.0.0.1`, or limit it with a firewall rule to the Remote server's address. Never open it in your router.

### Docker Compose (Remote in Docker)

Add a `browser` service to the `docker-compose.yml` you run Remote with:

```yaml
services:
  remote:
    image: ghcr.io/woofson/remote:latest
    # ... as before ...

  browser:
    image: chromedp/headless-shell:latest
    container_name: remote-browser
    restart: unless-stopped
    # No "ports:" here: only containers in this Compose project (Remote) can reach it.
    shm_size: "512m"          # room for busy pages (the Docker default of 64 MB is small)
    mem_limit: "2g"           # optional cap for all open web apps together
    security_opt:
      - no-new-privileges:true
```

Run `docker compose up -d`. The browser host's address is then **`browser:9222`**.

The browser reaches your network the same way any container does, so pages on your LAN (`10.0.0.5:8006`, `nas.lan:5000`) open without extra settings.

### Remote installed without Docker

Run the same image on the Remote server, published only on the server itself:

```sh
docker run -d --name remote-browser --restart unless-stopped \
  --shm-size 512m -p 127.0.0.1:9222:9222 chromedp/headless-shell:latest
```

The browser host's address is then **`127.0.0.1:9222`**.

Without Docker, a Chromium installed on the server works too:

```sh
chromium --headless=new --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 \
  --user-data-dir=/var/lib/remote-browser --no-first-run
```

Run it as its own user (not root), for example from a systemd service.

### The browser on another machine

The browser can also run on another machine, for example a small VM next to the web apps. Publish port 9222 there, and allow it **only from the Remote server's address** in that machine's firewall. Then enter `that-machine:9222` as the browser host.

## 2. Switch web apps on

**Admin > Web apps**:

1. Enter the browser host's address (`browser:9222`, `127.0.0.1:9222`, ...) and press **Test**. It shows the browser's version when it answers.
2. Tick **Allow web apps** and press **Save**.

Web apps are **off by default**. While they are off, the **Web app** connection type is hidden, and web connections made earlier do not open (they say that web apps are switched off).

## 3. Add a web app

1. In the connections list, press **+** and choose the protocol **Web app (web page)**.
2. Enter the **web address**, for example `https://10.0.0.5:8006` or `http://homebox.lan:7745`. Without `http://` or `https://`, Remote uses https.
3. Give it a name and an icon, and assign it to people or groups in the **Access** tab, as for any connection.
4. Save. The tile appears under **Apps** on the Home page.

### Light or dark

**Colours** in the connection editor:

- **Follow Remote** (default): the page is dark while your Remote theme is dark and light while it is light, and switches along when you change the theme. Pages with their own dark mode (Proxmox with its theme on *Auto*, most modern dashboards) then use it.
- **Light** or **Dark**: always that. *Dark* uses the page's own dark mode; a page without one stays light.
- **Force dark**: the browser darkens pages that have no dark mode of their own. Pictures, charts and logos can look a little off.

### Self-signed certificates

Many admin pages (Proxmox, NAS systems, routers) use a certificate they made themselves, which browsers do not trust on their own. Press **Check certificate** in the connection editor:

- **Trusted**: nothing to do.
- **Self-signed**: the certificate's SHA-256 fingerprint is shown. Compare it with the one on the device (on Proxmox: the node > **System > Certificates**), then press **Trust this certificate** and save.

Before every session, Remote checks that the page still shows exactly that certificate. If it changed (for example after a renewal), the session does not start and says so; check again and trust the new one. A page with a certificate from a public certificate authority needs nothing extra.

## Using a web app

- **Back, Forward, Reload and Start page** are in the small bar at the bottom left of the page.
- **Copy**: select text in the page and press Ctrl+C; it goes to your own clipboard. **Paste** with Ctrl+V. Both follow the connection's clipboard setting.
- **Dropdown lists** open as a menu drawn by Remote, also easy to use on a phone.
- Messages from the page (alerts, "Are you sure?" questions) appear as your browser's own dialogs.
- The page takes the pane's size: in a narrow pane or on a phone it lays itself out for that width.
- The **In use** badge and the activity log work as for desktops.

## Limits

- **Recording**: web apps cannot be recorded yet. A web app that must be recorded (by the connection or by a group) does not open.
- **Files**: downloads and uploads from the page are off.
- **Other sites**: a web app only shows pages on its own address (same scheme, host and port). Images and scripts from other sites inside the page load as usual; pages and embedded frames from other sites are blocked.
- **Logins are not kept**: each session starts with a fresh private window, so you sign in to the web app each time.

## Troubleshooting

| Message or problem | What to check |
| :--- | :--- |
| *No browser answers at browser:9222* | Is the browser container running (`docker ps`)? Same Compose project as Remote? Typo in the address? |
| *answers, but not like a browser's remote-control port* | Another program uses that port, or the address points at the wrong service. |
| *Web apps are switched off* | **Admin > Web apps**: tick **Allow web apps** and save. |
| *The certificate of ... is not trusted* | Connection editor: **Check certificate**, then **Trust this certificate**. |
| *Remote cannot reach ...* | Remote checks the page's certificate itself before each session, so the Remote server must reach the web app's address too, not only the browser. |
| *Blocked: this web app only opens pages on ...* | The page tried to open another site. Make a separate web app for that site if you need it. |
| The page is blank or crashes on busy dashboards | Give the browser more shared memory (`shm_size`) or memory (`mem_limit`). |
