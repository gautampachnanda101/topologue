/**
 * Marks and badges: what makes one cloud service's icon differ from another's of the same kind.
 * A service icon is its shape (a function, a queue, a database), a small mark in the lower right that says what
 * this service does (a bolt, an eye, a lock), and a small badge in the upper right that says whose it is.
 * Marks are drawn on a 10 by 10 grid and badges on a 6 by 6 grid. All of them are Topologue's own drawings.
 */
import { byCodeUnit } from './iconpack.js';
import { SERVICE_SHAPES } from './services.js';

type Line = [number, number][];
export type Mark = Line[];

const r2 = (n: number) => Math.round(n * 100) / 100;
const ring = (cx: number, cy: number, r: number, steps = 12): Line =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => [r2(cx + r * Math.cos((i / steps) * 2 * Math.PI)), r2(cy + r * Math.sin((i / steps) * 2 * Math.PI))]);
const poly = (cx: number, cy: number, r: number, n: number, turn = 0): Line =>
  Array.from({ length: n + 1 }, (_, i): [number, number] => [r2(cx + r * Math.sin(((i / n) + turn) * 2 * Math.PI)), r2(cy - r * Math.cos(((i / n) + turn) * 2 * Math.PI))]);
const rect = (x: number, y: number, w: number, h: number): Line => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const star = (cx: number, cy: number, r: number, n: number): Line =>
  Array.from({ length: n * 2 + 1 }, (_, i): [number, number] => {
    const rr = i % 2 === 0 ? r : r / 2.3;
    return [r2(cx + rr * Math.sin((i / (n * 2)) * 2 * Math.PI)), r2(cy - rr * Math.cos((i / (n * 2)) * 2 * Math.PI))];
  });
const spokes = (cx: number, cy: number, r0: number, r1: number, n: number): Line[] =>
  Array.from({ length: n }, (_, i): Line => {
    const a = (i / n) * 2 * Math.PI;
    return [[r2(cx + r0 * Math.cos(a)), r2(cy + r0 * Math.sin(a))], [r2(cx + r1 * Math.cos(a)), r2(cy + r1 * Math.sin(a))]];
  });

