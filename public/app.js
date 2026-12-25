import { AMOUNTS, MOODS, SENSATIONS } from "./lists.js";
import { GUIDE } from "./exercises.js";
import { learn, minutes, plan, repetitions, standingUnlocked } from "./plan.js";
import { permission, subscribe } from "./push.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const button = (action, value, text, { on, cls = "" } = {}) =>
  `<button data-action="${action}" data-value="${value}" class="${cls}" ${on === undefined ? "" : `aria-pressed="${on}"`}>${text}</button>`;
const code = new URLSearchParams(location.search).get("c");
const installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

let S = null; // What the server knows.
const ui = { tab: "oggi", zone: "", what: "", session: null, month: 0, erase: false, push: "" };

/* Dates are "YYYY-MM-DD" strings; "today" always comes from the server. */
const at = (date) => new Date(`${date}T12:00:00`);
const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
const shift = (date, n) => { const d = at(date); d.setDate(d.getDate() + n); return iso(d); };
const weekday = (date) => (at(date).getDay() + 6) % 7;
const say = (date, options) => at(date).toLocaleDateString("it", options);
const clock = (minute) => `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, "0")}`;
const done = (date) => date in S.days;
const days = (n) => `${n} ${n === 1 ? "giorno" : "giorni"}`;

/* Talking to the server. Writes go one at a time, so a later tap always wins. */
async function request(method, path, body) {
  const res = await fetch(path, {
    method, ...(method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}), keepalive: true }),
  });
  if (!res.ok) throw Object.assign(new Error(path), { status: res.status });
  return res.json();
}
let queue = Promise.resolve();
function save(method, path, body) {
  const job = queue.then(() => request(method, path, body));
  queue = job.then(() => warn(""), async () => {
    warn("Non sono riuscito a salvare. Controlla la connessione e riprova.");
    // Show what is really saved, not what we hoped to save.
    try { S = await request("GET", "/api/state"); draw(); } catch { /* the warning stays */ }
  });
  return job;
}
const send = (method, path, body) => { save(method, path, body).catch(() => {}); };
function warn(text) { $("alert").textContent = text; $("alert").hidden = !text; }

