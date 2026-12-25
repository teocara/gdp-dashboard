// Creates the key pair that signs notifications. Run once; changing it later stops every phone's reminders.
import { webcrypto } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
if (existsSync(".dev.vars")) { console.error(".dev.vars esiste già: non lo sovrascrivo."); process.exit(1); }
const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
const pub = Buffer.from(await webcrypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");
const { d } = await webcrypto.subtle.exportKey("jwk", pair.privateKey);
const subject = process.argv[2] ?? "https://github.com/teocara/gdp-dashboard";
writeFileSync(".dev.vars", `VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${d}\nVAPID_SUBJECT=${subject}\n`, { mode: 0o600 });
console.log("Chiavi scritte in .dev.vars (file escluso da git).");
