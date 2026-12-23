/**
 * Topologue's own icons: simple outline pictures of common building blocks, drawn on a 24 by 24 grid.
 * They are original artwork released with Topologue, so they are bundled and work offline.
 * Each icon is a list of lines; a line is a list of [x, y] points. SVG, PNG and PDF all draw the same lines.
 */
import { BADGES, MARKS, markFor, placeMark } from './marks.js';
import { serviceShape } from './services.js';

export type Glyph = [number, number][][];

const round = (n: number) => Math.round(n * 100) / 100;

/** A closed ellipse as a line of points. */
const ellipse = (cx: number, cy: number, rx: number, ry = rx, steps = 20): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => [round(cx + rx * Math.cos((i / steps) * 2 * Math.PI)), round(cy + ry * Math.sin((i / steps) * 2 * Math.PI))]);

/** Part of an ellipse, from one angle to another (in turns, 0 is to the right, 0.25 is down). */
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 10): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const a = (from + ((to - from) * i) / steps) * 2 * Math.PI;
    return [round(cx + rx * Math.cos(a)), round(cy + ry * Math.sin(a))];
  });

const box = (x: number, y: number, w: number, h: number): [number, number][] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const polygon = (cx: number, cy: number, r: number, sides: number): [number, number][] =>
  Array.from({ length: sides + 1 }, (_, i): [number, number] => [round(cx + r * Math.sin((i / sides) * 2 * Math.PI)), round(cy - r * Math.cos((i / sides) * 2 * Math.PI))]);

/** A wavy line across the icon at height `y`. */
const wave = (y: number): [number, number][] => [[3, y], [6, y - 2], [9, y], [12, y - 2], [15, y], [18, y - 2], [21, y]];

