import { describe, expect, it } from 'vitest';
import {
  Sammler,
  SPITZE_MAX,
  anzeigePegel,
  effektivwert,
  istStille,
  spitze,
  verstaerkung,
} from '../src/ton/klang.js';

const sinus = (hoehe, laenge = 48000) =>
  Float32Array.from({ length: laenge }, (_, i) => hoehe * Math.sin((2 * Math.PI * 440 * i) / 48000));

describe('Lautstärke messen', () => {
  it('kennt Durchschnitt und Spitze eines Tons', () => {
    expect(effektivwert(sinus(0.5))).toBeCloseTo(0.5 / Math.SQRT2, 3);
    expect(spitze(sinus(0.5))).toBeCloseTo(0.5, 3);
  });

  it('kommt mit leeren Aufnahmen klar', () => {
    expect(effektivwert(new Float32Array(0))).toBe(0);
    expect(verstaerkung(new Float32Array(100))).toBe(0);
  });

  it('zeigt den Pegel immer zwischen 0 und 1, lauter ist höher', () => {
    expect(anzeigePegel(0)).toBe(0);
    expect(anzeigePegel(1)).toBe(1);
    expect(anzeigePegel(0.05)).toBeGreaterThan(anzeigePegel(0.005));
  });

  it('unterscheidet ein stummes Mikrofon von einem leisen Geräusch', () => {
    expect(istStille(new Float32Array(48000))).toBe(true);
    expect(istStille(sinus(0.002))).toBe(false);
  });
});

describe('Abspielen ohne Knall', () => {
  it('hält die Spitze immer unter der Grenze', () => {
    const knall = new Float32Array(48000);
    knall[1000] = 1;
    for (const aufnahme of [sinus(1), sinus(0.3), sinus(0.001), knall]) {
      expect(spitze(aufnahme) * verstaerkung(aufnahme)).toBeLessThanOrEqual(SPITZE_MAX + 1e-6);
    }
  });

  it('macht Leises lauter, aber nicht grenzenlos', () => {
    expect(verstaerkung(sinus(0.05))).toBeGreaterThan(1);
    expect(verstaerkung(sinus(0.0001))).toBe(12);
  });
});

describe('Sammler', () => {
  it('wirft den Vorlauf weg und hört genau nach der Dauer auf', () => {
    const sammler = new Sammler(1000, 3, 0.35);
    let zaehler = 0;
    while (!sammler.fertig) {
      sammler.nimm(Float32Array.from({ length: 128 }, () => zaehler++));
    }
    expect(sammler.werte.length).toBe(3000);
    expect(sammler.werte[0]).toBe(350);
    expect(sammler.werte[2999]).toBe(3349);
    expect(sammler.fortschritt).toBe(1);
  });

  it('nimmt nach dem Ende nichts mehr an', () => {
    const sammler = new Sammler(10, 1, 0);
    sammler.nimm(new Float32Array(50).fill(0.5));
    expect(sammler.nimm(new Float32Array(50)).length).toBe(0);
    expect(spitze(sammler.werte)).toBe(0.5);
  });
});
