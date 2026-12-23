---
title: How Topologue is built
description: Topologue's own architecture, written in Topo and drawn by Topologue.
---

# Topologue architecture

## System landscape

![System landscape](images/landscape.svg)

**In this view**

- **Backstage** (external): Reads the catalog-info.yaml that topo export writes.
- **Workflows** (system): The three GitHub Actions workflows in .github/workflows. Owner: Maintainers.
- **@gautampachnanda101** (person): Maintainer: writes .topo files, runs topo, pushes to GitHub.
- **GitHub** (external): Holds the code, runs the workflows, hosts releases and the docs site.
- **Homebrew tap** (external): gautampachnanda101/homebrew-tap, installs topo with brew.
- **npm registry** (external): Hosts @gpachnanda/topologue.
- **Scoop bucket** (external): gautampachnanda101/scoop-bucket, installs topo with scoop.
- **topo** (system): The Topologue command line: reads a workspace and writes diagrams and documents. Owner: Maintainers.

**How they connect**

- @gautampachnanda101 to topo: writes
- topo to Backstage: writes catalog-info.yaml for
- @gautampachnanda101 to GitHub: pushes changes to
- GitHub to Workflows: runs on every pull request
- Workflows to npm registry: publishes the package to
- Workflows to Homebrew tap: updates the formula in
- Workflows to Scoop bucket: updates the manifest in
- Workflows to GitHub: attaches five archives to a release on (asynchronous)
- Workflows to topo: builds, tests and exports examples with

## Context: topo

![Context: topo](images/context-topo.svg)

**In this view**

- **Backstage** (external): Reads the catalog-info.yaml that topo export writes.
- **Workflows** (system): The three GitHub Actions workflows in .github/workflows. Owner: Maintainers.
- **@gautampachnanda101** (person): Maintainer: writes .topo files, runs topo, pushes to GitHub.
- **topo** (system): The Topologue command line: reads a workspace and writes diagrams and documents. Owner: Maintainers.

**How they connect**

- @gautampachnanda101 to topo: writes
- topo to Backstage: writes catalog-info.yaml for
- Workflows to topo: builds, tests and exports examples with

## Container: topo

![Container: topo](images/container-topo.svg)

**In this view**

- **Backstage** (external): Reads the catalog-info.yaml that topo export writes.
- **Workflows** (system): The three GitHub Actions workflows in .github/workflows. Owner: Maintainers.
- **@gautampachnanda101** (person): Maintainer: writes .topo files, runs topo, pushes to GitHub.
- **@topologue/cli** (container, TypeScript): The topo command line. Owner: Maintainers.
- **@topologue/core** (container, TypeScript): Topo language: lexer, parser, formatter, model, resolver, rules and format-preserving edits. Owner: Maintainers.
- **Browser editor** (website, HTML and JavaScript): The page topo serve opens in your browser. Owner: Maintainers.
- **Workspace files** (datastore, Plain text): The .topo files, and the OpenAPI, AsyncAPI and JSON Schema files they point at. Owner: Maintainers.
- **@topologue/interop** (container, TypeScript): Topologue interoperability: Backstage, Structurizr, LikeC4, Mermaid, JSON and JSON Schema, and the SVG, PNG, PDF and document writers. Owner: Maintainers.

**How they connect**

- @gautampachnanda101 to Workspace files: writes
- @topologue/cli to Workspace files: reads
- @topologue/cli to @topologue/core: parses and checks with
- @topologue/cli to @topologue/interop: exports with
- @topologue/interop to @topologue/core: reads the model from
- @topologue/cli to Browser editor: serves
- @gautampachnanda101 to Browser editor: uses
- Browser editor to @topologue/cli: sends edits to (asynchronous)
- @topologue/interop to Backstage: writes catalog-info.yaml for
- Workflows to @topologue/cli: builds, tests and exports examples with

## Context: Workflows

![Context: Workflows](images/context-delivery.svg)

**In this view**

- **Workflows** (system): The three GitHub Actions workflows in .github/workflows. Owner: Maintainers.
- **GitHub** (external): Holds the code, runs the workflows, hosts releases and the docs site.
- **Homebrew tap** (external): gautampachnanda101/homebrew-tap, installs topo with brew.
- **npm registry** (external): Hosts @gpachnanda/topologue.
- **Scoop bucket** (external): gautampachnanda101/scoop-bucket, installs topo with scoop.
- **topo** (system): The Topologue command line: reads a workspace and writes diagrams and documents. Owner: Maintainers.

**How they connect**

