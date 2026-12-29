// Um objeto, uma lista ou um número onde a API espera um texto: a resposta é um 4xx, nunca erro do servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { paraId } from '../src/erros.js';

// O primeiro nem dá para virar texto ou número: o JavaScript lança erro.
const ESTRANHOS = [{ toString: 1, valueOf: 1 }, {}, [], [[1]], 5, true, null];
const SENHA = 'senha-forte-123';

test('toda rota que lê o corpo aguenta qualquer tipo em qualquer campo', async () => {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], limites: { porEmail: 1e6, porIp: 1e6, exclusao: { tentativas: 1e6 }, confirmacoesPorIpHora: 1e6, trocasDeEmailHora: 1e6 }, limitesEmail: { porIpHora: 1e6 }, limitesApi: { leiturasPorMin: 1e6, escritasPorMin: 1e6 }, limitesFotos: { enviosPorHora: 1e6 } });
  try {
    const [chefe, ana, bia] = [await amb.pessoa('chefe'), await amb.pessoa('ana'), await amb.pessoa('bia')];
    const post = await amb.postar(bia);
    const meu = await amb.postar(ana);
    const premio = (await chefe.post('/api/admin/premios', { nome: 'Destaque', custo: 1, tipo: 'destaque', diasDestaque: 1 })).body.id;
    await ana.post(`/api/posts/${post}/curtida`);
    const rotas = [
      ['post', '/api/auth/cadastro', { nome: 'Caio', usuario: 'caio', email: 'caio@exemplo.com', senha: SENHA, aceitouTermos: true }],
      ['post', '/api/auth/entrar', { email: 'bia@exemplo.com', senha: SENHA }],
      ['post', '/api/auth/termos', { versao: 'x' }],
      ['put', '/api/auth/perfil', { nome: 'Ana', bio: 'x' }],
      ['put', '/api/auth/senha', { senhaAtual: 'x', senhaNova: 'senha-nova-789' }],
      ['post', '/api/auth/mudar-email', { senhaAtual: 'x', emailNovo: 'n@exemplo.com' }],
      ['post', '/api/auth/confirmar-email', { token: 'x' }],
      ['post', '/api/auth/esqueci-senha', { email: 'x@exemplo.com' }],
      ['post', '/api/auth/redefinir-senha', { token: 'x', senhaNova: 'senha-nova-789' }],
      ['post', '/api/conta/copia', { senha: 'x' }],
      ['put', '/api/conta/foto', { pequena: 'x', grande: 'x' }],
      ['post', '/api/previa', { url: 'https://dev.to/a/b' }],
      ['post', '/api/posts', { url: 'https://dev.to/a/b', titulo: 'Um título', descricao: 'x' }],
      ['put', `/api/posts/${meu}`, { url: 'https://dev.to/a/b', titulo: 'Um título', descricao: 'x' }],
      ['post', `/api/posts/${post}/comentarios`, { texto: 'Um comentário', repetindoHa: 1 }],
      ['post', `/api/posts/${post}/denuncias`, { motivo: 'outro', detalhe: 'x' }],
      ['post', '/api/usuarios/bia/denuncias', { motivo: 'outro', detalhe: 'x' }],
      ['post', '/api/notificacoes/lidas', { ate: 1 }],
      ['post', `/api/premios/${premio}/resgatar`, { postId: meu, chave: 'abcdefghijklmnop', custo: 1 }],
    ];
    const doAdmin = [
      ['post', '/api/admin/premios', { nome: 'Caneca', descricao: 'x', custo: 5, tipo: 'fisico', diasDestaque: 1, estoque: 1, ativo: true }],
      ['put', `/api/admin/premios/${premio}`, { nome: 'Destaque', descricao: 'x', custo: 1, tipo: 'destaque', diasDestaque: 1, estoque: 1, ativo: true }],
      ['put', '/api/admin/resgates/1', { status: 'entregue' }],
      ['put', '/api/admin/regras', { 'limites.postsPorDia': 5, 'pontos.curtir': 1 }],
    ];
    const ruins = [];
    for (const [quem, lista] of [[ana, rotas], [chefe, doAdmin]]) {
      for (const [metodo, rota, certo] of lista) {
        for (const estranho of ESTRANHOS) {
          for (const corpo of [estranho, ...Object.keys(certo).map((campo) => ({ ...certo, [campo]: estranho }))]) {
            // cada pedido com a sessão de quem pede: entrar e cadastrar trocariam o cookie
            const c = amb.cliente();
            c.cookie = quem.cookie;
            const r = await c[metodo](rota, undefined, { cru: JSON.stringify(corpo) });
            if (r.status >= 500) ruins.push(`${metodo} ${rota} ${JSON.stringify(corpo)}: ${r.status}`);
            if (/entrar|cadastro/.test(rota) && r.status < 300) quem.cookie = (await entrar(amb, quem)).cookie;
          }
        }
      }
    }
    assert.deepEqual(ruins, []);
  } finally {
    await amb.fechar();
  }
});

async function entrar(amb, quem) {
  const c = amb.cliente();
  const { email } = await amb.db.get('SELECT email FROM usuarios WHERE id = ?', [quem.id]);
  await c.post('/api/auth/entrar', { email, senha: SENHA });
  return c;
}

test('id que não é número nem texto não acha nada', () => {
  for (const v of [{ toString: 1, valueOf: 1 }, [7], true, null, undefined, '', ' ', 'abc', '1.5', -1, 0, 2 ** 31]) assert.equal(paraId(v), 0, JSON.stringify(v));
  for (const v of [7, '7']) assert.equal(paraId(v), 7);
});
