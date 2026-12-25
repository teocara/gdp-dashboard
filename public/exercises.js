// Adapted from the NHS sitting and flexibility exercises; the calf hold follows ACSM guidance.
// zones: skip the exercise when one of these hurts. sides: 2 when done left and right. hold: seconds.
// start/max: repetitions per side. drawing: [furniture, body, arrow] paths and the head circle.
export const GUIDE = {
  marcia: {
    name: "Marcia da seduti", zones: ["Anche","Ginocchia","Gambe"],
    sides: 2, hold: 2, start: 3, max: 5, cues: ["Alza","Giù"],
    steps: [
      "Siediti diritto e tieniti ai lati della sedia.",
      "Alza un ginocchio fin dove è comodo.",
      "Riappoggia il piede piano e cambia gamba."
    ],
    benefit: "Scalda il corpo e rinforza anche e cosce, che servono per camminare e per alzarsi dalla sedia.",
    drawing: { furniture: "<path d=\"M150 66v102M150 122h58M204 122v46\"/>", body: "<path d=\"M166 110 168 64M166 110h44v54h14M166 110l46-22 4 48 13 2M168 70l-6 36\"/>", head: [170, 38, 14], arrow: "M250 120V82M240 92l10-12 10 12" },
  },
  collo: {
    name: "Gira la testa", zones: ["Collo","Testa"],
    sides: 2, hold: 5, start: 2, max: 3, cues: ["Tieni","Torna al centro"],
    steps: [
      "Spalle rilassate, sguardo in avanti.",
      "Gira piano la testa verso una spalla, fin dove è comodo.",
      "Torna al centro e cambia lato."
    ],
    benefit: "Mantiene mobile il collo. Aiuta quando ti volti, per esempio in strada o in auto.",
    drawing: { furniture: "", body: "<path d=\"M190 100v26M116 186q4-54 74-58 70 4 74 58\"/>", head: [190, 74, 34], arrow: "M140 40q50-44 100 0M242 22v20h-20" },
  },
  petto: {
    name: "Apri il petto", zones: ["Petto","Spalle","Braccia"],
    sides: 1, hold: 5, start: 3, max: 5, cues: ["Tieni e respira","Rilassa"],
    steps: [
      "Siediti in avanti, lontano dallo schienale.",
      "Porta le spalle indietro e in basso, le braccia ai lati.",
      "Spingi piano il petto in avanti e in alto."
    ],
    benefit: "Allunga il petto e aiuta la postura, soprattutto se stai molto seduto.",
    drawing: { furniture: "<path d=\"M160 122h60M162 122v46M218 122v46\"/>", body: "<path d=\"M190 60v52M190 68l-62 14M190 68l62 14M190 112l-20 10v44M190 112l20 10v44\"/>", head: [190, 36, 14], arrow: "M110 66 92 82l20 12M270 66l18 16-20 12" },
  },
  torsione: {
    name: "Ruota il busto", zones: ["Schiena","Spalle","Pancia"],
    sides: 2, hold: 5, start: 3, max: 5, cues: ["Tieni","Torna al centro"],
    steps: [
      "Piedi a terra, braccia incrociate sul petto.",
      "Tieni fermi i fianchi e gira piano il busto da un lato.",
      "Torna al centro e cambia lato."
    ],
    benefit: "Mantiene flessibile la parte alta della schiena. Aiuta quando ti giri o prendi qualcosa di lato.",
    drawing: { furniture: "<path d=\"M160 122h60M162 122v46M218 122v46\"/>", body: "<path d=\"M190 60v52M190 66l-24 20 38 0M190 66l24 20-38 0M190 112l-20 10v44M190 112l20 10v44\"/>", head: [190, 36, 14], arrow: "M136 96q54 40 108 0M246 114v-20h-20" },
  },
  caviglie: {
    name: "Muovi le caviglie", zones: ["Piedi","Gambe","Ginocchia"],
    sides: 2, hold: 2, start: 3, max: 5, cues: ["Punta avanti","Punta verso di te"],
    steps: [
      "Tieniti ai lati della sedia.",
      "Stendi una gamba, sollevata da terra.",
      "Porta la punta avanti e poi verso di te, poi cambia piede."
    ],
    benefit: "Mantiene mobili le caviglie e fa lavorare i polpacci, dopo una notte o molte ore da fermi.",
    drawing: { furniture: "<path d=\"M150 66v102M150 122h58M204 122v46\"/>", body: "<path d=\"M166 110 168 64M166 110h44v54h14M166 110l50 0 48-6 2-20M168 70l-6 36\"/>", head: [170, 38, 14], arrow: "M286 116q14-16 2-34M278 90l10-10 10 12" },
  },
  fianco: {
    name: "Piegati di lato, in piedi", zones: ["Schiena","Anche"],
    sides: 2, hold: 2, start: 2, max: 3, cues: ["Scendi","Torna su"],
    steps: [
      "In piedi vicino a un tavolo, piedi larghi come i fianchi.",
      "Fai scivolare una mano lungo la gamba, fin dove è comodo.",
      "Torna su piano e cambia lato."
    ],
    benefit: "Aiuta a ritrovare flessibilità nella parte bassa della schiena.",
    drawing: { furniture: "", body: "<path d=\"M180 114q0-26 20-46M200 70l22 24-2 40M200 70l-28 20-10 28M180 114l-18 58M180 114l20 58\"/>", head: [214, 46, 14], arrow: "M252 76q18 20 10 46M250 112l12 12 12-14" },
  },
  polpacci: {
    name: "Allunga i polpacci, in piedi", zones: ["Gambe","Piedi","Ginocchia","Mani"],
    sides: 2, hold: 10, start: 2, max: 3, cues: ["Tieni e respira","Cambia gamba"],
    steps: [
      "Appoggia le mani al muro.",
      "Porta una gamba indietro, tesa, con il tallone a terra.",
      "Piega un poco quella davanti, poi cambia gamba."
    ],
    benefit: "Scioglie i polpacci, che lavorano a ogni passo e sulle scale.",
    drawing: { furniture: "<path d=\"M266 20v150\"/>", body: "<path d=\"M186 108 210 62M210 66l48-6M186 108l-44 60h14M186 108l32 16-4 44h14\"/>", head: [220, 40, 14], arrow: "M112 140v26M102 156l10 12 10-12" },
  },
};
export const SEATED = ["marcia", "collo", "petto", "torsione", "caviglie"];
export const STANDING = ["fianco", "polpacci"];
