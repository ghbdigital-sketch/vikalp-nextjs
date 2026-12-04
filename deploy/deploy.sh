#!/usr/bin/env bash
# Zero-surprise deploy on the VPS: build a fresh copy next to the live one, then switch.
#   sudo -u vikalp /var/www/vikalp/current/deploy/deploy.sh            (deploys origin/main)
set -euo pipefail
APP=/var/www/vikalp
REPO=${REPO:-git@github.com:YOUR-ORG/vikalp-website.git}
BRANCH=${BRANCH:-main}
TS=$(date +%Y%m%d-%H%M%S)
NEW=$APP/releases/$TS

mkdir -p $APP/releases
git clone --depth 1 -b "$BRANCH" "$REPO" "$NEW"
cp $APP/shared/.env.production.local "$NEW/.env.production.local"
cd "$NEW"
npm ci --no-audit --no-fund
npm run build                       # reads DATA_DIR, so published CMS edits are pre-rendered
ln -sfn "$NEW" $APP/current
pm2 reload vikalp --update-env || pm2 start $APP/current/deploy/ecosystem.config.cjs
pm2 save
# keep the last 5 releases
ls -1dt $APP/releases/* | tail -n +6 | xargs -r rm -rf
echo "Deployed $TS"
