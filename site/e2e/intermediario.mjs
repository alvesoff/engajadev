// Entre o navegador e o site: repassa tudo e, no pedido marcado, estraga a resposta uma vez, depois que o servidor já fez a
// parte dele. É a internet ruim de verdade (a conexão cai mesmo), que o page.route do Playwright não imita.
import { after, before } from 'node:test';
import http from 'node:http';

const metade = (corpo) => corpo.subarray(0, Math.floor(corpo.length / 2));

/**
 * Sobe um intermediário para o arquivo de teste e derruba no fim. Marque com `estragar.set('MÉTODO /api/caminho', como)`:
 * - 'corta': chega metade do corpo e a conexão cai;
 * - 'para': chega metade do corpo e mais nada;
 * - 'some': a conexão cai sem chegar nada;
 * - 'reenvia': o navegador manda de novo sozinho, e a resposta que chega é a do segundo pedido;
 * - 'cai': como 'some', e a rede continua fora até `inter.semRede = false`;
 * - uma função (corpo, resposta): ela mesma escreve o corpo, no ritmo que quiser.
 */
export function intermediarioDoArquivo(amb) {
  const estragar = new Map();
  const inter = { estragar, semRede: false };
  const servidor = http.createServer((pedido, resposta) => {
    if (inter.semRede) {
      resposta.destroy();
      return;
    }
    const alvo = new URL(pedido.url, amb.site);
    const chave = `${pedido.method} ${alvo.pathname}`;
    const como = estragar.get(chave);
    estragar.delete(chave);
    const opcoes = { method: pedido.method, headers: { ...pedido.headers, host: alvo.host, ...(pedido.headers.origin && { origin: alvo.origin }), 'accept-encoding': 'identity' } };
    const repassar = (volta) => {
      resposta.writeHead(volta.statusCode, volta.headers);
      volta.pipe(resposta);
    };
    const enviado = [];
    const ida = http.request(alvo, opcoes, (volta) => {
      if (!como) {
        repassar(volta);
        return;
      }
      const partes = [];
      volta.on('data', (p) => partes.push(p));
      volta.on('end', () => {
        if (como === 'cai') inter.semRede = true;
        if (como === 'some' || como === 'cai') {
          resposta.destroy();
          return;
        }
        if (como === 'reenvia') {
          http.request(alvo, opcoes, repassar).end(Buffer.concat(enviado));
          return;
        }
        const corpo = Buffer.concat(partes);
        const { 'transfer-encoding': _fora, ...cabecalhos } = volta.headers;
        resposta.writeHead(volta.statusCode, { ...cabecalhos, 'content-length': corpo.length });
        if (typeof como === 'function') como(corpo, resposta);
        else resposta.write(metade(corpo), () => como === 'corta' && setTimeout(() => resposta.destroy(), 100));
      });
    });
    ida.on('error', () => resposta.destroy());
    pedido.on('data', (p) => enviado.push(p));
    pedido.pipe(ida);
  });
  before(async () => {
    await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
    inter.site = `http://127.0.0.1:${servidor.address().port}`;
  });
  after(() => {
    servidor.closeAllConnections();
    servidor.close();
  });
  return inter;
}
