import { texte } from './texte/index.js';
import { anzeigePegel, effektivwert, istStille } from './ton/klang.js';
import { nimmAuf } from './ton/aufnahme.js';
import { holeKontext, spiele } from './ton/wiedergabe.js';

const app = document.querySelector('#app');
const meldung = document.querySelector('#meldung');
const spur = document.querySelector('#spur');
const haupt = document.querySelector('#haupt');
const neben = document.querySelector('#neben');

const STRICHE = 36;
spur.append(...Array.from({ length: STRICHE }, () => document.createElement('i')));

let aufnahme = null; // nur im Arbeitsspeicher, beim Schliessen der App weg
let erklaert = false;
let laufend = null; // AbortController, solange gelauscht wird
let ton = null;

// Wer das Mikrofon schon erlaubt hat, muss die Erklärung nicht nochmal lesen.
navigator.permissions
  ?.query({ name: 'microphone' })
  .then((stand) => {
    erklaert ||= stand.state === 'granted';
  })
  .catch(() => {}); // Manche Browser kennen diese Frage nicht. Dann erklären wir einfach.

/** Zeigt einen Zustand an. Jeder Knopf ist [Text, was beim Antippen passiert]; ohne Aktion ist er gesperrt. */
function zeige(zustand, text, hauptKnopf, nebenKnopf) {
  app.dataset.zustand = zustand;
  meldung.textContent = text;
  belege(haupt, hauptKnopf);
  belege(neben, nebenKnopf);
}

function belege(knopf, belegung) {
  knopf.hidden = !belegung;
  if (!belegung) return;
  const [text, aktion] = belegung;
  knopf.textContent = text;
  knopf.onclick = aktion ?? null;
  knopf.disabled = !aktion;
}

function leereSpur() {
  for (const strich of spur.children) strich.className = '';
}

/** Zeichnet die Lautstärke an die Stelle, bis zu der die Aufnahme schon reicht. */
function zeichneSpur(pegel, bisher, fortschritt) {
  const von = Math.floor(bisher * STRICHE);
  const bis = Math.min(STRICHE - 1, Math.floor(fortschritt * STRICHE));
  for (let i = von; i <= bis; i++) {
    const strich = spur.children[i];
    const vorher = strich.className ? Number(strich.style.getPropertyValue('--hoehe')) : 0;
    strich.className = 'gehoert';
    strich.style.setProperty('--hoehe', Math.max(vorher, pegel).toFixed(3));
  }
}

function tippeLauschen() {
  if (erklaert) return lausche();
  zeige('erklaeren', texte.erklaerung, [texte.knopf.einverstanden, lausche]);
}

async function lausche() {
  if (laufend) return;
  ton?.stopp();
  aufnahme = null;
  leereSpur();
  laufend = new AbortController();
  const kontext = holeKontext();
  zeige('warten', erklaert ? texte.gleich : texte.warteAufErlaubnis, [texte.knopf.lauschen]);

  try {
    let bisher = 0;
    const ergebnis = await nimmAuf(kontext, {
      abbruch: laufend.signal,
      beiStart() {
        erklaert = true;
        zeige('lauschen', texte.gleich, [texte.knopf.lauscht]);
      },
      beiStueck(teil, fortschritt) {
        if (bisher === 0) meldung.textContent = texte.lauscht;
        const pegel = anzeigePegel(effektivwert(teil));
        app.style.setProperty('--pegel', pegel.toFixed(3));
        zeichneSpur(pegel, bisher, fortschritt);
        bisher = fortschritt;
      },
    });

    if (istStille(ergebnis.werte)) return zeigeFehler('stille');
    aufnahme = ergebnis;
    zeigeGefangen();
  } catch (fehler) {
    zeigeFehler(fehler.grund ?? 'unbekannt');
  } finally {
    laufend = null;
    app.style.setProperty('--pegel', 0);
  }
}

function zeigeFehler(grund) {
  leereSpur();
  zeige('fehler', texte.fehler[grund] ?? texte.fehler.unbekannt, [texte.knopf.lauschen, tippeLauschen]);
}

function zeigeGefangen() {
  zeige(
    'gefangen',
    texte.gefangen,
    [texte.knopf.anhoeren, spieleAufnahme],
    [texte.knopf.nochmal, tippeLauschen],
  );
}

async function spieleAufnahme() {
  const kontext = holeKontext();
  const dieser = spiele(kontext, aufnahme);
  ton = dieser;
  zeige('spielen', texte.spielt, [texte.knopf.stopp, dieser.stopp], [texte.knopf.nochmal, tippeLauschen]);

  const beginn = kontext.currentTime;
  const laeufer = () => {
    if (ton !== dieser) return;
    const stelle = ((kontext.currentTime - beginn) / dieser.dauer) * STRICHE;
    [...spur.children].forEach((strich, i) => strich.classList.toggle('vorbei', i < stelle));
    requestAnimationFrame(laeufer);
  };
  laeufer();

  await dieser.ende;
  if (ton !== dieser) return;
  ton = null;
  for (const strich of spur.children) strich.classList.remove('vorbei');
  if (app.dataset.zustand === 'spielen') zeigeGefangen();
}

// App im Hintergrund: Mikrofon sofort aus, Ton aus.
document.addEventListener('visibilitychange', () => {
  // Während das Handy nach der Erlaubnis fragt, melden manche Browser "versteckt". Dann nicht abbrechen.
  if (document.hidden && app.dataset.zustand !== 'warten') {
    laufend?.abort();
    ton?.stopp();
  }
});

zeige('start', texte.start, [texte.knopf.lauschen, tippeLauschen]);
