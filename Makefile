# Handy commands for working on Topologue. Run `make help` to list them.
# You need Node.js 22.8 or later and npm.

WORKSPACE ?= .demo/examples
PORT      ?= 4321
FORMAT    ?= html
OUT       ?= output

.DEFAULT_GOAL := help
.PHONY: help setup init check-node install build hooks test coverage check qa demo serve export docs docs-serve site-assets icon-catalogue kit clean

help: ## Show this list
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

setup: check-node install build hooks ## First-time setup: check Node.js, install the dependencies, build, turn on the pre-commit and pre-push hooks
	@echo ""
	@echo "Ready. Next: make serve (open the editor), make check (run every test) or make help."

init: setup ## Same as setup

check-node:
	@node -e "const [a, b] = process.versions.node.split('.').map(Number); if (a < 22 || (a === 22 && b < 8)) { console.error('Topologue needs Node.js 22.8 or later. You have ' + process.versions.node + '.'); process.exit(1); } console.log('Node.js ' + process.versions.node + ' is fine.')" \
		|| { echo "Install Node.js 22.8 or later. With asdf, run: asdf install (the version is in .tool-versions)."; exit 1; }

install: ## Install the dependencies
	npm ci

build: ## Type-check and build every package
	npm run build

hooks: ## Turn on the git hooks (build and tests before every commit; the full 100% coverage gate before every push)
	@if git rev-parse --git-dir >/dev/null 2>&1; then git config core.hooksPath .githooks && echo "Git hooks are on: .githooks/pre-commit (build and tests) and .githooks/pre-push (the coverage gate)."; else echo "Not a git checkout, so no pre-commit hook was set up."; fi

test: ## Build and run the tests
	npm test

coverage: ## Run the tests and fail below 100% coverage
	npm run coverage

check: build coverage ## Everything that must pass before you share a change

qa: build ## Draw every example and check that no connector runs through a box or along another
	node scripts/qa-diagrams.mjs

demo: ## Copy the examples to .demo, so saving in the browser never changes the real ones
	rm -rf .demo
	mkdir -p .demo
	cp -R examples .demo/examples

serve: build demo ## Open the demo workspace in your browser (WORKSPACE=... PORT=... to change)
	npm run topo -- serve $(WORKSPACE) --port $(PORT)

export: build demo ## Export the demo workspace (FORMAT=html OUT=output)
	npm run topo -- export $(WORKSPACE) --format $(FORMAT) --out $(OUT)

docs: ## Build the documentation site into site/ (needs: pip install -r docs-requirements.txt)
	mkdocs build --strict

docs-serve: ## Preview the documentation site at http://127.0.0.1:8000
	mkdocs serve

site-assets: build ## Redraw the pictures used by the documentation site
	node scripts/site-assets.mjs

kit: ## Embed docs/dsl.md, agent-kit/ and examples/ into the program (run after changing any)
	node scripts/embed-kit.mjs

icon-catalogue: build ## Redraw examples/icon-catalogue from the service list
	node scripts/icon-catalogue.mjs

clean: ## Remove build output, the demo copy and exports
	npm run clean
	rm -rf .demo site $(OUT)
