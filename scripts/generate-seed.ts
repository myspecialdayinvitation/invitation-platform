// Regenerates supabase/seed.sql from the TypeScript catalog.
// Usage: npm run seed:generate   (Node >= 22.18 strips TS types natively)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSeedSql } from '../src/lib/catalog/seedSql.ts';

const target = fileURLToPath(new URL('../supabase/seed.sql', import.meta.url));
writeFileSync(target, buildSeedSql());
console.log(`Wrote ${target}`);
