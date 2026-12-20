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
    const { id, name, target, createdAt, samples, landmarks } = t;
    if (typeof id !== 'string' || !GESTURE_ID.test(id)) return bad('bad id');
    if (typeof name !== 'string' || name.length === 0 || name.length > L.maxName) return bad('bad name');
    if (typeof target !== 'string' || target.length > L.maxTarget) return bad('bad target');
    if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return bad('bad createdAt');
    if (!Number.isInteger(samples) || (samples as number) < 1 || (samples as number) > L.maxSamples) return bad('bad samples');
    if (!Array.isArray(landmarks) || landmarks.length !== (samples as number) * VECTOR_LENGTH) return bad('bad landmarks length');
    if (!landmarks.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= -1 && v <= 1)) return bad('landmarks must be numbers in [-1, 1]');
    total += samples as number;
    if (total > L.maxTotalVectors) return { ok: false, error: 'too many samples in total' };
    templates.push({ id, name, target, createdAt, samples: samples as number, landmarks: [...landmarks] });
  }
  return { ok: true, library: { version: 1, templates } };
}