export const SHAPE_GLYPHS: Record<string, Glyph> = {
  person: [ellipse(12, 8, 3.5), [[5, 21], [5, 18], [8, 14.5], [16, 14.5], [19, 18], [19, 21]]],
  system: [box(4, 4, 16, 16), box(8, 8, 8, 8)],
  service: [polygon(12, 12, 9, 6), ellipse(12, 12, 3)],
  component: [box(3, 8, 12, 12), box(9, 4, 12, 12)],
  browser: [box(3, 5, 18, 14), [[3, 9], [21, 9]], ellipse(6, 7, 0.6, 0.6, 6), ellipse(8.5, 7, 0.6, 0.6, 6)],
  mobile: [box(7, 3, 10, 18), [[10, 18], [14, 18]]],
  api: [[[9, 6], [3, 12], [9, 18]], [[15, 6], [21, 12], [15, 18]], [[13.5, 5], [10.5, 19]]],
  database: [ellipse(12, 6, 7, 3), [[5, 6], [5, 18]], [[19, 6], [19, 18]], arc(12, 18, 7, 3, 0, 0.5), arc(12, 12, 7, 3, 0, 0.5)],
  cache: [[[13, 3], [6, 13], [11, 13], [10, 21], [18, 10], [13, 10], [13, 3]]],
  queue: [box(3, 7, 18, 10), [[9, 7], [9, 17]], [[15, 7], [15, 17]]],
  topic: [[[3, 12], [11, 12]], [[11, 12], [20, 5]], [[11, 12], [20, 12]], [[11, 12], [20, 19]], ellipse(21, 5, 1, 1, 8), ellipse(21, 12, 1, 1, 8), ellipse(21, 19, 1, 1, 8)],
  'event-bus': [[[3, 12], [21, 12]], [[6, 12], [6, 5]], [[12, 12], [12, 5]], [[18, 12], [18, 5]], [[9, 12], [9, 19]], [[15, 12], [15, 19]]],
  bucket: [ellipse(12, 7, 7, 2.5), [[5, 7], [7, 20], [17, 20], [19, 7]]],
  function: [[[6, 4], [17, 20]], [[11, 12], [5, 20]]],
  'load-balancer': [ellipse(12, 5.5, 2.5), ellipse(5, 19, 2.5), ellipse(12, 19, 2.5), ellipse(19, 19, 2.5), [[12, 8], [12, 16.5]], [[11, 8], [5.5, 16.5]], [[13, 8], [18.5, 16.5]]],
  'api-gateway': [box(7, 4, 10, 16), [[2, 12], [7, 12]], [[17, 12], [22, 12]], [[4.5, 9.5], [7, 12], [4.5, 14.5]], [[19.5, 9.5], [22, 12], [19.5, 14.5]]],
  cdn: [ellipse(12, 12, 9), ellipse(12, 12, 4, 9), [[3, 12], [21, 12]]],
  firewall: [box(3, 5, 18, 14), [[3, 9.7], [21, 9.7]], [[3, 14.3], [21, 14.3]], [[12, 5], [12, 9.7]], [[8, 9.7], [8, 14.3]], [[16, 9.7], [16, 14.3]], [[12, 14.3], [12, 19]]],
  identity: [box(4, 4, 16, 16), ellipse(12, 10, 2.5), [[7.5, 17], [8, 14.5], [16, 14.5], [16.5, 17]]],
  vault: [box(4, 4, 16, 16), ellipse(12, 12, 4), [[12, 12], [14.5, 9.5]], [[8, 20], [8, 21.5]], [[16, 20], [16, 21.5]]],
  'ml-model': [ellipse(5, 6, 1.6, 1.6, 8), ellipse(5, 12, 1.6, 1.6, 8), ellipse(5, 18, 1.6, 1.6, 8), ellipse(12, 9, 1.6, 1.6, 8), ellipse(12, 15, 1.6, 1.6, 8), ellipse(19, 12, 1.6, 1.6, 8),
    [[6.5, 6.5], [10.5, 8.5]], [[6.5, 12], [10.5, 9.5]], [[6.5, 12.5], [10.5, 14.5]], [[6.5, 17.5], [10.5, 15.5]], [[13.5, 9.5], [17.5, 11.5]], [[13.5, 14.5], [17.5, 12.5]]],
  'ai-agent': [box(5, 7, 14, 12), [[12, 7], [12, 3]], ellipse(12, 2.6, 0.8, 0.8, 6), ellipse(9, 12, 1, 1, 8), ellipse(15, 12, 1, 1, 8), [[9, 16], [15, 16]]],
  region: [[[12, 21], [6, 12.5], [6, 9], [9, 5], [15, 5], [18, 9], [18, 12.5], [12, 21]], ellipse(12, 10, 2.5)],
  az: [box(4, 4, 12, 12), box(8, 8, 12, 12)],
  'k8s-cluster': [polygon(12, 12, 9, 7), ellipse(12, 12, 3)],
  vm: [box(3, 5, 18, 11), [[12, 16], [12, 20]], [[8, 20], [16, 20]]],
  cloud: [[[6, 19], [4, 17], [4, 13], [6, 11], [8, 10.5], [10, 7], [14, 6], [17, 8], [18, 11], [20, 11.5], [22, 14], [21, 18], [19, 19], [6, 19]]],
  'search-index': [ellipse(10, 10, 6), [[14.5, 14.5], [20, 20]]],
  // Compute and network
  server: [box(4, 3, 16, 5), box(4, 9.5, 16, 5), box(4, 16, 16, 5), ellipse(7.5, 5.5, 0.7, 0.7, 6), ellipse(7.5, 12, 0.7, 0.7, 6), ellipse(7.5, 18.5, 0.7, 0.7, 6), [[11, 5.5], [17, 5.5]], [[11, 12], [17, 12]], [[11, 18.5], [17, 18.5]]],
  container: [[[12, 3], [20, 7.5], [20, 16.5], [12, 21], [4, 16.5], [4, 7.5], [12, 3]], [[4, 7.5], [12, 12], [20, 7.5]], [[12, 12], [12, 21]]],
  network: [ellipse(12, 5, 2.4), ellipse(5, 18, 2.4), ellipse(19, 18, 2.4), [[10.8, 7.1], [6.2, 15.9]], [[13.2, 7.1], [17.8, 15.9]], [[7.4, 18], [16.6, 18]]],
  router: [box(3, 13, 18, 6), [[7, 13], [7, 6]], [[17, 13], [17, 6]], ellipse(7, 16, 0.6, 0.6, 6), ellipse(10.5, 16, 0.6, 0.6, 6), ellipse(14, 16, 0.6, 0.6, 6), arc(12, 11, 6, 5, 0.6, 0.9, 6)],
  switch: [box(3, 8, 18, 8), [[6, 12], [18, 12]], [[8.5, 9.5], [6, 12], [8.5, 14.5]], [[15.5, 9.5], [18, 12], [15.5, 14.5]]],
  vpn: [[[12, 3], [20, 6], [20, 12], [12, 21], [4, 12], [4, 6], [12, 3]], ellipse(12, 10, 2.2), [[12, 12.2], [12, 15.5]]],
  proxy: [box(8, 8, 8, 8), [[2, 12], [8, 12]], [[16, 12], [22, 12]], [[5.5, 9.5], [8, 12], [5.5, 14.5]], [[19.5, 9.5], [22, 12], [19.5, 14.5]]],
  iot: [box(7, 7, 10, 10), [[10, 7], [10, 4]], [[14, 7], [14, 4]], [[10, 17], [10, 20]], [[14, 17], [14, 20]], [[7, 10], [4, 10]], [[7, 14], [4, 14]], [[17, 10], [20, 10]], [[17, 14], [20, 14]]],
  mainframe: [box(5, 3, 14, 18), [[5, 9], [19, 9]], [[5, 15], [19, 15]], ellipse(8, 6, 0.7, 0.7, 6), ellipse(8, 12, 0.7, 0.7, 6), ellipse(8, 18, 0.7, 0.7, 6)],
  cli: [box(3, 5, 18, 14), [[7, 10], [10, 12], [7, 14]], [[12, 15], [16, 15]]],
  // Data and storage
  disk: [box(3, 6, 18, 12), ellipse(8, 12, 2.6), [[14, 10], [19, 10]], [[14, 14], [19, 14]]],
  'file-system': [[[3, 6], [10, 6], [12, 8], [21, 8], [21, 19], [3, 19], [3, 6]]],
  'data-lake': [wave(8), wave(12), wave(16), [[3, 8], [3, 18]], [[21, 8], [21, 18]], wave(20)],
  'data-warehouse': [[[2, 10], [12, 4], [22, 10], [2, 10]], box(4, 10, 16, 10), [[8, 12], [8, 18]], [[12, 12], [12, 18]], [[16, 12], [16, 18]]],
  'document-db': [[[6, 3], [14, 3], [18, 7], [18, 21], [6, 21], [6, 3]], [[14, 3], [14, 7], [18, 7]], [[9, 12], [15, 12]], [[9, 15], [15, 15]], [[9, 18], [13, 18]]],
  'graph-db': [ellipse(5, 6, 2.2), ellipse(19, 6, 2.2), ellipse(12, 19, 2.2), ellipse(12, 11, 1.6, 1.6, 8), [[6.8, 7.3], [10.8, 10]], [[17.2, 7.3], [13.2, 10]], [[12, 12.6], [12, 16.8]]],
  'time-series': [[[4, 4], [4, 20], [21, 20]], [[6, 16], [10, 11], [13, 14], [19, 6]]],
  backup: [arc(12, 12, 8, 8, 0.05, 0.8, 14), [[17, 4.5], [20, 8.5], [15, 9.5]], ellipse(12, 12, 2.2)],
  notebook: [box(6, 3, 14, 18), ellipse(6, 7, 1, 1, 6), ellipse(6, 12, 1, 1, 6), ellipse(6, 17, 1, 1, 6), [[10, 8], [17, 8]], [[10, 12], [17, 12]]],
  registry: [box(4, 6, 16, 13), [[4, 10], [20, 10]], [[9, 14.5], [15, 14.5]], [[8, 3], [16, 3]]],
  // Data movement and delivery
  stream: [[[3, 7], [19, 7]], [[16.5, 4.5], [19, 7], [16.5, 9.5]], [[3, 12], [19, 12]], [[16.5, 9.5], [19, 12], [16.5, 14.5]], [[3, 17], [19, 17]], [[16.5, 14.5], [19, 17], [16.5, 19.5]]],
  etl: [[[3, 5], [21, 5], [14, 13], [14, 20], [10, 18], [10, 13], [3, 5]]],
  scheduler: [ellipse(12, 12, 9), [[12, 6.5], [12, 12], [16, 14.5]]],
  workflow: [box(3, 4, 7, 5), box(14, 4, 7, 5), box(8.5, 15, 7, 5), [[6.5, 9], [6.5, 12], [12, 12], [12, 15]], [[17.5, 9], [17.5, 12], [12, 12]]],
  pipeline: [[[4, 6], [10, 12], [4, 18]], [[11, 6], [17, 12], [11, 18]], [[20, 6], [20, 18]]],
  'git-repo': [ellipse(7, 5, 2, 2, 8), ellipse(7, 19, 2, 2, 8), ellipse(17, 9, 2, 2, 8), [[7, 7], [7, 17]], [[17, 11], [17, 13], [7, 15]]],
  // Operations
  monitoring: [box(3, 4, 18, 12), [[6, 12], [9, 8], [12, 11], [18, 6]], [[12, 16], [12, 20]], [[8, 20], [16, 20]]],
  logging: [[[6, 3], [18, 3], [18, 21], [6, 21], [6, 3]], [[9, 8], [15, 8]], [[9, 12], [15, 12]], [[9, 16], [13, 16]]],
  alert: [[[6, 17], [7, 10], [9, 6.5], [12, 5.5], [15, 6.5], [17, 10], [18, 17], [6, 17]], [[12, 3], [12, 5.5]], [[10, 19.5], [14, 19.5]]],
  // Red, amber and green status (RAG), for the Compliance picture: a cross, a warning triangle, a tick and a dash, each in a ring or a triangle.
  'rag-red': [[[8,3],[16,3],[21,8],[21,16],[16,21],[8,21],[3,16],[3,8],[8,3]], [[8.5, 8.5], [15.5, 15.5]], [[15.5, 8.5], [8.5, 15.5]], [[8.5, 9.5], [14.5, 15.5]], [[14.5, 9.5], [8.5, 15.5]]],
  'rag-amber': [[[12, 2.5], [22, 20.5], [2, 20.5], [12, 2.5]], [[12, 9], [12, 15]], [[11.4, 9], [11.4, 15]], [[12.6, 9], [12.6, 15]], ellipse(12, 17.8, 0.7, 0.7, 6)],
  'rag-green': [ellipse(12, 12, 9.5), ellipse(12, 12, 8), [[7.5, 12.5], [10.5, 15.5], [16.5, 8.5]], [[7.5, 13.1], [10.5, 16.1], [16.5, 9.1]]],
  'rag-grey': [ellipse(12, 12, 9.5), ellipse(12, 12, 8), [[8, 12], [16, 12]], [[8, 12.7], [16, 12.7]]],
  dashboard: [box(3, 4, 18, 16), [[3, 9], [21, 9]], [[7, 17], [7, 13]], [[12, 17], [12, 11.5]], [[17, 17], [17, 14]]],
  report: [[[6, 3], [14, 3], [18, 7], [18, 21], [6, 21], [6, 3]], [[14, 3], [14, 7], [18, 7]], [[9, 18], [9, 14]], [[12, 18], [12, 11]], [[15, 18], [15, 13]]],
  // Security and messaging
  certificate: [ellipse(12, 9, 5.5), ellipse(12, 9, 2.2, 2.2, 8), [[8.5, 14], [7, 21], [12, 18.5], [17, 21], [15.5, 14]]],
  email: [box(3, 6, 18, 13), [[3, 6], [12, 13], [21, 6]]],
  chat: [[[4, 5], [20, 5], [20, 16], [10, 16], [6, 20], [6, 16], [4, 16], [4, 5]]],
  // People and business
  'user-group': [ellipse(8, 8, 3), ellipse(17, 9, 2.5), [[3, 20], [3, 17], [5, 14.5], [11, 14.5], [13, 17], [13, 20]], [[15, 20], [15, 17.5], [17, 15.5], [19, 15.5], [21, 17.5], [21, 20]]],
  payment: [box(2, 6, 20, 13), [[2, 10], [22, 10]], [[5, 15], [10, 15]]],
  ledger: [box(5, 3, 14, 18), [[9, 3], [9, 21]], [[12, 8], [16, 8]], [[12, 12], [16, 12]]],
};

