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

# Caddy: the server's Caddyfile also holds other sites (safarlibrary), so it is never overwritten.
# The Studio block is appended only when it is missing. A backup is kept, the result is validated,
# and Caddy is reloaded only when validation passes; otherwise the backup is restored.
CADDY="${CADDY_FILE:-/etc/caddy/Caddyfile}"
if ! grep -q "safarstudio.sa" "$CADDY"; then
  mkdir -p /var/log/caddy
  chown caddy:caddy /var/log/caddy 2>/dev/null || true
  cp "$CADDY" "$CADDY.bak"
  printf '\n' >> "$CADDY"
  cat "$APP_DIR/deploy/Caddyfile" >> "$CADDY"
  if caddy validate --config "$CADDY" >/dev/null 2>&1; then
    systemctl reload caddy && echo "Caddy: Studio block added and reloaded."
  else
    cp "$CADDY.bak" "$CADDY"
    echo "Caddy: validation failed, previous file restored." >&2
  fi
fi
