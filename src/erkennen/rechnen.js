import * as tf from '@tensorflow/tfjs-core';
import { loadGraphModel } from '@tensorflow/tfjs-converter';

export const RATE = 16000; // so viele Werte pro Sekunde erwartet YAMNet

/** quelle: Adresse von model.json oder ein eigener Lader (für die Tests). */
export async function ladeModell(quelle) {
  const modell = await loadGraphModel(quelle);
  bewerte(modell, new Float32Array(RATE)); // einmal leer rechnen, dann ist das erste echte Mal schneller
  return modell;
}

/** Bewertet eine Aufnahme. Ergebnis: für jedes Zeitfenster ein Wert (0 bis 1) pro Geräusch. */
export function bewerte(modell, werte) {
  return tf.tidy(() => {
    const punkte = modell.execute({ waveform: tf.tensor1d(werte) }, 'Identity');
    const [fenster, klassen] = punkte.shape;
    return { fenster, klassen, werte: punkte.dataSync().slice() };
  });
}
