// npm run invito -- "Nome" https://indirizzo-app [--local]              new person
// npm run invito -- "Nome" https://indirizzo-app --sostituisci [--local]  new link for the same person
// Prints a personal link, which activates one phone. A replacement link keeps the person's history
// and signs out the old phone when it is used.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
const args = process.argv.slice(2), has = (flag) => args.includes(flag);
const [name, base] = args.filter((a) => !a.startsWith("--"));
if (!name || name.length > 40 || !/^https?:\/\//.test(base ?? "")) {
  console.error('Uso: npm run invito -- "Nome" https://indirizzo-app [--sostituisci] [--local]'); process.exit(1);
}
const d1 = (sql) => JSON.parse(execFileSync("npx",
  ["wrangler", "d1", "execute", "DB", has("--local") ? "--local" : "--remote", "--yes", "--json", "--command", sql],
  { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" }))[0].results;
const quoted = `'${name.replaceAll("'", "''")}'`;
const people = d1(`SELECT id FROM users WHERE name = ${quoted}`);
if (has("--sostituisci") ? people.length !== 1 : people.length > 0) {
  console.error(has("--sostituisci") ? `Persone con questo nome: ${people.length}. Ne serve una sola.`
    : "Questo nome esiste già. Usa --sostituisci per un nuovo link, oppure un nome diverso."); process.exit(1);
}
const id = people[0]?.id ?? randomUUID(), code = randomBytes(16).toString("base64url");
const hash = createHash("sha256").update(code).digest("hex");
d1((people.length ? `DELETE FROM invites WHERE user_id = '${id}' AND used_at IS NULL; ` : `INSERT INTO users (id, name) VALUES ('${id}', ${quoted}); `)
  + `INSERT INTO invites (code_hash, user_id) VALUES ('${hash}', '${id}');`);
console.log(new URL(`/?c=${code}`, base).href);