Object.assign(SHAPE_GLYPHS, {
  microservice: [polygon(12, 12, 9, 6), box(9, 9, 6, 6)],
  monolith: [box(4, 3, 16, 18), [[4, 9], [20, 9]], [[4, 15], [20, 15]]],
  worker: [polygon(12, 12, 8, 8), ellipse(12, 12, 3)],
  'batch-job': [box(4, 4, 16, 16), [[8, 9], [16, 9]], [[8, 12], [16, 12]], [[8, 15], [13, 15]]],
  webhook: [ellipse(8, 16, 3), ellipse(16, 16, 3), ellipse(12, 7, 3), [[12, 10], [9, 14]], [[12, 10], [15, 14]], [[11, 16], [13, 16]]],
  sdk: [[[8, 6], [3, 12], [8, 18]], [[16, 6], [21, 12], [16, 18]], [[10, 19], [14, 5]]],
  'edge-function': [[[8, 5], [12, 12], [8, 19]], [[12, 12], [17, 5]], [[14, 15], [21, 15]], [[19, 13], [21, 15], [19, 17]]],
  bff: [box(3, 8, 8, 10), box(13, 4, 8, 16), [[11, 13], [13, 13]]],
  sidecar: [box(3, 5, 12, 14), box(15, 10, 6, 6)],
  'service-mesh': [ellipse(6, 6, 2.5), ellipse(18, 6, 2.5), ellipse(12, 18, 2.5), [[8.5, 6], [15.5, 6]], [[7, 8], [11, 16]], [[17, 8], [13, 16]]],
  dns: [ellipse(11, 11, 7), [[4, 11], [18, 11]], arc(11, 11, 3, 7, -0.25, 0.25), arc(11, 11, 3, 7, 0.25, 0.75), [[16.5, 16.5], [21, 21]]],
  'nat-gateway': [box(9, 6, 6, 12), [[3, 12], [9, 12]], [[15, 12], [21, 12]], [[6, 9], [9, 12], [6, 15]], [[18, 9], [21, 12], [18, 15]]],
  subnet: [box(3, 3, 18, 18), box(7, 7, 4, 4), box(13, 7, 4, 4), box(7, 13, 4, 4), box(13, 13, 4, 4)],
  peering: [ellipse(8, 12, 5), ellipse(16, 12, 5)],
  'circuit-breaker': [[[3, 12], [9, 12]], [[9, 12], [14, 7]], [[15, 12], [21, 12]], ellipse(9, 12, 0.8, 0.8, 6), ellipse(15, 12, 0.8, 0.8, 6)],
  'rate-limiter': [arc(12, 16, 9, 9, 0.5, 1, 12), [[12, 16], [17, 9]], [[3, 16], [21, 16]]],
  lock: [box(5, 11, 14, 9), arc(12, 11, 4, 5, 0.5, 1), [[12, 14], [12, 17]]],
  key: [ellipse(7, 12, 3.5), [[10.5, 12], [21, 12]], [[17, 12], [17, 16]], [[20, 12], [20, 15]]],
  mfa: [box(6, 3, 12, 18), ellipse(12, 18, 1, 1, 8), [[9, 8], [11, 10], [15, 6]]],
  siem: [ellipse(10, 10, 6), [[14.5, 14.5], [20, 20]], [[7, 10], [9, 12], [13, 8]]],
  ddos: [[[12, 3], [20, 6], [20, 13], [12, 21], [4, 13], [4, 6], [12, 3]], [[9, 9], [15, 15]], [[15, 9], [9, 15]]],
  'vector-db': [ellipse(12, 6, 7, 3), [[5, 6], [5, 18]], [[19, 6], [19, 18]], arc(12, 18, 7, 3, 0, 0.5), [[9, 11], [12, 14], [15, 11]]],
  lakehouse: [[[3, 10], [12, 4], [21, 10]], box(5, 10, 14, 10), [[5, 15], [19, 15]]],
  'data-catalog': [box(4, 3, 14, 18), [[8, 8], [14, 8]], [[8, 12], [14, 12]], ellipse(17, 17, 3), [[19, 19], [21.5, 21.5]]],
  'feature-store': [ellipse(12, 6, 7, 3), [[5, 6], [5, 12]], [[19, 6], [19, 12]], arc(12, 12, 7, 3, 0, 0.5), box(8, 15, 8, 5)],
  llm: [[[12, 3], [14, 10], [21, 12], [14, 14], [12, 21], [10, 14], [3, 12], [10, 10], [12, 3]]],
  embedding: [ellipse(6, 6, 2, 2, 8), ellipse(18, 8, 2, 2, 8), ellipse(10, 17, 2, 2, 8), ellipse(19, 18, 2, 2, 8), [[8, 6.5], [16, 8]], [[7, 8], [9.5, 15]], [[12, 17], [17, 18]]],
  training: [[[3, 20], [3, 4]], [[3, 20], [21, 20]], [[5, 16], [9, 12], [13, 14], [20, 6]]],
  admin: [ellipse(12, 8, 3.5), [[5, 21], [5, 18], [8, 14.5], [16, 14.5], [19, 18], [19, 21]], [[9, 18], [15, 18]]],
  bot: [box(5, 8, 14, 10), [[12, 8], [12, 4]], ellipse(12, 3.5, 1, 1, 8), ellipse(9, 13, 1.2, 1.2, 8), ellipse(15, 13, 1.2, 1.2, 8), [[9, 16], [15, 16]]],
  sensor: [ellipse(8, 16, 2, 2, 8), arc(8, 16, 6, 6, -0.25, 0), arc(8, 16, 11, 11, -0.25, 0)],
  satellite: [box(2, 9, 6, 6), box(16, 9, 6, 6), box(10, 10, 4, 4), [[8, 12], [10, 12]], [[14, 12], [16, 12]]],
  datacenter: [box(5, 3, 14, 5), box(5, 9.5, 14, 5), box(5, 16, 14, 5), [[8, 5.5], [8.1, 5.5]], [[8, 12], [8.1, 12]], [[8, 18.5], [8.1, 18.5]]],
  bank: [[[3, 9], [12, 3], [21, 9], [3, 9]], [[5, 11], [5, 18]], [[10, 11], [10, 18]], [[14, 11], [14, 18]], [[19, 11], [19, 18]], [[3, 20], [21, 20]]],
  wallet: [box(3, 6, 18, 14), [[3, 10], [21, 10]], ellipse(17, 14.5, 1.2, 1.2, 8)],
  blockchain: [box(2, 9, 6, 6), box(9, 9, 6, 6), box(16, 9, 6, 6)],
  sms: [[[3, 5], [21, 5], [21, 16], [11, 16], [7, 20], [7, 16], [3, 16], [3, 5]], [[8, 10.5], [8.1, 10.5]], [[12, 10.5], [12.1, 10.5]], [[16, 10.5], [16.1, 10.5]]],
  notification: [[[6, 17], [6, 11], [12, 5], [18, 11], [18, 17], [6, 17]], [[10, 20], [14, 20]]],
  dlq: [box(3, 7, 18, 10), [[9, 7], [9, 17]], [[11.5, 10], [16.5, 14]], [[16.5, 10], [11.5, 14]]],
  archive: [box(3, 4, 18, 5), box(5, 9, 14, 11), [[10, 13], [14, 13]]],
  'static-site': [box(3, 4, 18, 16), [[3, 8], [21, 8]], [[7, 12], [17, 12]], [[7, 15], [14, 15]]],
});