/** Every mark, by name. */
export const MARKS: Readonly<Record<string, Mark>> = {
  bolt: [[[6, 0], [2, 6], [5, 6], [4, 10], [8, 4], [5, 4], [6, 0]]],
  gear: [poly(5, 5, 4.5, 8), ring(5, 5, 1.6, 8)],
  eye: [[[0, 5], [2.5, 2], [5, 1], [7.5, 2], [10, 5], [7.5, 8], [5, 9], [2.5, 8], [0, 5]], ring(5, 5, 1.6, 8)],
  lock: [rect(1.5, 4.5, 7, 5), [[3, 4.5], [3, 2.5], [4, 1], [6, 1], [7, 2.5], [7, 4.5]]],
  key: [ring(3, 3, 2.2, 8), [[4.6, 4.6], [9.5, 9.5]], [[7.5, 7.5], [9, 6]], [[8.5, 8.5], [10, 7]]],
  magnifier: [ring(4, 4, 3, 10), [[6.2, 6.2], [9.5, 9.5]]],
  spark: [star(5, 5, 5, 4)],
  bars: [rect(1, 5, 2, 4.5), rect(4, 2, 2, 7.5), rect(7, 6.5, 2, 3)],
  trend: [[[0.5, 8], [3, 5], [5, 6.5], [9.5, 1.5]], [[7, 1.5], [9.5, 1.5], [9.5, 4]]],
  pie: [ring(5, 5, 4.5, 12), [[5, 5], [5, 0.5]], [[5, 5], [9, 7.2]]],
  globe: [ring(5, 5, 4.5, 12), ring(5, 5, 1.8, 6).map(([x, y]): [number, number] => [x, r2(5 + (y - 5) * 2.5)]), [[0.5, 5], [9.5, 5]]],
  cube: [[[5, 0.5], [9, 2.7], [9, 7.3], [5, 9.5], [1, 7.3], [1, 2.7], [5, 0.5]], [[1, 2.7], [5, 5], [9, 2.7]], [[5, 5], [5, 9.5]]],
  layers: [[[5, 1], [9.5, 3.5], [5, 6], [0.5, 3.5], [5, 1]], [[0.5, 6], [5, 8.5], [9.5, 6]]],
  right: [[[0.5, 5], [9, 5]], [[6, 2], [9.5, 5], [6, 8]]],
  up: [[[5, 9.5], [5, 1]], [[2, 4], [5, 0.5], [8, 4]]],
  down: [[[5, 0.5], [5, 9]], [[2, 6], [5, 9.5], [8, 6]]],
  swap: [[[1, 3], [9, 3]], [[6.5, 0.5], [9.5, 3], [6.5, 5.5]], [[9, 7.5], [1, 7.5]], [[3.5, 5], [0.5, 7.5], [3.5, 10]]],
  refresh: [[[8.5, 3], [5, 0.8], [1.5, 3], [0.8, 6.5], [3.5, 9.2], [7, 9.2], [9.2, 6.5]], [[9.5, 0.5], [8.5, 3.2], [6, 2.5]]],
  check: [[[1, 5.5], [4, 8.5], [9.5, 1.5]]],
  cross: [[[1.5, 1.5], [8.5, 8.5]], [[8.5, 1.5], [1.5, 8.5]]],
  plus: [[[5, 1], [5, 9]], [[1, 5], [9, 5]]],
  minus: [[[1, 5], [9, 5]]],
  dot: [ring(5, 5, 2.2, 8)],
  circle: [ring(5, 5, 4.2, 12)],
  square: [rect(1.5, 1.5, 7, 7)],
  triangle: [[[5, 1], [9.5, 9], [0.5, 9], [5, 1]]],
  diamond: [[[5, 0.5], [9.5, 5], [5, 9.5], [0.5, 5], [5, 0.5]]],
  hexagon: [poly(5, 5, 4.5, 6)],
  cloud: [[[2, 8], [0.8, 6.5], [1.8, 4.8], [3.5, 4.5], [4.5, 2.5], [7, 2.5], [8, 4.5], [9.3, 5.5], [9.3, 7.5], [8, 8], [2, 8]]],
  drop: [[[5, 0.5], [8.5, 5.5], [8, 8], [5, 9.5], [2, 8], [1.5, 5.5], [5, 0.5]]],
  flame: [[[5, 0.5], [7.5, 4], [8.5, 7], [6.5, 9.5], [3.5, 9.5], [1.5, 7], [3, 4], [4.5, 6], [5, 0.5]]],
  bell: [[[1.5, 8], [2.5, 7], [2.5, 4], [5, 1.5], [7.5, 4], [7.5, 7], [8.5, 8], [1.5, 8]], [[4, 9], [6, 9]]],
  flag: [[[2, 9.5], [2, 0.5]], [[2, 1], [8.5, 1], [7, 3.5], [8.5, 6], [2, 6]]],
  tag: [[[0.8, 5], [5, 0.8], [9, 0.8], [9, 5], [5, 9.2], [0.8, 5]], ring(7, 3, 0.7, 6)],
  clock: [ring(5, 5, 4.5, 12), [[5, 2], [5, 5], [7.5, 6.5]]],
  calendar: [rect(1, 2, 8, 7.5), [[1, 4.5], [9, 4.5]], [[3, 0.8], [3, 3]], [[7, 0.8], [7, 3]]],
  doc: [[[2, 0.5], [6.5, 0.5], [8.5, 2.5], [8.5, 9.5], [2, 9.5], [2, 0.5]], [[3.8, 4], [7, 4]], [[3.8, 6], [7, 6]]],
  folder: [[[0.8, 2], [4, 2], [5, 3.5], [9.2, 3.5], [9.2, 9], [0.8, 9], [0.8, 2]]],
  link: [rect(0.8, 3.5, 4.5, 3), rect(4.7, 3.5, 4.5, 3), [[3.5, 5], [6.5, 5]]],
  shield: [[[5, 0.5], [9, 2], [9, 5.5], [5, 9.5], [1, 5.5], [1, 2], [5, 0.5]], [[3, 5], [4.5, 6.5], [7, 3.5]]],
  hash: [[[3.5, 1], [2.5, 9]], [[7.5, 1], [6.5, 9]], [[1, 3.5], [9, 3.5]], [[1, 6.5], [9, 6.5]]],
  wave: [[[0.5, 5], [2, 2.5], [3.5, 5], [5, 7.5], [6.5, 5], [8, 2.5], [9.5, 5]]],
  zigzag: [[[0.5, 8], [2.5, 2], [4.5, 8], [6.5, 2], [8.5, 8]]],
  braces: [[[3.5, 0.5], [2, 1.5], [2, 4], [0.5, 5], [2, 6], [2, 8.5], [3.5, 9.5]], [[6.5, 0.5], [8, 1.5], [8, 4], [9.5, 5], [8, 6], [8, 8.5], [6.5, 9.5]]],
  code: [[[3.5, 2], [0.8, 5], [3.5, 8]], [[6.5, 2], [9.2, 5], [6.5, 8]], [[5.7, 1.2], [4.3, 8.8]]],
  stack: [[[1, 2.5], [9, 2.5]], [[1, 5], [9, 5]], [[1, 7.5], [9, 7.5]], [[1, 2.5], [1, 7.5]], [[9, 2.5], [9, 7.5]]],
  user: [ring(5, 3, 2, 8), [[1.5, 9.5], [1.5, 7], [3, 6], [7, 6], [8.5, 7], [8.5, 9.5]]],
  users: [ring(3.5, 3, 1.6, 8), ring(7, 3.5, 1.4, 8), [[0.8, 9], [0.8, 7], [2, 6], [5, 6], [6, 7], [6, 9]], [[6.5, 9], [6.5, 7], [7.3, 6.3], [9.3, 7], [9.3, 9]]],
  mail: [rect(0.8, 2, 8.4, 6.5), [[0.8, 2], [5, 5.8], [9.2, 2]]],
  chat: [[[1, 1], [9, 1], [9, 6.5], [5, 6.5], [2.5, 9], [2.5, 6.5], [1, 6.5], [1, 1]]],
  pin: [[[5, 9.5], [1.8, 4], [2.5, 1.8], [5, 0.5], [7.5, 1.8], [8.2, 4], [5, 9.5]], ring(5, 4, 1.2, 6)],
  wifi: [[[1, 4], [5, 1], [9, 4]], [[2.8, 6], [5, 4.2], [7.2, 6]], ring(5, 8.2, 0.7, 6)],
  plug: [[[3, 0.5], [3, 3.5]], [[7, 0.5], [7, 3.5]], rect(1.5, 3.5, 7, 3), [[5, 6.5], [5, 9.5]]],
  play: [[[2.5, 1], [8.5, 5], [2.5, 9], [2.5, 1]]],
  pause: [rect(2, 1.5, 2, 7), rect(6, 1.5, 2, 7)],
  camera: [rect(0.8, 2.5, 8.4, 6.5), ring(5, 5.8, 2, 8), [[3, 2.5], [3.8, 1], [6.2, 1], [7, 2.5]]],
  mic: [rect(3.5, 0.5, 3, 5.5), [[1.5, 4.5], [1.5, 6], [3, 7.5], [7, 7.5], [8.5, 6], [8.5, 4.5]], [[5, 7.5], [5, 9.5]]],
  speaker: [[[0.8, 3.5], [3, 3.5], [6, 1], [6, 9], [3, 6.5], [0.8, 6.5], [0.8, 3.5]], [[7.5, 3.5], [8.5, 5], [7.5, 6.5]]],
  chip: [rect(2, 2, 6, 6), ...[3.5, 6.5].flatMap((p): Line[] => [[[p, 0.5], [p, 2]], [[p, 8], [p, 9.5]], [[0.5, p], [2, p]], [[8, p], [9.5, p]]])],
  wrench: [[[1, 9], [5.5, 4.5]], ring(7, 3, 2.3, 8)],
  funnel: [[[0.8, 1.5], [9.2, 1.5], [6, 5.5], [6, 9.5], [4, 8], [4, 5.5], [0.8, 1.5]]],
  scissors: [ring(2.5, 7.5, 1.6, 8), ring(7.5, 7.5, 1.6, 8), [[3.5, 6.2], [8, 0.8]], [[6.5, 6.2], [2, 0.8]]],
  nodes: [ring(2, 2, 1.2, 6), ring(8, 2, 1.2, 6), ring(5, 8, 1.2, 6), [[3, 2.6], [4.2, 6.9]], [[7, 2.6], [5.8, 6.9]], [[3.2, 2], [6.8, 2]]],
  tree: [[[5, 0.5], [5, 4]], [[1.5, 4], [8.5, 4]], [[1.5, 4], [1.5, 6]], [[8.5, 4], [8.5, 6]], rect(0, 6, 3, 3), rect(7, 6, 3, 3)],
  grid: [rect(0.8, 0.8, 8.4, 8.4), [[3.6, 0.8], [3.6, 9.2]], [[6.4, 0.8], [6.4, 9.2]], [[0.8, 3.6], [9.2, 3.6]], [[0.8, 6.4], [9.2, 6.4]]],
  battery: [rect(0.8, 2.5, 7.5, 5), [[8.3, 4], [9.5, 4], [9.5, 6], [8.3, 6]]],
  sun: [ring(5, 5, 2.2, 8), ...spokes(5, 5, 3.4, 4.7, 8)],
  moon: [[[6, 0.8], [3, 1.8], [1, 5], [3, 8.2], [6, 9.2], [8.5, 8], [5.5, 6], [4.8, 3.5], [6, 0.8]]],
  snow: [...spokes(5, 5, 0, 4.6, 6)],
  anchor: [ring(5, 2, 1.2, 6), [[5, 3.2], [5, 9.5]], [[2.5, 5.5], [7.5, 5.5]], [[1, 7.5], [3, 9.2], [7, 9.2], [9, 7.5]]],
  target: [ring(5, 5, 4.5, 12), ring(5, 5, 2.2, 8), [[5, 0], [5, 10]], [[0, 5], [10, 5]]],
  puzzle: [[[1, 2], [4, 2], [4, 1], [6, 1], [6, 2], [9, 2], [9, 9], [1, 9], [1, 2]]],
  book: [[[5, 2], [1, 1.5], [1, 8.5], [5, 9], [9, 8.5], [9, 1.5], [5, 2], [5, 9]]],
  box: [rect(1, 3.5, 8, 6), [[1, 3.5], [2.5, 0.8], [7.5, 0.8], [9, 3.5]], [[5, 0.8], [5, 3.5]]],
  truck: [rect(0.5, 2.5, 5.5, 5), [[6, 4], [8.5, 4], [9.5, 6], [9.5, 7.5], [6, 7.5]], ring(2.5, 8, 1, 6), ring(7.5, 8, 1, 6)],
  home: [[[0.8, 5], [5, 1], [9.2, 5]], [[2, 4.2], [2, 9], [8, 9], [8, 4.2]]],
  cart: [[[0.5, 1], [2, 1], [3, 6.5], [8, 6.5], [9, 2.5], [2.3, 2.5]], ring(3.8, 8.5, 0.7, 6), ring(7.2, 8.5, 0.7, 6)],
  coin: [ring(5, 5, 4.5, 12), [[5, 2], [5, 8]], [[3.4, 3.4], [6.6, 3.4], [3.4, 6.6], [6.6, 6.6]]],
  mask: [[[1, 2], [9, 2], [9, 5], [7, 8.5], [3, 8.5], [1, 5], [1, 2]], ring(3.3, 4.2, 0.6, 6), ring(6.7, 4.2, 0.6, 6)],
  radar: [ring(5, 5, 4.5, 12), ring(5, 5, 2, 8), [[5, 5], [8.5, 1.5]]],
  rocket: [[[5, 0.5], [7, 3], [7, 7], [3, 7], [3, 3], [5, 0.5]], [[3, 6], [1, 8.5], [3, 8]], [[7, 6], [9, 8.5], [7, 8]], ring(5, 4, 0.9, 6)],
  brain: [[[5, 1.5], [3, 1], [1.5, 2.8], [1, 5], [2, 7], [3.5, 8.5], [5, 8.5], [6.5, 8.5], [8, 7], [9, 5], [8.5, 2.8], [7, 1], [5, 1.5]], [[5, 1.5], [5, 8.5]]],
};

