// Runs one SQL file against DATABASE_URL, all or nothing.
//   npm run db:migrate -- scripts/migrations/001_royalty_ledger.sql
import { readFileSync } from "node:fs";
import postgres from "postgres";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run db:migrate -- <file.sql>");
  process.exit(1);
}
try {
  process.loadEnvFile(".env");
} catch {
  // No .env file; rely on real environment variables.
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, connect_timeout: 15, onnotice: () => {} });
try {
  const text = readFileSync(file, "utf8");
  await sql.begin((tx) => tx.unsafe(text));
  console.log(`Applied ${file}`);
} catch (e) {
  console.error(`Failed, nothing was changed: ${e.code ?? ""} ${e.message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
