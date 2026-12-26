import { defineConfig } from 'vite';

export default defineConfig({
  // Relative Pfade: Die App läuft so unter jeder Adresse, auch in einem Unterordner.
  base: './',
  // 127.0.0.1 statt "localhost": nur so findet das Handy die App über das USB-Kabel.
  // Von aussen ist sie damit nicht erreichbar.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { target: 'es2020' },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.js'] },
});