/** The colour of the tile behind an icon. Shapes in the same family share one, so a diagram reads at a glance. */
const FAMILIES: Record<string, readonly string[]> = {
  '#c4590f': ['container', 'vm', 'function', 'server', 'k8s-cluster', 'mainframe', 'microservice', 'monolith', 'worker', 'batch-job', 'edge-function', 'bff', 'sidecar', 'service-mesh'],
  '#3949ab': ['database', 'document-db', 'graph-db', 'time-series', 'data-warehouse', 'data-lake', 'lakehouse', 'vector-db', 'feature-store', 'data-catalog', 'search-index', 'cache', 'ledger'],
  '#d97706': ['rag-amber'],
  '#15803d': ['rag-green'],
  '#5f6b76': ['rag-grey'],
  '#2e7d32': ['bucket', 'disk', 'file-system', 'backup', 'archive', 'registry'],
  '#7b4fd1': ['cdn', 'load-balancer', 'api-gateway', 'network', 'router', 'switch', 'vpn', 'proxy', 'region', 'az', 'cloud', 'dns', 'nat-gateway', 'subnet', 'peering', 'circuit-breaker', 'rate-limiter', 'satellite', 'datacenter'],
  '#c62828': ['rag-red'],
  '#b3261e': ['firewall', 'identity', 'vault', 'certificate', 'lock', 'key', 'mfa', 'siem', 'ddos'],
  '#c2185b': ['queue', 'topic', 'event-bus', 'stream', 'webhook', 'email', 'chat', 'sms', 'notification', 'dlq'],
  '#00796b': ['monitoring', 'logging', 'alert', 'dashboard', 'report', 'training'],
  '#0b6fa4': ['ml-model', 'ai-agent', 'llm', 'embedding', 'bot', 'notebook'],
  '#546e7a': ['pipeline', 'workflow', 'scheduler', 'etl', 'git-repo', 'cli', 'sdk'],
  '#1769aa': ['browser', 'mobile', 'api', 'static-site', 'payment', 'bank', 'wallet', 'blockchain', 'iot', 'sensor', 'user-group', 'admin'],
};
const TILE_COLOURS: ReadonlyMap<string, string> = new Map(Object.entries(FAMILIES).flatMap(([colour, shapes]) => shapes.map((shape): [string, string] => [shape, colour])));

