// Spielregeln für das Erkennen: Aus den 521 Geräuschnamen von YAMNet werden fünf Familien.
// Die Zahlen sind die Nummern in public/modell/klassen.json.

const von = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const GERAEUSCHE = {
  // Wasser, Regen, Bach, Meer, Wasserhahn, Tropfen, Kochen
  wasser: [...von(282, 289), 291, ...von(364, 366), 368, ...von(438, 448), 450, 488],
  // Alle Tiere. Ohne Kuhglocke, die klingt nach Metall.
  tier: [...von(67, 86), ...von(88, 131)],
  // Fahrzeuge, Motoren, Haushaltsgeräte, Maschinen
  motor: [294, 295, 298, ...von(299, 334), ...von(337, 347), 363, 367, 370, 371, 376, 405, 414, 418, 419, 482],
  // Klopfen, Glocken, Geschirr, Schlüssel, Türen, Trommeln, Glas
  klopfen: [57, 58, 87, ...von(156, 178), ...von(195, 202), 209, ...von(348, 354), ...von(356, 360),
    ...von(373, 375), ...von(378, 380), ...von(399, 404), 408, 413, ...von(431, 437), 454, 455, 459,
    ...von(460, 465), ...von(476, 478), 483, 485, 486, 489],
  // Wind, Laub, Donner, Feuer, Rauschen, Lüfter
  wind: [...von(277, 281), 290, 292, 293, 361, 406, 407, 453, 467, 473, 481, 484, 509, 514, 515],
};

// Diese Namen sagen nur «es rauscht». Ein Bach soll trotzdem Wasser sein, darum zählen sie weniger.
const ALLGEMEIN = new Set([509, 514, 515]);
const ALLGEMEIN_ZAEHLT = 0.7;

// Alles, worin ein Mensch zu hören ist: sprechen, rufen, singen, weinen, Menschenmenge, Radio
const STIMME = [...von(0, 12), ...von(19, 22), ...von(24, 33), 61, ...von(63, 66), 233, 249, 250, 261, 518, 519];
const LACHEN = von(13, 18);

export const FAMILIEN = Object.keys(GERAEUSCHE);

// Lieber ein Geräusch zu viel freilassen als eine Stimme behalten.
export const STIMME_AB = 0.2;
export const LACHEN_AB = 0.3;
export const FAMILIE_AB = 0.15;

/** Für jedes Geräusch: höchster Wert und Durchschnitt über die ganze Aufnahme. */
function fasseZusammen({ fenster, klassen, werte }) {
  const hoch = new Float32Array(klassen);
  const mittel = new Float32Array(klassen);
  for (let f = 0; f < fenster; f++) {
    for (let k = 0; k < klassen; k++) {
      const wert = werte[f * klassen + k];
      hoch[k] = Math.max(hoch[k], wert);
      mittel[k] += wert / fenster;
    }
  }
  return { hoch, mittel };
}

const groesster = (nummern, wert) => nummern.reduce((max, k) => Math.max(max, wert(k)), 0);

/**
 * Entscheidet, was gehört wurde.
 * art: 'stimme' und 'lachen' dürfen nie gespeichert werden, 'familie' und 'unbekannt' schon.
 */
export function entscheide(bewertung) {
  const { hoch, mittel } = fasseZusammen(bewertung);
  // Kurzes (ein Klopfen) zählt über den höchsten Wert, Langes (ein Bach) auch über den Durchschnitt.
  const staerke = (k) => (hoch[k] + mittel[k]) / 2;

  const stimme = groesster(STIMME, (k) => hoch[k]);
  const lachen = groesster(LACHEN, (k) => hoch[k]);
  const gewichtet = (k) => staerke(k) * (ALLGEMEIN.has(k) ? ALLGEMEIN_ZAEHLT : 1);
  const familien = Object.fromEntries(FAMILIEN.map((name) => [name, groesster(GERAEUSCHE[name], gewichtet)]));
  const familie = FAMILIEN.reduce((beste, name) => (familien[name] > familien[beste] ? name : beste));

  const beste = Array.from(hoch.keys())
    .sort((a, b) => staerke(b) - staerke(a))
    .slice(0, 5)
    .map((nummer) => ({ nummer, wert: staerke(nummer) }));
  const zahlen = { stimme, lachen, familien, beste };

  if (lachen >= LACHEN_AB && lachen > stimme) return { art: 'lachen', ...zahlen };
  if (stimme >= STIMME_AB) return { art: 'stimme', ...zahlen };
  if (lachen >= LACHEN_AB) return { art: 'lachen', ...zahlen };
  if (familien[familie] >= FAMILIE_AB) return { art: 'familie', familie, ...zahlen };
  return { art: 'unbekannt', ...zahlen };
}
