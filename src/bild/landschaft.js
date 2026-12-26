// Malt alles rund um das Ei: Himmel, Hügel, Horchblumen, Klanggras und schwebende Sporen.

export const stimmungen = {
  tag: {
    nacht: 0,
    himmel: ['#63c4c4', '#b9e4c6', '#ffe09a', '#ff9f78'],
    gestirn: '#fff6dc',
    huegel: ['#a9cdb4', '#6fae9f', '#38837d'],
    boden: ['#1f6660', '#0f3f42', '#0a2e34'],
    halm: '#4fae93',
    knospen: ['#ff7a5c', '#ffd36a', '#ffa987'],
    blume: ['#ff6f55', '#ffc27a', '#7c2338'],
    stiel: '#1f6f66',
    spore: '255, 250, 225',
  },
  nacht: {
    nacht: 1,
    himmel: ['#04121f', '#0a3047', '#1f5f6b', '#e07d58'],
    gestirn: '#ffe9c4',
    huegel: ['#35565c', '#1f444c', '#12343d'],
    boden: ['#12444a', '#092a32', '#061d25'],
    halm: '#2f8f82',
    knospen: ['#ff8a68', '#ffdc86', '#8ff0d2'],
    blume: ['#e2583f', '#ffb067', '#4a1430'],
    stiel: '#195a57',
    spore: '255, 226, 160',
  },
};

/** Jede Familie färbt das Klanggras anders. */
export const familienFarben = {
  wasser: ['#5cc8ff', '#b4f0ff', '#8fb8ff'],
  tier: ['#b9ec63', '#ffe36e', '#7fe0a0'],
  motor: ['#ff5a36', '#ffae35', '#ff8a5c'],
  klopfen: ['#ffd84f', '#d9b3ff', '#fff0b8'],
  wind: ['#ffffff', '#d6e4ff', '#ecdcff'],
};

/** Immer gleicher Zufall: dieselbe Zahl gibt dasselbe Ergebnis, damit nichts herumspringt. */
export const streu = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

const huegelLinie = (x, i) =>
  Math.sin(x * (2.1 + i * 0.9) + i * 2.4) * 0.5 + Math.sin(x * (4.7 + i * 1.3) + i * 5.1) * 0.22;

