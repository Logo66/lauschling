import { expect, it } from 'vitest';
import de from '../src/texte/de.js';

const alleTexte = (teil) =>
  Object.values(teil).flatMap((wert) => (typeof wert === 'string' ? [wert] : alleTexte(wert)));

it('hat nur ausgefüllte Texte in Schweizer Schreibweise', () => {
  for (const text of alleTexte(de)) {
    expect(text.trim()).not.toBe('');
    expect(text).not.toContain('ß');
  }
});
