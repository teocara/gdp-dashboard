# App di stretching per over 50

App web in italiano, per iPhone, che aiuta gli over 50 a fare stretching con costanza.

- **Oggi:** segna lo stretching con un tocco e mostra la settimana.
- **Guidami:** esercizi facoltativi, da seduti, che si adattano alle risposte.
- **Come sto:** registra dove si sente fastidio, che cosa si sente e quanto.
- **Progressi:** calendario, obiettivo settimanale, orario del promemoria, cancellazione dei dati.
- **Promemoria:** una notifica al giorno al massimo, solo se serve.

Gli esercizi sono adattati dalle pagine NHS sugli
[esercizi da seduti](https://www.nhs.uk/live-well/exercise/strength-and-flexibility-exercises/sitting-exercises/)
e di [flessibilità](https://www.nhs.uk/live-well/exercise/strength-and-flexibility-exercises/flexibility-exercises/).
Un fisioterapista deve rivederli, insieme alle regole di adattamento, prima dell'uso vero.

## Com'è fatta

| Parte | Dove |
|---|---|
| Schermate | `public/app.js`, `public/style.css` |
| Esercizi e regole di adattamento | `public/exercises.js`, `public/plan.js` |
| Server e accesso | `src/index.ts` |
| Regole dei promemoria | `src/reminders.ts` |
| Notifiche cifrate | `src/push.ts`, `public/sw.js` |
| Tabelle | `migrations/` |
| Prototipo con dati finti | `docs/prototipo/index.html` |

Gira su Cloudflare Workers, con un database D1 e un controllo dei promemoria ogni 15 minuti.
Ogni persona ha un link personale che attiva un solo telefono. Link e sessioni sono salvati solo come hash.

## Provarla sul computer

```sh
npm install
npm run chiavi                                         # una volta sola, scrive .dev.vars
npm run dev
npm run invito -- "Anna" http://localhost:8787 --local # stampa il link personale
npm run check && npm test
```

## Metterla online

Il database esiste già e il suo id è in `wrangler.jsonc`.

1. `npm run deploy -- --secrets-file .dev.vars`
2. `npm run invito -- "Nome" https://indirizzo-dell-app` per ogni persona.
3. Se qualcuno cambia telefono: lo stesso comando con `--sostituisci`. La cronologia resta.

Il file `.dev.vars` contiene la chiave che firma le notifiche: va conservato e mai pubblicato.
Se la chiave cambia, ognuno deve riaprire l'app per riavere i promemoria.
