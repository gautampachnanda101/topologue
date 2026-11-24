import type { Model } from '@topologue/core';
import { toBackstage } from './backstage.js';
import { toJson, toJsonSchema, toLikeC4, toMermaid, toStructurizr } from './c4text.js';
import type { ExportFormat, ExportResult } from './types.js';

export * from './types.js';
export { backstageName, fromBackstage, toBackstage } from './backstage.js';
export { mermaidForView, toJson, toJsonSchema, toLikeC4, toMermaid, toStructurizr } from './c4text.js';

export const EXPORT_FORMATS: ExportFormat[] = ['json', 'jsonschema', 'backstage', 'structurizr', 'likec4', 'mermaid'];

export function exportModel(model: Model, format: ExportFormat, options: { view?: string; includeImported?: boolean } = {}): ExportResult {
  switch (format) {
    case 'json': return toJson(model);
    case 'jsonschema': return toJsonSchema(model);
    case 'backstage': return toBackstage(model, { includeImported: options.includeImported });
    case 'structurizr': return toStructurizr(model);
    case 'likec4': return toLikeC4(model);
    case 'mermaid': return toMermaid(model, options.view);
  }
}
