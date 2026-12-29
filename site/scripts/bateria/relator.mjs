// Relator do node --test para a bateria: uma linha JSON por teste que falhou e a contagem do arquivo no fim.
export default async function* relator(eventos) {
  for await (const { type, data } of eventos) {
    if (type === 'test:fail' && data.details?.type !== 'suite') {
      const erro = data.details?.error;
      yield `${JSON.stringify({ falhou: data.name, erro: String(erro?.cause?.message ?? erro?.message ?? erro).split('\n').slice(0, 3).join(' ').slice(0, 300) })}\n`;
    }
    if (type === 'test:summary' && !data.file) {
      const c = data.counts;
      yield `${JSON.stringify({ testes: c.tests, passaram: c.passed, falharam: c.failed + c.cancelled, pulados: c.skipped + c.todo })}\n`;
    }
  }
}
