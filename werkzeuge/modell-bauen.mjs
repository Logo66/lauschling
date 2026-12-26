// Macht aus dem Original-YAMNet die kleinere Fassung in public/modell. Nur nötig, wenn sich das Modell ändert.
// Aufruf: node werkzeuge/modell-bauen.mjs <Ordner mit model.json und .bin-Dateien> <yamnet_class_map.csv>
// Quelle Modell:  https://www.kaggle.com/models/google/yamnet/tfJs  (Apache 2.0)
// Quelle Liste:   https://github.com/tensorflow/models/tree/master/research/audioset/yamnet
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [ordner, liste] = process.argv.slice(2);
const ziel = new URL('../public/modell/', import.meta.url);
const STUECK = 4 * 1024 * 1024;

const modell = JSON.parse(readFileSync(join(ordner, 'model.json'), 'utf8'));
const roh = Buffer.concat(
  modell.weightsManifest.flatMap((teil) => teil.paths).map((pfad) => readFileSync(join(ordner, pfad))),
);

let stelle = 0;
const teile = [];
const gewichte = modell.weightsManifest.flatMap((teil) => teil.weights).map((gewicht) => {
  const anzahl = gewicht.shape.reduce((a, b) => a * b, 1);
  const daten = roh.subarray(stelle, (stelle += anzahl * 4));
  // Die Hörformeln (features) und kleine Werte bleiben genau. Der grosse Rest braucht nur halb so viel Platz.
  const verkleinern = gewicht.dtype === 'float32' && anzahl > 1000 && !gewicht.name.includes('features');
  if (!verkleinern) {
    teile.push(daten);
    return gewicht;
  }
  const genau = new Float32Array(daten.buffer.slice(daten.byteOffset, daten.byteOffset + daten.length));
  teile.push(Buffer.from(Float16Array.from(genau).buffer));
  return { ...gewicht, quantization: { dtype: 'float16', original_dtype: 'float32' } };
});
if (stelle !== roh.length) throw new Error(`Modell passt nicht: ${stelle} statt ${roh.length} Bytes`);

rmSync(ziel, { recursive: true, force: true });
mkdirSync(ziel, { recursive: true });
const klein = Buffer.concat(teile);
const pfade = [];
for (let i = 0; i * STUECK < klein.length; i++) {
  pfade.push(`gewichte-${i + 1}.bin`);
  writeFileSync(new URL(pfade[i], ziel), klein.subarray(i * STUECK, (i + 1) * STUECK));
}
writeFileSync(
  new URL('model.json', ziel),
  JSON.stringify({ ...modell, weightsManifest: [{ paths: pfade, weights: gewichte }] }),
);

const namen = readFileSync(liste, 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((zeile) => zeile.replace(/^\d+,[^,]+,/, '').replace(/^"|"$/g, ''));
if (namen.length !== 521) throw new Error(`Geräuschliste hat ${namen.length} statt 521 Einträge`);
writeFileSync(new URL('klassen.json', ziel), JSON.stringify(namen));

copyFileSync(new URL('LIZENZ.txt', import.meta.url), new URL('LIZENZ.txt', ziel));

console.log(`Vorher ${(roh.length / 1e6).toFixed(1)} MB, nachher ${(klein.length / 1e6).toFixed(1)} MB`);
