import type { Ref, SourceFile } from './ast.js';
import type { Diagnostic, Span } from './diagnostics.js';
import type { ElementGroup, Visibility } from './vocabulary.js';

export interface Location {
  file: string;
  span: Span;
}

/** JSON-friendly property value. References are kept as their source text. */
export type PropValue = string | number | boolean | PropValue[];

export interface ContractInfo {
  format: 'openapi' | 'asyncapi' | 'jsonschema';
  /** Path as written in the .topo file. */
  path: string;
  /** Absolute (or FS-relative) resolved path. */
  resolvedPath: string;
  loaded: boolean;
  /** Operations ("POST /orders"), operationIds, channels, messages, schema names. */
  members: string[];
  /** Schemas with their fields: OpenAPI and AsyncAPI `components.schemas`, JSON Schema `$defs`. */
  schemas: ContractSchema[];
  /** AsyncAPI events: one per message on a channel, with the payload fields and which way it flows. */
  events: ContractEvent[];
  /** OpenAPI operations, in file order. */
  operations: ContractOperation[];
  title?: string;
  version?: string;
}

export interface ContractField {
  name: string;
  /** The format if there is one (`uuid`, `date-time`), otherwise the type. */
  type: string;
  array: boolean;
  required: boolean;
  /** Name of another schema in the same contract that this field refers to. */
  ref?: string;
}

export interface ContractSchema {
  name: string;
  fields: ContractField[];
}

export interface ContractOperation {
  method: string;
  path: string;
  operationId?: string;
  summary?: string;
  description?: string;
  tags: string[];
  deprecated: boolean;
  parameters: { name: string; in: string; type: string; required: boolean; description?: string }[];
  /** The content type of the request body. */
  requestType?: string;
  /** The schema the request body uses, if it names one. */
  request?: string;
  /** Each response code, with the schema it returns if one is named. */
  responses: { status: string; description?: string; schema?: string; type?: string }[];
}

export interface ContractEvent {
  channel: string;
  message: string;
  /** `send`: the element publishes it. `receive`: the element consumes it. */
  action: 'send' | 'receive';
  payload: ContractField[];
}

export interface FieldInfo {
  name: string;
  type: string;
  array: boolean;
  modifiers: string[];
  named: Record<string, PropValue>;
}

export interface RuleInfo {
  mode: 'deny' | 'require';
  subject: 'relationship' | 'element';
  when?: string;
  where: string;
  severity: 'error' | 'warning' | 'info';
}

export interface ViewInfo {
  type: string;
  scope?: string;
  preset?: string;
  /** Neighbourhood views: which way to follow connections, how many steps, and which types. */
  direction?: string;
  hops?: number | 'all';
  follow?: string[];
  include: string[];
  exclude: string[];
}

export interface DecisionInfo {
  path: string;
  resolvedPath: string;
  found: boolean;
  title?: string;
  status?: string;
  date?: string;
  /** The first paragraph under `## Decision`. */
  summary?: string;
  deciders: string[];
  affects: string[];
}

export interface Element {
  /** Fully qualified path, e.g. `shop.orders.orders-api` or `acme.retail.commerce.checkout`. */
  path: string;
  id: string;
  kind: string;
  group?: ElementGroup;
  title?: string;
  description?: string;
  parent?: string;
  children: string[];
  /** '' for the root workspace, otherwise the import alias path (e.g. `payments`). */
  workspace: string;
  /** Elements from imported workspaces cannot be edited from the importer. */
  readOnly: boolean;
  /** Declared with `provides`. */
  provided: boolean;
  properties: Record<string, PropValue[]>;
  location: Location;

  // Derived (filled in by the resolver)
  owner?: string;
  ownerExplicit: boolean;
  pod?: string;
  domain?: string;
  org?: string;
  enterprise?: string;
  system?: string;
  visibility: Visibility;
  tags: string[];
  technology?: string;
  lifecycle?: string;
  /** Built-in shape (explicit or defaulted from the kind). */
  shape?: string;
  /** Icon reference `pack:name`, if set. */
  icon?: string;

  contract?: ContractInfo;
  fields?: FieldInfo[];
  rule?: RuleInfo;
  view?: ViewInfo;
  decision?: DecisionInfo;
}

export interface Relationship {
  id: string;
  source: string;
  target: string;
  /** Contract member, e.g. `POST /orders`. */
  member?: string;
  arrow: '->' | '~>';
  async: boolean;
  label?: string;
  properties: Record<string, PropValue>;
  /** Set when the relationship is a step of a flow. */
  flow?: string;
  step?: number;
  workspace: string;
  location: Location;
}

