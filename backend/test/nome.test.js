// O nome que a pessoa escolhe aparece no site e nos e-mails: sem letra invisível, sem quebra de linha, sem texto invertido e sem link.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { emailConfirmarEmailNovo } from '../src/emails.js';

async function com(fn) {
  const amb = await criarAmbiente();
  try {
    let n = 0;
    const cadastrar = (nome) => amb.cliente().post('/api/auth/cadastro', { nome, usuario: `pessoa${++n}`, email: `pessoa${n}@exemplo.com`, senha: 'senha-forte-123', aceitouTermos: true });
    const ana = await amb.pessoa('ana');
    await fn({ cadastrar, editar: (nome) => ana.put('/api/auth/perfil', { nome, bio: '' }) });
  } finally {
    await amb.fechar();
  }
}

describe('nome no cadastro e no perfil', () => {
  test('o que não se vê sai, e a quebra de linha vira espaço', () =>
    com(async ({ cadastrar, editar }) => {
      const casos = {
        'Ana\nSouza': 'Ana Souza',
        'Ana \t\r\n  Souza': 'Ana Souza',
        'Ana\u2028Souza': 'Ana Souza',
        'A\u200bna\u2060 Sou\u00adza\ufeff': 'Ana Souza',
        '\u202eazuoS anA\u202c': 'azuoS anA',
        '\u2067Ana\u2069 \u200fSouza\u200e': 'Ana Souza',
        'A\u200dna\u200c Souza\u200d': 'Ana Souza',
        'Ana\u0007 Souza\u0085': 'Ana Souza',
      };
      for (const [nome, certo] of Object.entries(casos)) {
        for (const fazer of [cadastrar, editar]) {
          const r = await fazer(nome);
          assert.deepEqual([r.status, r.body.nome], [r.status === 201 ? 201 : 200, certo], JSON.stringify(nome));
        }
      }
    }));

  test('só com o que não se vê, é como não ter nome', () =>
    com(async ({ cadastrar, editar }) => {
      for (const nome of ['\u200b\u200b\u200b', '\u3164\u3164', '\u2800\u2800\u2800', '\u200d\u200c\u200d', '\u0301\u0301']) {
        for (const fazer of [cadastrar, editar]) {
          const r = await fazer(nome);
          assert.deepEqual([r.status, r.body.erro, r.body.campo], [400, 'Informe seu nome.', 'nome'], JSON.stringify(nome));
        }
      }
    }));

  test('link não entra', () =>
    com(async ({ cadastrar, editar }) => {
      for (const nome of ['http://golpe.com', 'Ana https://golpe.com/x', 'www.golpe.com', 'Ganhe em WWW.golpe.com', 'golpe.com/premio', 'Clique: ftp://golpe.com']) {
        for (const fazer of [cadastrar, editar]) {
          const r = await fazer(nome);
          assert.deepEqual([r.status, r.body.erro, r.body.campo], [400, 'O nome não pode ter um link.', 'nome'], nome);
        }
      }
    }));

  test('nome de verdade fica como foi escrito, em qualquer escrita', () =>
    com(async ({ cadastrar, editar }) => {
      const nomes = ['José da Conceição', "Sinéad O'Connor", 'J.R. Silva Jr.', 'Dr.Ana Souza', 'Anne-Marie', 'محمد علی', 'علی\u200cرضا', 'שרה כהן', '田中 太郎', '김민준', 'Нина Петрова', 'क्\u200dषितिज', 'ශ්\u200dරී ලංකා', 'Nguyễn Văn Ánh', 'Ana 👩🏽\u200d💻', 'Zoe\u0308 Bell', 'ana.dev', 'Ana | front/back', 'Bia ❤\ufe0f\u200d🔥'];
      for (const nome of nomes) {
        for (const fazer of [cadastrar, editar]) {
          const r = await fazer(nome);
          assert.equal(r.body.nome, nome, r.texto);
        }
      }
    }));
});

test('e-mail: a saudação não leva link nem texto invisível de um nome antigo', () => {
  const saudacao = (nome) => emailConfirmarEmailNovo({ para: 'x@exemplo.com', nome, usuario: 'ana', siteUrl: 'https://engajadev.exemplo', token: 't' }).texto.split('\n')[0];
  assert.equal(saudacao('Ana Souza'), 'Oi, Ana.');
  assert.equal(saudacao('J.R. Silva'), 'Oi, J.R..');
  assert.equal(saudacao('A\u200bna\u202e Souza'), 'Oi, Ana.');
  assert.equal(saudacao('علی\u200cرضا محمدی'), 'Oi, علی\u200cرضا.');
  for (const nome of ['http://golpe.com clique', 'golpe.com', 'ana.dev', 'golpe。com', 'a@golpe.com', '\u200b\u200b']) assert.equal(saudacao(nome), 'Oi!', JSON.stringify(nome));
});
