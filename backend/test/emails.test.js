import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailsDeExemplo } from '../src/emails-exemplos.js';
import { mensagemComLink } from '../src/email.js';

const emails = emailsDeExemplo();

// Snapshot: se o texto mudar de propósito, atualize aqui junto.
const TEXTO_ESPERADO = {
  'senha-nova': `Oi, Ana.

Recebemos um pedido para criar uma senha nova na sua conta do EngajaDev.
Para continuar, use o botão abaixo. O link vale por 1 hora e só funciona uma vez.

Criar senha nova:
https://engajadev.exemplo/redefinir-senha#token=TOKEN_DE_EXEMPLO_abcdefghijklmnopqrstuvwxyz0123456789

--
Não foi você? Ignore este e-mail: sua senha continua a mesma.`,
  'confirmar-email-novo': `Oi, Ana.

Pediram para usar este endereço como e-mail da conta @ana no EngajaDev.
Para confirmar a troca, use o botão abaixo. O link vale por 24 horas e só funciona uma vez.

Confirmar e-mail novo:
https://engajadev.exemplo/confirmar-email#token=TOKEN_DE_EXEMPLO_abcdefghijklmnopqrstuvwxyz0123456789

--
Não foi você? Ignore este e-mail: nada muda na conta.`,
  'aviso-troca-pedida': `Oi, Ana.

Alguém conectado na conta @ana pediu para trocar o e-mail dela para ana.nova@exemplo.com. A troca só vale se esse endereço confirmar.
Não foi você? Entre na conta e troque a senha agora: isso cancela a troca e desconecta os outros aparelhos. Em Minha conta também dá para cancelar só a troca.

Abrir Minha conta:
https://engajadev.exemplo/conta

--
Foi você? Não precisa fazer nada neste e-mail: falta só confirmar no endereço novo.`,
  'aviso-email-mudou': `Oi, Ana.

O e-mail da conta @ana no EngajaDev agora é ana.nova@exemplo.com. Daqui em diante, entre com ele.
Não foi você? Fale com quem administra o EngajaDev o quanto antes. Este endereço não recebe respostas.

Abrir o EngajaDev:
https://engajadev.exemplo/entrar

--
Foi você? Não precisa fazer nada: este aviso só confirma a troca.`,
  'conta-excluida': `Oi, Ana.

A conta @ana no EngajaDev foi excluída a pedido de quem estava conectado nela. Seu nome, @usuário, e-mail, foto, bio, senha, comentários, curtidas e pontos foram apagados, e seus posts saíram do ar.
Não foi você? Fale com quem administra o EngajaDev o quanto antes. Este endereço não recebe respostas.

Abrir o EngajaDev:
https://engajadev.exemplo/entrar

--
Foi você? Não precisa fazer nada: este aviso só confirma a exclusão. Para voltar, é só criar uma conta nova.`,
};

const luz = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [claro, escuro] = [luz(a), luz(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
};

const ASSUNTOS = {
  'senha-nova': 'Crie uma senha nova no EngajaDev',
  'confirmar-email-novo': 'Confirme seu e-mail novo no EngajaDev',
  'aviso-troca-pedida': 'Pediram para trocar o e-mail da sua conta no EngajaDev',
  'aviso-email-mudou': 'O e-mail da sua conta no EngajaDev mudou',
  'conta-excluida': 'Sua conta no EngajaDev foi excluída',
};

for (const [nome, msg] of Object.entries(emails)) {
  test(`e-mail ${nome}: assunto e texto puro (snapshot)`, () => {
    assert.equal(msg.assunto, ASSUNTOS[nome]);
    assert.equal(msg.texto, TEXTO_ESPERADO[nome]);
  });

  test(`e-mail ${nome}: HTML simples e acessível (snapshot da estrutura)`, () => {
    assert.match(msg.html, /^<!doctype html>\n<html lang="pt-BR">/);
    assert.match(msg.html, new RegExp(`<title>${msg.assunto}</title>`));
    assert.doesNotMatch(msg.html, /<img|<script|<link|url\(/i);
    // Botão e endereço por extenso, os dois apontando para o mesmo lugar.
    const hrefs = [...msg.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(hrefs.length, 2);
    assert.equal(hrefs[0], hrefs[1]);
    assert.match(msg.html, /Se o botão não abrir, copie este endereço/);
    // As cores do site: página preta, cartão marinho, botão turquesa com letra escura. Nada claro como fundo.
    const fundos = [...msg.html.matchAll(/bgcolor="(#\w{6})"/g)].map((m) => m[1]);
    assert.deepEqual([...new Set(fundos)], ['#000000', '#0a1a33', '#41b9c4']);
    assert.match(msg.html, /<meta name="color-scheme" content="dark">/);
    assert.match(msg.html, /bgcolor="#41b9c4"[^>]*>.*color:#03131a/s);
    // O nome no alto, em texto, com as duas cores do logo.
    assert.match(msg.html, /color:#f2f5fa">Engaja<span style="font-weight:normal;color:#41b9c4">Dev<\/span><\/p>/);
    // Todo texto passa de 4,5 para 1 no fundo em que está (o do cartão é o mais claro dos dois).
    const cores = [...msg.html.matchAll(/<(?:p|a|td|body|span)[^>]*[;"]color:(#\w{6})/g)].map((m) => m[1]);
    for (const cor of new Set(cores)) assert.ok(contraste(cor, cor === '#03131a' ? '#41b9c4' : '#0a1a33') >= 4.5, cor);
    // Cada parágrafo diz a própria cor: um programa que troca a do corpo do e-mail não apaga o texto.
    for (const [p] of msg.html.matchAll(/<p [^>]*>/g)) assert.match(p, /[;"]color:#/);
    // Sem dado pessoal além do combinado: só o e-mail aparece onde é o assunto do aviso.
    assert.doesNotMatch(msg.html + msg.texto, /Souza/);
  });
}

test('o token fica no #fragmento e o link usa o endereço do site', () => {
  for (const nome of ['senha-nova', 'confirmar-email-novo']) {
    const u = new URL(emails[nome].texto.match(/https:\/\/\S+/)[0]);
    assert.equal(u.origin, 'https://engajadev.exemplo');
    assert.equal(u.search, '');
    assert.match(u.hash, /^#token=TOKEN_DE_EXEMPLO/);
  }
  assert.doesNotMatch(emails['aviso-troca-pedida'].texto, /token/);
  assert.doesNotMatch(emails['aviso-email-mudou'].texto, /token/);
});

test('avisos de expiração: 1 hora na senha, 24 horas no e-mail novo, e o que fazer se não foi a pessoa', () => {
  assert.match(emails['senha-nova'].texto, /vale por 1 hora/);
  assert.match(emails['confirmar-email-novo'].texto, /vale por 24 horas/);
  for (const msg of Object.values(emails)) assert.match(msg.texto, /Não foi você\?|Foi você\?/);
});

test('nome e dados com HTML são escapados', () => {
  const msg = mensagemComLink({ para: 'a@b.com', assunto: 'x', saudacao: 'Oi, <b>Ana</b>', paragrafos: ['a & b'], rotuloLink: 'Ir', link: 'https://x.com/?a=1&b="2"', rodape: 'r', previa: '<i>p</i>' });
  assert.doesNotMatch(msg.html, /<b>Ana|<i>p/);
  assert.match(msg.html, /&lt;b&gt;Ana&lt;\/b&gt;/);
  assert.match(msg.html, /a=1&amp;b=&quot;2&quot;/);
});