/* Drawings */
const morning = (awake) => `<svg class="hero" viewBox="0 0 380 190" aria-hidden="true"><path fill="var(--sky)" d="M0 0h380v190H0z"/><circle cx="270" cy="${awake ? 62 : 112}" r="46" fill="var(--sun)"/><path fill="var(--hill)" d="M0 150q95-44 190-14t190-12v66H0z"/><g fill="none" stroke="var(--ink)" stroke-linecap="round" stroke-linejoin="round" stroke-width="13"><path d="${awake ? "M130 88v44M130 92 104 62 98 34M130 92l26-30 6-28" : "M130 132q2-26 16-42M146 90l18-22 28-8M146 90l-22 22 4 22"}M130 132l-16 44M130 132l16 44"/></g><circle cx="${awake ? 130 : 156}" cy="${awake ? 62 : 58}" r="14" fill="var(--ink)"/></svg>`;
const pose = ({ furniture, body, head: [x, y, r], arrow }) => `<svg class="hero" viewBox="0 0 380 190" aria-hidden="true"><path fill="var(--sky)" d="M0 0h380v190H0z"/><path fill="var(--hill)" d="M0 170h380v20H0z"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="var(--line)" stroke-width="8">${furniture}</g><g stroke="var(--ink)" stroke-width="13">${body}</g><path stroke="var(--go)" stroke-width="6" d="${arrow}"/></g><circle cx="${x}" cy="${y}" r="${r}" fill="var(--ink)"/></svg>`;
const SPOTS = {
  Testa: [[42, 20]], Collo: [[42, 43]], Spalle: [[23, 60], [61, 60]], Petto: [[42, 72]], Schiena: [[42, 92]], Pancia: [[42, 110]],
  Braccia: [[14, 95], [70, 95]], Mani: [[9, 138], [75, 138]], Anche: [[31, 132], [53, 132]], Gambe: [[31, 160], [53, 160]],
  Ginocchia: [[31, 186], [53, 186]], Piedi: [[29, 238], [55, 238]],
};
const LEFT = ["Testa", "Spalle", "Schiena", "Braccia", "Mani", "Anche"], RIGHT = ["Collo", "Petto", "Pancia", "Gambe", "Ginocchia", "Piedi"];
const figure = (zones) => `<svg viewBox="0 0 84 250" aria-hidden="true"><g fill="none" stroke="var(--line)" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="30" d="M34 70h16l-2 56H36z"/><path stroke-width="13" d="M23 62 14 98 9 136M61 62l9 36 5 38"/><path stroke-width="17" d="M32 130l-1 56-2 48M52 130l1 56 2 48"/><path stroke-width="11" d="M42 34v20"/></g><circle cx="42" cy="21" r="17" fill="var(--line)"/>${LEFT.concat(RIGHT).filter((z) => zones.includes(z)).flatMap((z) => SPOTS[z]).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="var(--go)" stroke="var(--bg)" stroke-width="3"/>`).join("")}</svg>`;

/* Screens */
const today = () => plan(S.feelings[S.today], S.levels, S.excluded);

function reminderCard() {
  const p = permission();
  if (p === "default") return `<div class="box"><p><b>Vuoi un promemoria?</b> Arriva alle ${S.hour}:00, solo nei giorni in cui non hai ancora segnato nulla.</p>${button("notify", "", "Sì, ricordamelo")}</div>`;
  if (p === "denied") return `<div class="box"><p><b>I promemoria sono spenti.</b> Per riaccenderli apri Impostazioni, poi Notifiche, poi Stretching.</p></div>`;
  if (p === "granted" && ui.push === "failed") return `<div class="box"><p><b>I promemoria non sono attivi.</b></p>${button("notify", "", "Riattivali")}</div>`;
  if (p === "unsupported" && !installed) return `<div class="box"><p>Per ricevere i promemoria sull'iPhone, apri l'app dalla schermata Home.</p></div>`;
  return "";
}

function oggi() {
  const isDone = done(S.today), start = shift(S.today, -weekday(S.today));
  const week = Array.from({ length: 7 }, (_, i) => shift(start, i)), count = week.filter(done).length, left = S.goal - count;
  const { list } = today(), feeling = S.feelings[S.today];
  return morning(isDone) + (isDone
    ? `<h2>Fatto, ottimo!</h2><p>Quanto è durato? Puoi anche non dirlo.</p><div class="row">${[5, 10, 20, 30].map((m) => button("minutes", m, `${m}${m === 30 ? "+" : ""} min`, { on: S.days[S.today] === m })).join("")}</div>${button("undo", "", "Ho sbagliato, annulla", { cls: "txt" })}`
    : `<h2>Ciao ${esc(S.name)}, hai fatto stretching oggi?</h2>${button("done", "", "Sì, fatto", { cls: "go" })}${list.length ? `<div style="margin-top:10px">${button("tab", "guida", `Guidami, circa ${minutes(list, S.levels)} min`, { cls: "wide" })}</div>` : ""}${S.snooze !== null ? `<p class="box">Va bene, te lo ricordo alle ${clock(S.snooze)}.</p>` : ui.push === "on" ? button("snooze", "", "Più tardi", { cls: "txt" }) : ""}`)
    + `<h3>Questa settimana: ${days(count)} su ${S.goal}</h3><div class="wk">${week.map((d, i) => `<button data-action="day" data-value="${d}" class="${done(d) ? "d" : ""} ${d === S.today ? "t" : ""}" ${d > S.today ? "disabled" : ""} aria-pressed="${done(d)}" aria-label="${say(d, { weekday: "long", day: "numeric" })}">${"LMMGVSD"[i]}</button>`).join("")}</div>
