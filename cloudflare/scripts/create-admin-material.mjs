import { randomBytes, createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

function argument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

const email = argument("--email").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || email.length > 254) {
  process.stderr.write("Pass a valid address with --email.\n");
  process.exit(2);
}

const password = randomBytes(32).toString("base64url");
const digest = createHash("sha256").update(password, "utf8").digest("base64url");
const sqlText = (value) => `'${value.replaceAll("'", "''")}'`;
const sql = `INSERT INTO admin_users (email, credential_hash, created_at) VALUES (${sqlText(email)}, ${sqlText(digest)}, datetime('now')) ON CONFLICT(email) DO UPDATE SET credential_hash = excluded.credential_hash;\nDELETE FROM sessions WHERE email = ${sqlText(email)};\n`;
const workerDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../worker");
const sqlFile = path.join(workerDirectory, `.admin-bootstrap-${randomBytes(8).toString("hex")}.sql`);
await writeFile(sqlFile, sql, { encoding: "utf8", flag: "wx", mode: 0o600 });
process.stdout.write(JSON.stringify({ email, password, sqlFile }));
