import { baueSzene, stimmungUm } from './bild/szene.js';
import { baueGehoer } from './erkennen/gehoer.js';
import { texte } from './texte/index.js';
import { anzeigePegel, effektivwert, istStille } from './ton/klang.js';
import { nimmAuf } from './ton/aufnahme.js';
import { holeKontext, spiele } from './ton/wiedergabe.js';

const app = document.querySelector('#app');
const meldung = document.querySelector('#meldung');
const haupt = document.querySelector('#haupt');
const neben = document.querySelector('#neben');

// Zum Ausprobieren: ?stunde=22 an die Adresse hängen zeigt die Nacht.
const stunde = Number(new URLSearchParams(location.search).get('stunde') ?? new Date().getHours());
const szene = baueSzene({
  hinten: document.querySelector('#hinten'),
  ei: document.querySelector('#ei'),
  vorne: document.querySelector('#vorne'),
  unten: document.querySelector('#unten'),
  stimmung: stimmungUm(stunde),
});
app.dataset.grafik = szene.mit3d ? '3d' : 'einfach';
document.querySelector('meta[name=theme-color]').content = szene.himmelfarbe;
document.querySelector('#stups').addEventListener('pointerdown', (ereignis) => {
  szene.stupse(ereignis.clientX < innerWidth / 2);
});

// Das Gehör lädt schon im Hintergrund, damit es beim ersten Geräusch bereit ist.
const gehoer = baueGehoer();
gehoer.lade().catch(() => {}); // Klappt es jetzt nicht, versucht es die erste Aufnahme nochmal.

let pruefansicht = null;
if (new URLSearchParams(location.search).has('pruefen')) {
  import('./pruefansicht.js').then(async (teil) => (pruefansicht = await teil.bauePruefansicht()));
}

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
  szene.setzeZustand(zustand);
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

function zeigePegel(pegel) {
  app.style.setProperty('--pegel', pegel.toFixed(3));
  szene.setzePegel(pegel);
}

function tippeLauschen() {
  if (erklaert) return lausche();
  zeige('erklaeren', texte.erklaerung, [texte.knopf.einverstanden, lausche]);
}

async function lausche() {
  if (laufend) return;
  ton?.stopp();
  aufnahme = null;
  szene.setzeStelle(null);
  szene.vergiss();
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
        zeigePegel(pegel);
        szene.hoere(bisher, fortschritt, pegel);
        bisher = fortschritt;
      },
    });

    zeigePegel(0);
    if (istStille(ergebnis.werte)) return zeigeFehler('stille');
    await erkenne(ergebnis);
  } catch (fehler) {
    zeigeFehler(fehler.grund ?? 'unbekannt');
  } finally {
    laufend = null;
    zeigePegel(0);
  }
}

/** Entscheidet, was mit der Aufnahme passiert. Bis hier liegt sie nur im Arbeitsspeicher. */
async function erkenne(neue) {
  zeige('erkennen', texte.erkennt, [texte.knopf.erkennt]);
  let gehoert;
  try {
    gehoert = await gehoer.erkenne(neue);
  } catch (fehler) {
    // Ohne Gehör wissen wir nicht, ob eine Stimme dabei ist. Also weg damit.
    neue.werte.fill(0);
    console.error(fehler);
    return zeigeFehler('gehoer');
  }
  pruefansicht?.(gehoert, gehoer.zeiten);

  if (gehoert.art === 'stimme' || gehoert.art === 'lachen') {
    neue.werte.fill(0);
    szene.lasseFrei();
    if (gehoert.art === 'lachen') szene.freue();
    zeige(gehoert.art, texte[gehoert.art], [texte.knopf.nochmal, tippeLauschen]);
    return;
  }

  aufnahme = { ...neue, familie: gehoert.familie ?? null };
  szene.faerbe(aufnahme.familie);
  zeigeGefangen();
}

function zeigeFehler(grund) {
  szene.vergiss();
  zeige('fehler', texte.fehler[grund] ?? texte.fehler.unbekannt, [texte.knopf.lauschen, tippeLauschen]);
}

function zeigeGefangen() {
  zeige(
    'gefangen',
    texte.familie[aufnahme.familie] ?? texte.unbekannt,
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
    szene.setzeStelle(Math.min(1, (kontext.currentTime - beginn) / dieser.dauer));
    requestAnimationFrame(laeufer);
  };
  laeufer();

  await dieser.ende;
  if (ton !== dieser) return;
  ton = null;
  szene.setzeStelle(null);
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