/** Every mark name, in a fixed order. */
export const MARK_NAMES: readonly string[] = Object.keys(MARKS);

/** Every provider's badge, drawn on a 6 by 6 grid. */
export const BADGES: Readonly<Record<string, Mark>> = {
  aws: [[[0.5, 4], [2, 5.2], [4, 5.2], [5.5, 4]], [[1, 1], [1, 3]], [[3, 1], [3, 3]], [[5, 1], [5, 3]]],
  azure: [[[3, 0.5], [5.5, 5.5], [0.5, 5.5], [3, 0.5]]],
  gcp: [poly(3, 3, 2.6, 6)],
  oracle: [ring(3, 3, 2.6, 10).map(([x, y]): [number, number] => [x, r2(3 + (y - 3) * 0.55)])],
  ibm: [[[0.5, 1], [5.5, 1]], [[0.5, 3], [5.5, 3]], [[0.5, 5], [5.5, 5]]],
  alibaba: [[[2, 0.5], [0.5, 0.5], [0.5, 5.5], [2, 5.5]], [[4, 0.5], [5.5, 0.5], [5.5, 5.5], [4, 5.5]]],
  tencent: [[[0.5, 1], [3, 3], [0.5, 5]], [[3, 1], [5.5, 3], [3, 5]]],
  huawei: [[[3, 5.5], [1, 0.8]], [[3, 5.5], [3, 0.5]], [[3, 5.5], [5, 0.8]]],
  cloudflare: [[[0.5, 5], [0.5, 3.5], [1.8, 2.8], [2.8, 1], [4.3, 1.2], [5, 2.8], [5.5, 3.5], [5.5, 5], [0.5, 5]]],
  digitalocean: [rect(0.5, 0.5, 2, 2), rect(0.5, 3.5, 2, 2), rect(3.5, 3.5, 2, 2)],
  akamai: [[[0.5, 3], [1.5, 1], [3, 3], [4.5, 5], [5.5, 3]]],
  hetzner: [[[1, 0.5], [1, 5.5]], [[5, 0.5], [5, 5.5]], [[1, 3], [5, 3]]],
  ovh: [[[3, 0.5], [5.5, 3], [3, 5.5], [0.5, 3], [3, 0.5]]],
  scaleway: [[[5, 1], [1, 1], [5, 5], [1, 5]]],
  heroku: [rect(0.8, 0.5, 4.4, 5), [[2, 1.8], [2, 4.2]], [[4, 1.8], [4, 4.2]]],
  vultr: [[[0.5, 0.8], [3, 5.2], [5.5, 0.8]]],
  kubernetes: [poly(3, 3, 2.6, 7), ring(3, 3, 0.7, 6)],
  openshift: [ring(3, 3, 2.6, 10), [[0.4, 3], [5.6, 3]]],
  vmware: [rect(0.5, 0.5, 5, 5), rect(2, 2, 2, 2)],
  snowflake: [...spokes(3, 3, 0, 2.6, 6)],
  databricks: [[[0.5, 1], [3, 2.4], [5.5, 1]], [[0.5, 3], [3, 4.4], [5.5, 3]], [[0.5, 5], [3, 6.4], [5.5, 5]]].map((l) => l.map(([x, y]): [number, number] => [x, r2(y - 0.9)])),
};

