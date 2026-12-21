#!/bin/sh
# Runs inside the topo-verify image, with the repository mounted at /repo. See scripts/verify/Dockerfile.
set -eu
cd /repo
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm install --no-save --ignore-scripts --no-audit --no-fund $(cat scripts/verify/npm-tools.txt)
exec node scripts/prove-exports.mjs "$@"
