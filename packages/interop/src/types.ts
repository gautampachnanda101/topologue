/** A note about how something mapped (or didn't) to/from another format. */
export interface MappingNote {
  level: 'dropped' | 'approximated' | 'info';
  item: string;
  message: string;
}

export interface ExportResult {
  /** Output files: relative path → contents. */
  files: Record<string, string>;
  /** Output files that aren't text, such as images and Word documents. */
  binary?: Record<string, Uint8Array>;
  notes: MappingNote[];
}

export type ExportFormat = 'json' | 'jsonschema' | 'backstage' | 'structurizr' | 'likec4' | 'mermaid' | import('./bomwrite.js').BomFormat | import('./diagrams.js').DiagramFormat;
