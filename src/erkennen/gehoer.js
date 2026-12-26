import { aufRate, verstaerkung } from '../ton/klang.js';
import { entscheide } from './familien.js';

const RATE = 16000;

/** Das Gehör des Lauschlings. Es rechnet nur auf dem Gerät, keine Aufnahme geht ins Internet. */
export function baueGehoer() {
  let arbeiter;
  let laden;
  let nummer = 0;
  const offen = new Map();
  const zeiten = { laden: null, rechnen: null };

  function frage(auftrag, angaben, mitgeben = []) {
    return new Promise((fertig, schiefgegangen) => {
      offen.set(++nummer, { fertig, schiefgegangen });
      arbeiter.postMessage({ nummer, auftrag, ...angaben }, mitgeben);
    });
  }

  function starte() {
    arbeiter = new Worker(new URL('./arbeiter.js', import.meta.url), { type: 'module' });
    arbeiter.onmessage = ({ data }) => {
      const wartend = offen.get(data.nummer);
      offen.delete(data.nummer);
      if (data.fehler) wartend.schiefgegangen(new Error(data.fehler));
      else wartend.fertig(data.ergebnis);
    };
    arbeiter.onerror = (ereignis) => {
      for (const { schiefgegangen } of offen.values()) schiefgegangen(new Error(ereignis.message));
      offen.clear();
    };
  }

  /** Lädt das Gehör (8 MB). Klappt es nicht, versucht es der nächste Aufruf neu. */
  function lade() {
    laden ??= (async () => {
      const beginn = performance.now();
      starte();
      await frage('lade', { adresse: new URL('modell/model.json', document.baseURI).href });
      zeiten.laden = performance.now() - beginn;
    })().catch((fehler) => {
      laden = null;
      arbeiter?.terminate();
      throw fehler;
    });
    return laden;
  }

  return {
    lade,
    zeiten,
    async erkenne({ werte, rate }) {
      await lade();
      const beginn = performance.now();
      // Leise Aufnahmen anheben: YAMNet hat mit normal lauten Geräuschen gelernt.
      const pegel = verstaerkung(werte);
      const kopie = aufRate(werte, rate, RATE).map((wert) => wert * pegel);
      const bewertung = await frage('bewerte', { werte: kopie }, [kopie.buffer]);
      zeiten.rechnen = performance.now() - beginn;
      return entscheide(bewertung);
    },
  };
}
