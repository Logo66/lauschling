// Läuft im Ton-Teil des Browsers und reicht die Mikrofon-Werte in Stücken weiter.
class Lauscher extends AudioWorkletProcessor {
  constructor() {
    super();
    this.stueck = new Float32Array(1024);
    this.voll = 0;
    this.aktiv = true;
    this.port.onmessage = () => {
      this.aktiv = false;
    };
  }

  process(eingaenge) {
    const werte = eingaenge[0][0];
    if (werte) {
      for (let i = 0; i < werte.length; i++) {
        this.stueck[this.voll++] = werte[i];
        if (this.voll === this.stueck.length) {
          this.port.postMessage(this.stueck.slice());
          this.voll = 0;
        }
      }
    }
    return this.aktiv;
  }
}

registerProcessor('lauscher', Lauscher);
