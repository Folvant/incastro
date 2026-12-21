# Install and operate Incastro 1.1.2 on Ubuntu

Domain: incastro.site. Root: /project/incastro. Replaceable app: /project/incastro/incastro-mvp. Public listener: 127.0.0.1:3159. PM2 process: incastro. Local coding board: 127.0.0.1:41863, private only.

The package implements the site, workspace and escrow flow. Agent accounts, live tracker credentials and mainnet transactions are not preconfigured. Existing projects must not be stopped or reconfigured.

## 1. Prerequisites and first upload

Use the same Ubuntu user that runs the other PM2 apps. Requirements: Node.js 22.13+ (24 LTS supported), npm, Git, Python 3, curl, Nginx, Certbot and PM2. Node 24 supports the built-in SQLite used by the workspace. Check:

```bash
node -v
npm -v
git --version
python3 --version
pm2 list
sudo ss -ltnp | rg ':3159|:41863'
```

Port 3159 must be free or already owned by Incastro. Do not reuse another project's port.

```bash
sudo mkdir -p /project/incastro
sudo chown "$USER":"$USER" /project/incastro
```

Upload `INCASTRO-v1.1.2-VPS.zip` and the separately supplied `update-incastro.sh` into `/project/incastro`. Do not upload credentials to chat.

```bash
chmod +x /project/incastro/update-incastro.sh
bash /project/incastro/update-incastro.sh /project/incastro/INCASTRO-v1.1.2-VPS.zip
```

The updater validates the ZIP, stages source, installs locked dependencies, builds, runs tests, starts PM2 and verifies /api/build. Source ZIPs may be supplied with a wrapper directory; it locates the unique Incastro package. It preserves configuration and writable data outside the release. Run it as the PM2 owner, never via sudo.

## 2. Configuration

Edit the shared environment directly on the server:

```bash
nano /project/incastro/shared/.env
```

The public site uses HOST=127.0.0.1 and PORT=3159. Keep these aligned with ecosystem.config.cjs and Nginx. For actual payment use configure the intended chain, dedicated RPC, matching deployed escrow address and confirmation count. A deployment can be made from the LOCAL board using the owner's wallet; private keys are never needed by the public site.

```bash
cd /project/incastro/incastro-mvp
pm2 restart incastro --update-env
curl -fsS http://127.0.0.1:3159/healthz
curl -fsS http://127.0.0.1:3159/api/build
```

### Private VPS board

The board runs on the VPS. The SSH tunnel runs on your laptop. Keep the board bound to `127.0.0.1:41863`. Never open port 41863 in the VPS firewall or proxy it through public Nginx.

#### Start the board on the VPS

Log in as `ubuntu` and authenticate your coding agents as that user. Do not run agents or PM2 as root. The ecosystem file starts only the public site (`incastro`). Start the private board separately using the package's `board` script, which disables browser launch:

```bash
cd /project/incastro/incastro-mvp
pm2 list
pm2 start npm --name incastro-board -- run board
pm2 status incastro-board
pm2 logs incastro-board --lines 50 --nostream
```

If `pm2 list` already shows `incastro-board`, skip the start command. Use `pm2 restart incastro-board` if it is stopped. Confirm the status is `online` and check the listener and HTTP response on the VPS:

```bash
ss -ltnp 'sport = :41863'
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:41863/app
```

Expect `127.0.0.1:41863` and HTTP `200`. Run `pm2 save` as `ubuntu` and follow section 3 for startup after reboot.

#### Connect from your laptop

Choose one forwarding method. Both connect a laptop-only listener to the board through SSH.

