/**
 * Turns a daily copy (Supabase → Storage → backups → YYYY-MM-DD.json.gz) into SQL that puts missing rows back:
 *   node scripts/restore-backup.mjs 2027-01-02.json.gz [table ...] > restore.sql
 * Pictures need no script: each copy is in backups/photos/<folder>/<path>, and goes back to the same <path> in <folder>.
 * It only adds rows that are missing. Rows that are still there are left as they are. Read the SQL before running it.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [file, ...only] = process.argv.slice(2);
if (!file) { console.error('Which file?'); process.exit(1); }
const { at, tables } = JSON.parse(gunzipSync(readFileSync(file)).toString());
const bad = only.filter((t) => !(t in tables));
if (bad.length) { console.error(`Not in this copy: ${bad.join(', ')}`); process.exit(1); }
const out = [`-- Copy from ${at}`, 'begin;', '-- Alerts, counters and rules for new rows stay quiet while old ones go back in.', "set local session_replication_role = replica;"];
for (const [t, rows] of Object.entries(tables)) {
  if (!/^[a-z_]+$/.test(t) || !rows.length || (only.length && !only.includes(t))) continue;
  for (let i = 0; i < rows.length; i += 500) {
    const json = JSON.stringify(rows.slice(i, i + 500)).replace(/'/g, "''");
    out.push(`insert into public.${t} overriding system value select * from json_populate_recordset(null::public.${t}, '${json}') on conflict do nothing;`);
  }
}
console.log([...out, 'commit;'].join('\n'));
