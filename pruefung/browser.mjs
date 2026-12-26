// Prüft die fertig gebaute App in einem echten Chrome mit künstlichem Mikrofon.
// Aufruf: npm run pruefe:browser            (optional: Ordner für Bildschirmfotos dahinter)
// Veröffentlichte App prüfen: vorher die Umgebungsvariable ADRESSE auf ihre Adresse setzen.
// Ersetzt keinen Test am Handy: Mikrofon, Lautsprecher und Browser sind dort anders.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { build, createServer, preview } from 'vite';

const CHROME = [
  process.env.CHROME_PFAD,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((pfad) => pfad && existsSync(pfad));

const bilder = process.argv[2];
if (bilder) mkdirSync(bilder, { recursive: true });
const ablage = mkdtempSync(join(tmpdir(), 'lauschling-pruefung-'));

const ergebnisse = [];
function pruefe(name, ok, wert = '') {
  ergebnisse.push(ok);
  console.log(`${ok ? 'OK    ' : 'FEHLER'} ${name}${wert === '' ? '' : ` (${wert})`}`);
}

/**
 * WAV-Datei mit einem Ton, die Chrome als Mikrofon benutzt.
 * Länger als eine Aufnahme, denn beim Wiederholen der Datei entsteht eine unsaubere Nahtstelle.
 */
function schreibeWav(name, hoehe, form) {
  const rate = 48000;
  const anzahl = rate * 12;
  const daten = Buffer.alloc(44 + anzahl * 2);
  daten.write('RIFF', 0);
  daten.writeUInt32LE(daten.length - 8, 4);
  daten.write('WAVEfmt ', 8);
  daten.writeUInt32LE(16, 16);
  daten.writeUInt16LE(1, 20);
  daten.writeUInt16LE(1, 22);
  daten.writeUInt32LE(rate, 24);
  daten.writeUInt32LE(rate * 2, 28);
  daten.writeUInt16LE(2, 32);
  daten.writeUInt16LE(16, 34);
  daten.write('data', 36);
  daten.writeUInt32LE(daten.length - 44, 40);
  for (let i = 0; i < anzahl; i++) {
    daten.writeInt16LE(Math.round(hoehe * 32767 * (form ? form() : Math.sin((2 * Math.PI * 440 * i) / rate))), 44 + i * 2);
  }
  const pfad = join(ablage, name);
  writeFileSync(pfad, daten);
  return pfad;
}

async function starteChrome(name, extra) {
  const profil = join(ablage, `profil-${name}`);
  const prozess = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profil}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      '--use-fake-device-for-media-stream',
      ...extra,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const adresse = await new Promise((fertig, schief) => {
    let text = '';
    const wecker = setTimeout(() => schief(new Error('Chrome startet nicht')), 15000);
    prozess.stderr.on('data', (stueck) => {
      text += stueck;
      const treffer = text.match(/ws:\/\/127\.0\.0\.1:(\d+)/);
      if (treffer) {
        clearTimeout(wecker);
        fertig(`http://127.0.0.1:${treffer[1]}`);
      }
    });
  });
  const seiten = await (await fetch(`${adresse}/json/list`)).json();
  const draht = new WebSocket(seiten.find((s) => s.type === 'page').webSocketDebuggerUrl);
  await new Promise((fertig) => draht.addEventListener('open', fertig, { once: true }));

  let nummer = 0;
  const offen = new Map();
  const meldungen = [];
  const anfragen = [];
  draht.addEventListener('message', ({ data }) => {
    const nachricht = JSON.parse(data);
    if (nachricht.id) {
      const { fertig, schief } = offen.get(nachricht.id);
      offen.delete(nachricht.id);
      nachricht.error ? schief(new Error(nachricht.error.message)) : fertig(nachricht.result);
    } else if (nachricht.method === 'Target.attachedToTarget') {
      // Der Rechenteil (Worker) hat eigene Verbindungen. Auch die beobachten wir, von Anfang an.
      const { sessionId } = nachricht.params;
      sende('Network.enable', {}, sessionId)
        .then(() => sende('Runtime.runIfWaitingForDebugger', {}, sessionId))
        .catch((fehler) => meldungen.push(`Beobachten klappt nicht: ${fehler.message}`));
    } else if (nachricht.method === 'Network.requestWillBeSent') {
      anfragen.push(nachricht.params.request);
    } else if (nachricht.method === 'Runtime.exceptionThrown') {
      meldungen.push(nachricht.params.exceptionDetails.exception?.description ?? 'Fehler');
    } else if (nachricht.method === 'Runtime.consoleAPICalled' && nachricht.params.type === 'error') {
      meldungen.push(nachricht.params.args.map((a) => a.description ?? a.value).join(' '));
    }
  });
  const sende = (method, params = {}, sessionId = undefined) =>
    new Promise((fertig, schief) => {
      offen.set(++nummer, { fertig, schief });
      draht.send(JSON.stringify({ id: nummer, method, params, sessionId }));
    });

  await sende('Page.enable');
  await sende('Runtime.enable');
  await sende('Network.enable');
  await sende('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await sende('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 760,
    deviceScaleFactor: 1,
    mobile: true,
  });

  const rechne = async (ausdruck) => {
    const antwort = await sende('Runtime.evaluate', {
      expression: ausdruck,
      awaitPromise: true,
      returnByValue: true,
    });
    if (antwort.exceptionDetails) {
      throw new Error(antwort.exceptionDetails.exception?.description ?? 'Fehler auf der Seite');
    }
    return antwort.result.value;
  };

  return {
    meldungen,
    anfragen,
    sende,
    rechne,
    async oeffne(url) {
      await sende('Page.navigate', { url });
      await this.bis("document.readyState === 'complete'");
    },
    async bis(ausdruck, ms = 8000) {
      const ende = Date.now() + ms;
      while (Date.now() < ende) {
        if (await rechne(ausdruck).catch(() => false)) return true;
        await warte(40);
      }
      return false;
    },
    zustand(name_, ms) {
      return this.bis(`document.querySelector('#app')?.dataset.zustand === '${name_}'`, ms);
    },
    text() {
      return rechne("document.querySelector('#meldung').textContent");
    },
    async tippe(auswahl) {
      const { x, y } = await rechne(`(() => {
        const r = document.querySelector('${auswahl}').getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await sende('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      }
    },
    async foto(datei) {
      if (!bilder) return;
      const { data } = await sende('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(bilder, `${datei}.png`), Buffer.from(data, 'base64'));
    },
    async schliesse() {
      const weg = new Promise((fertig) => prozess.once('exit', fertig));
      await sende('Browser.close').catch(() => {});
      await Promise.race([weg, warte(3000).then(() => prozess.kill())]);
      draht.close();
    },
  };
}

const erlaubt = '--use-fake-ui-for-media-stream';

async function aufnehmenUndAbspielen(url) {
  const chrome = await starteChrome('normal', [
    erlaubt,
    `--use-file-for-fake-audio-capture=${schreibeWav('ton.wav', 0.2)}`,
  ]);
  try {
    // Merkt sich, was die App vom Mikrofon holt und was sie abspielt.
    await chrome.sende('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.spuren = [];
        const hole = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (wunsch) => {
          const strom = await hole(wunsch);
          window.spuren.push(...strom.getTracks());
          return strom;
        };
        const baue = BaseAudioContext.prototype.createBuffer;
        BaseAudioContext.prototype.createBuffer = function (...a) { return (window.puffer = baue.apply(this, a)); };`,
    });
    await chrome.oeffne(url);
    pruefe('Start zeigt das Ei und einen Knopf', await chrome.zustand('start'));
    pruefe('Ei wird in 3D gezeichnet', (await chrome.rechne("document.querySelector('#app').dataset.grafik")) === '3d');
    await warte(500);
    await chrome.foto('1-start');
    pruefe('Vor dem ersten Tippen bleibt das Mikrofon aus', (await chrome.rechne('spuren.length')) === 0);

    await chrome.tippe('#haupt');
    // Das künstliche Mikrofon gilt je nach Chrome schon als erlaubt, dann entfällt die Erklärung.
    if (await chrome.zustand('erklaeren', 400)) {
      await chrome.foto('2-erklaeren');
      await chrome.tippe('#haupt');
    }
    pruefe('Lauschen beginnt', await chrome.zustand('lauschen'));
    const beginn = Date.now();
    await warte(1600);
    await chrome.foto('3-lauschen');
    const pegel = await chrome.rechne("Number(document.querySelector('#app').style.getPropertyValue('--pegel'))");
    pruefe('Pegel schlägt aus', pegel > 0.3, pegel);
    pruefe('Aufnahme wird fertig', await chrome.bis("['erkennen', 'gefangen'].includes(document.querySelector('#app').dataset.zustand)"));
    const dauer = (Date.now() - beginn) / 1000;
    pruefe('Gehör gibt eine Antwort', await chrome.zustand('gefangen', 25000));
    pruefe('Prüfton ist unbekannt, aber spannend', (await chrome.text()).includes('spannend'), await chrome.text());
    pruefe('Lauschen dauert gut 3 Sekunden', dauer > 2.8 && dauer < 4.5, `${dauer.toFixed(1)} s`);
    pruefe('Mikrofon ist danach aus', await chrome.rechne("spuren.length === 1 && spuren.every((s) => s.readyState === 'ended')"));
    await chrome.foto('4-gefangen');

    await chrome.tippe('#haupt');
    pruefe('Abspielen beginnt', await chrome.zustand('spielen'));
    await warte(1200);
    await chrome.foto('5-spielen');
    const ton = await chrome.rechne(`(() => {
      const w = puffer.getChannelData(0);
      const n = puffer.sampleRate / 10;
      const hertz = [];
      for (let von = 0; von + n <= w.length; von += n) {
        let wechsel = 0;
        for (let i = von + 1; i < von + n; i++) if (w[i - 1] < 0 && w[i] >= 0) wechsel++;
        hertz.push(wechsel * 10);
      }
      return { sekunden: puffer.duration, tiefste: Math.min(...hertz), hoechste: Math.max(...hertz) };
    })()`);
    pruefe('Aufnahme ist genau 3 Sekunden lang', Math.abs(ton.sekunden - 3) < 0.001, `${ton.sekunden} s`);
    pruefe(
      'Ton ist in jedem Zehntel sauber (440 Hertz, keine Aussetzer)',
      ton.tiefste >= 430 && ton.hoechste <= 450,
      `${ton.tiefste} bis ${ton.hoechste} Hertz`,
    );
    pruefe('Nach dem Abspielen geht es weiter', await chrome.zustand('gefangen'));

    await chrome.tippe('#haupt');
    await chrome.zustand('spielen');
    await warte(300);
    await chrome.tippe('#haupt');
    pruefe('Stopp hält den Ton sofort an', await chrome.zustand('gefangen', 700));

    await chrome.tippe('#neben');
    pruefe('Nochmal lauschen geht ohne neue Erklärung', await chrome.zustand('lauschen', 2000));
    pruefe('Zweite Aufnahme wird fertig', await chrome.zustand('gefangen'));
    const fremd = chrome.anfragen.filter(({ url: ziel, method }) => /^https?:/.test(ziel) && (method !== 'GET' || new URL(ziel).host !== new URL(url).host));
    pruefe('Nichts wird verschickt, nichts von fremden Servern geladen', chrome.anfragen.some(({ url: ziel }) => ziel.endsWith('.bin')) && fremd.length === 0, `${chrome.anfragen.length} Anfragen, ${fremd.length} fremde`);
    pruefe('Keine Fehlermeldungen im Browser', chrome.meldungen.length === 0, chrome.meldungen.join(' | '));
  } finally {
    await chrome.schliesse();
  }
}