/** The tile colour for a shape. */
export const tileColour = (shape: string): string => TILE_COLOURS.get(shape) ?? '#52606b';


/** Every shape name a workspace may use. */
export const SHAPES: readonly string[] = Object.keys(SHAPE_GLYPHS);

/** Plain shapes that every box already says through its kind, so no icon is drawn for them. */
export const QUIET_SHAPES: ReadonlySet<string> = new Set(['person', 'system', 'service', 'component']);

/** The lines of a shape, moved to `(x, y)` and scaled to `size`. Nothing for an unknown shape. */
export function placeGlyph(shape: string | undefined, x: number, y: number, size: number): [number, number][][] | undefined {
  if (shape === undefined || !Object.hasOwn(SHAPE_GLYPHS, shape)) return undefined;
  const k = size / 24;
  return SHAPE_GLYPHS[shape]!.map((line) => line.map(([px, py]): [number, number] => [round(x + px * k), round(y + py * k)]));
}

/**
 * Like `placeGlyph`, but nothing for the quiet shapes, which a box does not need an icon for. For a service of a
 * known provider (`icon aws:lambda`) the shape is drawn smaller, with the service's own mark in the lower right
 * and the provider's badge in the upper right, so that two services of one kind do not look the same.
 */
export function glyphLines(shape: string | undefined, x: number, y: number, size: number, icon?: string): [number, number][][] | undefined {
  if (shape !== undefined && QUIET_SHAPES.has(shape)) return undefined;
  const said = markFor(icon);
  if (said === undefined) return placeGlyph(shape, x, y, size);
  const base = placeGlyph(shape, x, y + size * 0.02, size * 0.66);
  if (base === undefined) return undefined;
  return [...base, ...placeMark(MARKS, said.mark, 10, x + size * 0.46, y + size * 0.46, size * 0.54), ...placeMark(BADGES, said.badge, 6, x + size * 0.74, y - size * 0.02, size * 0.26)];
}

