import de from './de.js';

// Für eine neue Sprache: Datei wie de.js anlegen und hier eintragen.
const sprachen = { de };

const gewuenscht = globalThis.navigator?.language?.slice(0, 2);

export const texte = sprachen[gewuenscht] ?? sprachen.de;