async function ohneErlaubnis(url) {
  const chrome = await starteChrome('verboten', ['--deny-permission-prompts']);
  try {
    await chrome.oeffne(url);
    await chrome.tippe('#haupt');
    pruefe('Erklärung kommt vor der Mikrofon-Frage', await chrome.zustand('erklaeren'));
    await chrome.foto('2-erklaeren');
    await chrome.tippe('#haupt');
    pruefe('Verbotenes Mikrofon: verständliche Meldung', await chrome.zustand('fehler'));
    pruefe('Meldung nennt die Einstellungen', (await chrome.rechne("document.querySelector('#meldung').textContent")).includes('Einstellungen'));
    await chrome.foto('6-verboten');
  } finally {
    await chrome.schliesse();
  }
}

async function stummesMikrofon(url) {
  const chrome = await starteChrome('stumm', [
    erlaubt,
    `--use-file-for-fake-audio-capture=${schreibeWav('stille.wav', 0)}`,
  ]);
  try {
    await chrome.oeffne(url);
    await chrome.tippe('#haupt');
    if (await chrome.zustand('erklaeren', 400)) await chrome.tippe('#haupt');
    pruefe('Stummes Mikrofon: Meldung statt leerer Aufnahme', await chrome.zustand('fehler'));
  } finally {
    await chrome.schliesse();
  }
}

