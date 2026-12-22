// Browser checks for the editor and the interactive page. Run with `npm run e2e` (see e2e/README.md).
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The tests that save or edit files work on a copy, so the real examples are never touched.
// The workers load this file again, so the folder is made once and handed down through the environment.
if (!process.env.TOPO_E2E_SCRATCH) {
  process.env.TOPO_E2E_SCRATCH = mkdtempSync(join(tmpdir(), 'topo-e2e-'));
  cpSync(join(repo, 'examples'), process.env.TOPO_E2E_SCRATCH, { recursive: true });
}
const scratch = process.env.TOPO_E2E_SCRATCH;
// An empty workspace, for the test that models a system from nothing.
if (!process.env.TOPO_E2E_FOOD) {
  process.env.TOPO_E2E_FOOD = mkdtempSync(join(tmpdir(), 'topo-e2e-food-'));
  writeFileSync(join(process.env.TOPO_E2E_FOOD, 'workspace.topo'), 'workspace food "Food delivery"\n');
}

export const PORTS = { retail: 4411, cloud: 4412, edit: 4413, teams: 4414, collection: 4415, food: 4416 };
const serve = (workspace, port) => ({
  command: `node packages/cli/dist/bin.js serve ${workspace} --port ${port}`,
  cwd: repo,
  url: `http://127.0.0.1:${port}/`,
  reuseExistingServer: false,
  timeout: 30_000,
});

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'report' }]] : 'list',
  use: { baseURL: 'http://127.0.0.1:4411', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    serve(join(repo, 'examples/acme-retail'), PORTS.retail),
    serve(join(repo, 'examples/cloud-estate'), PORTS.cloud),
    serve(join(scratch, 'acme-retail'), PORTS.edit),
    serve(join(repo, 'examples/team-ownership'), PORTS.teams),
    serve(scratch, PORTS.collection),
    serve(process.env.TOPO_E2E_FOOD, PORTS.food),
  ],
});
