import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseGestureLibrary } from '../../../src/promptengine/gestures/index.ts';

const tpl = (over: Record<string, unknown> = {}) => ({
  id: 'gesture:three', name: 'three', target: 'plan_first', createdAt: 1, samples: 1, landmarks: Array(42).fill(0.5), ...over,
});
const parse = (o: unknown) => parseGestureLibrary(JSON.stringify(o));
const error = (o: unknown) => {
  const r = parse(o);
  return r.ok ? null : r.error;
};

describe('GEST-05: imported gesture library validation', () => {
  it('accepts a valid file and copies only known fields', () => {
    const r = parse({ version: 1, templates: [tpl({ extra: 'x', image: 'data:image/png;base64,AAAA' })] });
    assert.ok(r.ok);
    assert.deepEqual(r.ok && Object.keys(r.library.templates[0]).sort(), ['createdAt', 'id', 'landmarks', 'name', 'samples', 'target']);
  });

  it('round-trips losslessly', () => {
    const file = { version: 1, templates: [tpl({ landmarks: Array.from({ length: 84 }, (_, i) => Math.round(Math.sin(i) * 1e4) / 1e4), samples: 2 })] };
    const r = parse(file);
    assert.ok(r.ok);
    assert.deepEqual(r.ok && JSON.parse(JSON.stringify(r.library)), file);
  });

  it('rejects bad input', () => {
    assert.deepEqual(parseGestureLibrary('{nope'), { ok: false, error: 'not JSON' });
    assert.equal(error({ version: 2, templates: [] }), 'unsupported version');
    assert.equal(error(null), 'unsupported version');
    assert.equal(error({ version: 1, templates: Array(51).fill(tpl()) }), 'bad template list');
    assert.equal(error({ version: 1, templates: [tpl({ id: 'Victory' })] }), 'template 0: bad id');
    assert.equal(error({ version: 1, templates: [tpl({ id: 'gesture:' + 'a'.repeat(33) })] }), 'template 0: bad id');
    assert.equal(error({ version: 1, templates: [tpl({ name: 'x'.repeat(41) })] }), 'template 0: bad name');
    assert.equal(error({ version: 1, templates: [tpl({ samples: 2 })] }), 'template 0: bad landmarks length');
    assert.equal(error({ version: 1, templates: [tpl({ samples: 0, landmarks: [] })] }), 'template 0: bad samples');
    assert.equal(error({ version: 1, templates: [tpl({ landmarks: [...Array(41).fill(0), 1.5] })] }), 'template 0: landmarks must be numbers in [-1, 1]');
    assert.equal(error({ version: 1, templates: [tpl({ landmarks: [...Array(41).fill(0), '0'] })] }), 'template 0: landmarks must be numbers in [-1, 1]');
    assert.equal(error({ version: 1, templates: [tpl({ createdAt: 'now' })] }), 'template 0: bad createdAt');
    const big = tpl({ samples: 200, landmarks: Array(200 * 42).fill(0) });
    assert.equal(error({ version: 1, templates: Array(11).fill(big) }), 'too many samples in total');
    assert.equal(parseGestureLibrary('x'.repeat(1_000_001)).ok, false);
  });

  it('NaN and Infinity cannot arrive through JSON; a __proto__ key does not pollute', () => {
    const r = parseGestureLibrary('{"version":1,"templates":[],"__proto__":{"polluted":true}}');
    assert.ok(r.ok);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });
});
