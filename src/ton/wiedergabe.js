import { verstaerkung } from './klang.js';

let kontext;

/** Muss beim ersten Mal direkt aus einem Fingertipp heraus aufgerufen werden, sonst bleibt der Ton stumm. */
export function holeKontext() {
  kontext ??= new AudioContext({ latencyHint: 'interactive' });
  if (kontext.state !== 'running') kontext.resume();
  return kontext;
}

/**
 * Nur iPhone: "playback" lässt Töne auch bei umgelegtem Stumm-Schalter zu.
 * Andere Browser kennen das nicht und brauchen es nicht.
 */
export function setzeTonmodus(modus) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = modus;
  } catch {
    // Ältere iPhones: dann gilt eben der Stumm-Schalter.
  }
}

/**
 * Sicherheitsstrecke, durch die jeder Ton muss:
 * Rumpeln weg, laute Stellen bremsen, dann Reserve nach oben lassen.
 * Der Bremser hebt Leises von sich aus etwas an, darum am Schluss der Faktor 0.65.
 */
export function baueSicherung(ziel) {
  const ohneRumpeln = new BiquadFilterNode(ziel, { type: 'highpass', frequency: 60 });
  const bremse = new DynamicsCompressorNode(ziel, {
    threshold: -8,
    knee: 4,
    ratio: 20,
    attack: 0.002,
    release: 0.15,
  });
  const reserve = new GainNode(ziel, { gain: 0.65 });
  ohneRumpeln.connect(bremse).connect(reserve).connect(ziel.destination);
  return ohneRumpeln;
}

const sicherungen = new WeakMap();
function holeSicherung(ziel) {
  if (!sicherungen.has(ziel)) sicherungen.set(ziel, baueSicherung(ziel));
  return sicherungen.get(ziel);
}

/** Spielt eine Aufnahme mit weichem Anfang und Ende. Gibt { dauer, stopp, ende } zurück. */
export function spiele(ziel, { werte, rate }) {
  const BLENDE = 0.02;
  const puffer = ziel.createBuffer(1, werte.length, rate);
  puffer.copyToChannel(werte, 0);

  const quelle = new AudioBufferSourceNode(ziel, { buffer: puffer });
  const lautstaerke = new GainNode(ziel, { gain: 0 });
  quelle.connect(lautstaerke).connect(holeSicherung(ziel));

  const start = ziel.currentTime + 0.03;
  const pegel = verstaerkung(werte);
  lautstaerke.gain.setValueAtTime(0, start);
  lautstaerke.gain.linearRampToValueAtTime(pegel, start + BLENDE);
  lautstaerke.gain.setValueAtTime(pegel, start + puffer.duration - BLENDE);
  lautstaerke.gain.linearRampToValueAtTime(0, start + puffer.duration);
  quelle.start(start);

  return {
    dauer: puffer.duration,
    ende: new Promise((fertig) => {
      quelle.onended = () => {
        lautstaerke.disconnect();
        fertig();
      };
    }),
    stopp() {
      const jetzt = ziel.currentTime;
      lautstaerke.gain.cancelScheduledValues(jetzt);
      lautstaerke.gain.setTargetAtTime(0, jetzt, 0.01);
      quelle.stop(jetzt + 0.06);
    },
  };
}
