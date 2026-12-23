/**
 * Carregado antes do src/index.js (test/previas.test.js): vigia toda conexão que o processo abre e toda busca de nome na rede.
 * Quando a API sobe, publica um post de cada rede, inclusive LinkedIn, lnkd.in e Instagram, abre o feed e imprime os nomes que ela
 * tentou alcançar fora desta máquina. Todos são barrados aqui.
 */
import { createRequire, syncBuiltinESMExports } from 'node:module';

const require = createRequire(import.meta.url);
const net = require('node:net');
const dns = require('node:dns');
const DAQUI = new Set(['127.0.0.1', '::1', 'localhost']);
const fora = [];
let portaDaApi;

const conectar = net.Socket.prototype.connect;
net.Socket.prototype.connect = function vigiado(...args) {
  const o = (Array.isArray(args[0]) ? args[0][0] : args[0]) ?? {};
  const host = typeof o === 'object' ? (o.host ?? 'localhost') : typeof args[1] === 'string' ? args[1] : 'localhost';
  if (DAQUI.has(host)) return conectar.apply(this, args);
  fora.push(host);
  process.nextTick(() => this.destroy(new Error('sem rede no teste')));
  return this;
};
const procurar = dns.lookup;
dns.lookup = (nome, ...resto) => {
  if (DAQUI.has(nome)) return procurar(nome, ...resto);
  fora.push(nome);
  return process.nextTick(resto.at(-1), new Error('sem rede no teste'));
};
const escutar = net.Server.prototype.listen;
net.Server.prototype.listen = function anotado(...args) {
  this.once('listening', () => {
    portaDaApi ??= this.address().port;
  });
  return escutar.apply(this, args);
};
syncBuiltinESMExports();

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
setTimeout(async () => {
  while (!portaDaApi) await esperar(20);
  let cookie = '';
  const mandar = async (rota, corpo) => {
    const r = await fetch(`http://127.0.0.1:${portaDaApi}/api${rota}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-engajadev-proxy': process.env.PROXY_SEGREDO, cookie }, body: JSON.stringify(corpo) });
    cookie ||= r.headers.get('set-cookie')?.split(';')[0] ?? '';
    return r.status;
  };
  const status = [];
  // Duas pessoas, porque cada uma publica até 5 posts por dia.
  const cadastrar = (usuario) => {
    cookie = '';
    return mandar('/auth/cadastro', { nome: usuario, usuario, email: `${usuario}@exemplo.com`, senha: 'senha-forte-123', aceitouTermos: true });
  };
  await cadastrar('ana');
  for (const url of ['https://youtu.be/dQw4w9WgXcQ', 'https://dev.to/ana/um', 'https://github.com/a/b', 'https://www.tabnews.com.br/ana/um']) status.push(await mandar('/posts', { url, titulo: 'Um título' }));
  await cadastrar('bia');
  for (const url of ['https://www.linkedin.com/posts/ana-1', 'https://lnkd.in/p/abc', 'https://www.instagram.com/p/abc/']) status.push(await mandar('/posts', { url, titulo: 'Um título' }));
  status.push(await mandar('/previa', { url: 'https://dev.to/ana/dois' }));
  await fetch(`http://127.0.0.1:${portaDaApi}/api/posts`, { headers: { 'x-engajadev-proxy': process.env.PROXY_SEGREDO } });
  await esperar(500); // a busca de quem publica sem esperar sairia depois da resposta
  const [saiu, antes] = [[...new Set(fora)].sort(), fora.length];
  // Prova de que a vigia funciona: um pedido para fora é visto, e não chega a sair.
  await fetch('https://dev.to/').catch(() => {});
  console.log(`RESULTADO ${JSON.stringify({ status, fora: saiu, vigia: fora.length > antes })}`);
  process.exit(0);
}, 0);
