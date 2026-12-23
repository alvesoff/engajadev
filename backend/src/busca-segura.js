/**
 * Busca de um endereço escolhido por outra pessoa, sem deixar que ela use o servidor para alcançar a rede interna.
 *
 * Em cada endereço, inclusive nos de redirecionamento:
 * 1. só http e https, na porta padrão, sem usuário e senha, sem IP escrito e sem nome de rede interna;
 * 2. o DNS é resolvido uma vez, e se UM dos IPs não for público o endereço é recusado;
 * 3. a conexão vai para o IP conferido (o nome não é resolvido de novo, então o DNS não tem como mudar no meio).
 * Há um prazo só para tudo, e os bytes são contados depois de descompactar.
 */
import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { hostInterno } from './endereco.js';

export const AGENTE = 'EngajaDev/1.0 (previa de link)';

/** Por que uma busca não deu certo. O motivo vai para o log, sem o link. */
export class Falha extends Error {
  constructor(motivo) {
    super(motivo);
    this.motivo = motivo;
  }
}

const listar = (tipo, faixas) => {
  const lista = new BlockList();
  for (const faixa of faixas) {
    const [rede, bits] = faixa.split('/');
    lista.addSubnet(rede, Number(bits), tipo);
  }
  return lista;
};
// Tudo o que a IANA reserva: rede local, este computador, CGNAT, link local (onde ficam os metadados da nuvem),
// documentação, testes de desempenho, 6to4, multicast e o resto sem uso.
const V4_FORA = listar('ipv4', [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24',
  '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
]);
// No IPv6 é o contrário: só vale o que é endereço público (2000::/3), menos as faixas especiais dentro dele. IPv4 dentro
// de IPv6 (::ffff:0:0/96, 64:ff9b::/96), ::1, fe80::, fc00:: e ff00:: já ficam de fora.
const V6_PUBLICO = listar('ipv6', ['2000::/3']);
const V6_FORA = listar('ipv6', ['2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20']);

export function ipPublico(ip) {
  const tipo = isIP(ip);
  if (tipo === 4) return !V4_FORA.check(ip, 'ipv4');
  return tipo === 6 && !ip.includes('%') && V6_PUBLICO.check(ip, 'ipv6') && !V6_FORA.check(ip, 'ipv6');
}

/** Confere o endereço escrito (sem DNS). Devolve o URL ou lança Falha. */
function conferirEndereco(endereco, base) {
  const u = URL.canParse(endereco, base) ? new URL(endereco, base) : null;
  if (!u || !['http:', 'https:'].includes(u.protocol) || u.port || u.username || u.password) throw new Falha('endereco');
  if (!u.hostname.includes('.') || hostInterno(u.hostname)) throw new Falha('interno');
  u.hash = '';
  return u;
}

const DESCOMPACTAR = { gzip: createGunzip, 'x-gzip': createGunzip, br: createBrotliDecompress, deflate: createInflate };

/** Espera a promessa, mas desiste quando o prazo acaba (o DNS do sistema não aceita ser cancelado). */
function ateOPrazo(promessa, sinal) {
  return new Promise((ok, falha) => {
    if (sinal.aborted) return falha(new Falha('tempo'));
    const acabou = () => falha(new Falha('tempo'));
    sinal.addEventListener('abort', acabou, { once: true });
    promessa.then(ok, falha).finally(() => sinal.removeEventListener('abort', acabou));
  });
}

/**
 * @param {object} [opcoes] trocas para os testes
 * @param {(nome: string) => Promise<{address: string, family: number}[]>} [opcoes.resolver] DNS
 * @param {(ip: string, porta: number) => {host: string, port: number}} [opcoes.destino] para onde ligar de verdade
 */