/** Marks for services whose job is well known, by the name without a provider. The rest get one from their words, then by hashing the name. */
export const BY_NAME: Readonly<Record<string, string>> = {
  lambda: 'bolt', functions: 'bolt', cloudfunctions: 'bolt', functioncompute: 'bolt', scf: 'bolt', functiongraph: 'bolt', workers: 'bolt', edgeworkers: 'bolt', fargate: 'cube', cloudrun: 'play', batch: 'stack',
  ec2: 'chip', compute: 'chip', computeengine: 'chip', vm: 'chip', virtualmachines: 'chip', droplet: 'chip', linode: 'chip', ecs: 'cube', eks: 'hexagon', aks: 'hexagon', gke: 'hexagon', oke: 'hexagon',
  s3: 'box', glacier: 'snow', archive: 'snow', coldarchive: 'snow', ebs: 'square', efs: 'folder', filestore: 'folder', backup: 'refresh', snapshot: 'camera',
  rds: 'stack', aurora: 'sun', dynamodb: 'bolt', cosmosdb: 'globe', spanner: 'globe', bigtable: 'grid', firestore: 'flame', redis: 'bolt', elasticache: 'bolt', memorystore: 'bolt', neptune: 'nodes', timestream: 'clock',
  redshift: 'bars', bigquery: 'magnifier', synapse: 'bars', snowflake: 'snow', athena: 'magnifier', glue: 'link', dataflow: 'right', dataproc: 'gear', emr: 'gear', kinesis: 'wave', firehose: 'drop', eventhubs: 'wave', pubsub: 'swap',
  sqs: 'stack', sns: 'bell', eventbridge: 'zigzag', eventgrid: 'zigzag', servicebus: 'swap', mq: 'swap', kafka: 'wave', msk: 'wave', stepfunctions: 'nodes', logicapps: 'nodes', workflows: 'nodes', composer: 'nodes', airflow: 'nodes',
  apigateway: 'braces', apim: 'braces', apigee: 'braces', appsync: 'braces', cloudfront: 'globe', cdn: 'globe', frontdoor: 'globe', route53: 'globe', dns: 'globe', trafficmanager: 'globe', globalaccelerator: 'rocket',
  vpc: 'cloud', vnet: 'cloud', virtualnetwork: 'cloud', directconnect: 'link', expressroute: 'link', interconnect: 'link', transitgateway: 'swap', privatelink: 'link', vpn: 'lock', loadbalancer: 'swap', elb: 'swap', alb: 'swap', nlb: 'swap',
  waf: 'shield', shield: 'shield', ddos: 'shield', firewall: 'shield', cloudarmor: 'shield', guardduty: 'eye', inspector: 'magnifier', macie: 'eye', securityhub: 'shield', defender: 'shield', sentinel: 'eye', cloudguard: 'shield',
  iam: 'user', cognito: 'users', entra: 'users', activedirectory: 'users', ad: 'users', identity: 'user', kms: 'key', keyvault: 'key', secretsmanager: 'lock', vault: 'lock', cloudhsm: 'chip', acm: 'check', certificates: 'check',
  cloudwatch: 'trend', monitor: 'trend', monitoring: 'trend', applicationinsights: 'trend', xray: 'radar', trace: 'radar', cloudtrail: 'doc', logging: 'doc', loganalytics: 'magnifier', logs: 'doc', config: 'gear', grafana: 'bars',
  sagemaker: 'spark', vertexai: 'spark', machinelearning: 'spark', bedrock: 'brain', openai: 'brain', gemini: 'spark', rekognition: 'eye', vision: 'eye', textract: 'doc', comprehend: 'book', translate: 'globe', translator: 'globe',
  polly: 'speaker', texttospeech: 'speaker', transcribe: 'mic', speech: 'mic', speechtotext: 'mic', lex: 'chat', dialogflow: 'chat', copilot: 'chat', kendra: 'magnifier', personalize: 'users', forecast: 'trend',
  ses: 'mail', sendgrid: 'mail', email: 'mail', pinpoint: 'pin', sms: 'chat', chime: 'camera', connect: 'speaker', workmail: 'mail', workspaces: 'user', appstream: 'play',
  codecommit: 'braces', codebuild: 'wrench', codedeploy: 'rocket', codepipeline: 'right', devops: 'right', cloudbuild: 'wrench', artifactregistry: 'box', ecr: 'box', acr: 'box', containerregistry: 'box',
  cloudformation: 'layers', terraform: 'layers', arm: 'layers', deploymentmanager: 'layers', cdk: 'code', amplify: 'rocket', appservice: 'home', appengine: 'home', beanstalk: 'home', lightsail: 'sun',
  iot: 'wifi', iotcore: 'wifi', iothub: 'wifi', greengrass: 'wifi', sitewise: 'chip', outposts: 'home', snowball: 'truck', datasync: 'swap', transferfamily: 'right', migrationhub: 'truck', dms: 'truck', databasemigration: 'truck',
  quicksight: 'pie', powerbi: 'pie', looker: 'pie', datastudio: 'pie', tableau: 'pie', cognos: 'pie', analytics: 'bars', opensearch: 'magnifier', elasticsearch: 'magnifier', cloudsearch: 'magnifier', search: 'magnifier', cognitivesearch: 'magnifier',
  cloudsql: 'stack', sql: 'stack', postgresql: 'stack', mysql: 'stack', mariadb: 'stack', documentdb: 'doc', mongodb: 'doc', cassandra: 'eye', keyspaces: 'eye', qldb: 'book', ledger: 'book', blockchain: 'link', managedblockchain: 'link',
  gamelift: 'rocket', gameserver: 'rocket', lighthouse: 'sun', robomaker: 'gear', groundstation: 'radar', braket: 'spark', quantum: 'spark', billing: 'coin', costmanagement: 'coin', budgets: 'coin', marketplace: 'cart', support: 'users',
  ingress: 'right', pod: 'cube', deployment: 'layers', statefulset: 'stack', daemonset: 'gear', job: 'play', cronjob: 'clock', configmap: 'doc', secret: 'lock', namespace: 'square', helm: 'anchor', istio: 'nodes', operator: 'gear',
  workflow: 'nodes', scheduler: 'clock', queue: 'stack', notification: 'bell', notifications: 'bell', events: 'zigzag', stream: 'wave', streaming: 'wave', registry: 'box', storage: 'folder', objectstorage: 'folder', blob: 'folder',
};

