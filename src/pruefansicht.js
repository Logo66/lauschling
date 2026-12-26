// Nur zum Testen: ?pruefen=1 an die Adresse hängen. Zeigt, was das Gehör genau gehört hat.
export async function bauePruefansicht() {
  const namen = await (await fetch('modell/klassen.json')).json();
  const feld = document.createElement('pre');
  feld.className = 'pruefansicht';
  feld.textContent = 'Prüfansicht: Lausch mal!';
  document.body.append(feld);

  const zahl = (wert) => wert.toFixed(2);
  return ({ art, familie, familien, stimme, lachen, beste }, zeiten) => {
    feld.textContent = [
      `Ergebnis: ${familie ?? art}`,
      `Gehör laden ${(zeiten.laden / 1000).toFixed(1)} s, erkennen ${Math.round(zeiten.rechnen)} ms`,
      Object.entries(familien).map(([name, wert]) => `${name} ${zahl(wert)}`).join('  '),
      `stimme ${zahl(stimme)}  lachen ${zahl(lachen)}`,
      ...beste.map(({ nummer, wert }) => `  ${zahl(wert)} ${namen[nummer]}`),
    ].join('\n');
  };
}
