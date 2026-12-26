import { baueEi } from './ei.js';
import {
  familienFarben,
  kammLinie,
  maleBlumen,
  maleBoden,
  maleHalm,
  maleHintergrund,
  stimmungen,
  streu,
} from './landschaft.js';

const HALME = 46;
const SPOREN = 26;
const HALM_PLATZ = 58; // so viel Platz bleibt zwischen Kamm und Text für kurze Halme

/** Hell am Tag, dunkel am Abend. */
export const stimmungUm = (stunde) => (stunde >= 7 && stunde < 18 ? 'tag' : 'nacht');

/**
 * Setzt das ganze Bild zusammen und hält es in Bewegung.
 * hinten, ei, vorne sind Zeichenflächen, unten ist der Bereich mit Text und Knöpfen.
 */
export function baueSzene({ hinten, ei, vorne, unten, stimmung }) {
  const farben = stimmungen[stimmung];
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  const cHinten = hinten.getContext('2d');
  const cVorne = vorne.getContext('2d');
  const eiBild = baueEi(ei);

  let mass;
  let schaerfe = Math.min(devicePixelRatio || 1, 2);
  let zustand = 'start';
  let ziel = 0;
  let pegel = 0;
  let wach = 0;
  let stups = 0;
  let stupsTempo = 0;
  let stelle = null; // beim Abspielen: 0..1
  let knospen = farben.knospen;
  let freudeSeit = null;
  let samen = []; // was beim Freilassen davonfliegt

  const halme = Array.from({ length: HALME }, (_, i) => ({
    ruhe: 9 + streu(i) * 13,
    gehoert: null, // Lautstärke an dieser Stelle der Aufnahme
    hoehe: 0,
    tempo: 0,
    leucht: 0,
  }));
  const sporen = Array.from({ length: SPOREN }, (_, i) => ({
    x: streu(i + 500),
    y: streu(i + 600),
    gross: 0.8 + streu(i + 700) * 1.8,
    zug: 0,
  }));

  function vermesse() {
    const b = innerWidth;
    const h = innerHeight;
    const kamm = Math.max(h * 0.3, unten.getBoundingClientRect().top - HALM_PLATZ);
    const kante = Math.min(b * 1.2, kamm * 1.14, 560);
    mass = { b, h, kamm, kante };

    const dichte = Math.min(devicePixelRatio || 1, 2);
    for (const [flaeche, c] of [[hinten, cHinten], [vorne, cVorne]]) {
      flaeche.width = Math.round(b * dichte);
      flaeche.height = Math.round(h * dichte);
      c.setTransform(dichte, 0, 0, dichte, 0, 0);
    }
    ei.style.width = ei.style.height = `${kante}px`;
    ei.style.left = `${(b - kante) / 2}px`;
    // Im Bild steht das Ei 15.8 % über dem unteren Rand, hier soll es knapp hinter dem Kamm stehen.
    ei.style.top = `${kamm + 14 - kante * 0.842}px`;
    maleHintergrund(cHinten, mass, farben);
  }

  function bewegeHalme(zeit) {
    const rand = 10;
    const abstand = (mass.b - rand * 2) / (HALME - 1);
    halme.forEach((halm, i) => {
      const gespielt = stelle !== null && Math.abs(i / HALME - stelle) < 0.035;
      const soll = halm.gehoert === null ? halm.ruhe : 14 + halm.gehoert * 68 + (gespielt ? 12 : 0);
      halm.tempo = (halm.tempo + (soll - halm.hoehe) * 0.14) * 0.74;
      halm.hoehe += halm.tempo;
      halm.leucht += ((gespielt ? 1 : 0) - halm.leucht) * 0.18;
      const x = rand + i * abstand;
      const wind = ruhig.matches ? 0.1 : Math.sin(zeit * 1.4 + i * 0.35) * 0.35 + (streu(i + 80) - 0.5) * 0.5;
      maleHalm(cVorne, i, x, kammLinie(x, mass), halm.hoehe, wind, halm.leucht, farben.halm, knospen);
    });
  }

  function bewegeSamen(schritt) {
    samen = samen.filter((einer) => (einer.rest -= schritt) > 0);
    for (const einer of samen) {
      einer.x += (einer.seite + Math.sin(einer.rest * 5 + einer.seite) * 14) * schritt;
      einer.y -= einer.auf * schritt;
      cVorne.globalAlpha = Math.min(1, einer.rest);
      cVorne.fillStyle = einer.farbe;
      cVorne.beginPath();
      cVorne.arc(einer.x, einer.y, einer.gross, 0, 7);
      cVorne.fill();
    }
    cVorne.globalAlpha = 1;
  }

  /** Das Ei hüpft ein paarmal und kommt zur Ruhe. */
  function huepfe(jetzt) {
    if (freudeSeit === null) return;
    const t = (jetzt - freudeSeit) / 1000;
    const hoch = t > 2.6 ? 0 : Math.abs(Math.sin(t * 6.5)) * 34 * Math.exp(-t * 1.1);
    ei.style.transform = hoch ? `translateY(${-hoch}px)` : '';
    if (!hoch && t > 2.6) freudeSeit = null;
  }

  /** Sporen schweben umher. Beim Lauschen zieht das Ei sie an. */
  function bewegeSporen(zeit, schritt) {
    const zielX = 0.5;
    const zielY = (mass.kamm - mass.kante * 0.32) / mass.h;
    sporen.forEach((spore, i) => {
      const zieht = zustand === 'lauschen' ? 0.25 + pegel : 0;
      spore.zug += (zieht - spore.zug) * 0.06;
      spore.x += (Math.sin(zeit * 0.3 + i) * 0.012 + (zielX - spore.x) * spore.zug * 1.7) * schritt;
      spore.y += (-0.012 + (zielY - spore.y) * spore.zug * 1.7) * schritt;
      const da = Math.hypot(spore.x - zielX, (spore.y - zielY) * (mass.h / mass.b)) < 0.12;
      if (spore.y < -0.02 || (da && spore.zug > 0.1)) {
        spore.x = da ? Math.round(Math.random()) : Math.random();
        spore.y = da ? Math.random() * 0.5 : mass.kamm / mass.h;
      }
      const hell = 0.35 + 0.35 * Math.sin(zeit * 1.2 + i * 1.9) + spore.zug * 0.3;
      cVorne.fillStyle = `rgba(${farben.spore}, ${Math.max(0.1, hell).toFixed(2)})`;
      cVorne.beginPath();
      cVorne.arc(spore.x * mass.b, spore.y * mass.h, spore.gross, 0, 7);
      cVorne.fill();
    });
  }

  // Schafft das Gerät das Ei nicht flüssig, rechnen wir es etwas gröber.
  let langsam = 0;
  function achteAufTempo(dauer) {
    if (dauer > 100) return; // Pause, zum Beispiel weil die App im Hintergrund war
    langsam = langsam * 0.96 + (dauer > 26 ? 0.04 : 0);
    if (langsam > 0.6 && schaerfe > 0.7) {
      schaerfe *= 0.8;
      langsam = 0;
    }
  }

  let vorher = 0;
  function bild(jetzt) {
    requestAnimationFrame(bild);
    const dauer = jetzt - vorher;
    vorher = jetzt;
    achteAufTempo(dauer);
    const schritt = Math.min(dauer, 50) / 1000;
    const zeit = ruhig.matches ? 0 : jetzt / 1000;

    if (stelle !== null) ziel = halme[Math.min(HALME - 1, Math.floor(stelle * HALME))].gehoert ?? 0;
    pegel += (ziel - pegel) * (ziel > pegel ? 0.35 : 0.1);
    wach += ((zustand === 'start' || zustand === 'fehler' ? 0 : 1) - wach) * 0.14;
    stupsTempo = (stupsTempo - stups * 0.16) * 0.92;
    stups += stupsTempo;

    huepfe(jetzt);
    eiBild?.zeichne({
      kante: Math.round(mass.kante * schaerfe),
      zeit,
      pegel: ruhig.matches ? 0 : pegel,
      wach,
      stups,
      nacht: farben.nacht,
    });

    cVorne.clearRect(0, 0, mass.b, mass.h);
    if (!eiBild) maleEinfachesEi(cVorne, mass);
    maleBlumen(cVorne, mass, farben, zeit, ruhig.matches ? 0 : pegel);
    if (!ruhig.matches) bewegeSporen(zeit, schritt);
    maleBoden(cVorne, mass, farben);
    bewegeHalme(zeit);
    bewegeSamen(schritt);
  }

  new ResizeObserver(vermesse).observe(document.body);
  vermesse();
  requestAnimationFrame(bild);

  return {
    mit3d: Boolean(eiBild),
    himmelfarbe: farben.himmel[0],
    setzeZustand(neu) {
      zustand = neu;
    },
    setzePegel(neu) {
      ziel = neu;
    },
    /** Lässt das Klanggras von bis (0..1 der Aufnahme) wachsen. */
    hoere(von, bis, laut) {
      const letzter = Math.min(HALME - 1, Math.floor(bis * HALME));
      for (let i = Math.floor(von * HALME); i <= letzter; i++) {
        halme[i].gehoert = Math.max(halme[i].gehoert ?? 0, laut);
      }
    },
    vergiss() {
      for (const halm of halme) halm.gehoert = null;
      knospen = farben.knospen;
    },
    /** Färbt das Klanggras passend zum Geräusch. */
    faerbe(familie) {
      knospen = familienFarben[familie] ?? farben.knospen;
    },
    /** Die Knospen lösen sich und fliegen davon: Diese Aufnahme gibt es nicht mehr. */
    lasseFrei() {
      halme.forEach((halm, i) => {
        if (halm.gehoert === null) return;
        const x = 10 + (i * (mass.b - 20)) / (HALME - 1);
        samen.push({
          x,
          y: kammLinie(x, mass) - halm.hoehe,
          seite: (Math.random() - 0.3) * 60,
          auf: 70 + Math.random() * 130,
          gross: 2 + Math.random() * 2.5,
          rest: 1.6 + Math.random() * 1.6,
          farbe: knospen[i % 3],
        });
      });
      this.vergiss();
    },
    freue() {
      if (!ruhig.matches) freudeSeit = performance.now();
    },
    setzeStelle(neu) {
      stelle = neu;
      if (neu === null) ziel = 0;
    },
    stupse(vonLinks) {
      stupsTempo += vonLinks ? -0.045 : 0.045;
    },
  };
}

/** Ersatz für Geräte ohne 3D-Grafik. */
function maleEinfachesEi(c, { b, kamm, kante }) {
  const r = kante * 0.24;
  const y = kamm + 14 - r * 1.18;
  const licht = c.createRadialGradient(b / 2 - r * 0.3, y - r * 0.4, r * 0.1, b / 2, y, r * 1.3);
  licht.addColorStop(0, '#fff3da');
  licht.addColorStop(0.6, '#ffc08a');
  licht.addColorStop(1, '#6fae9f');
  c.fillStyle = licht;
  c.beginPath();
  c.ellipse(b / 2, y, r, r * 1.18, 0, 0, 7);
  c.fill();
}