/** Words in a service's name that say what it does. */
export const WORDS: readonly (readonly [string, string])[] = [
  ['secur', 'shield'], ['guard', 'shield'], ['protect', 'shield'], ['compliance', 'check'], ['audit', 'doc'], ['log', 'doc'], ['monitor', 'trend'], ['metric', 'trend'], ['insight', 'bars'], ['analytic', 'bars'], ['report', 'doc'],
  ['vision', 'eye'], ['image', 'camera'], ['video', 'play'], ['media', 'play'], ['speech', 'mic'], ['voice', 'mic'], ['audio', 'speaker'], ['text', 'doc'], ['document', 'doc'], ['language', 'book'], ['translat', 'globe'],
  ['learn', 'spark'], ['intelligen', 'brain'], ['model', 'spark'], ['train', 'spark'], ['predict', 'trend'], ['search', 'magnifier'], ['query', 'magnifier'], ['index', 'magnifier'], ['key', 'key'], ['secret', 'lock'], ['encrypt', 'lock'],
  ['identity', 'user'], ['user', 'user'], ['access', 'key'], ['auth', 'key'], ['permission', 'key'], ['team', 'users'], ['group', 'users'], ['mail', 'mail'], ['messag', 'chat'], ['chat', 'chat'], ['notif', 'bell'], ['alert', 'bell'],
  ['schedul', 'clock'], ['time', 'clock'], ['cron', 'clock'], ['deploy', 'rocket'], ['release', 'rocket'], ['build', 'wrench'], ['pipeline', 'right'], ['test', 'check'], ['repo', 'braces'], ['code', 'code'], ['source', 'braces'],
  ['migrat', 'truck'], ['transfer', 'swap'], ['sync', 'refresh'], ['replic', 'refresh'], ['backup', 'refresh'], ['recover', 'refresh'], ['snapshot', 'camera'], ['archive', 'snow'], ['cold', 'snow'], ['cost', 'coin'], ['billing', 'coin'],
  ['pay', 'coin'], ['commerce', 'cart'], ['market', 'cart'], ['shop', 'cart'], ['device', 'wifi'], ['iot', 'wifi'], ['edge', 'wifi'], ['sensor', 'radar'], ['map', 'pin'], ['location', 'pin'], ['geo', 'globe'], ['global', 'globe'],
  ['region', 'globe'], ['network', 'link'], ['connect', 'link'], ['peer', 'link'], ['gateway', 'braces'], ['proxy', 'swap'], ['balanc', 'swap'], ['route', 'right'], ['traffic', 'right'], ['stream', 'wave'], ['event', 'zigzag'],
  ['queue', 'stack'], ['topic', 'bell'], ['cache', 'bolt'], ['fast', 'bolt'], ['server', 'chip'], ['compute', 'chip'], ['machine', 'chip'], ['instance', 'chip'], ['cluster', 'hexagon'], ['kube', 'hexagon'], ['container', 'cube'],
  ['image', 'box'], ['registry', 'box'], ['package', 'box'], ['artifact', 'box'], ['store', 'folder'], ['file', 'folder'], ['volume', 'square'], ['disk', 'square'], ['database', 'stack'], ['table', 'grid'], ['graph', 'nodes'],
  ['workflow', 'nodes'], ['orchestrat', 'nodes'], ['automat', 'gear'], ['manage', 'gear'], ['config', 'gear'], ['policy', 'check'], ['govern', 'check'], ['catalog', 'book'], ['wiki', 'book'], ['learn', 'book'], ['game', 'rocket'],
  ['mobile', 'cube'], ['app', 'home'], ['web', 'globe'], ['site', 'home'], ['host', 'home'], ['dashboard', 'pie'], ['visual', 'pie'], ['bi', 'pie'], ['quantum', 'spark'], ['robot', 'gear'], ['satellite', 'radar'],
];