<p style="margin-top:12px">${left > 1 ? `Ne mancano ${left} al tuo obiettivo.` : left === 1 ? "Ne manca uno al tuo obiettivo." : "Obiettivo raggiunto. Niente promemoria fino a lunedì."} Hai dimenticato un giorno? Toccalo.</p>
<div class="box"><p><b>Come ti senti oggi?</b> ${feeling ? feeling.mood : ""}</p>${button("tab", "sento", feeling ? "Vedi o cambia" : "Raccontalo")}</div>${reminderCard()}`;
}

function sento() {
  const f = S.feelings[S.today], marked = [ui.zone, ...(f?.entries.map((e) => e.zone) ?? [])];
  const head = `<h2>Come ti senti oggi?</h2><div class="row">${MOODS.map((m) => button("mood", m, m, { on: f?.mood === m })).join("")}</div>`;
  if (!f) return `${head}<p class="box">Basta un tocco. Se qualcosa ti dà fastidio, poi puoi dire dove.</p>`;
  if (f.mood === "Bene") return `${head}<p class="box"><b>Bene così!</b> È già segnato, non devi fare altro.</p>`;
  const zones = (list) => `<div>${list.map((z) => button("zone", z, z, { on: ui.zone === z })).join("")}</div>`;
  return head
    + (marked.includes("Petto") ? `<div class="box warn"><p><b>Dolore al petto forte, improvviso o con fiato corto? Chiama subito il <a href="tel:112">112</a>.</b></p></div>` : "")
    + (f.mood === "Male" ? `<p class="box">Oggi riposati pure: niente promemoria per lo stretching.</p>` : "")
    + (f.entries.length ? `<h3>Hai segnato</h3><ul>${f.entries.map((e, i) => `<li><span><b>${e.zone}</b><br>${e.what}, ${e.amount.toLowerCase()}</span>${button("remove", i, "Togli")}</li>`).join("")}</ul>` : "")
    + `<h3>${f.entries.length ? "Un altro punto?" : "Dove lo senti?"}</h3><div class="body">${zones(LEFT)}${figure(marked)}${zones(RIGHT)}</div>`
    + (ui.zone ? `<h3>Che cosa senti?</h3><div class="row">${SENSATIONS.map((s) => button("what", s, s, { on: ui.what === s })).join("")}</div>` : "")
    + (ui.zone && ui.what ? `<h3>Quanto?</h3><div class="row">${AMOUNTS.map((a) => button("amount", a, a)).join("")}</div>` : "")
    + `<h3><label for="note">Vuoi aggiungere qualcosa?</label></h3><textarea id="note" maxlength="500" placeholder="Per esempio: da quando mi sono alzato">${esc(f.note)}</textarea>`;
}

function guida() {
  const { list, skipped, aside } = today(), g = ui.session, back = button("tab", "oggi", "Torna a Oggi", { cls: "txt" });
  if (!g) {
    const asideList = aside.length ? `<h3>Messi da parte</h3><p>Ti avevano dato fastidio.</p><ul>${aside.map((k) => `<li><span>${GUIDE[k].name}</span>${button("retry", k, "Riprova")}</li>`).join("")}</ul>` : "";
    if (!list.length) return `<h2>Oggi meglio riposare</h2><p class="box">Da come hai detto di sentirti, oggi non ti propongo esercizi. Se il fastidio continua, parlane con il medico.</p>${asideList}${back}`;
    return `<h2>Il tuo stretching di oggi</h2><p>${list.length} ${list.length === 1 ? "esercizio" : "esercizi"}, circa ${minutes(list, S.levels)} min. Ti serve una sedia stabile, senza ruote.</p>`
      + (skipped.length ? `<div class="box"><p><b>L'ho adattato a come stai.</b> Oggi salto ${skipped.map((s) => `“${GUIDE[s.exercise].name}” (${s.zone.toLowerCase()})`).join(", ")}.</p></div>` : "")
      + `<ul>${list.map((k) => `<li><span><b>${GUIDE[k].name}</b><br>${times(k)}</span></li>`).join("")}</ul>${asideList}<p class="box">Muoviti piano e respira. Devi sentire tirare, mai dolore. Se hai una malattia o un intervento recente, chiedi prima al medico.</p>${button("start", "", "Comincia", { cls: "go" })}${back}`;
  }
  if (g.index >= g.list.length) {
    const said = (a) => g.list.filter((k) => g.answers[k] === a).map((k) => GUIDE[k].name), easy = said("Facile"), sore = said("Fastidio");
    const next = [easy.length && `Qualche ripetizione in più per: ${easy.join(", ")}.`, sore.length && `Metto da parte: ${sore.join(", ")}.`, easy.length && standingUnlocked(S.levels) && "Ci saranno anche esercizi in piedi."].filter(Boolean).join(" ");
    return `${morning(true)}<h2>${g.stopped ? "Va bene così" : "Finito, ottimo!"}</h2><p>${done(S.today) ? "Lo stretching di oggi è segnato." : "Oggi non ho segnato nulla."}</p><div class="box"><p><b>La prossima volta</b></p><p>${next || "Gli stessi esercizi, allo stesso ritmo."}</p></div>${sore.length ? button("tab", "sento", "Segna dove hai sentito fastidio", { cls: "go" }) : ""}${back}`;
  }
  const k = g.list[g.index], x = GUIDE[k], why = `<div class="box"><p><b>Perché fa bene.</b> ${x.benefit}</p></div>`;
  return `${pose(x.drawing)}<p style="margin:14px 0 0">Esercizio ${g.index + 1} di ${g.list.length}</p><h2 style="margin-top:2px">${x.name}</h2>`
    + (g.asking ? `<h3 style="margin-top:8px">Com'è andato?</h3><div class="col">${button("answer", "Facile", "Facile")}${button("answer", "Giusto", "Giusto")}${button("answer", "Fastidio", "Mi ha dato fastidio")}</div>${why}`
      : `<ol>${x.steps.map((t) => `<li>${t}</li>`).join("")}</ol><div class="big" id="count">${times(k)}</div>${button("count", "", "Conta con me", { cls: "go" })}<div class="row" style="margin-top:10px">${button("finished", "", "Fatto")}${button("answer", "Fastidio", "Mi dà fastidio")}</div>${why}`)
    + button("stop", "", "Basta per oggi", { cls: "txt" });
}
const times = (k) => `${repetitions(k, S.levels)} volte${GUIDE[k].sides > 1 ? " per lato" : ""}`;

