// Runtime cache for imported `.cube` LUT tables.
//
// The parsed table is far too large to sit in the project JSON (a 33³ LUT is
// 107 811 floats), so — exactly like imported audio PCM — the table lives here
// and the project only carries the id, name and strength. The registry is
// module-level so the preview loop and the exporter resolve the same object.

import type { Lut3D } from './lut';

const REGISTRY = new Map<string, Lut3D>();

/** Store a LUT and return the id used to reference it from a clip. */
export function registerLut(lut: Lut3D): string {
  const id = `lut-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  REGISTRY.set(id, lut);
  return id;
}

export function getLut(id: string | null | undefined): Lut3D | null {
  if (!id) return null;
  return REGISTRY.get(id) ?? null;
}

/** All LUTs loaded this session, newest last (for the picker). */
export function listLuts(): { id: string; name: string; title?: string }[] {
  return [...REGISTRY.entries()].map(([id, lut]) => ({ id, name: lut.name, title: lut.title }));
}

/** Test seam / unload. */
export function clearLuts(): void {
  REGISTRY.clear();
}
