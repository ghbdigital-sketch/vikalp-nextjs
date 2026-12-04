#!/usr/bin/env bash
# Daily backup of everything the admin saves (CMS content + history, users, images, logs, benchmark).
# crontab -e (as root):   15 2 * * *  /var/www/vikalp/current/deploy/backup.sh
set -euo pipefail
DATA_DIR=${DATA_DIR:-/var/lib/vikalp}
DEST=${DEST:-/var/backups/vikalp}
mkdir -p "$DEST"
tar -czf "$DEST/vikalp-data-$(date +%Y%m%d).tar.gz" -C "$(dirname "$DATA_DIR")" "$(basename "$DATA_DIR")"
find "$DEST" -name 'vikalp-data-*.tar.gz' -mtime +30 -delete
# Also copy off the server (Hostinger VPS snapshots are weekly at best), e.g.:
# rclone copy "$DEST" remote:vikalp-backups --max-age 2d