function progressi() {
  const base = at(S.today); base.setDate(1); base.setMonth(base.getMonth() + ui.month);
  const first = iso(base), length = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const month = Array.from({ length }, (_, i) => shift(first, i));
  const felt = month.filter((d) => S.feelings[d]).reverse();
  return `<div class="months">${button("month", -1, "‹")}<h2>${say(first, { month: "long", year: "numeric" })}</h2><button data-action="month" data-value="1" aria-label="Mese dopo" ${ui.month === 0 ? "disabled" : ""}>›</button></div>
<p>${days(month.filter(done).length)} di stretching.</p><div id="cal">${"<span></span>".repeat(weekday(first))}${month.map((d, i) => `<span class="${done(d) ? "d" : ""} ${S.feelings[d] && S.feelings[d].mood !== "Bene" ? "f" : ""}">${i + 1}</span>`).join("")}</div>
<p style="margin-top:12px">I giorni pieni sono quelli di stretching. La riga sotto indica un giorno con qualche fastidio.</p>`
    + (felt.length ? `<h3>Come stavi</h3><ul>${felt.map((d) => { const f = S.feelings[d]; return `<li><span><b>${say(d, { weekday: "long", day: "numeric", month: "long" })}</b><br>${f.mood}${f.entries.map((e) => `<br>${e.zone}: ${e.what.toLowerCase()}, ${e.amount.toLowerCase()}`).join("")}${f.note ? `<br>“${esc(f.note)}”` : ""}</span></li>`; }).join("")}</ul>` : "")
    + `<h3>Le tue scelte</h3><ul>${stepper("goal", "Giorni a settimana", S.goal)}${stepper("hour", "Promemoria", `${S.hour}:00`)}</ul><p class="box">Questi dati li vedi solo tu.</p>`
    + (ui.erase ? `<div class="box warn"><p><b>Cancello tutto?</b> Non si può tornare indietro e servirà un nuovo link per ricominciare.</p><div class="row">${button("erase", "no", "No, tieni")}${button("erase", "yes", "Sì, cancella")}</div></div>` : button("erase", "ask", "Cancella tutti i miei dati", { cls: "txt" }));
}
const stepper = (key, label, value) => `<li><span>${label}</span><span class="step"><button data-action="${key}" data-value="-1" aria-label="${label}: meno">−</button><b>${value}</b><button data-action="${key}" data-value="1" aria-label="${label}: più">+</button></span></li>`;