const hash = (text: string) => [...text].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7);

/** The mark that suits a service name, before any clash with a service of the same kind is settled. */
export function wantedMark(name: string): string {
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const said = BY_NAME[key];
  if (said !== undefined) return said;
  return WORDS.find(([word]) => key.includes(word))?.[1] ?? MARK_NAMES[hash(key) % MARK_NAMES.length]!;
}

/** Each listed service's mark. Two different services of one provider and kind never share a mark unless one name contains the other. */
export const SERVICE_MARKS: Readonly<Record<string, string>> = (() => {
  const out: Record<string, string> = {};
  const taken = new Map<string, [string, string][]>();
  for (const key of Object.keys(SERVICE_SHAPES).sort(byCodeUnit)) {
    const [provider, name] = key.split(':') as [string, string];
    const slot = `${provider}|${SERVICE_SHAPES[key]}`;
    const used = taken.get(slot) ?? taken.set(slot, []).get(slot)!;
    const same = used.find(([other]) => other.includes(name) || name.includes(other));
    let at = MARK_NAMES.indexOf(wantedMark(name));
    while (same === undefined && used.some(([, mark]) => mark === MARK_NAMES[at])) at = (at + 1) % MARK_NAMES.length;
    out[key] = same?.[1] ?? MARK_NAMES[at]!;
    if (same === undefined) used.push([name, out[key]]);
  }
  return Object.freeze(out);
})();

/** The mark and badge for `provider:name`, or nothing for an icon that is not from a known provider. */
export function markFor(icon: string | undefined): { mark: string; badge: string } | undefined {
  if (icon === undefined) return undefined;
  const key = icon.toLowerCase().replace(/[^a-z0-9:]/g, '');
  const [provider, name] = key.split(':');
  if (name === undefined || !Object.hasOwn(BADGES, provider!)) return undefined;
  return { mark: SERVICE_MARKS[key] ?? wantedMark(name), badge: provider! };
}

/** The lines of a mark or badge, moved to `(x, y)` and scaled so its grid is `size` wide. */
export function placeMark(set: Readonly<Record<string, Mark>>, name: string, grid: number, x: number, y: number, size: number): [number, number][][] {
  const k = size / grid;
  return set[name]!.map((line) => line.map(([px, py]): [number, number] => [r2(x + px * k), r2(y + py * k)]));
}
