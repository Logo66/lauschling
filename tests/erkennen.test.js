import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it } from 'vitest';
import * as tf from '@tensorflow/tfjs-core';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import { FAMILIEN, entscheide } from '../src/erkennen/familien.js';
import { bewerte, ladeModell } from '../src/erkennen/rechnen.js';
import de from '../src/texte/de.js';

const ordner = new URL('../public/modell/', import.meta.url);
const namen = JSON.parse(readFileSync(new URL('klassen.json', ordner), 'utf8'));

/** Baut eine Bewertung von Hand: für jedes Zeitfenster { Geräuschname: Wert }. */
function gehoert(...fenster) {
  const werte = new Float32Array(fenster.length * namen.length);
  fenster.forEach((eintraege, f) => {
    for (const [name, wert] of Object.entries(eintraege)) {
      const nummer = namen.indexOf(name);
      if (nummer < 0) throw new Error(`Unbekanntes Geräusch: ${name}`);
      werte[f * namen.length + nummer] = wert;
    }
  });
  return { fenster: fenster.length, klassen: namen.length, werte };
}

describe('Familien', () => {
  it.each([
    ['Stream', 'wasser'],
    ['Rain', 'wasser'],
    ['Water tap, faucet', 'wasser'],
    ['Bird', 'tier'],
    ['Dog', 'tier'],
    ['Motorcycle', 'motor'],
    ['Chainsaw', 'motor'],
    ['Knock', 'klopfen'],
    ['Church bell', 'klopfen'],
    ['Cowbell', 'klopfen'],
    ['Wind', 'wind'],
    ['Rustling leaves', 'wind'],
  ])('%s gehört zu %s', (geraeusch, familie) => {
    expect(entscheide(gehoert({ [geraeusch]: 0.7 }))).toMatchObject({ art: 'familie', familie });
  });

  it('erkennt auch ein einzelnes kurzes Klopfen', () => {
    expect(entscheide(gehoert({}, {}, { Knock: 0.6 }, {}, {}, {}))).toMatchObject({ familie: 'klopfen' });
  });

  it('zieht einen Bach dem allgemeinen Rauschen vor', () => {
    expect(entscheide(gehoert({ 'White noise': 0.68, Waterfall: 0.57 }))).toMatchObject({ familie: 'wasser' });
    expect(entscheide(gehoert({ 'White noise': 0.68 }))).toMatchObject({ familie: 'wind' });
  });

  it('gibt zu, wenn es unsicher ist', () => {
    expect(entscheide(gehoert({ Stream: 0.1, Bird: 0.08 })).art).toBe('unbekannt');
    expect(entscheide(gehoert({ Piano: 0.9 })).art).toBe('unbekannt');
  });

  it('hat für jede Familie einen Text', () => {
    expect(Object.keys(de.familie).sort()).toEqual([...FAMILIEN].sort());
  });
});

describe('Stimmen und Lachen', () => {
  it('lässt Stimmen frei, auch wenn ein anderes Geräusch viel stärker ist', () => {
    expect(entscheide(gehoert({ Stream: 0.95, Speech: 0.25 })).art).toBe('stimme');
  });

  it('lässt Stimmen frei, auch wenn sie nur kurz vorkommen', () => {
    expect(entscheide(gehoert({ Bird: 0.9 }, { Bird: 0.9, Speech: 0.3 }, { Bird: 0.9 })).art).toBe('stimme');
  });

  it.each(['Whispering', 'Shout', 'Singing', 'Children playing', 'Baby cry, infant cry', 'Radio'])(
    'behandelt %s wie eine Stimme',
    (geraeusch) => expect(entscheide(gehoert({ [geraeusch]: 0.5 })).art).toBe('stimme'),
  );

  it('freut sich über Lachen, aber Sprechen geht vor', () => {
    expect(entscheide(gehoert({ Laughter: 0.8, Speech: 0.4 })).art).toBe('lachen');
    expect(entscheide(gehoert({ Laughter: 0.4, Speech: 0.8 })).art).toBe('stimme');
  });
});

describe('YAMNet', () => {
  let modell;
  beforeAll(async () => {
    const lade = createRequire(import.meta.url);
    setWasmPaths(lade.resolve('@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm').replace(/[^\\/]+$/, ''));
    await tf.setBackend('wasm');
    const plan = JSON.parse(readFileSync(new URL('model.json', ordner), 'utf8'));
    const [{ paths, weights }] = plan.weightsManifest;
    const daten = Buffer.concat(paths.map((pfad) => readFileSync(new URL(pfad, ordner))));
    modell = await ladeModell({
      load: async () => ({
        ...plan,
        weightSpecs: weights,
        weightData: daten.buffer.slice(daten.byteOffset, daten.byteOffset + daten.length),
      }),
    });
  }, 30000);

  it('bewertet drei Sekunden Rauschen als Geräusch und nicht als Stimme', () => {
    let zahl = 7;
    const zufall = () => ((zahl = (zahl * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const bewertung = bewerte(modell, Float32Array.from({ length: 48000 }, () => zufall() * 0.2));
    expect(bewertung).toMatchObject({ fenster: 6, klassen: 521 });
    const ergebnis = entscheide(bewertung);
    expect(ergebnis.art).toBe('familie');
    expect(['wasser', 'wind']).toContain(ergebnis.familie);
    expect(ergebnis.stimme).toBeLessThan(0.1);
  });

  it('hält Stille nicht für etwas anderes', () => {
    expect(entscheide(bewerte(modell, new Float32Array(48000))).art).toBe('unbekannt');
  });
});