/** Der ruhige Teil. Wird nur neu gemalt, wenn sich die Bildschirmgrösse ändert. */
export function maleHintergrund(c, { b, h, kamm }, farben) {
  const himmel = c.createLinearGradient(0, 0, 0, kamm + 20);
  [0, 0.42, 0.74, 1].forEach((ort, i) => himmel.addColorStop(ort, farben.himmel[i]));
  c.fillStyle = himmel;
  c.fillRect(0, 0, b, h);

  if (farben.nacht) {
    for (let i = 0; i < 70; i++) {
      c.globalAlpha = 0.25 + streu(i + 300) * 0.6;
      c.fillStyle = '#fff4dc';
      c.beginPath();
      c.arc(streu(i) * b, streu(i + 100) * kamm * 0.62, 0.5 + streu(i + 200) * 1.1, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // Grosse Scheibe hinter dem Ei
  const r = Math.min(b * 0.4, kamm * 0.38);
  const mitte = [b * 0.57, kamm * 0.5];
  const hof = c.createRadialGradient(...mitte, r * 0.7, ...mitte, r * (farben.nacht ? 1.45 : 2.1));
  hof.addColorStop(0, farben.nacht ? 'rgba(255, 214, 150, 0.30)' : 'rgba(255, 250, 220, 0.75)');
  hof.addColorStop(1, 'rgba(255, 230, 180, 0)');
  c.fillStyle = hof;
  c.fillRect(0, 0, b, kamm + 40);
  c.globalAlpha = farben.nacht ? 0.88 : 0.8;
  c.fillStyle = farben.gestirn;
  c.beginPath();
  c.arc(...mitte, r, 0, 7);
  c.fill();
  c.globalAlpha = 1;

  farben.huegel.forEach((farbe, i) => {
    const grund = kamm - 78 + i * 34;
    const hoch = 42 - i * 6;
    const y = (x) => grund - huegelLinie(x / b + i * 0.37, i) * hoch;
    if (i < 2) {
      // Riesige Horchtrichter am Horizont
      for (const [ort, gross, seite] of i ? [[0.93, 50, -1]] : [[0.1, 62, 1], [0.27, 34, 1]]) {
        trichter(c, b * ort, y(b * ort) + 6, gross, seite * 0.5, 0.5, {
          stiel: farbe,
          blume: [farbe, farbe, farben.huegel[i + 1]],
        });
      }
    }
    const verlauf = c.createLinearGradient(0, grund - hoch, 0, grund + 90);
    verlauf.addColorStop(0, farbe);
    verlauf.addColorStop(1, farben.huegel[Math.min(i + 1, 2)]);
    c.fillStyle = verlauf;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= b + 6; x += 6) c.lineTo(x, y(x));
    c.lineTo(b, h);
    c.fill();
  });

  koernen(c, b, h);
}

/** Feines Korn über alles, damit die Farbverläufe weich bleiben. */
function koernen(c, b, h) {
  const kachel = document.createElement('canvas');
  kachel.width = kachel.height = 128;
  const k = kachel.getContext('2d');
  const daten = k.createImageData(128, 128);
  for (let i = 0; i < daten.data.length; i += 4) {
    daten.data.fill(Math.random() * 255, i, i + 3);
    daten.data[i + 3] = 6;
  }
  k.putImageData(daten, 0, 0);
  c.fillStyle = c.createPattern(kachel, 'repeat');
  c.fillRect(0, 0, b, h);
}

/** Horchblume: Stiel mit Trichter. neigung > 0 schaut nach rechts, offen (0..1) ist die Weite. */
function trichter(c, x, y, hoehe, neigung, offen, { stiel, blume }) {
  const kopfX = x + neigung * hoehe * 0.25;
  const kopfY = y - hoehe * 0.72;
  c.lineCap = 'round';
  c.strokeStyle = stiel;
  c.lineWidth = Math.max(2, hoehe * 0.055);
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x - neigung * hoehe * 0.3, y - hoehe * 0.45, kopfX, kopfY);
  c.stroke();

  const lang = hoehe * 0.42;
  const weit = hoehe * (0.17 + offen * 0.1);
  c.save();
  c.translate(kopfX, kopfY);
  c.rotate(-Math.PI / 2 + neigung * 1.5);
  const haut = c.createLinearGradient(0, 0, lang, 0);
  haut.addColorStop(0, stiel);
  haut.addColorStop(0.35, blume[0]);
  haut.addColorStop(1, blume[1]);
  c.fillStyle = haut;
  c.beginPath();
  c.moveTo(-2, -hoehe * 0.03);
  c.bezierCurveTo(lang * 0.6, -hoehe * 0.04, lang * 0.75, -weit * 0.55, lang, -weit);
  c.ellipse(lang, 0, weit * 0.42, weit, 0, -Math.PI / 2, Math.PI / 2);
  c.bezierCurveTo(lang * 0.75, weit * 0.55, lang * 0.6, hoehe * 0.04, -2, hoehe * 0.03);
  c.fill();
  c.fillStyle = blume[2];
  c.beginPath();
  c.ellipse(lang, 0, weit * 0.31, weit * 0.84, 0, 0, 7);
  c.fill();
  c.restore();
}

const BLUMEN = [
  { ort: 0.09, hoehe: 112, blick: 0.55 },
  { ort: 0.2, hoehe: 66, blick: 0.4 },
  { ort: 0.92, hoehe: 92, blick: -0.6 },
];

export function maleBlumen(c, { b, kamm }, farben, zeit, pegel) {
  for (const [i, blume] of BLUMEN.entries()) {
    const wiegen = Math.sin(zeit * 0.9 + i * 2) * 0.05;
    const neigung = blume.blick * (1 + pegel * 0.35) + wiegen;
    trichter(c, b * blume.ort, kamm + 14, blume.hoehe * (1 + pegel * 0.08), neigung, pegel, farben);
  }
}

export const kammLinie = (x, { b, kamm }) => kamm + 14 * ((x / b) * 2 - 1) ** 2;

export function maleBoden(c, mass, farben) {
  const { b, h, kamm } = mass;
  const verlauf = c.createLinearGradient(0, kamm, 0, h);
  verlauf.addColorStop(0, farben.boden[0]);
  verlauf.addColorStop(0.3, farben.boden[1]);
  verlauf.addColorStop(1, farben.boden[2]);
  c.fillStyle = verlauf;
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= b + 8; x += 8) c.lineTo(x, kammLinie(x, mass));
  c.lineTo(b, h);
  c.fill();
}

/** Ein Halm Klanggras. leucht (0..1) = gerade gehört oder gerade abgespielt. */
export function maleHalm(c, i, x, y, hoehe, wind, leucht, farbe, knospen) {
  const spitzeX = x + wind * hoehe * 0.3;
  const spitzeY = y - hoehe;
  const knospe = knospen[Math.floor(streu(i + 40) * 3)];

  c.fillStyle = farbe;
  c.beginPath();
  c.moveTo(x - 1.9, y + 5);
  c.quadraticCurveTo(x - 1.4, y - hoehe * 0.55, spitzeX, spitzeY);
  c.quadraticCurveTo(x + 1.8, y - hoehe * 0.5, x + 1.9, y + 5);
  c.fill();

  if (hoehe < 24) return;
  const r = Math.min(4.6, 1.4 + hoehe * 0.04) * (1 + leucht * 0.45);
  c.fillStyle = knospe;
  c.globalAlpha = 0.16 + leucht * 0.32;
  c.beginPath();
  c.arc(spitzeX, spitzeY, r * 2.6, 0, 7);
  c.fill();
  c.globalAlpha = 1;
  c.beginPath();
  c.arc(spitzeX, spitzeY, r, 0, 7);
  c.fill();
}
