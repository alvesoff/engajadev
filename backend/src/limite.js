import { isIPv6 } from 'node:net';

/**
 * Limites em memória (login, troca de senha, contas novas por IP).
 *
 * A memória não cresce sem fim:
 * - de tempos em tempos as entradas vencidas são apagadas (varredura);
 * - se mesmo assim passar de `teto` chaves (muitas chaves novas dentro da mesma janela,
 *   como num ataque espalhado), as mais antigas saem primeiro.
 */
const TETO_PADRAO = 50_000;

/**
 * A rede de um endereço IP, que é como os limites contam. No IPv6 é o /64 (os 4 primeiros grupos): é o que a operadora
 * entrega a uma casa ou a um celular, que troca o resto do endereço quando quer. IPv4 fica como está, também quando chega
 * escrito como IPv6 (::ffff:1.2.3.4). O que não é um IP volta como veio.
 */
export function redeDoIp(ip) {
  if (!isIPv6(ip ?? '')) return ip;
  // O URL escreve o endereço sempre do mesmo jeito: minúsculas, sem zeros à esquerda, com ::.
  const certo = new URL(`http://[${ip.split('%')[0]}]`).hostname.slice(1, -1);
  const v4 = certo.match(/^::ffff:([\da-f]+):([\da-f]+)$/);
  if (v4) return v4.slice(1).flatMap((g) => [parseInt(g, 16) >> 8, parseInt(g, 16) & 255]).join('.');
  const [inicio, fim] = certo.split('::').map((lado) => (lado ? lado.split(':') : []));
  const grupos = fim ? [...inicio, ...Array(8 - inicio.length - fim.length).fill('0'), ...fim] : inicio;
  return `${grupos.slice(0, 4).join(':')}::/64`;
}

/** Varre `mapa` apagando o que `vencida(valor)` disser, no máximo uma vez a cada `intervaloMs`. */
function criarFaxina({ mapa, agora, intervaloMs, teto, vencida }) {
  let ultima = agora();
  return function faxinar() {
    if (agora() - ultima >= intervaloMs) {
      ultima = agora();
      for (const [chave, valor] of mapa) if (vencida(valor)) mapa.delete(chave);
    }
    // Map guarda a ordem de entrada: a primeira chave é a mais antiga.
    while (mapa.size > teto) mapa.delete(mapa.keys().next().value);
  };
}

/**
 * Limite de tentativas que falharam (login, troca de senha).
 * Conta falhas por chave (e-mail, IP...) dentro de uma janela de tempo.
 * Ao chegar no máximo, a chave fica bloqueada até a janela acabar.
 *
 * Nas rotas, use `tentar` antes do trabalho demorado (o hash da senha): ele confere e conta a tentativa de uma vez,
 * sem esperar nada no meio. Assim pedidos que chegam juntos não passam todos antes de alguma falha ser contada.
 * Se a tentativa der certo, `desfazer` (ou `limpar`) devolve a vaga.
 */
export function criarLimitador({ maximo, janelaMs, agora, teto = TETO_PADRAO }) {
  const falhas = new Map(); // chave -> { quantas, desde }
  const vencida = (f) => agora() - f.desde >= janelaMs;
  const faxinar = criarFaxina({ mapa: falhas, agora, intervaloMs: janelaMs, teto, vencida });

  function atual(chave) {
    const f = falhas.get(chave);
    if (!f) return null;
    if (vencida(f)) {
      falhas.delete(chave);
      return null;
    }
    return f;
  }

  /** `emAndamento`: quantas das tentativas contadas ainda não terminaram (não se sabe se vão falhar). */
  function bloqueadoPor(chave, emAndamento = 0) {
    const f = atual(chave);
    if (!f || f.quantas - emAndamento < maximo) return 0;
    return Math.max(1, Math.ceil((f.desde + janelaMs - agora()) / 1000));
  }
  function falhou(chave) {
    const f = atual(chave);
    if (f) f.quantas += 1;
    else falhas.set(chave, { quantas: 1, desde: agora() });
    faxinar();
  }

  return {
    /**
     * Confere e já conta a tentativa (sem await no meio: é atômico dentro do processo).
     * Devolve os segundos de espera se a chave está bloqueada (e aí nada é contado), ou 0.
     */
    tentar(chave) {
      const espera = bloqueadoPor(chave);
      if (espera > 0) return espera;
      falhou(chave);
      return 0;
    },
    /** Devolve a vaga de uma tentativa contada por `tentar` que deu certo. */
    desfazer(chave) {
      const f = atual(chave);
      if (!f) return;
      f.quantas -= 1;
      if (f.quantas <= 0) falhas.delete(chave);
    },
    /** Segundos que faltam para liberar, ou 0 se a chave não está bloqueada. */
    bloqueadoPor,
    falhou,
    limpar(chave) {
      falhas.delete(chave);
    },
    /** Limpa todas as chaves que `serve(chave)` disser. */
    limparOnde(serve) {
      for (const chave of falhas.keys()) if (serve(chave)) falhas.delete(chave);
    },
    /** Quantas chaves estão guardadas (para os testes). */
    get tamanho() {
      return falhas.size;
    },
  };
}

/**
 * Contador de acontecimentos por chave numa janela deslizante (ex.: contas criadas por IP na última hora).
 * `reservar` já conta o acontecimento e devolve uma função para desfazer, caso ele não se confirme.
 */
export function criarContadorJanela({ janelaMs, agora, teto = TETO_PADRAO }) {
  const eventos = new Map(); // chave -> [instantes]
  const vencida = (lista) => !lista.length || agora() - lista[lista.length - 1] >= janelaMs;
  const faxinar = criarFaxina({ mapa: eventos, agora, intervaloMs: janelaMs, teto, vencida });

  function recentes(chave) {
    const desde = agora() - janelaMs;
    const lista = (eventos.get(chave) ?? []).filter((t) => t > desde);
    if (lista.length) eventos.set(chave, lista);
    else eventos.delete(chave);
    return lista;
  }

  return {
    /**
     * Se a chave já tem `maximo` acontecimentos na janela, devolve os segundos de espera.
     * Senão, conta mais um e devolve { desfazer }. maximo 0 = sem limite.
     */
    reservar(chave, maximo) {
      const lista = recentes(chave);
      if (maximo > 0 && lista.length >= maximo) {
        return { esperaSegundos: Math.max(1, Math.ceil((lista[0] + janelaMs - agora()) / 1000)) };
      }
      const instante = agora();
      // apaga e põe de novo: a chave vai para o fim da fila (a mais recente)
      eventos.delete(chave);
      eventos.set(chave, [...lista, instante]);
      faxinar();
      return {
        desfazer() {
          const atual = eventos.get(chave) ?? [];
          const i = atual.indexOf(instante);
          if (i >= 0) atual.splice(i, 1);
          if (!atual.length) eventos.delete(chave);
        },
      };
    },
    get tamanho() {
      return eventos.size;
    },
  };
}