const SCREENS = { oggi, sento, guida, progressi };
function draw() {
  if (!S) return;
  const note = $("note"), typing = note && document.activeElement === note;
  if (typing) return; // Never redraw under someone's fingers.
  $("app").innerHTML = SCREENS[ui.tab]();
  $("nav").innerHTML = [["oggi", "Oggi"], ["sento", "Come sto"], ["progressi", "Progressi"]].map(([v, t]) => button("tab", v, t, { on: ui.tab === v || (v === "oggi" && ui.tab === "guida") })).join("");
}
const top = () => { $("app").scrollTop = 0; };

/* Actions */
function setDay(date, value) {
  if (value === undefined) delete S.days[date]; else S.days[date] = value;
  send("PUT", "/api/day", { date, done: value !== undefined, minutes: value || null });
}
function setFeeling(change) {
  const f = { mood: "Bene", entries: [], note: "", ...S.feelings[S.today], ...change };
  S.feelings[S.today] = f;
  send("PUT", "/api/feeling", { date: S.today, ...f });
}
const saveGuide = () => send("PUT", "/api/guide", { levels: S.levels, excluded: S.excluded });
function endSession() {
  if (Object.values(ui.session.answers).some((a) => a !== "Fastidio") && !done(S.today)) setDay(S.today, 0);
}

let ticking = 0;
const silence = () => { clearInterval(ticking); ticking = 0; };
function countAloud() {
  silence();
  const k = ui.session.list[ui.session.index], x = GUIDE[k], total = repetitions(k, S.levels) * x.sides;
  let turn = 0, second = -3;
  const tick = () => {
    const box = $("count");
    if (!box) return silence();
    if (second < 0) box.innerHTML = `<b>${-second}</b>Preparati`;
    else if (second < x.hold) box.innerHTML = `<b>${x.hold - second}</b>${x.cues[0]}, ${turn + 1} di ${total}`;
    else box.innerHTML = `<b>·</b>${x.cues[1]}`;
    if (++second > x.hold + 2) {
      second = 0;
      if (++turn >= total) { silence(); ui.session.asking = true; draw(); top(); }
    }
  };
  tick();
  ticking = setInterval(tick, 1000);
}

const actions = {
  tab(v) { silence(); Object.assign(ui, { tab: v, session: null, zone: "", what: "", month: 0, erase: false }); top(); },
  done() { setDay(S.today, 0); },
  undo() { setDay(S.today, undefined); },
  minutes(v) { setDay(S.today, Number(v)); },
  day(v) { setDay(v, done(v) ? undefined : 0); },
  async snooze() {
    try { S.snooze = (await request("POST", "/api/snooze")).snooze; }
    catch (e) { warn(e.status === 412 ? "I promemoria non sono attivi su questo telefono." : e.status === 409 ? "Oggi è tardi per un altro promemoria." : "Non sono riuscito a rimandare. Riprova."); }
  },
  mood(v) { Object.assign(ui, { zone: "", what: "" }); setFeeling(v === "Bene" ? { mood: v, entries: [], note: "" } : { mood: v }); },
  zone(v) { ui.zone = v; ui.what = ""; },
  what(v) { ui.what = v; },
  amount(v) {
    const entries = S.feelings[S.today].entries.filter((e) => !(e.zone === ui.zone && e.what === ui.what));
    setFeeling({ entries: [...entries, { zone: ui.zone, what: ui.what, amount: v }] });
    Object.assign(ui, { zone: "", what: "" }); top();
  },
  remove(v) { setFeeling({ entries: S.feelings[S.today].entries.filter((_, i) => i !== Number(v)) }); },
  goal(v) { S.goal = Math.min(7, Math.max(1, S.goal + Number(v))); send("PUT", "/api/settings", { goal: S.goal, hour: S.hour }); },
  hour(v) { S.hour = Math.min(20, Math.max(6, S.hour + Number(v))); send("PUT", "/api/settings", { goal: S.goal, hour: S.hour }); },
  month(v) { ui.month = Math.min(0, ui.month + Number(v)); },
  start() { ui.session = { list: today().list, index: 0, asking: false, answers: {}, stopped: false }; top(); },
  finished() { silence(); ui.session.asking = true; top(); },
  answer(v) {
    silence();
    const g = ui.session, k = g.list[g.index];
    g.answers[k] = v;
    if (v !== "Giusto") { Object.assign(S, learn(v, k, S.levels, S.excluded)); saveGuide(); }
    g.index++; g.asking = false;
    if (g.index >= g.list.length) endSession();
    top();
  },
  stop() { silence(); const g = ui.session; g.stopped = true; g.index = g.list.length; endSession(); top(); },
  retry(v) { S.excluded = S.excluded.filter((k) => k !== v); S.levels = { ...S.levels, [v]: 0 }; saveGuide(); },
  async notify() { await connectPush(); },
  async erase(v) {
    if (v !== "yes") { ui.erase = v === "ask"; return; }
    try { await save("DELETE", "/api/me", { confirm: true }); } catch { return; }
    S = null; $("nav").innerHTML = ""; $("app").innerHTML = `<h2 class="sun">Cancellato</h2><p>I tuoi dati non ci sono più.</p>`;
  },
};
async function connectPush() {
  try { ui.push = (await subscribe(S.vapidKey, (sub) => request("PUT", "/api/push", sub))) ? "on" : ""; }
  catch { ui.push = "failed"; }
}

