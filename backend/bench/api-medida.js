/** Sobe a API de verdade (src/index.js) num processo próprio e conta ao bench/concorrencia.js quanta memória ela usa. */
import '../src/index.js';

process.on('message', (m) => {
  if (m !== 'memoria') return;
  globalThis.gc?.();
  const { heapUsed, rss, external } = process.memoryUsage();
  process.send({ heapUsed, rss, external });
});
// O teste acabou ou caiu: a API não fica sozinha no ar.
process.on('disconnect', () => process.exit(0));
process.send('no-ar');
