import { describe, it, expect } from 'vitest';
import { problema } from '../../scripts/conferir-termos.mjs';

describe('npm run termos: texto novo exige data nova', () => {
  const registro = { versao: '2026-12-18', impressao: 'a' };
  it.each([
    ['nada mudou', '2026-12-18', 'a', null],
    ['texto novo com a mesma data', '2026-12-18', 'b', /a data continua 2026-12-18/],
    ['texto novo com data nova, sem registrar', '2027-01-10', 'b', /ainda não foi registrada/],
    ['data voltou', '2026-12-01', 'b', /mais antiga/],
  ])('%s', (_, versao, impressao, esperado) => {
    const p = problema(registro, { versao, impressao });
    if (esperado) expect(p).toMatch(esperado);
    else expect(p).toBeNull();
  });
});
