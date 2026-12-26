// Läuft neben der App her (Web Worker), damit die Grafik beim Rechnen nicht stockt.
import * as tf from '@tensorflow/tfjs-core';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import einfach from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';
import schnell from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';
import mehrfach from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url';
import { bewerte, ladeModell } from './rechnen.js';

setWasmPaths({
  'tfjs-backend-wasm.wasm': einfach,
  'tfjs-backend-wasm-simd.wasm': schnell,
  'tfjs-backend-wasm-threaded-simd.wasm': mehrfach,
});

let modell;

const auftraege = {
  async lade({ adresse }) {
    if (!(await tf.setBackend('wasm'))) throw new Error('Rechenteil startet nicht');
    modell = await ladeModell(adresse);
  },
  bewerte({ werte }) {
    try {
      return bewerte(modell, werte);
    } finally {
      werte.fill(0); // Es könnte eine Stimme sein. Hier bleibt nichts liegen.
    }
  },
};

self.onmessage = async ({ data: { nummer, auftrag, ...angaben } }) => {
  try {
    self.postMessage({ nummer, ergebnis: await auftraege[auftrag](angaben) });
  } catch (fehler) {
    self.postMessage({ nummer, fehler: String(fehler?.message ?? fehler) });
  }
};
