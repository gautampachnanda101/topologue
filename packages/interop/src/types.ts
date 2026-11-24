/** A note about how something mapped (or didn't) to/from another format. */
export interface MappingNote {
  level: 'dropped' | 'approximated' | 'info';
  item: string;
  message: string;
}

export interface ExportResult {
  /** Output files: relative path → contents. */
  files: Record<string, string>;
  notes: MappingNote[];
}

export type ExportFormat = 'json' | 'jsonschema' | 'backstage' | 'structurizr' | 'likec4' | 'mermaid';
