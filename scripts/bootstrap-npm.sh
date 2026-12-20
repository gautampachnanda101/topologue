#!/usr/bin/env bash
# First npm publish of @gpachnanda/topologue. Run it once, by hand, while logged in to npm (npm login).
#
# Why by hand: npm only lets you trust a GitHub workflow for a package that already exists, and trusted publishing cannot
# publish a package's first version. After this, add a Trusted Publisher on npmjs.com (package Settings, Trusted Publisher,
# GitHub Actions: repository gautampachnanda101/topologue, workflow release.yml). From then on a tag publishes through
# .github/workflows/release.yml with no token and with provenance.
#
# It builds the package the way the workflow does, so what you publish is what the workflow would.
# Provenance only works from the workflow, so this first version has none.
#
# Usage:  scripts/bootstrap-npm.sh v0.1.0-alpha.1            # build, show what it would publish, ask, then publish
#         scripts/bootstrap-npm.sh v0.1.0-alpha.1 --dry-run  # build and run `npm publish --dry-run`; publishes nothing
# Run it from a clean checkout: it rewrites packages/cli/src/kit.ts to carry the version, as the workflow does.
set -euo pipefail

cd "$(dirname "$0")/.."
TAG="${1:-}"
DRY=0
[[ "${2:-}" == "--dry-run" ]] && DRY=1
if [ -z "$TAG" ]; then echo "usage: scripts/bootstrap-npm.sh <tag, for example v0.1.0-alpha.1> [--dry-run]" >&2; exit 1; fi
if ! command -v npm >/dev/null; then echo "npm is not on your PATH" >&2; exit 1; fi

node scripts/set-release-version.mjs "$TAG" --kit packages/cli/src/kit.ts
npm ci --ignore-scripts
npm run build
npm install --no-save --ignore-scripts esbuild@0.28.2
rm -rf npm-package
node scripts/build-binary.mjs --npm npm-package
(cd npm-package && npm pkg set "version=${TAG#v}")

name=$(node -p 'require("./npm-package/package.json").name')
version=$(node -p 'require("./npm-package/package.json").version')
# A pre-release goes under its own tag (alpha, beta, rc), so a plain `npm install` never picks it up; a release is latest.
dist=latest
case "$version" in *-*) dist=${version#*-}; dist=${dist%%.*};; esac

if npm view "$name@$version" version >/dev/null 2>&1; then echo "$name@$version is already on npm; nothing to do."; exit 0; fi
if [ "$DRY" = 1 ]; then
  npm publish ./npm-package --access public --tag "$dist" --dry-run
  echo "Dry run: $name@$version would be published under the tag $dist. Nothing was published."
  exit 0
fi
npm whoami >/dev/null 2>&1 || { echo "You are not logged in to npm. Run: npm login" >&2; exit 1; }
npm publish ./npm-package --dry-run --access public --tag "$dist"
read -r -p "Publish $name@$version under the tag $dist as $(npm whoami)? [y/N] " answer
[ "$answer" = y ] || { echo "Not published."; exit 1; }
npm publish ./npm-package --access public --tag "$dist"
echo "Published. Now add the Trusted Publisher on npmjs.com (see the header of this script)."
