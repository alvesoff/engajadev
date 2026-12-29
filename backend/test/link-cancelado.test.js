// Link de senha nova que foi cancelado sem ter sido usado (por outro mais novo): não cria senha, não diz que criou e não serve
// para testar senhas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';

const tokenDo = (m) => new URLSearchParams(new URL(m.texto.match(/https:\/\/\S+/)[0]).hash.slice(1)).get('token');
const SENHA = 'senha-forte-123';

test('link cancelado responde sempre a mesma recusa, com a senha que já vale e com qualquer outra', async () => {
  const amb = await criarAmbiente({});
  try {
    const ana = await amb.pessoa('ana');
    const c = amb.cliente();
    await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
    const [cancelado] = await amb.emails();
    await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
    await amb.emails();
    const criar = (senhaNova) => c.post('/api/auth/redefinir-senha', { token: tokenDo(cancelado), senhaNova });
    const errada = await criar('errada-numero-0');
    assert.deepEqual([errada.status, errada.body.campo], [400, 'token']);
    const certa = await criar(SENHA);
    assert.deepEqual([certa.status, certa.body], [errada.status, errada.body]);
    assert.equal((await ana.get('/api/auth/eu')).status, 200, 'nada mudou na conta');
    assert.equal((await c.get('/api/auth/eu')).status, 401);
  } finally {
    await amb.fechar();
  }
});