/**
 * Which shape a `pack:name` icon stands for. The names are the ones the big icon sets use. Only the
 * name is borrowed, the drawing is Topologue's own.
 */
export const ICON_SHAPES: Readonly<Record<string, string>> = Object.freeze({
  'aws:ec2': 'vm', 'aws:ecs': 'container', 'aws:fargate': 'container', 'aws:eks': 'k8s-cluster', 'aws:lambda': 'function', 'aws:batch': 'pipeline',
  'aws:rds': 'database', 'aws:aurora': 'database', 'aws:dynamodb': 'document-db', 'aws:documentdb': 'document-db', 'aws:neptune': 'graph-db', 'aws:timestream': 'time-series',
  'aws:elasticache': 'cache', 'aws:memorydb': 'cache', 'aws:redshift': 'data-warehouse', 'aws:athena': 'search-index', 'aws:glue': 'etl', 'aws:lakeformation': 'data-lake',
  'aws:s3': 'bucket', 'aws:ebs': 'disk', 'aws:efs': 'file-system', 'aws:backup': 'backup', 'aws:sqs': 'queue', 'aws:sns': 'topic', 'aws:eventbridge': 'event-bus',
  'aws:kinesis': 'stream', 'aws:msk': 'event-bus', 'aws:mq': 'queue', 'aws:stepfunctions': 'workflow', 'aws:apigateway': 'api-gateway', 'aws:appsync': 'api-gateway',
  'aws:alb': 'load-balancer', 'aws:elb': 'load-balancer', 'aws:nlb': 'load-balancer', 'aws:cloudfront': 'cdn', 'aws:route53': 'cdn', 'aws:vpc': 'network', 'aws:vpn': 'vpn',
  'aws:directconnect': 'network', 'aws:transitgateway': 'router', 'aws:waf': 'firewall', 'aws:shield': 'firewall', 'aws:cognito': 'identity', 'aws:iam': 'identity',
  'aws:secretsmanager': 'vault', 'aws:kms': 'vault', 'aws:acm': 'certificate', 'aws:cloudwatch': 'monitoring', 'aws:xray': 'monitoring', 'aws:cloudtrail': 'logging',
  'aws:opensearch': 'search-index', 'aws:sagemaker': 'ml-model', 'aws:bedrock': 'ai-agent', 'aws:ses': 'email', 'aws:pinpoint': 'chat', 'aws:iot': 'iot',
  'aws:codepipeline': 'pipeline', 'aws:codecommit': 'git-repo', 'aws:ecr': 'registry', 'aws:quicksight': 'dashboard', 'aws:eventscheduler': 'scheduler',
  'azure:vm': 'vm', 'azure:aks': 'k8s-cluster', 'azure:containerapps': 'container', 'azure:functions': 'function', 'azure:sql': 'database', 'azure:postgresql': 'database',
  'azure:cosmosdb': 'document-db', 'azure:redis': 'cache', 'azure:synapse': 'data-warehouse', 'azure:datalake': 'data-lake', 'azure:datafactory': 'etl', 'azure:blob': 'bucket',
  'azure:storage': 'bucket', 'azure:disk': 'disk', 'azure:files': 'file-system', 'azure:servicebus': 'queue', 'azure:eventhub': 'stream', 'azure:eventgrid': 'event-bus',
  'azure:logicapps': 'workflow', 'azure:apim': 'api-gateway', 'azure:loadbalancer': 'load-balancer', 'azure:appgateway': 'load-balancer', 'azure:frontdoor': 'cdn', 'azure:cdn': 'cdn',
  'azure:dns': 'cdn', 'azure:vnet': 'network', 'azure:vpngateway': 'vpn', 'azure:firewall': 'firewall', 'azure:waf': 'firewall', 'azure:entra': 'identity', 'azure:ad': 'identity',
  'azure:keyvault': 'vault', 'azure:monitor': 'monitoring', 'azure:loganalytics': 'logging', 'azure:search': 'search-index', 'azure:openai': 'ai-agent', 'azure:ml': 'ml-model',
  'azure:iothub': 'iot', 'azure:devops': 'pipeline', 'azure:repos': 'git-repo', 'azure:acr': 'registry', 'azure:powerbi': 'dashboard',
  'gcp:computeengine': 'vm', 'gcp:gke': 'k8s-cluster', 'gcp:cloudrun': 'container', 'gcp:functions': 'function', 'gcp:cloudsql': 'database', 'gcp:spanner': 'database',
  'gcp:firestore': 'document-db', 'gcp:bigtable': 'document-db', 'gcp:memorystore': 'cache', 'gcp:bigquery': 'data-warehouse', 'gcp:dataflow': 'stream', 'gcp:dataproc': 'etl',
  'gcp:storage': 'bucket', 'gcp:persistentdisk': 'disk', 'gcp:filestore': 'file-system', 'gcp:pubsub': 'topic', 'gcp:tasks': 'queue', 'gcp:workflows': 'workflow',
  'gcp:apigee': 'api-gateway', 'gcp:apigateway': 'api-gateway', 'gcp:loadbalancing': 'load-balancer', 'gcp:cdn': 'cdn', 'gcp:dns': 'cdn', 'gcp:vpc': 'network', 'gcp:vpn': 'vpn',
  'gcp:armor': 'firewall', 'gcp:iam': 'identity', 'gcp:secretmanager': 'vault', 'gcp:kms': 'vault', 'gcp:monitoring': 'monitoring', 'gcp:logging': 'logging',
  'gcp:vertexai': 'ml-model', 'gcp:gemini': 'ai-agent', 'gcp:scheduler': 'scheduler', 'gcp:build': 'pipeline', 'gcp:artifactregistry': 'registry', 'gcp:looker': 'dashboard',
  'k8s:cluster': 'k8s-cluster', 'k8s:pod': 'container', 'k8s:deployment': 'container', 'k8s:statefulset': 'container', 'k8s:node': 'vm', 'k8s:service': 'load-balancer',
  'k8s:ingress': 'api-gateway', 'k8s:cronjob': 'scheduler', 'k8s:job': 'pipeline', 'k8s:pv': 'disk', 'k8s:pvc': 'disk', 'k8s:secret': 'vault', 'k8s:configmap': 'file-system',
  'k8s:networkpolicy': 'firewall', 'k8s:namespace': 'az',
  'tech:postgresql': 'database', 'tech:postgres': 'database', 'tech:mysql': 'database', 'tech:mariadb': 'database', 'tech:oracle': 'database', 'tech:sqlserver': 'database',
  'tech:mongodb': 'document-db', 'tech:couchbase': 'document-db', 'tech:cassandra': 'database', 'tech:cockroachdb': 'database', 'tech:neo4j': 'graph-db', 'tech:influxdb': 'time-series',
  'tech:redis': 'cache', 'tech:memcached': 'cache', 'tech:kafka': 'event-bus', 'tech:rabbitmq': 'queue', 'tech:nats': 'event-bus', 'tech:pulsar': 'event-bus',
  'tech:elasticsearch': 'search-index', 'tech:opensearch': 'search-index', 'tech:solr': 'search-index', 'tech:minio': 'bucket', 'tech:snowflake': 'data-warehouse',
  'tech:clickhouse': 'data-warehouse', 'tech:spark': 'etl', 'tech:flink': 'stream', 'tech:airflow': 'workflow', 'tech:dbt': 'etl', 'tech:nginx': 'load-balancer',
  'tech:haproxy': 'load-balancer', 'tech:envoy': 'proxy', 'tech:istio': 'proxy', 'tech:kong': 'api-gateway', 'tech:docker': 'container', 'tech:kubernetes': 'k8s-cluster',
  'tech:terraform': 'pipeline', 'tech:jenkins': 'pipeline', 'tech:git': 'git-repo', 'tech:github': 'git-repo', 'tech:gitlab': 'git-repo', 'tech:vault': 'vault',
  'tech:keycloak': 'identity', 'tech:okta': 'identity', 'tech:auth0': 'identity', 'tech:prometheus': 'monitoring', 'tech:grafana': 'dashboard', 'tech:datadog': 'monitoring',
  'tech:opentelemetry': 'monitoring', 'tech:splunk': 'logging', 'tech:react': 'browser', 'tech:nextjs': 'browser', 'tech:vue': 'browser', 'tech:angular': 'browser',
  'tech:svelte': 'browser', 'tech:ios': 'mobile', 'tech:android': 'mobile', 'tech:flutter': 'mobile', 'tech:reactnative': 'mobile', 'tech:tensorflow': 'ml-model',
  'tech:pytorch': 'ml-model', 'tech:jupyter': 'notebook', 'tech:lambda': 'function',
});

