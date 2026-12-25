// npm run invito -- "Nome" https://indirizzo-app [--local]
// Creates a person and prints their personal link, which activates one phone.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
const args = process.argv.slice(2), local = args.includes("--local");
const [name, base] = args.filter((a) => a !== "--local");
if (!name || name.length > 40 || !/^https?:\/\//.test(base ?? "")) {
  console.error('Uso: npm run invito -- "Nome" https://indirizzo-app [--local]'); process.exit(1);
}
const id = randomUUID(), code = randomBytes(16).toString("base64url");
const hash = createHash("sha256").update(code).digest("hex");
const sql = `INSERT INTO users (id, name) VALUES ('${id}', '${name.replaceAll("'", "''")}'); INSERT INTO invites (code_hash, user_id) VALUES ('${hash}', '${id}');`;
execFileSync("npx", ["wrangler", "d1", "execute", "DB", local ? "--local" : "--remote", "--yes", "--command", sql], { stdio: ["ignore", "ignore", "inherit"] });
console.log(new URL(`/?c=${code}`, base).href);
