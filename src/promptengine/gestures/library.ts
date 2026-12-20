import type { GestureLibraryFile, GestureTemplate } from '../contracts.ts';
import { GESTURE_DEFAULTS, type GestureConfig } from './defaults.ts';
import { VECTOR_LENGTH } from './knn.ts';
import { GESTURE_ID } from './teach.ts';

export type ParseResult = { ok: true; library: GestureLibraryFile } | { ok: false; error: string };

// The only entry point for an imported (untrusted) library file. Copies known fields into fresh objects.
export function parseGestureLibrary(text: string, cfg: GestureConfig = GESTURE_DEFAULTS): ParseResult {
  const L = cfg.library;
  if (typeof text !== 'string' || text.length > L.maxBytes) return { ok: false, error: 'file too large' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not JSON' };
  }
  const file = raw as { version?: unknown; templates?: unknown };
  if (!file || typeof file !== 'object' || file.version !== 1) return { ok: false, error: 'unsupported version' };
  if (!Array.isArray(file.templates) || file.templates.length > L.maxTemplates) return { ok: false, error: 'bad template list' };

  const templates: GestureTemplate[] = [];
  let total = 0;
  for (const [i, t] of (file.templates as Record<string, unknown>[]).entries()) {
    const bad = (why: string): ParseResult => ({ ok: false, error: `template ${i}: ${why}` });
    if (!t || typeof t !== 'object') return bad('not an object');
    const { id, label, vectors, target } = t;
    if (typeof id !== 'string' || !GESTURE_ID.test(id)) return bad('bad id');
    if (typeof label !== 'string' || label.length === 0 || label.length > L.maxLabel) return bad('bad label');
    if (target !== undefined && (typeof target !== 'string' || target.length === 0 || target.length > L.maxTarget)) return bad('bad target');
    if (!Array.isArray(vectors) || vectors.length < 1 || vectors.length > L.maxVectors) return bad('bad vector count');
    for (const v of vectors) {
      if (!Array.isArray(v) || v.length !== VECTOR_LENGTH) return bad('each vector must be 42 numbers');
      if (!v.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= -1 && x <= 1)) return bad('vector values must be numbers in [-1, 1]');
    }
    total += vectors.length;
    if (total > L.maxTotalVectors) return { ok: false, error: 'too many vectors in total' };
    templates.push({
      id: id as `gesture:${string}`, label, vectors: vectors.map((v: number[]) => [...v]), ...(target !== undefined ? { target: target as string } : {}),
    });
  }
  return { ok: true, library: { version: 1, templates } };
}