/** Words in a `technology` that say what kind of building block it is, most specific first. */
const TECHNOLOGY_SHAPES: readonly (readonly [string, string])[] = [
  ['postgres', 'database'], ['mysql', 'database'], ['mariadb', 'database'], ['oracle', 'database'], ['sql server', 'database'], ['cockroach', 'database'], ['cassandra', 'database'],
  ['mongo', 'document-db'], ['dynamodb', 'document-db'], ['couch', 'document-db'], ['neo4j', 'graph-db'], ['influx', 'time-series'], ['kdb', 'time-series'], ['timescale', 'time-series'],
  ['redis', 'cache'], ['memcache', 'cache'], ['kafka', 'event-bus'], ['rabbitmq', 'queue'], ['sqs', 'queue'], ['sns', 'topic'], ['pulsar', 'event-bus'], ['nats', 'event-bus'],
  ['kinesis', 'stream'], ['flink', 'stream'], ['spark', 'etl'], ['dbt', 'etl'], ['airflow', 'workflow'], ['snowflake', 'data-warehouse'], ['bigquery', 'data-warehouse'],
  ['redshift', 'data-warehouse'], ['clickhouse', 'data-warehouse'], ['trino', 'data-warehouse'], ['elasticsearch', 'search-index'], ['opensearch', 'search-index'], ['solr', 'search-index'],
  ['object storage', 'bucket'], ['s3', 'bucket'], ['minio', 'bucket'], ['blob', 'bucket'], ['nginx', 'load-balancer'], ['haproxy', 'load-balancer'], ['envoy', 'proxy'], ['istio', 'proxy'],
  ['kong', 'api-gateway'], ['apigee', 'api-gateway'], ['kubernetes', 'k8s-cluster'], ['docker', 'container'], ['lambda', 'function'], ['keycloak', 'identity'], ['okta', 'identity'],
  ['auth0', 'identity'], ['ldap', 'identity'], ['vault', 'vault'], ['hsm', 'vault'], ['prometheus', 'monitoring'], ['datadog', 'monitoring'], ['opentelemetry', 'monitoring'],
  ['grafana', 'dashboard'], ['superset', 'dashboard'], ['tableau', 'dashboard'], ['splunk', 'logging'], ['edge cache', 'cdn'], ['cdn', 'cdn'], ['cloudfront', 'cdn'],
  ['next.js', 'browser'], ['react', 'browser'], ['vue', 'browser'], ['angular', 'browser'], ['svelte', 'browser'], ['ios', 'mobile'], ['android', 'mobile'], ['flutter', 'mobile'],
  ['multiplatform', 'mobile'], ['tensorflow', 'ml-model'], ['pytorch', 'ml-model'], ['jupyter', 'notebook'],
];

/**
 * The shape an element should get when its author did not choose one: from `icon pack:name`, or else from
 * words in `technology`. Nothing if neither says anything.
 */
export function inferShape(icon: string | undefined, technology: string | undefined): string | undefined {
  const named = icon === undefined ? undefined : ICON_SHAPES[icon.toLowerCase().replace(/[^a-z0-9:]/g, '')] ?? serviceShape(icon);
  if (named !== undefined) return named;
  const text = (technology ?? '').toLowerCase();
  // Short words such as `ios` or `s3` must stand alone, or `scenarios` would be a phone.
  const has = (word: string) => (word.length <= 4 ? new RegExp(`(^|[^a-z0-9])${word.replace(/\W/g, '\\$&')}($|[^a-z0-9])`).test(text) : text.includes(word));
  return TECHNOLOGY_SHAPES.find(([word]) => has(word))?.[1];
}
