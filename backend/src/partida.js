import { criarRegistro, limparTexto } from './registro.js';
import { semBanco } from './db.js';
import { FalhaNaPartida } from './erros.js';

/**
 * Quanto a partida inteira pode levar. Passou disso, a API sai com erro e a hospedagem a sobe de novo. Menos que os 60 s sem
 * saúde com que a Render reinicia por conta própria: assim o motivo sempre chega ao registro.
 */
export const PRAZO_DA_PARTIDA_MS = 50_000;
/** Quanto a saída por erro espera o banco soltar as conexões. */
const DESISTIR_MS = 5_000;

const MOTIVOS = {
  '28P01': 'o banco recusou a senha',
  28000: 'o banco recusou o acesso',
  '3D000': 'o banco de dados não existe',
  '55P03': 'outra conexão está segurando a trava do banco',
  57014: 'a consulta passou do prazo',
};

/**
 * O motivo em texto, sem dado pessoal nem endereço do banco. As mensagens de rede, de TLS e de acesso negado trazem o
 * endereço ou o nome de quem conecta: delas sai só o código.
 */
export function motivoDaFalha(e) {
  if (e instanceof FalhaNaPartida) return e.message;
  if (MOTIVOS[e?.code]) return `${MOTIVOS[e.code]} (${e.code})`;
  if (semBanco(e)) return `o banco não aceitou a conexão (${e.code ?? 'sem resposta'})`;
  if (e?.severity) return limparTexto(`${e.message} (${e.code})`); // erro que o próprio Postgres devolveu
  if (e?.code) return `falha ${e.code}`;
  return limparTexto(e?.stack ?? e);
}

/** Espera a promessa até `ms`. Devolve se ela terminou a tempo; o erro dela conta como terminada. */
export async function terminouEm(promessa, ms) {
  let relogio;
  const prazo = new Promise((ok) => {
    relogio = setTimeout(ok, ms, false);
  });
  try {
    return await Promise.race([Promise.resolve(promessa).then(() => true, () => true), prazo]);
  } finally {
    clearTimeout(relogio);
  }
}

/**
 * Limpezas ao subir: acertam restos no banco, mas a API não depende delas para abrir. Cada uma roda numa transação com prazo;
 * a que falha ou demora é desfeita, vira um aviso no registro e fica para a próxima subida.
 * @param {Record<string, (tx: object) => Promise<unknown>>} limpezas nome -> função que recebe o banco da transação
 */
export async function limparAoSubir(db, limpezas, { prazoMs = 5_000, esperaTravaMs = 2_000, avisar = console.warn } = {}) {
  for (const [nome, limpar] of Object.entries(limpezas)) {
    let motivo = 'passou do prazo';
    const limpeza = db
      .transacao(limpar, { trava: esperaTravaMs, consulta: prazoMs, parada: prazoMs })
      .then(() => (motivo = ''), (e) => (motivo = motivoDaFalha(e)));
    await terminouEm(limpeza, prazoMs);
    if (motivo) avisar(`[partida] a limpeza "${nome}" ficou para a próxima subida: ${motivo}`);
  }
}

/**
 * Acompanha a partida da API: uma linha no registro por passo terminado, prazo para o conjunto e saída com o motivo.
 *   {"ts":"…","nivel":"info","evento":"partida","passo":"migrações","ms":35,"aplicadas":[22]}
 * @param {object} opcoes
 * @param {number} [opcoes.prazoMs] prazo da partida inteira
 * @param {() => Promise<unknown>} [opcoes.aoDesistir] responde a quem espera e encerra as conexões abertas, antes de sair com erro
 */
export function criarPartida({ prazoMs = PRAZO_DA_PARTIDA_MS, aoDesistir = async () => {}, sair = (codigo) => process.exit(codigo), escreverErro = (m) => console.error(m), registro = criarRegistro() } = {}) {
  const inicio = Date.now();
  let relogio;
  let valendo;
  let atual = 'início';
  let acabou = false; // subiu, falhou ou recebeu sinal para sair: daqui em diante nada mais é da partida

  async function falhou(e) {
    if (acabou) return;
    acabou = true;
    clearTimeout(relogio);
    escreverErro(`[erro] a API não subiu: ${motivoDaFalha(e)} [passo: ${atual}, ${Math.round((Date.now() - inicio) / 1000)} s de partida]`);
    await terminouEm(aoDesistir(), DESISTIR_MS);
    sair(1);
  }

  const parar = () => new Promise(() => {}); // o processo está saindo: a partida não segue
  function contar(ms) {
    clearTimeout(relogio);
    valendo = ms;
    if (!acabou) relogio = setTimeout(() => falhou(new FalhaNaPartida(`a partida passou do prazo de ${valendo / 1000} s`)), ms);
  }
  contar(prazoMs);

  return {
    /** Roda um passo e escreve a linha dele. `detalhes(resultado)` acrescenta campos à linha. */
    async passo(nome, fn, detalhes = () => ({})) {
      if (acabou) return parar();
      atual = nome;
      const comeco = Date.now();
      const r = await fn();
      if (acabou) return parar();
      if (valendo !== prazoMs) contar(prazoMs); // o prazo maior era só deste passo
      registro.linha('info', { evento: 'partida', passo: nome, ms: Date.now() - comeco, ...detalhes(r) });
      return r;
    },
    falhou,
    /** Um passo que está andando e pode demorar ganha um prazo só dele, contado de agora. */
    prorrogar: (ms) => contar(Math.max(ms, prazoMs)),
    /** A API subiu, ou recebeu sinal para sair: o prazo deixa de valer. */
    terminar() {
      acabou = true;
      clearTimeout(relogio);
    },
  };
}
