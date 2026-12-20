import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseGestureLibrary } from '../../../src/promptengine/gestures/index.ts';

const tpl = (over: Record<string, unknown> = {}) => ({
  id: 'gesture:three', label: 'three', target: 'plan_first', vectors: [Array(42).fill(0.5)], ...over,
});
const parse = (o: unknown) => parseGestureLibrary(JSON.stringify(o));
const error = (o: unknown) => {
  const r = parse(o);
  return r.ok ? null : r.error;
};
const one = (over: Record<string, unknown>) => error({ version: 1, templates: [tpl(over)] });

describe('GEST-05: imported gesture library validation', () => {
  it('accepts a valid file and copies only known fields', () => {
    const r = parse({ version: 1, templates: [tpl({ extra: 'x', image: 'data:image/png;base64,AAAA' })] });
    assert.ok(r.ok);
    assert.deepEqual(r.ok && Object.keys(r.library.templates[0]).sort(), ['id', 'label', 'target', 'vectors']);
  });

  it('target is optional', () => {
    const r = parse({ version: 1, templates: [{ id: 'gesture:_none', label: 'rest', vectors: [Array(42).fill(0)] }] });
    assert.ok(r.ok);
    assert.equal(r.ok && 'target' in r.library.templates[0], false);
  });

  it('round-trips losslessly', () => {
    const vectors = [0, 1].map((k) => Array.from({ length: 42 }, (_, i) => Math.round(Math.sin(i + k) * 1e4) / 1e4));
    const file = { version: 1, templates: [tpl({ vectors })] };
    const r = parse(file);
    assert.ok(r.ok);
    assert.deepEqual(r.ok && JSON.parse(JSON.stringify(r.library)), file);
  });

  it('rejects bad input', () => {
    assert.deepEqual(parseGestureLibrary('{nope'), { ok: false, error: 'not JSON' });
    assert.equal(error({ version: 2, templates: [] }), 'unsupported version');
    assert.equal(error(null), 'unsupported version');
    assert.equal(error({ version: 1, templates: Array(51).fill(tpl()) }), 'bad template list');
    assert.equal(one({ id: 'Victory' }), 'template 0: bad id');
    assert.equal(one({ id: 'gesture:' + 'a'.repeat(33) }), 'template 0: bad id');
    assert.equal(one({ label: 'x'.repeat(41) }), 'template 0: bad label');
    assert.equal(one({ target: 7 }), 'template 0: bad target');
    assert.equal(one({ vectors: [] }), 'template 0: bad vector count');
    assert.equal(one({ vectors: Array(201).fill(Array(42).fill(0)) }), 'template 0: bad vector count');
    assert.equal(one({ vectors: [Array(41).fill(0)] }), 'template 0: each vector must be 42 numbers');
    assert.equal(one({ vectors: [[...Array(41).fill(0), 1.5]] }), 'template 0: vector values must be numbers in [-1, 1]');
    assert.equal(one({ vectors: [[...Array(41).fill(0), '0']] }), 'template 0: vector values must be numbers in [-1, 1]');
    const big = tpl({ vectors: Array(200).fill(Array(42).fill(0)) });
    assert.equal(error({ version: 1, templates: Array(11).fill(big) }), 'too many vectors in total');
    assert.deepEqual(parseGestureLibrary('x'.repeat(1_000_001)), { ok: false, error: 'file too large' });
  });

  it('a __proto__ key does not pollute', () => {
    const r = parseGestureLibrary('{"version":1,"templates":[],"__proto__":{"polluted":true}}');
    assert.ok(r.ok);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });
});
