import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSources } from '@topologue/core';
import { exportModel } from '../index.js';

const page = exportModel(loadSources({ '/w/workspace.topo': 'workspace w "My Workspace" {\n}\nsystem s {\n  container c\n}' }, '/w/workspace.topo'), 'html').files['architecture.html']!;

describe('Topologue branding on the page', () => {
  it('puts the Topologue mark and name at the start of the header, before the workspace title', () => {
    const header = page.match(/<header>(.*?)<h1>/s)![1]!;
    assert.match(header, /class="brand"/);
    assert.match(header, /aria-label="Topologue"/);
    assert.match(header, /<svg viewBox="0 0 64 64"/);
    assert.match(header, /<b>Topo<i>logue<\/i><\/b>/);
    assert.match(header, /<small>Architecture as text<\/small>/);
    assert.match(page, /<h1>[^<]*<\/h1>/);
  });

  it('gives the browser tab its own icon, drawn from data so that the page still needs nothing else', () => {
    const icon = page.match(/<link rel="icon" href="(data:image\/svg\+xml,[^"]+)">/)![1]!;
    const svg = decodeURIComponent(icon.split(',')[1]!);
    assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox/);
    assert.match(svg, /#c8a64b/);
    assert.match(page, /img-src data:/);
    assert.doesNotMatch(page, /https?:\/\/(?!www\.w3\.org)/);
  });

  it('uses the same mark on the docs site, the README and the page', () => {
    const logo = readFileSync(join(resolve(dirname(fileURLToPath(import.meta.url)), '../../../..'), 'docs/assets/logo.svg'), 'utf8');
    const inner = (svg: string) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    assert.equal(inner(logo), inner(page.match(/<span class="brand"[^>]*>(<svg.*?<\/svg>)/s)![1]!));
  });
});