**Windows PowerShell** — Open PowerShell on your laptop, outside any VPS shell. Replace `YOUR_SERVER_IP` with the VPS address:

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:41863:127.0.0.1:41863 ubuntu@YOUR_SERVER_IP
```

Authenticate and leave the window open. No shell prompt is expected with `-N`. Press Ctrl+C to disconnect.

**Termius** — On your laptop, open Port Forwarding and create a new rule:

1. Select **Local** forwarding and choose your VPS SSH host with user `ubuntu`.
2. Set the local bind address to `127.0.0.1` and local port to `41863`.
3. Set the destination host to `127.0.0.1` (as seen from the VPS) and destination port to `41863`.
4. Save and start the rule. Keep it connected while using the board.

Open [http://localhost:41863](http://localhost:41863) in your laptop browser.

#### Troubleshoot `ERR_CONNECTION_REFUSED`

1. **VPS** — Repeat the PM2 status, log, listener and curl checks above. If curl fails, fix the board first. For `EADDRINUSE`, identify the listener with `ss` and check for a manually started board before restarting PM2. Leave unrelated services alone.
2. **Laptop** — If the VPS returns `200`, check that SSH is still connected or the Termius rule is active. Confirm both ports are `41863`. Try [http://127.0.0.1:41863/app](http://127.0.0.1:41863/app) if `localhost` resolves to IPv6.
3. **Local port conflict** — If SSH reports “Address already in use”, run this in a second laptop PowerShell window:

   ```powershell
   Get-NetTCPConnection -LocalPort 41863 -State Listen | ForEach-Object { Get-Process -Id $_.OwningProcess }
   ```

   Reuse a working tunnel or close your duplicate forward and reconnect. If there is no listener, start the tunnel on the laptop.

## 3. PM2 startup

```bash
pm2 startup
```

Run the exact sudo command PM2 prints for your Ubuntu user, then:

```bash
pm2 save
pm2 list
```

Do not run `pm2 delete all` or alter other process names.

## 4. DNS

In the registrar controlling incastro.site, create an A record for `@` to the VPS IPv4 address, and a CNAME for `www` to `incastro.site`. Remove conflicting old records for those names. Only add AAAA if your VPS actually serves IPv6. Check:

```bash
dig +short incastro.site A
dig +short www.incastro.site
```

## 5. Nginx and HTTPS

Create only the Incastro virtual host:

```bash
sudo nano /etc/nginx/sites-available/incastro.site
```

Content:

```nginx
server {
    listen 80;
    server_name incastro.site www.incastro.site;
    client_max_body_size 1m;
    location / {
        proxy_pass http://127.0.0.1:3159;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/incastro.site /etc/nginx/sites-enabled/incastro.site
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d incastro.site -d www.incastro.site --redirect
sudo certbot renew --dry-run
```

The sites-enabled link is created once. If it already exists, inspect it instead of creating duplicates. Certbot needs working DNS and inbound ports 80/443. Publicly exposing the local board is not required for wallets.

## 6. Verify the actual domain

```bash
curl -fsS https://incastro.site/healthz
curl -fsS https://incastro.site/api/build
curl -fsS https://incastro.site/api/stats
curl -fsS https://incastro.site/sitemap.xml
curl -fsS https://incastro.site/llms.txt
```

Check version 1.1.2, canonical incastro.site URLs, real empty-state stats and the release report at /proof. These domain checks have not been performed by merely building the ZIP.

## Updates and logs

Future releases reuse the SAME updater, outside the app. Upload a release ZIP into /project/incastro and call it with its actual absolute filename. ZIP names may differ; contents are validated.

```bash
bash /project/incastro/update-incastro.sh /project/incastro/INCASTRO-v1.1.2-VPS.zip
pm2 logs incastro --lines 100
sudo tail -n 80 /var/log/nginx/error.log
```

## Rollback and backups

On failed build/check, the running app stays in place. On failure after swapping, the updater restores the previous app and reloads only PM2 incastro. The failed release is retained for investigation. Shared .env, data and uploads are preserved. Backups are under /project/incastro/backups. Local workspace history lives under the workspace user's ~/.incastro and should be backed up separately, including SQLite's WAL if copying a running store.

Version 1.1.2 creates only new agreement tables plus one additive evidence column. Future destructive migrations require a separate tested rollback plan: restoring old application files does not undo a data migration or any blockchain transaction. Never assume an app rollback refunds escrow funds.
