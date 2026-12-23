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

A conta @ana no EngajaDev foi excluída a pedido de quem estava conectado nela. Seu nome, @usuário, e-mail, bio, senha, comentários, curtidas e pontos foram apagados, e seus posts saíram do ar.
As cópias de segurança ainda podem ter esses dados por até 30 dias, e o endereço dos links que você postou continua guardado. Os detalhes estão na Política de privacidade: https://engajadev.exemplo/privacidade
Não foi você? Fale com quem administra o EngajaDev o quanto antes. Este endereço não recebe respostas.

Abrir o EngajaDev:
https://engajadev.exemplo/entrar

--
Foi você? Não precisa fazer nada: este aviso só confirma a exclusão. Para voltar, é só criar uma conta nova.`,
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
    // Botão branco sobre azul-escuro (contraste acima de 7:1) e texto de apoio em cinza-escuro.
    assert.match(msg.html, /bgcolor="#1d4ed8"[^>]*>.*color:#ffffff/s);
    assert.doesNotMatch(msg.html, /color:#(94a3b8|cbd5e1|9ca3af)/i);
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
