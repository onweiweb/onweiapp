// Backup for `prisma migrate deploy` when Prisma's migrate tool can't reach
// the database on a flaky network but a normal connection works. Applies each
// migration folder not yet recorded in _prisma_migrations, in order, in one
// transaction each, and records it the way Prisma does (same checksum), so a
// later `prisma migrate deploy` treats it as done. Run from packages/database:
//
//   DIRECT_URL="<db>" node scripts/apply-migrations.mjs          (list only)
//   DIRECT_URL="<db>" node scripts/apply-migrations.mjs --apply
import dns from "node:dns";
import { readdirSync, readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import pg from "pg";

// Some networks refuse to look up Neon addresses: ask Google DNS instead.
const resolver = new dns.Resolver();
resolver.setServers(["8.8.8.8", "1.1.1.1"]);
const lookup = dns.lookup;
dns.lookup = (host, options, cb) => {
  if (typeof options === "function") [cb, options] = [options, {}];
  if (typeof options === "number") options = { family: options };
  if (!String(host).endsWith(".neon.tech")) return lookup(host, options, cb);
  resolver.resolve4(host, (err, addrs) => {
    if (err || !addrs.length) return lookup(host, options, cb);
    if (options?.all) return cb(null, addrs.map((a) => ({ address: a, family: 4 })));
    cb(null, addrs[0], 4);
  });
};

const url = process.env.DIRECT_URL;
if (!url) {
  console.log('Put DIRECT_URL="<connection string>" in front of the command.');
  process.exit(1);
}
const apply = process.argv.includes("--apply");
const client = new pg.Client({ connectionString: url });
await client.connect();
console.log(`Database: ${new URL(url).hostname}`);
const done = new Set(
  (
    await client.query(
      'select migration_name from "_prisma_migrations" where finished_at is not null and rolled_back_at is null',
    )
  ).rows.map((r) => r.migration_name),
);
const pending = readdirSync("prisma/migrations", { withFileTypes: true })
  .filter((d) => d.isDirectory() && !done.has(d.name))
  .map((d) => d.name)
  .sort();
if (pending.length === 0) console.log("Nothing to apply, the database is up to date.");
for (const name of pending) {
  if (!apply) {
    console.log(`Would apply ${name}`);
    continue;
  }
  const sql = readFileSync(`prisma/migrations/${name}/migration.sql`, "utf8");
  await client.query("begin");
  try {
    await client.query(sql);
    await client.query(
      'insert into "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count) values ($1, $2, now(), $3, now(), 1)',
      [randomUUID(), createHash("sha256").update(sql).digest("hex"), name],
    );
    await client.query("commit");
    console.log(`Applied ${name}`);
  } catch (error) {
    await client.query("rollback");
    console.log(`Stopped: ${name} failed and was rolled back. ${error.message}`);
    process.exit(1);
  }
}
if (!apply && pending.length) console.log("Nothing changed. Add --apply to run them.");
await client.end();
