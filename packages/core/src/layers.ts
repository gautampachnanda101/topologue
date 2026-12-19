/** Architecture layers: `layer presentation` on an element puts it, and everything inside it, in that layer. */
import type { Model } from './model.js';

const own = (model: Model, path: string): string | undefined => {
  const value = model.elements.get(path)?.properties.layer?.[0];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

/** The layers, top to bottom: in the order each is first named in the files. */
export function layerNames(model: Model): string[] {
  const names: string[] = [];
  for (const e of model.elements.values()) {
    const layer = own(model, e.path);
    if (layer !== undefined && !names.includes(layer)) names.push(layer);
  }
  return names;
}

/** The element that puts `path` in a layer: itself, or the nearest element around it that says `layer`. */
export function layerOwner(model: Model, path: string): string | undefined {
  for (let p: string | undefined = path; p !== undefined; p = model.elements.get(p)?.parent) if (own(model, p) !== undefined) return p;
  return undefined;
}

/** The layer an element is in, if it or an element around it names one. */
export function layerOf(model: Model, path: string): string | undefined {
  const owner = layerOwner(model, path);
  return owner === undefined ? undefined : own(model, owner);
}

/** A layer's name as a title: `data-access` becomes `Data access`. */
export const layerTitle = (name: string): string => name.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
