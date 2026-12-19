// Writes examples/icon-catalogue/workspace.topo: one box for every different cloud and platform service icon, a system for each provider.
// Run `make icon-catalogue` after the service list changes. A test fails when an icon is missing from the example.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SERVICE_MARKS, SERVICE_SHAPES } from '../packages/core/dist/index.js';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROVIDERS = {
  aws: 'Amazon Web Services', azure: 'Microsoft Azure', gcp: 'Google Cloud', oracle: 'Oracle Cloud', ibm: 'IBM Cloud', alibaba: 'Alibaba Cloud', tencent: 'Tencent Cloud', huawei: 'Huawei Cloud',
  cloudflare: 'Cloudflare', digitalocean: 'DigitalOcean', akamai: 'Akamai (Linode)', hetzner: 'Hetzner', ovh: 'OVHcloud', scaleway: 'Scaleway', heroku: 'Heroku', vultr: 'Vultr',
  kubernetes: 'Kubernetes', openshift: 'OpenShift', vmware: 'VMware', snowflake: 'Snowflake', databricks: 'Databricks',
};

const keys = Object.keys(SERVICE_SHAPES).sort((a, b) => (a < b ? -1 : 1));
const seen = new Set();
const lines = [
  '// Every different cloud and platform service icon Topologue draws, one box each, a system for every provider.',
  '// A name that is another spelling of the same service, such as kinesisfirehose and kinesisdatafirehose, is drawn once.',
  '// Written by scripts/icon-catalogue.mjs. Open it with `npm run topo -- serve examples/icon-catalogue`.',
  'workspace icon-catalogue "Icon catalogue" {',
  '  version 1',
  '}',
  '',
  'enterprise catalogue-co "Catalogue Co" {',
  '  org design "Design" {',
  '    domain icons "Icons" {',
  '      team drawing "Drawing team" {',
  '        lead "@kim"',
  '      }',
  '    }',
  '  }',
  '}',
];
let total = 0;
const PER_SYSTEM = 24;
for (const [provider, title] of Object.entries(PROVIDERS)) {
  const mine = keys.filter((k) => k.startsWith(`${provider}:`) && !seen.has(`${provider}|${SERVICE_SHAPES[k]}|${SERVICE_MARKS[k]}`) && seen.add(`${provider}|${SERVICE_SHAPES[k]}|${SERVICE_MARKS[k]}`))
    .sort((a, b) => SERVICE_SHAPES[a].localeCompare(SERVICE_SHAPES[b]) || a.localeCompare(b));
  total += mine.length;
  for (let part = 0; part * PER_SYSTEM < mine.length; part++) {
    const chunk = mine.slice(part * PER_SYSTEM, (part + 1) * PER_SYSTEM);
    const shapes = [...new Set(chunk.map((k) => SERVICE_SHAPES[k]))];
    lines.push('', `system ${provider}-${part + 1} "${title} ${part + 1}" "${chunk.length} icons: ${shapes.slice(0, 4).join(', ')}${shapes.length > 4 ? ', and more' : ''}" {`, '  owner catalogue-co.design.icons.drawing');
    for (const key of chunk) {
      const name = key.split(':')[1];
      lines.push(`  container ${provider}-${name} "${name}" {`, `    icon ${key}`, '  }');
    }
    lines.push('}');
  }
}
const dir = resolve(repo, process.argv[2] ?? join('examples', 'icon-catalogue'));
const away = relative(repo, dir);
if (away.startsWith('..') || isAbsolute(away)) throw new Error(`refusing to write outside the repository: ${dir}`);
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'workspace.topo'), lines.join('\n') + '\n');
console.log(`wrote ${total} icons to ${dir}`);