/** Windows spricht einen Satz. Die App muss ihn sofort wieder freilassen. */
async function spracheWirdFreigelassen(url) {
  const datei = join(ablage, 'sprache.wav');
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Speech;
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${datei}');
    $s.Speak('Hallo, kannst du mich hören? Ich gehe jetzt an den Bach und nehme dir etwas auf. Bis später, mach es gut.'); $s.Dispose()`]);
  const chrome = await starteChrome('sprache', [erlaubt, `--use-file-for-fake-audio-capture=${datei}`]);
  try {
    await chrome.sende('Page.addScriptToEvaluateOnNewDocument', {
      source: `const alt = Float32Array.prototype.fill; window.geloescht = 0;
        Float32Array.prototype.fill = function (w, ...r) { if (w === 0 && this.length > 100000) window.geloescht++; return alt.call(this, w, ...r); };`,
    });
    await chrome.oeffne(url);
    await chrome.tippe('#haupt');
    if (await chrome.zustand('erklaeren', 400)) await chrome.tippe('#haupt');
    pruefe('Sprache wird als Stimme erkannt', await chrome.zustand('stimme', 30000), await chrome.text());
    await warte(350);
    await chrome.foto('7-stimme');
    pruefe('Text: Stimmen lasse ich wieder frei.', (await chrome.text()) === 'Stimmen lasse ich wieder frei.');
    pruefe('Aufnahme mit Stimme ist gelöscht und nicht abspielbar', (await chrome.rechne("window.geloescht === 1 && document.querySelector('#neben').hidden && !document.querySelector('#haupt').textContent.includes('Anhören')")));
  } finally {
    await chrome.schliesse();
  }
}

async function rauschenWirdErkannt(url) {
  const chrome = await starteChrome('rauschen', [erlaubt, `--use-file-for-fake-audio-capture=${schreibeWav('rauschen.wav', 0.2, () => Math.random() * 2 - 1)}`]);
  try {
    await chrome.oeffne(url);
    await chrome.tippe('#haupt');
    if (await chrome.zustand('erklaeren', 400)) await chrome.tippe('#haupt');
    pruefe('Rauschen wird erkannt und behalten', await chrome.zustand('gefangen', 30000));
    pruefe('Rauschen gilt als Wasser oder Wind', /Wasser|rauscht/.test(await chrome.text()), await chrome.text());
    pruefe('Prüfansicht zeigt Zahlen', await chrome.bis("/erkennen \\d+ ms/.test(document.querySelector('.pruefansicht')?.textContent)"), (await chrome.rechne("document.querySelector('.pruefansicht')?.textContent.split('\\n')[1]")) ?? '');
    await chrome.foto('8-rauschen');
  } finally {
    await chrome.schliesse();
  }
}

/** Rechnet die Sicherheitsstrecke mit viel zu lauten Tönen durch und misst, was herauskommt. */
async function lautstaerke(url) {
  const chrome = await starteChrome('lautstaerke', []);
  try {
    await chrome.oeffne(url);
    const messe = (hoehe) =>
      chrome.rechne(`(async () => {
        const { baueSicherung } = await import('/src/ton/wiedergabe.js');
        const ctx = new OfflineAudioContext(1, 48000, 48000);
        const ton = new OscillatorNode(ctx, { frequency: 440 });
        const laut = new GainNode(ctx, { gain: ${hoehe} });
        ton.connect(laut).connect(baueSicherung(ctx));
        ton.start(0.1);
        const werte = (await ctx.startRendering()).getChannelData(0);
        return werte.reduce((m, w) => Math.max(m, Math.abs(w)), 0);
      })()`);
    const [normal, zuLaut] = [await messe(0.8), await messe(4)];
    pruefe('Lauteste erlaubte Aufnahme übersteuert nicht', normal > 0.1 && normal < 0.95, normal.toFixed(2));
    console.log(`Info   Fünffach zu lauter Ton kommt mit Spitze ${zuLaut.toFixed(2)} heraus (über 1 = verzerrt)`);
  } finally {
    await chrome.schliesse();
  }
}

if (!CHROME) throw new Error('Kein Chrome oder Edge gefunden. Pfad in CHROME_PFAD angeben.');
let fertigeApp;
let quellen;
try {
  await build({ logLevel: 'warn' });
  // In einem Unterordner, so wie die App später auch auf dem Server liegt
  fertigeApp = await preview({ base: '/lauschling/', preview: { port: 0, strictPort: false }, logLevel: 'warn' });
  quellen = await createServer({ server: { port: 0, strictPort: false }, logLevel: 'warn' });
  await quellen.listen();
  const url = process.env.ADRESSE ?? fertigeApp.resolvedUrls.local[0];
  console.log(`Geprüft wird ${url}`);
  const laeufe = await Promise.allSettled([
    aufnehmenUndAbspielen(`${url}?stunde=12`),
    ohneErlaubnis(`${url}?stunde=22`),
    stummesMikrofon(url),
    lautstaerke(quellen.resolvedUrls.local[0]),
  ]);
  // Zweite Gruppe erst danach, damit sich nicht zu viele Browser gegenseitig bremsen
  laeufe.push(
    ...(await Promise.allSettled([
      rauschenWirdErkannt(`${url}?stunde=12&pruefen=1`),
      ...(process.platform === 'win32' ? [spracheWirdFreigelassen(`${url}?stunde=22`)] : []),
    ])),
  );
  for (const lauf of laeufe) {
    if (lauf.status === 'rejected') pruefe('Prüfung lief durch', false, lauf.reason.message);
  }
} finally {
  await fertigeApp?.close();
  await quellen?.close();
  rmSync(ablage, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
const fehler = ergebnisse.filter((ok) => !ok).length;
console.log(`\n${ergebnisse.length - fehler} von ${ergebnisse.length} Prüfungen bestanden`);
process.exit(fehler ? 1 : 0);
