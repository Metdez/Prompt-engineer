// Rewrites fixtures/*.json from SPECS: node --import tsx test/promptengine/engine/gen-fixtures.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SPECS } from "./helpers.ts";

const dir = join(process.cwd(), "test/promptengine/engine/fixtures");
mkdirSync(dir, { recursive: true });
for (const [name, spec] of Object.entries(SPECS)) writeFileSync(join(dir, `${name}.json`), JSON.stringify(spec({})) + "\n");
console.log(`wrote ${Object.keys(SPECS).length} fixtures to ${dir}`);
