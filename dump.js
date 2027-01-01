// Prints the local list as SQL, to fill a new, empty database:  node dump.js > list.sql
// It stops with an error on a database that already has films, so it can't overwrite a live list.
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA } from './store.js';

const db = new DatabaseSync(new URL('films.db', import.meta.url), { readOnly: true });
const sql = v => v === null ? 'NULL' : typeof v === 'number' ? v : `'${v.replaceAll("'", "''")}'`;
console.log(SCHEMA.map(s => s + ';').join('\n'));
for (const table of ['films', 'site'])
  for (const row of db.prepare(`SELECT * FROM ${table}`).all())
    console.log(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(sql).join(', ')});`);