- GitHub to Workflows: runs on every pull request
- Workflows to npm registry: publishes the package to
- Workflows to Homebrew tap: updates the formula in
- Workflows to Scoop bucket: updates the manifest in
- Workflows to GitHub: attaches five archives to a release on (asynchronous)
- Workflows to topo: builds, tests and exports examples with

## Container: Workflows

![Container: Workflows](images/container-delivery.svg)

**In this view**

- **CI** (container, GitHub Actions): On each change: build and tests, browser checks, exports checked in real tools, and the single-file program on four systems. Owner: Maintainers.
- **Documentation site** (container, GitHub Actions): Builds the docs folder and publishes it to GitHub Pages. Owner: Maintainers.
- **Release** (container, GitHub Actions): On a version tag: builds five archives, then publishes them. Owner: Maintainers.
- **GitHub** (external): Holds the code, runs the workflows, hosts releases and the docs site.
- **Homebrew tap** (external): gautampachnanda101/homebrew-tap, installs topo with brew.
- **npm registry** (external): Hosts @gpachnanda/topologue.
- **Scoop bucket** (external): gautampachnanda101/scoop-bucket, installs topo with scoop.
- **topo** (system): The Topologue command line: reads a workspace and writes diagrams and documents. Owner: Maintainers.

**How they connect**

- GitHub to CI: runs on every pull request
- GitHub to Release: runs when a version tag is pushed
- GitHub to Documentation site: runs when the docs change on main
- Release to npm registry: publishes the package to
- Release to Homebrew tap: updates the formula in
- Release to Scoop bucket: updates the manifest in
- Release to GitHub: attaches five archives to a release on (asynchronous)
- Documentation site to GitHub: publishes the site to GitHub Pages on (asynchronous)
- CI to topo: builds, tests and exports examples with

## Export a workspace

![Export a workspace](images/export.svg)

**In this view**

- **Backstage** (external): Reads the catalog-info.yaml that topo export writes.
- **@gautampachnanda101** (person): Maintainer: writes .topo files, runs topo, pushes to GitHub.
- **@topologue/cli** (container, TypeScript): The topo command line. Owner: Maintainers.
- **@topologue/core** (container, TypeScript): Topo language: lexer, parser, formatter, model, resolver, rules and format-preserving edits. Owner: Maintainers.
- **Workspace files** (datastore, Plain text): The .topo files, and the OpenAPI, AsyncAPI and JSON Schema files they point at. Owner: Maintainers.
- **@topologue/interop** (container, TypeScript): Topologue interoperability: Backstage, Structurizr, LikeC4, Mermaid, JSON and JSON Schema, and the SVG, PNG, PDF and document writers. Owner: Maintainers.

**How they connect**

1. @gautampachnanda101 to @topologue/cli: runs topo export
2. @topologue/cli to Workspace files: reads the .topo files
3. @topologue/cli to @topologue/core: parses, resolves and checks them
4. @topologue/cli to @topologue/interop: asks for the chosen formats
5. @topologue/interop to @topologue/core: reads the model
6. @topologue/interop to Backstage: writes catalog-info.yaml

## Publish a release

![Publish a release](images/release.svg)

**In this view**

- **Release** (container, GitHub Actions): On a version tag: builds five archives, then publishes them. Owner: Maintainers.
- **@gautampachnanda101** (person): Maintainer: writes .topo files, runs topo, pushes to GitHub.
- **GitHub** (external): Holds the code, runs the workflows, hosts releases and the docs site.
- **Homebrew tap** (external): gautampachnanda101/homebrew-tap, installs topo with brew.
- **npm registry** (external): Hosts @gpachnanda/topologue.
- **Scoop bucket** (external): gautampachnanda101/scoop-bucket, installs topo with scoop.

**How they connect**

1. @gautampachnanda101 to GitHub: pushes a version tag
2. GitHub to Release: starts the Release workflow
3. Release to GitHub: attaches five archives (asynchronous)
4. Release to Homebrew tap: updates the formula
5. Release to Scoop bucket: updates the manifest
6. Release to npm registry: publishes the package

## Team topology

![Team topology](images/team-topology.svg)

**In this view**

- **Maintainers** (team, team).

## Compliance

![Compliance](images/compliance.svg)

**In this view**

- **Maintainers** (team, NOT CHECKED): No rule applies and nothing was read.
- **Workflows** (system, NOT CHECKED): No rule applies and nothing was read. Owner: Maintainers.
- **topo** (system, NOT CHECKED): No rule applies and nothing was read. Owner: Maintainers.

| Name | Kind | Status | Why |
|---|---|---|---|
| Maintainers | team | NOT CHECKED | No rule applies and nothing was read |
| Workflows | system | NOT CHECKED | No rule applies and nothing was read |
| topo | system | NOT CHECKED | No rule applies and nothing was read |
