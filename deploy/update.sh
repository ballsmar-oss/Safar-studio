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
# Studio is served at one address (safarstudio.sa); www redirects to it. Changes are made on a copy of
# the file, validated, and applied only when validation passes; otherwise the backup is restored.
CADDY="${CADDY_FILE:-/etc/caddy/Caddyfile}"
cp "$CADDY" "$CADDY.new"
if ! grep -q "safarstudio.sa" "$CADDY.new"; then
  cat "$APP_DIR/deploy/Caddyfile" >> "$CADDY.new"
else
  sed -i 's/^safarstudio\.sa, www\.safarstudio\.sa {/safarstudio.sa {/' "$CADDY.new"
  if ! grep -q "^www\.safarstudio\.sa {" "$CADDY.new"; then
    printf '\n# www goes to the one address, so search engines see a single site.\nwww.safarstudio.sa {\n\tredir https://safarstudio.sa{uri} permanent\n}\n' >> "$CADDY.new"
  fi
fi
if ! cmp -s "$CADDY" "$CADDY.new"; then
  mkdir -p /var/log/caddy
  chown caddy:caddy /var/log/caddy 2>/dev/null || true
  cp "$CADDY" "$CADDY.bak"
  if caddy validate --config "$CADDY.new" >/dev/null 2>&1; then
    mv "$CADDY.new" "$CADDY"
    systemctl reload caddy && echo "Caddy: configuration updated and reloaded."
  else
    echo "Caddy: validation failed, configuration left unchanged." >&2
  fi
fi
rm -f "$CADDY.new"
