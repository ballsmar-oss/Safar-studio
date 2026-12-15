#!/bin/sh
# Pull the latest code, rebuild and restart the site. Runs on the server as root:
#   sudo /opt/safar/deploy/update.sh
# The GitHub Actions workflow calls it on every push; you can also run it by hand.
set -e
APP_DIR=/opt/safar
cd "$APP_DIR"
sudo -u safar git pull --ff-only
sudo -u safar pnpm install --frozen-lockfile
sudo -u safar pnpm build
systemctl restart safar
systemctl is-active --quiet safar && echo "Safar updated and running."

# Caddy: keep its config and the access-log folder in sync with the repository.
# The new config is checked first, so a bad file never reaches the running server.
mkdir -p /var/log/caddy
chown caddy:caddy /var/log/caddy 2>/dev/null || true
if caddy validate --config "$APP_DIR/deploy/Caddyfile" >/dev/null 2>&1 && ! cmp -s "$APP_DIR/deploy/Caddyfile" /etc/caddy/Caddyfile; then
  cp "$APP_DIR/deploy/Caddyfile" /etc/caddy/Caddyfile
  systemctl reload caddy && echo "Caddy config updated."
fi
