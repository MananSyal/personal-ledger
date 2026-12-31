// Zero-install local PostgreSQL for development: `npm run db:local`.
// Data lives in .pgdata (git-ignored). Leave this running next to `npm run dev`.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const port = Number(process.env.PGPORT ?? 5433);
const databaseDir = path.resolve(process.env.PGDATA_DIR ?? ".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir, port, user: "ledger", password: "ledger", persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {}, onError: (e) => e && console.error(String(e)),
});
const fresh = !existsSync(path.join(databaseDir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("ledger");
console.log(`PostgreSQL ready on localhost:${port} (database "ledger"). Press Ctrl+C to stop.`);
const stop = async () => { await pg.stop(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
