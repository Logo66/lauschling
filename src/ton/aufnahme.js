import { Sammler } from './klang.js';
import { setzeTonmodus } from './wiedergabe.js';

export const DAUER = 3;
const VORLAUF = 0.35;
const GEDULD_MS = 4000; // so lange darf das Mikrofon schweigen, bevor wir abbrechen

export class AufnahmeFehler extends Error {
  constructor(grund) {
    super(grund);
    this.grund = grund;
  }
}

const gruende = {
  NotAllowedError: 'verboten',
  SecurityError: 'verboten',
  NotFoundError: 'keinMikrofon',
  NotReadableError: 'besetzt',
  AbortError: 'besetzt',
};

// Handys filtern sonst genau das weg, was wir hören wollen: Bach, Wind, Regen.
const mikrofonWunsch = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
  },
};

const geladen = new WeakMap();
function ladeWorklet(kontext) {
  if (!geladen.has(kontext)) {
    const laden = kontext.audioWorklet.addModule(`${import.meta.env.BASE_URL}aufnahme-worklet.js`);
    geladen.set(kontext, laden);
    laden.catch(() => geladen.delete(kontext));
  }
  return geladen.get(kontext);
}

/**
 * Nimmt DAUER Sekunden auf. Das Ergebnis liegt nur im Arbeitsspeicher, gespeichert wird hier nichts.
 * Das Mikrofon ist danach immer wieder aus, auch bei Fehlern.
 *
 * beiStart()                     das Mikrofon ist offen
 * beiStueck(teil, fortschritt)   neue Werte sind da
 * abbruch                        AbortSignal
 */
export async function nimmAuf(kontext, { beiStart, beiStueck, abbruch }) {
  if (!navigator.mediaDevices?.getUserMedia || !kontext.audioWorklet) {
    throw new AufnahmeFehler('unsicher');
  }

  setzeTonmodus('play-and-record');
  let strom;
  try {
    strom = await navigator.mediaDevices.getUserMedia(mikrofonWunsch);
    if (abbruch.aborted) throw new AufnahmeFehler('unterbrochen');
    await ladeWorklet(kontext);
    beiStart();
    return { werte: await sammle(kontext, strom, beiStueck, abbruch), rate: kontext.sampleRate };
  } catch (fehler) {
    if (fehler instanceof AufnahmeFehler) throw fehler;
    console.error(fehler);
    throw new AufnahmeFehler(gruende[fehler.name] ?? 'unbekannt');
  } finally {
    strom?.getTracks().forEach((spur) => spur.stop());
    setzeTonmodus('playback');
  }
}

function sammle(kontext, strom, beiStueck, abbruch) {
  const sammler = new Sammler(kontext.sampleRate, DAUER, VORLAUF);
  const quelle = kontext.createMediaStreamSource(strom);
  const lauscher = new AudioWorkletNode(kontext, 'lauscher', { numberOfOutputs: 1 });
  // Der Lauscher gibt selbst nur Stille aus. Verbunden sein muss er, damit der Browser ihn laufen lässt.
  quelle.connect(lauscher).connect(kontext.destination);

  let wecker;
  let brichAb;
  return new Promise((fertig, schiefgegangen) => {
    brichAb = () => schiefgegangen(new AufnahmeFehler('unterbrochen'));
    const stelleWecker = () => {
      clearTimeout(wecker);
      wecker = setTimeout(brichAb, GEDULD_MS);
    };

    abbruch.addEventListener('abort', brichAb);
    stelleWecker();
    lauscher.port.onmessage = ({ data }) => {
      if (sammler.fertig) return;
      stelleWecker();
      const teil = sammler.nimm(data);
      if (teil.length > 0) beiStueck(teil, sammler.fortschritt);
      if (sammler.fertig) fertig(sammler.werte);
    };
  }).finally(() => {
    clearTimeout(wecker);
    abbruch.removeEventListener('abort', brichAb);
    lauscher.port.postMessage('fertig');
    lauscher.port.onmessage = null;
    quelle.disconnect();
    lauscher.disconnect();
  });
}
