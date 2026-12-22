/**
 * The Topo vocabulary: which words are element kinds, and what we know about them.
 * The grammar is generic; adding a kind here (or via a workspace `vocabulary` block)
 * needs no parser change.
 */

export type ElementGroup =
  | 'workspace'
  | 'organisation'
  | 'actor'
  | 'software'
  | 'contract'
  | 'deployment'
  | 'behaviour'
  | 'governance';

export interface ElementKindInfo {
  kind: string;
  group: ElementGroup;
  /** Kinds that may own software (resolve as `pod`/`team` owners). */
  owningUnit?: boolean;
  /** Backstage export target, e.g. `Component:service`, `Resource:database`. */
  backstage?: string;
}

const BASE: ElementKindInfo[] = [
  { kind: 'workspace', group: 'workspace' },
  { kind: 'vocabulary', group: 'workspace' },
  { kind: 'enterprise', group: 'organisation', backstage: 'Group:enterprise' },
  { kind: 'org', group: 'organisation', backstage: 'Group:organization' },
  { kind: 'domain', group: 'organisation', backstage: 'Domain' },
  { kind: 'pod', group: 'organisation', owningUnit: true, backstage: 'Group:team' },
  { kind: 'team', group: 'organisation', owningUnit: true, backstage: 'Group:team' },
  { kind: 'role', group: 'organisation' },
  { kind: 'person', group: 'actor' },
  { kind: 'external', group: 'actor', backstage: 'System:external' },
  { kind: 'system', group: 'software', backstage: 'System' },
  { kind: 'container', group: 'software', backstage: 'Component:service' },
  { kind: 'component', group: 'software', backstage: 'Component:service' },
  { kind: 'website', group: 'software', backstage: 'Component:website' },
  { kind: 'library', group: 'software', backstage: 'Component:library' },
  { kind: 'datastore', group: 'software', backstage: 'Resource:database' },
  { kind: 'queue', group: 'software', backstage: 'Resource:queue' },
  { kind: 'api', group: 'contract', backstage: 'API:openapi' },
  { kind: 'events', group: 'contract', backstage: 'API:asyncapi' },
  { kind: 'schema', group: 'contract' },
  { kind: 'deployment', group: 'deployment' },
  { kind: 'region', group: 'deployment' },
  { kind: 'zone', group: 'deployment' },
  { kind: 'cluster', group: 'deployment' },
  { kind: 'node', group: 'deployment' },
  { kind: 'database', group: 'deployment' },
  { kind: 'function', group: 'deployment' },
  { kind: 'flow', group: 'behaviour' },
  { kind: 'state', group: 'behaviour' },
  { kind: 'decision', group: 'governance' },
  { kind: 'rule', group: 'governance' },
  { kind: 'view', group: 'governance' },
];

/** Property keys that are known (anything else warns, except `x-*`). */
export const KNOWN_PROPERTIES = new Set([
  'owner', 'technology', 'lifecycle', 'tags', 'visibility', 'url', 'docs', 'since', 'sunset',
  'lead', 'members', 'channel', 'version', 'openapi', 'asyncapi', 'jsonschema', 'run', 'affects',
  'protocol', 'criticality', 'agreement', 'data', 'async', 'pattern', 'severity', 'deny', 'require',
  'type', 'scope', 'preset', 'include', 'exclude', 'element', 'description', 'replicas', 'status',
  'capability', 'layer', 'icon', 'shape', 'icons', 'provider', 'direction', 'hops', 'follow',
]);

/** Properties whose value is a raw expression (kept as source text, parsed by the rules engine). */
export const RAW_PROPERTIES = new Set(['deny', 'require', 'include', 'exclude']);

export const LIFECYCLES = ['experimental', 'production', 'deprecated', 'retired'] as const;
export const VISIBILITIES = ['public', 'partner', 'internal', 'private'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** Every element kind the language knows without a workspace `vocabulary` block. */
export const ELEMENT_KINDS: readonly string[] = BASE.map((k) => k.kind);

export class Vocabulary {
  private readonly kinds = new Map<string, ElementKindInfo>();
  constructor(extra: ElementKindInfo[] = []) {
    for (const k of BASE) this.kinds.set(k.kind, k);
    for (const k of extra) this.kinds.set(k.kind, k);
  }
  isElementKind(word: string): boolean {
    return this.kinds.has(word);
  }
  info(kind: string): ElementKindInfo | undefined {
    return this.kinds.get(kind);
  }
  add(info: ElementKindInfo): void {
    this.kinds.set(info.kind, info);
  }
  all(): ElementKindInfo[] {
    return [...this.kinds.values()];
  }
  extend(extra: ElementKindInfo[]): Vocabulary {
    return new Vocabulary([...this.all().filter((k) => !BASE.includes(k)), ...extra]);
  }
}

export const defaultVocabulary = (): Vocabulary => new Vocabulary();
