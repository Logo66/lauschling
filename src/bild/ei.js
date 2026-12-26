import { ecken, punkte } from './ei-shader.js';

const WERTE = ['uGroesse', 'uZeit', 'uPegel', 'uWach', 'uStups', 'uNacht'];

function uebersetze(gl, art, text) {
  const teil = gl.createShader(art);
  gl.shaderSource(teil, text);
  gl.compileShader(teil);
  return teil;
}

/** Zeichnet das Ei mit der Grafikkarte. Gibt null zurück, wenn das Gerät das nicht kann. */
export function baueEi(flaeche) {
  const gl = flaeche.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;

  let stellen;
  function richteEin() {
    const programm = gl.createProgram();
    gl.attachShader(programm, uebersetze(gl, gl.VERTEX_SHADER, ecken));
    gl.attachShader(programm, uebersetze(gl, gl.FRAGMENT_SHADER, punkte));
    gl.linkProgram(programm);
    if (!gl.getProgramParameter(programm, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error('Ei-Grafik:', gl.getProgramInfoLog(programm));
      return false;
    }
    gl.useProgram(programm);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const ort = gl.getAttribLocation(programm, 'ort');
    gl.enableVertexAttribArray(ort);
    gl.vertexAttribPointer(ort, 2, gl.FLOAT, false, 0, 0);
    stellen = Object.fromEntries(WERTE.map((name) => [name, gl.getUniformLocation(programm, name)]));
    return true;
  }
  if (!richteEin()) return null;

  // Handys nehmen der Seite im Hintergrund manchmal die Grafik weg. Danach neu einrichten.
  let bereit = true;
  flaeche.addEventListener('webglcontextlost', (ereignis) => {
    ereignis.preventDefault();
    bereit = false;
  });
  flaeche.addEventListener('webglcontextrestored', () => {
    bereit = richteEin();
  });

  return {
    zeichne({ kante, zeit, pegel, wach, stups, nacht }) {
      if (!bereit) return;
      if (flaeche.width !== kante) flaeche.width = flaeche.height = kante;
      gl.viewport(0, 0, kante, kante);
      gl.uniform2f(stellen.uGroesse, kante, kante);
      gl.uniform1f(stellen.uZeit, zeit);
      gl.uniform1f(stellen.uPegel, pegel);
      gl.uniform1f(stellen.uWach, wach);
      gl.uniform1f(stellen.uStups, stups);
      gl.uniform1f(stellen.uNacht, nacht);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