export function criarBuscaSegura({ resolver = (nome) => lookup(nome, { all: true, verbatim: true }), destino = (host, port) => ({ host, port }) } = {}) {
  async function ipConferido(nome, sinal) {
    const ips = await ateOPrazo(resolver(nome), sinal).catch((e) => {
      throw e instanceof Falha ? e : new Falha('dns');
    });
    if (!ips.length) throw new Falha('dns');
    if (!ips.every((i) => ipPublico(i.address))) throw new Falha('interno');
    // IPv4 primeiro: a hospedagem pode não ter saída por IPv6.
    return (ips.find((i) => isIP(i.address) === 4) ?? ips[0]).address;
  }

  /** Um pedido só, ao IP conferido. Devolve a resposta com os cabeçalhos já lidos e o corpo por ler. */
  function pedir(u, ip, aceita, sinal) {
    const seguro = u.protocol === 'https:';
    const alvo = destino(ip, seguro ? 443 : 80);
    const familia = isIP(alvo.host);
    return new Promise((ok, falha) => {
      const req = (seguro ? https : http).request({
        protocol: u.protocol,
        hostname: u.hostname,
        port: alvo.port,
        path: u.pathname + u.search,
        method: 'GET',
        agent: false,
        signal: sinal,
        maxHeaderSize: 32 * 1024,
        lookup: (_nome, o, pronto) => (o.all ? pronto(null, [{ address: alvo.host, family: familia }]) : pronto(null, alvo.host, familia)),
        headers: { host: u.host, accept: aceita, 'accept-encoding': 'gzip, br, deflate', 'accept-language': 'pt-BR, pt;q=0.9, en;q=0.5', 'user-agent': AGENTE, connection: 'close' },
      });
      req.on('response', (res) => {
        // Última conferência: a conexão está mesmo no IP que passou.
        if (res.socket.remoteAddress !== alvo.host) {
          req.destroy();
          return falha(new Falha('interno'));
        }
        ok(res);
      });
      req.on('error', falha);
      req.end();
    });
  }

  /** Lê o corpo até `maxBytes`, contados depois de descompactar. Passou: corta (`cortar`) ou falha. */
  async function ler(res, { maxBytes, cortar, ateTexto }) {
    const codificacao = (res.headers['content-encoding'] ?? 'identity').trim().toLowerCase();
    let corpo = res;
    if (codificacao !== 'identity' && codificacao !== '') {
      if (!Object.hasOwn(DESCOMPACTAR, codificacao)) throw new Falha('formato');
      corpo = DESCOMPACTAR[codificacao]();
      res.on('error', (e) => corpo.destroy(e));
      res.on('aborted', () => corpo.destroy(new Error('cortado')));
      res.pipe(corpo);
    }
    const pedacos = [];
    let bytes = 0;
    let fim = '';
    for await (const pedaco of corpo) {
      pedacos.push(pedaco);
      bytes += pedaco.length;
      if (bytes > maxBytes) {
        if (!cortar) throw new Falha('grande');
        break;
      }
      if (ateTexto) {
        // Junta o fim do pedaço anterior: o texto procurado pode vir partido em dois.
        const texto = fim + pedaco.toString('latin1').toLowerCase();
        if (texto.includes(ateTexto)) break;
        fim = texto.slice(-ateTexto.length);
      }
    }
    return Buffer.concat(pedacos).subarray(0, maxBytes);
  }

  /**
   * Busca o endereço seguindo no máximo `maxSaltos` redirecionamentos.
   * @param {string} endereco
   * @param {object} opcoes
   * @param {AbortSignal} opcoes.sinal prazo de tudo
   * @param {RegExp} opcoes.tipos content-type aceito
   * @param {string} opcoes.aceita cabeçalho Accept
   * @param {number} opcoes.maxBytes
   * @param {boolean} [opcoes.cortar] passou do limite: usa o que já leu, em vez de falhar
   * @param {string} [opcoes.ateTexto] para de ler quando encontrar este texto (em minúsculas)
   * @param {(u: URL) => void | Promise<void>} [opcoes.conferir] recusa um endereço (lançando Falha), antes de cada pedido
   * @returns {Promise<{url: string, tipo: string, corpo: Buffer}>}
   */
  return async function buscar(endereco, { sinal, tipos, aceita, maxBytes, cortar = false, ateTexto, conferir, maxSaltos = 3 }) {
    let res;
    try {
      let u = conferirEndereco(endereco);
      for (let salto = 0; ; salto++) {
        await conferir?.(u);
        const ip = await ipConferido(u.hostname, sinal);
        res = await pedir(u, ip, aceita, sinal);
        if (![301, 302, 303, 307, 308].includes(res.statusCode)) break;
        res.destroy();
        if (salto >= maxSaltos) throw new Falha('saltos');
        if (!res.headers.location) throw new Falha('endereco');
        u = conferirEndereco(res.headers.location, u);
      }
      if (res.statusCode !== 200) throw new Falha(`status_${res.statusCode}`);
      const tipo = String(res.headers['content-type'] ?? '');
      if (!tipos.test(tipo)) throw new Falha('formato');
      return { url: u.href, tipo, corpo: await ler(res, { maxBytes, cortar, ateTexto }) };
    } catch (e) {
      if (e instanceof Falha) throw e;
      throw new Falha(sinal.aborted ? 'tempo' : 'conexao');
    } finally {
      res?.destroy();
    }
  };
}
