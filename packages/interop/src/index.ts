import type { Model } from '@topologue/core';
import { toBackstage } from './backstage.js';
import { toJson, toJsonSchema, toLikeC4, toMermaid, toStructurizr } from './c4text.js';
import { BOM_FORMATS, toBom, type BomFormat } from './bomwrite.js';
import { DIAGRAM_FORMATS, mermaidExtras, toDiagram } from './diagrams.js';
import type { ExportFormat, ExportResult } from './types.js';

export * from './types.js';
export { DIAGRAM_FORMATS, aroundDrawing, mermaidExtras, previewConnectors, toDiagram, type DiagramFormat } from './diagrams.js';
export { BOM_FORMATS, toBom, type BomFormat } from './bomwrite.js';
export { STATUS_TINTS, STATUS_WORDS, compliance, compliancePicture, type Finding, type Standing, type Status } from './compliance.js';
export { importBom, slug, type BomImport, type BomOptions } from './bom.js';
export { bent, type Tweak } from './scene.js';
export { backstageName, fromBackstage, toBackstage } from './backstage.js';
export { mermaidForView, toJson, toJsonSchema, toLikeC4, toMermaid, toStructurizr } from './c4text.js';

export const EXPORT_FORMATS: ExportFormat[] = ['json', 'jsonschema', 'backstage', 'structurizr', 'likec4', 'mermaid', ...BOM_FORMATS, ...DIAGRAM_FORMATS];

export function exportModel(model: Model, format: ExportFormat, options: { view?: string; includeImported?: boolean } = {}): ExportResult {
  switch (format) {
    case 'json': return toJson(model);
    case 'jsonschema': return toJsonSchema(model);
    case 'backstage': return toBackstage(model, { includeImported: options.includeImported });
    case 'structurizr': return toStructurizr(model);
    case 'likec4': return toLikeC4(model);
    case 'mermaid': {
      const c4 = toMermaid(model, options.view);
      const extras = mermaidExtras(model, options.view);
      return { files: { ...c4.files, ...extras.files }, notes: [...c4.notes, ...extras.notes] };
    }
    case 'cyclonedx': case 'spdx': case 'cyclonedx-xml': return toBom(model, format);
    default: return toDiagram(model, format, options.view);
  }
}