export interface Placement {
  /** Deployment node path (region/cluster/database/…). */
  node: string;
  element: string;
  replicas?: number;
  /** How it scales, as written: `2-10 on cpu`. */
  scaling?: string;
  /** The size of what it runs on, as written: `m5.large`. */
  size?: string;
  location: Location;
}

/** Every reference in the sources, with what it resolved to. Used by rename and go-to-definition. */
export interface RefUse {
  file: string;
  ref: Ref;
  scope: string;
  role: 'owner' | 'source' | 'target' | 'run' | 'affects' | 'scope' | 'type';
  resolved?: string;
  member?: string;
}

export interface WorkspaceInfo {
  id?: string;
  title?: string;
  version?: string;
  /** The workspace's permanent identity, from `uuid "…"` in the workspace block, in lower case. It never changes, so a tool can find the workspace again after its files are renamed or moved. */
  uuid?: string;
  /** Folder of the author's own icon files, from `icons "./icons"` in the workspace block. */
  icons?: string;
  root: string;
  imports: { alias: string; location: string; resolved?: string; supported: boolean }[];
}

export interface Model {
  workspace: WorkspaceInfo;
  elements: Map<string, Element>;
  relationships: Relationship[];
  placements: Placement[];
  refs: RefUse[];
  files: LoadedFile[];
  diagnostics: Diagnostic[];
  /** The author's own icons, as images that can be drawn: `aws:lambda` to a data URI. Only when the workspace names an icon folder. */
  iconPack?: Record<string, string>;
  /** Where the author dropped boxes, from topo.layout.json. Absent when the file is. */
  positions?: Record<string, Record<string, { x: number; y: number }>>;
  /** How the author bent connectors and where they put their text, from topo.layout.json. */
  routes?: Record<string, Record<string, { via?: [number, number][]; label?: [number, number] }>>;
  /** How big the author made boxes, from topo.layout.json: a width, a height or both, for each diagram and box. */
  sizes?: Record<string, Record<string, { w?: number; h?: number }>>;
}

export interface LoadedFile {
  file: SourceFile;
  /** Workspace alias prefix ('' for root). */
  prefix: string;
  /** Directory of the file (for resolving relative paths). */
  dir: string;
  readOnly: boolean;
}

export const SOFTWARE_KINDS = new Set(['system', 'container', 'component', 'datastore', 'queue', 'website', 'library']);
export const CONTRACT_KINDS = new Set(['api', 'events', 'schema']);
export const ORG_KINDS = new Set(['enterprise', 'org', 'domain', 'pod', 'team', 'role']);
export const ACTOR_KINDS = new Set(['person', 'external']);

export const joinPath = (...parts: (string | undefined)[]): string => parts.filter((p) => p).join('.');
export const parentPath = (path: string): string => {
  const i = lastDot(path);
  return i === -1 ? '' : path.slice(0, i);
};
/** Last '.' outside quotes. */
function lastDot(path: string): number {
  let q = false;
  for (let i = path.length - 1; i >= 0; i--) {
    if (path[i] === '"') q = !q;
    if (!q && path[i] === '.') return i;
  }
  return -1;
}

/** Plain JSON form of the model (the canonical interchange format). */
export function toJSON(model: Model): object {
  return {
    $schema: 'https://topologue.dev/schema/model-0.1.json',
    format: 'topo-model/0.1',
    workspace: { id: model.workspace.id, title: model.workspace.title, version: model.workspace.version, imports: model.workspace.imports },
    elements: [...model.elements.values()].map((e) => ({
      path: e.path, id: e.id, kind: e.kind, title: e.title, description: e.description, parent: e.parent,
      workspace: e.workspace || undefined, readOnly: e.readOnly || undefined, provided: e.provided || undefined,
      owner: e.owner, pod: e.pod, domain: e.domain, org: e.org, enterprise: e.enterprise, system: e.system,
      visibility: e.visibility, tags: e.tags.length ? e.tags : undefined, technology: e.technology, lifecycle: e.lifecycle, shape: e.shape, icon: e.icon,
      properties: Object.keys(e.properties).length ? e.properties : undefined,
      contract: e.contract, fields: e.fields, rule: e.rule, view: e.view, decision: e.decision,
      source: { file: e.location.file, start: e.location.span.start, end: e.location.span.end },
    })),
    relationships: model.relationships.map((r) => ({
      id: r.id, source: r.source, target: r.target, member: r.member, kind: r.async ? 'async' : 'sync', label: r.label,
      properties: Object.keys(r.properties).length ? r.properties : undefined, flow: r.flow, step: r.step,
      source_location: { file: r.location.file, start: r.location.span.start, end: r.location.span.end },
    })),
    placements: model.placements.map((p) => ({ node: p.node, element: p.element, replicas: p.replicas, scaling: p.scaling, size: p.size })),
  };
}