/* Notes save shortly after typing stops, or at once when leaving. */
let noteTimer = 0;
function flushNote() {
  if (!noteTimer) return;
  clearTimeout(noteTimer); noteTimer = 0;
  if (S?.feelings[S.today]) setFeeling({});
}
$("app").addEventListener("input", (e) => {
  if (e.target.id !== "note") return;
  S.feelings[S.today].note = e.target.value;
  clearTimeout(noteTimer); noteTimer = setTimeout(flushNote, 800);
});
$("app").addEventListener("focusout", (e) => { if (e.target.id === "note") flushNote(); });

document.addEventListener("click", async (e) => {
  const target = e.target.closest("[data-action]");
  if (!target) return;
  const { action, value } = target.dataset;
  if (action === "reload") return boot();
  if (action === "use-here") return enter();
  flushNote();
  if (action === "count") return countAloud();
  document.activeElement?.blur();
  await actions[action](value);
  const y = $("app").scrollTop;
  draw(); $("app").scrollTop = y;
  [...document.querySelectorAll(`[data-action="${action}"]`)].find((b) => b.dataset.value === value)?.focus({ preventScroll: true });
});

/* Coming back to the app: a new day may have started. */
document.addEventListener("visibilitychange", async () => {
  if (document.hidden) return flushNote();
  if (!S || ui.session) return;
  try { await queue; S = await request("GET", "/api/state"); draw(); } catch { /* keep what is on screen */ }
});

/* Getting in */
const show = (title, html) => { $("nav").innerHTML = ""; $("app").innerHTML = `<h2 class="sun">${title}</h2>${html}`; };
const install = () => show("Metti l'app sul tuo iPhone", `<ol><li>Apri questa pagina con <b>Safari</b>.</li><li>Tocca <b>Condividi</b>, il quadrato con la freccia verso l'alto.</li><li>Scegli <b>Aggiungi alla schermata Home</b> e poi <b>Aggiungi</b>.</li><li>Apri <b>Stretching</b> dalla schermata Home.</li></ol><p class="box">Il tuo link funziona su un solo telefono. Non inoltrarlo.</p>${button("use-here", "", "Usa l'app qui, senza promemoria sull'iPhone", { cls: "txt" })}`);

async function enter() {
  try { await request("POST", "/api/activate", { code }); }
  catch (e) {
    if (e.status) return show("Questo link è già stato usato", "<p>Chiedi un nuovo link a chi ti ha dato l'app. I tuoi dati sono al sicuro.</p>");
    return offline();
  }
  return boot();
}
const offline = () => show("Non riesco a collegarmi", `<p>Controlla la connessione e riprova.</p>${button("reload", "", "Riprova", { cls: "go" })}`);

async function boot() {
  try { S = await request("GET", "/api/state"); }
  catch (e) {
    if (e.status !== 401) return offline();
    if (!code) return show("Serve il tuo link personale", "<p>Apri l'app dal link che hai ricevuto.</p>");
    return installed ? enter() : install();
  }
  draw();
  // Renew quietly at every opening: iPhone sometimes drops the subscription.
  if (permission() === "granted") { await connectPush(); draw(); }
}
boot();
