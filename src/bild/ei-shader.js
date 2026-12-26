// Kleines Programm für die Grafikkarte. Es rechnet für jeden Bildpunkt aus, wie Licht auf das Ei fällt.
// Alles entsteht aus Formeln, es gibt keine fertigen Bilder.

export const ecken = `
attribute vec2 ort;
void main() { gl_Position = vec4(ort, 0.0, 1.0); }
`;

export const punkte = `
precision highp float;

uniform vec2 uGroesse;
uniform float uZeit;
uniform float uPegel;   // Lautstärke 0..1
uniform float uWach;    // 0 = schläft, 1 = Augen offen
uniform float uStups;   // Wackeln nach dem Antippen
uniform float uNacht;   // 0 = Tag, 1 = Nacht

const float BODEN = -0.93;
const float PI = 3.14159265;

float weichMin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

mat2 dreh(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float zufall(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

// Halber Ring, offen nach unten (richtung = 1) oder nach oben (richtung = -1)
float halbring(vec3 p, float radius, float dicke, float richtung) {
  p.y *= richtung;
  float k = p.y > 0.0 ? length(p.xy) : abs(p.x);
  return sqrt(max(dot(p, p) + radius * radius - 2.0 * radius * k, 0.0)) - dicke;
}

// Verformt den Raum: Das Ei steht am Boden, lehnt sich und wird bei lauten Geräuschen breit.
vec3 biege(vec3 p) {
  p.y -= BODEN;
  p.xy *= dreh(uStups + sin(uZeit * 0.7) * 0.025);
  p.y /= 1.0 - 0.07 * uPegel;
  p.xz /= 1.0 + 0.08 * uPegel;
  p.y += BODEN;
  return p;
}

float schale(vec3 p) {
  p.y += 0.15;
  float breit = 0.66 * (1.0 - 0.2 * p.y);
  return (length(vec3(p.x / breit, p.y / 0.78, p.z / breit)) - 1.0) * 0.58;
}

// Eingerollter Trieb, mit dem das Ei horcht. Er richtet sich bei Geräuschen auf.
float trieb(vec3 p) {
  p -= vec3(-0.05, 0.56, 0.0);
  p.xy *= dreh(0.22 - uPegel * 0.42 + sin(uZeit * 1.1) * 0.05);
  p.y /= 1.0 + uPegel * 0.16;
  float y = 0.26;
  vec3 s = p;
  s.y -= clamp(s.y, -0.12, y);
  float d = length(s) - mix(0.085, 0.066, smoothstep(0.0, y, p.y));
  d = min(d, halbring(p - vec3(0.23, y, 0.0), 0.23, 0.064, 1.0));
  d = weichMin(d, halbring(p - vec3(0.30, y, 0.0), 0.16, 0.055, -1.0), 0.03);
  d = weichMin(d, halbring(p - vec3(0.225, y, 0.0), 0.085, 0.045, 1.0), 0.03);
  d = weichMin(d, length(p - vec3(0.31, y - 0.01, 0.0)) - 0.062 - uPegel * 0.02, 0.04);
  return d * 0.9;
}

float welt(vec3 p) {
  p = biege(p);
  return weichMin(schale(p), trieb(p), 0.12);
}

vec3 richtungDerFlaeche(vec3 p) {
  vec2 e = vec2(0.0015, -0.0015);
  return normalize(e.xyy * welt(p + e.xyy) + e.yyx * welt(p + e.yyx) +
                   e.yxy * welt(p + e.yxy) + e.xxx * welt(p + e.xxx));
}

// Sprenkel: x = wie stark, y = welche Farbe
vec2 sprenkel(vec3 p) {
  p *= 3.6;
  vec3 zelle = floor(p);
  vec2 treffer = vec2(0.0);
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++) {
    vec3 n = zelle + vec3(float(x), float(y), float(z));
    float a = zufall(n);
    vec3 mitte = n + 0.5 + 0.38 * (vec3(a, zufall(n + 7.1), zufall(n + 13.7)) * 2.0 - 1.0);
    float r = mix(0.07, 0.40, a);
    float s = smoothstep(r, r - 0.07, length(p - mitte));
    if (s > treffer.x) treffer = vec2(s, zufall(n + 21.3));
  }
  return treffer;
}

float keule(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  float h = clamp(dot(p - a, b - a) / dot(b - a, b - a), 0.0, 1.0);
  return length(p - mix(a, b, h)) - mix(ra, rb, h * h);
}

// Das Kleine im Ei: ein runder Tropfen mit zwei Trichterohren. x = Umriss, y = helles Gesicht, z = Wangen
vec3 bewohner(vec2 q) {
  q -= vec2(sin(uZeit * 0.5) * 0.02, sin(uZeit * 1.3) * 0.012 - 0.12);
  vec2 s = vec2(abs(q.x), q.y);
  float breit = 0.265 - 0.10 * smoothstep(-0.20, 0.30, q.y);
  float d = (length(vec2(q.x / breit, (q.y + 0.10) / 0.32)) - 1.0) * 0.22;
  // Die Ohren hängen im Schlaf und stellen sich beim Horchen auf.
  float auf = uWach * 0.75 + uPegel * 0.25;
  float zuck = sin(uZeit * 2.1 + q.x * 3.0) * 0.010;
  vec2 knick = mix(vec2(0.27, 0.20), vec2(0.20, 0.27), auf);
  vec2 ende = mix(vec2(0.37, 0.02), vec2(0.30, 0.43), auf) + zuck;
  d = weichMin(d, keule(s, vec2(0.10, 0.11), knick, 0.035, 0.038), 0.06);
  d = weichMin(d, keule(s, knick, ende, 0.036, 0.088 + uPegel * 0.02), 0.03);

  float blinzeln = smoothstep(0.0, 0.05, abs(fract(uZeit * 0.23) - 0.5));
  float offen = mix(0.13, 1.0 + uPegel * 0.25, uWach * blinzeln);
  vec2 blick = vec2(sin(uZeit * 0.9) * 0.02, sin(uZeit * 0.6) * 0.012) * uWach;
  vec2 g = vec2(abs(q.x - blick.x), q.y + 0.045 - blick.y);
  vec2 a = g - vec2(0.098, 0.0);
  // Geschlossene Augen hängen als kleiner Bogen nach unten.
  a.y -= (1.0 - uWach) * a.x * a.x * 7.0;
  float auge = length(a / vec2(1.0, offen)) - 0.05;
  float hell = smoothstep(0.012, -0.012, auge * min(offen * 1.6, 1.0));
  // Pupille mit Lichtpunkt, damit der Blick lebendig wird
  vec2 o = vec2(q.x - blick.x - sign(q.x) * 0.098, a.y) - blick * 0.6;
  float pupille = smoothstep(0.034, 0.024, length(o)) * uWach;
  pupille *= 1.0 - smoothstep(0.014, 0.008, length(o - vec2(-0.010, 0.012)));
  hell *= 1.0 - pupille;
  // Mund: schläft als Strich, staunt bei lauten Geräuschen
  vec2 m = g + vec2(0.0, 0.075);
  m.y -= m.x * m.x * 9.0;
  float mund = abs(length(m / vec2(0.034, 0.006 + uPegel * 0.03)) - 0.6) * 0.012;
  hell = max(hell, smoothstep(0.009, 0.002, mund) * step(g.x, 0.036) * 0.75);
  float wange = smoothstep(0.055, 0.0, length((g - vec2(0.158, -0.062)) * vec2(1.0, 1.35)));
  return vec3(smoothstep(0.034, -0.034, d), hell, wange);
}

void main() {
  vec2 uv = (gl_FragCoord.xy / uGroesse * 2.0 - 1.0) * 1.36;
  float punkt = 2.72 / uGroesse.y;

  vec3 auge = vec3(0.0, 0.4, 6.5);
  vec3 strahl = normalize(vec3(uv, 0.0) - auge);

  float t = 5.2, naechstes = 10.0, tNah = t;
  for (int i = 0; i < 56; i++) {
    float d = welt(auge + strahl * t);
    if (d < naechstes) { naechstes = d; tNah = t; }
    if (d < 0.001 || t > 7.8) break;
    t += d;
  }

  vec3 glut = mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.64, 0.34), uNacht);
  float deckung = 1.0 - smoothstep(0.0, punkt * 1.6, naechstes);
  float schein = exp(-max(naechstes, 0.0) * 5.0) * (uPegel * 0.42 + uNacht * 0.24);
  schein *= smoothstep(1.36, 0.95, length(uv));

  if (deckung <= 0.0) {
    gl_FragColor = vec4(glut * schein, schein * 0.35);
    return;
  }

  vec3 p = auge + strahl * tNah;
  vec3 n = richtungDerFlaeche(p);
  vec3 q = biege(p);
  float istTrieb = smoothstep(-0.02, 0.05, schale(q) - trieb(q));

  vec3 sonne = normalize(vec3(-0.55, 0.75, 0.6));
  float hell = clamp(dot(n, sonne) * 0.6 + 0.4, 0.0, 1.0);
  float kante = pow(1.0 - max(dot(n, -strahl), 0.0), 2.6);
  float glanz = pow(max(dot(reflect(strahl, n), sonne), 0.0), 48.0);
  float schimmer = pow(max(dot(reflect(strahl, n), sonne), 0.0), 7.0);

  vec3 licht = mix(vec3(1.06, 1.0, 0.92), vec3(0.62, 0.74, 0.92), uNacht);
  vec3 himmel = mix(vec3(0.36, 0.48, 0.50), vec3(0.12, 0.20, 0.30), uNacht);
  vec3 randlicht = mix(vec3(1.0, 0.80, 0.56), vec3(1.0, 0.66, 0.46), uNacht);

  // Schale: Perlmutt, das je nach Blickwinkel zwischen Creme, Mint und Rosa wechselt
  vec3 perl = mix(vec3(0.36, 0.78, 0.72), vec3(1.0, 0.86, 0.68), smoothstep(-0.95, 0.35, q.y + q.x * 0.45));
  perl = mix(perl, vec3(1.0, 0.70, 0.66), kante * 0.65);
  vec2 fleck = sprenkel(q);
  vec3 fleckFarbe = mix(vec3(0.98, 0.42, 0.32), vec3(0.10, 0.42, 0.44), step(0.45, fleck.y));

  // Durchscheinen: in der Mitte warm, davor der Umriss des Kleinen
  vec3 mitte = auge + strahl * dot(-auge, strahl);
  vec3 wer = bewohner(biege(mitte).xy);
  float innen = pow(max(dot(n, -strahl), 0.0), mix(1.7, 1.25, uNacht));
  float leuchten = mix(0.58, 0.86, uNacht) + 0.04 * sin(uZeit * 1.3) + uPegel * 0.25;
  perl = mix(perl, fleckFarbe, fleck.x * 0.85 * (1.0 - wer.x * innen));
  vec3 farbe = perl * (himmel + licht * hell * 0.62);
  vec3 kerze = mix(glut, vec3(1.0, 0.84, 0.52), innen * innen * (0.5 + uPegel * 0.4));
  farbe = mix(farbe, kerze, innen * min(leuchten, 1.0) * (1.0 - fleck.x * 0.5));
  vec3 schatten = mix(vec3(0.17, 0.15, 0.29), vec3(0.42, 0.20, 0.33), smoothstep(-0.55, 0.25, mitte.y));
  farbe = mix(farbe, schatten, wer.x * smoothstep(0.1, 0.6, innen) * 0.86);
  farbe = mix(farbe, vec3(1.0, 0.42, 0.36), wer.z * wer.x * innen * 0.75);
  farbe = mix(farbe, vec3(1.0, 0.95, 0.76) * (1.0 + uPegel * 0.3), wer.y * smoothstep(0.1, 0.6, innen));

  // Trieb: samtig, unten grün, an der Spitze glühend
  vec3 samt = mix(vec3(0.10, 0.46, 0.42), vec3(1.0, 0.45, 0.32), smoothstep(0.62, 1.02, q.y));
  vec3 triebFarbe = samt * (himmel + licht * hell * 0.85) + samt * kante * 0.7;
  float spitze = smoothstep(0.17, 0.0, length(q.xy - vec2(0.25, 0.82)));
  triebFarbe += glut * spitze * (0.25 + uPegel * 0.8 + uNacht * 0.3);
  farbe = mix(farbe, triebFarbe, istTrieb);

  farbe += licht * (glanz * 0.7 + schimmer * 0.10) * (1.0 - istTrieb * 0.65);
  farbe += randlicht * kante * smoothstep(-0.9, 0.5, p.y) * 0.5;
  farbe *= mix(0.5, 1.0, smoothstep(BODEN - 0.02, BODEN + 0.42, p.y));

  // Feines Korn, damit Farbverläufe nicht streifig werden
  farbe += (zufall(vec3(gl_FragCoord.xy, 3.0)) - 0.5) * 0.016;

  farbe = clamp(farbe, 0.0, 1.0);
  gl_FragColor = vec4(farbe * deckung + glut * schein * (1.0 - deckung), deckung + schein * 0.35 * (1.0 - deckung));
}
`;
