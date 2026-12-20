# Contributing

Thank you for helping. Here is what you need to know before you send a change.

1. Read [AGENTS.md](./AGENTS.md). It lists the rules every change follows: full test coverage, an example and documentation for every feature, and no known bugs.
2. Run `make check` before you open a pull request.
3. Topologue is released under the [Business Source License 1.1](./LICENSE). When you send a contribution, you agree that it is licensed under the same terms. You also agree that the project owner may release the project, including your contribution, under other terms later, including commercial terms. You keep the copyright in what you wrote.

If you cannot agree to the third point, please open an issue instead of a pull request.

## Set up

Run `make setup`. It checks your Node.js version (22.8 or newer), installs the dependencies, builds the project and turns on two git hooks: a pre-commit check that builds and tests, and a pre-push check that runs the full 100% coverage gate. `git push --no-verify` skips the push check. The coverage gate runs Node with `--no-flush-bytecode`. Without it, V8 can throw away compiled code during the long tests and then report lines that did run as missed, so a file such as `png.js` came out below 100% with no uncovered line listed. Node 22.8 and later accept the flag. `make help` lists every command. `make qa` checks that no line runs through a box.

## Run it from the source

After `make setup`, run `npm link -w packages/cli`. That puts `topo` on your path, so it works from any folder and runs your build.

## Build the documentation site

```sh
pip install -r docs-requirements.txt
mkdocs serve
```

The site is published from `docs-requirements.lock`, which pins every package the build installs, with its hashes. When you change `docs-requirements.txt`, make a new lock: download the packages for Linux and Python 3.11 with `pip download`, and write each package's `==version` and every `--hash=sha256:…` that PyPI lists for it.

`topo language` and `topo agent` print text that is embedded in the program from `docs/dsl.md` and `agent-kit/`. After you change either, run `make kit`; a test fails when the embedded copy is out of date. The pictures on the site come from `scripts/site-assets.mjs`, which draws them from the examples.

## Build the single-file program

`node scripts/build-binary.mjs` (after `npm run build`) writes `dist/topo`, one executable that needs no Node.js and no packages. It bundles the program with esbuild and copies it into a copy of Node.js with postject. Those two tools are only needed to build it. CI installs them without saving them; to build locally, run `npm install --no-save esbuild postject`. `node scripts/build-binary.mjs --npm <dir>` writes the npm package instead.

CI builds the program and runs it with no Node.js on the path, on Linux and macOS. The Windows build has not been run yet.

## Release

Push a tag that matches the version in `packages/cli/package.json`: `v0.1.0` for a release, or `v0.1.0-alpha.1`, `-beta.1` or `-rc.1` for a pre-release. `.github/workflows/release.yml` builds each platform and attaches the archives to a GitHub release. A pre-release is marked as one on GitHub and goes to npm under `latest` while npm holds no stable version, so a plain `npm install` gets the newest early build; once a stable version exists, a pre-release goes under its own tag (`alpha`, `beta` or `rc`) and never takes `latest` from it. Homebrew and Scoop have one `topo` and give it the newest version, a pre-release or not. A pre-release is only a version.

To rehearse, run the Release workflow by hand from the Actions tab. It builds and checks everything and publishes nothing unless you turn `dry_run` off.

One-time setup before the first tag:

1. Add the repository secret `HOMEBREW_TAP_GITHUB_TOKEN`: a token that can push to both `homebrew-tap` and `scoop-bucket`. One token is enough. To use a separate one for the bucket, also add `SCOOP_BUCKET_GITHUB_TOKEN`. Without a token, the step says it is skipping.
2. Publish the first version of `@gpachnanda/topologue` to npm by hand, because trusted publishing cannot publish a package's first version. From a clean checkout, logged in to npm, run `scripts/bootstrap-npm.sh v0.1.0-alpha.1 --dry-run` to see what it would publish, then `scripts/bootstrap-npm.sh v0.1.0-alpha.1` to publish it. Then on npmjs.com open the package's Settings, Trusted Publisher, and add GitHub Actions with this repository and `release.yml`. After that npm publishes through the workflow's own identity, with provenance, and no npm token is stored.
