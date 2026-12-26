// Reine Rechenfunktionen für Töne. Sie brauchen keinen Browser und sind darum einfach zu testen.

/** Durchschnittliche Lautstärke (0 bis 1). */
export function effektivwert(werte) {
  if (werte.length === 0) return 0;
  let summe = 0;
  for (const w of werte) summe += w * w;
  return Math.sqrt(summe / werte.length);
}

/** Lautester Einzelwert (0 bis 1). */
export function spitze(werte) {
  let max = 0;
  for (const w of werte) max = Math.max(max, Math.abs(w));
  return max;
}

const alsDezibel = (wert) => 20 * Math.log10(Math.max(wert, 1e-9));

/** Macht aus der Lautstärke eine Anzeige von 0 (still) bis 1 (sehr laut), so wie das Ohr es empfindet. */
export function anzeigePegel(lautstaerke) {
  const LEISE = -65;
  const LAUT = -12;
  const anteil = (alsDezibel(lautstaerke) - LEISE) / (LAUT - LEISE);
  return Math.min(1, Math.max(0, anteil));
}

/** Praktisch nichts angekommen, zum Beispiel weil das Mikrofon stummgeschaltet ist. */
export function istStille(werte) {
  return alsDezibel(effektivwert(werte)) < -75;
}

/**
 * Wie stark eine Aufnahme beim Abspielen verstärkt wird.
 * Leises wird lauter, aber die Spitze bleibt immer unter SPITZE_MAX.
 */
export const SPITZE_MAX = 0.8;
export function verstaerkung(werte) {
  const ZIEL = 0.12;
  const HOECHSTENS = 12;
  const laut = effektivwert(werte);
  const max = spitze(werte);
  if (laut === 0 || max === 0) return 0;
  return Math.min(ZIEL / laut, SPITZE_MAX / max, HOECHSTENS);
}

/**
 * Rechnet eine Aufnahme auf weniger Werte pro Sekunde um.
 * Zu hohe Töne werden dabei weggefiltert, sonst entstehen Geistertöne.
 */
export function aufRate(werte, vonRate, zuRate) {
  if (vonRate === zuRate) return werte.slice();
  const schritt = vonRate / zuRate;
  const grenze = Math.min(1, 1 / schritt) * 0.94;
  const breite = Math.ceil(16 / grenze);
  return Float32Array.from({ length: Math.floor(werte.length / schritt) }, (_, n) => {
    const mitte = n * schritt;
    let summe = 0;
    let gewicht = 0;
    for (let i = Math.max(0, Math.ceil(mitte - breite)); i <= Math.min(werte.length - 1, mitte + breite); i++) {
      const x = i - mitte;
      const bogen = Math.PI * x * grenze;
      const g = (x === 0 ? 1 : Math.sin(bogen) / bogen) * (0.5 + 0.5 * Math.cos((Math.PI * x) / breite));
      summe += werte[i] * g;
      gewicht += g;
    }
    return summe / gewicht;
  });
}

/**
 * Sammelt Mikrofon-Stücke, bis die gewünschte Dauer voll ist.
 * Der Vorlauf wird weggeworfen: darin stecken der Fingertipp und das Knacken beim Einschalten.
 */
export class Sammler {
  constructor(rate, sekunden, vorlauf) {
    this.werte = new Float32Array(Math.round(rate * sekunden));
    this.wegwerfen = Math.round(rate * vorlauf);
    this.voll = 0;
  }

  get fertig() {
    return this.voll === this.werte.length;
  }

  /** Anteil der Aufnahme, der schon da ist (0 bis 1). */
  get fortschritt() {
    return this.voll / this.werte.length;
  }

  /** Nimmt ein Stück auf und gibt den Teil zurück, der wirklich zur Aufnahme gehört. */
  nimm(stueck) {
    const weg = Math.min(this.wegwerfen, stueck.length);
    this.wegwerfen -= weg;
    const teil = stueck.subarray(weg, weg + this.werte.length - this.voll);
    this.werte.set(teil, this.voll);
    this.voll += teil.length;
    return teil;
  }
}
