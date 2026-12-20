// Regenerate the SYNTHETIC fixtures: node --import tsx test/promptengine/gestures/write-fixtures.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSessions } from './synth.ts';

const dir = join(__dirname, 'fixtures');
mkdirSync(dir, { recursive: true });
for (const s of buildSessions()) writeFileSync(join(dir, `${s.label}.json`), JSON.stringify(s) + '\n');
console.log(`wrote ${buildSessions().length} synthetic sessions to ${dir}`);
