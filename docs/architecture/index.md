---
title: How Topologue is built
description: Topologue's own architecture, written in Topo and drawn by Topologue.
---

# Topologue architecture

## System landscape

![System landscape](images/landscape.svg)

- Author to topo command line: writes
- Reader to topo command line: uses
- topo command line to Diagram tools: writes files for
- topo command line to Backstage: writes catalog-info.yaml for
- GitHub to Build and release: runs on every pull request
- Build and release to npm registry: publishes the package to
- Build and release to Homebrew tap: updates the formula in
- Build and release to Scoop bucket: updates the manifest in
- Build and release to GitHub: attaches five archives to a release on (asynchronous)
- Build and release to topo command line: builds, tests and exports examples with
- Author to GitHub: pushes changes to

## Context: topo command line

![Context: topo command line](images/context-topo.svg)

- Author to topo command line: writes
- Reader to topo command line: uses
- topo command line to Diagram tools: writes files for
- topo command line to Backstage: writes catalog-info.yaml for
- Build and release to topo command line: builds, tests and exports examples with

## Container: topo command line

![Container: topo command line](images/container-topo.svg)

- Author to Workspace files: writes
- cli package to Workspace files: reads
- cli package to core package: parses and checks with
- cli package to interop package: exports with
- interop package to core package: reads the model from
- cli package to Browser editor: serves
- Reader to Browser editor: uses
- Browser editor to cli package: sends edits to (asynchronous)
- interop package to Diagram tools: writes files for
- interop package to Backstage: writes catalog-info.yaml for
- Build and release to cli package: builds, tests and exports examples with

## Context: Build and release

![Context: Build and release](images/context-delivery.svg)

- GitHub to Build and release: runs on every pull request
- Build and release to npm registry: publishes the package to
- Build and release to Homebrew tap: updates the formula in
- Build and release to Scoop bucket: updates the manifest in
- Build and release to GitHub: attaches five archives to a release on (asynchronous)
- Build and release to topo command line: builds, tests and exports examples with

## Container: Build and release

![Container: Build and release](images/container-delivery.svg)

- GitHub to CI workflow: runs on every pull request
- GitHub to Release workflow: runs when a version tag is pushed
- Release workflow to npm registry: publishes the package to
- Release workflow to Homebrew tap: updates the formula in
- Release workflow to Scoop bucket: updates the manifest in
- Release workflow to GitHub: attaches five archives to a release on (asynchronous)
- GitHub to Documentation site: publishes to GitHub Pages
- CI workflow to topo command line: builds, tests and exports examples with

## Export a workspace

![Export a workspace](images/export.svg)

1. Author to cli package: runs topo export
2. cli package to Workspace files: reads the .topo files
3. cli package to core package: parses, resolves and checks them
4. cli package to interop package: asks for the chosen formats
5. interop package to core package: reads the model
6. interop package to Diagram tools: writes the files

## Publish a release

![Publish a release](images/release.svg)

1. Author to GitHub: pushes a version tag
2. GitHub to Release workflow: starts the release workflow
3. Release workflow to GitHub: attaches five archives (asynchronous)
4. Release workflow to Homebrew tap: updates the formula
5. Release workflow to Scoop bucket: updates the manifest
6. Release workflow to npm registry: publishes the package

## Team topology

![Team topology](images/team-topology.svg)

- Maintainers
