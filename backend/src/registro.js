import { randomUUID } from 'node:crypto';

export const CABECALHO_ID = 'X-Request-Id';
const ID_VALIDO = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Tira de um texto o que não pode ir para o log: e-mails (o Postgres e o servidor de e-mail às vezes os citam na
 * mensagem do erro), endereços de banco com usuário e senha e valores que parecem token ou segredo.
 */
export function limparTexto(texto, max = 4000) {
  return String(texto ?? '')
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s/@]*:[^\s/@]*@[^\s'")]+/gi, '[endereço-removido]')
    .replace(/[^\s@'"()<>,;=]+@[^\s@'"()<>,;]+\.[^\s@'"()<>,;]+/g, '[e-mail-removido]')
    .replace(/\b(?:re_|sk_|pk_)[A-Za-z0-9_]{16,}/g, '[segredo-removido]')
    .replace(/\bBearer\s+[^\s'",;]+/gi, 'Bearer [segredo-removido]')
    .replace(/\b(senha|password|passwd|pwd|token|secret|segredo)\s*[=:]\s*[^\s&'",;]+/gi, '$1=[segredo-removido]')
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[valor-removido]')
    .slice(0, max);
}

// Únicos trechos de caminho que podem aparecer no log de um pedido barrado antes de casar rota; o resto vira `:x`.
const SEGMENTOS_FIXOS = new Set(['api', 'auth', 'conta', 'copia', 'posts', 'previa', 'imagens', 'rankings', 'carteira', 'usuarios', 'saude', 'admin', 'denuncias', 'premios', 'regras', 'resgates', 'motivos', 'manter', 'perfis', 'limpar', 'comentarios', 'curtida', 'posts-removidos', 'devolver', 'resgatar', 'auditoria', 'eu', 'entrar', 'cadastro', 'sair', 'sair-dos-outros', 'sessoes', 'senha', 'perfil', 'mudar-email', 'confirmar-email', 'cancelar-email', 'esqueci-senha', 'redefinir-senha', 'termos', 'notificacoes', 'nao-lidas', 'lidas', 'lida']);

/**
 * Rota do pedido sem dado variável: o padrão da rota que casou (`/api/posts/:id`, guardado em `req.rotaLog` por
 * `comId`; o Express devolve o `baseUrl` ao normal antes de a resposta terminar) em vez do caminho de verdade e
 * nunca a query (pode ter token). Pedido recusado antes de achar rota (403, 429, 404) usa o caminho, com os
 * só os trechos fixos conhecidos; todo o resto (handle, id, tudo depois de /usuarios/) vira `:x`.
 */
export function rotaDoPedido(req) {
  if (req.rotaLog) return req.rotaLog;
  const caminho = String(req.originalUrl || req.url || '').split('?')[0];
  let aposUsuarios = false;
  return caminho
    .split('/')
    .map((parte) => {
      if (parte === '') return parte;
      if (aposUsuarios || !SEGMENTOS_FIXOS.has(parte)) return ':x';
      if (parte === 'usuarios') aposUsuarios = true;
      return parte;
    })
    .join('/')
    .slice(0, 200);
}

/**
 * Registro de operação: UMA linha JSON por pedido, no formato que a Render guarda e filtra bem.
 *   {"ts":"…","nivel":"info","evento":"pedido","id":"…","metodo":"POST","rota":"/api/posts","status":201,"ms":35}
 * Nunca entram senha, cookie, token, e-mail, IP, query nem corpo: só os campos acima. Erro 5xx acrescenta o nome do
 * erro e a pilha (com e-mails e endereços de banco removidos).
 * @param {(linha: string, nivel: 'info'|'erro') => void} [escrever] para onde vai a linha (padrão: console)
 */
export function criarRegistro({ escrever = (linha, nivel) => (nivel === 'erro' ? console.error(linha) : console.log(linha)), agora = () => Date.now() } = {}) {
  const linha = (nivel, dados) => escrever(JSON.stringify({ ts: new Date(agora()).toISOString(), nivel, ...dados }), nivel);

  /** Dá um id a cada pedido (o que a hospedagem já mandou, se for simples; senão um novo) e o devolve no cabeçalho. */
  function comId(req, res, next) {
    const vindo = req.get('x-request-id');
    req.id = vindo && ID_VALIDO.test(vindo) ? vindo : randomUUID();
    res.setHeader(CABECALHO_ID, req.id);
    // O Express põe a rota em req.route ao casar: guarda o padrão (base + caminho com :parâmetros) nesse instante.
    let casada;
    Object.defineProperty(req, 'route', {
      configurable: true,
      get: () => casada,
      set(r) {
        casada = r;
        if (typeof r?.path === 'string') req.rotaLog = limparTexto(((req.baseUrl || '') + r.path).replace(/(.)\/+$/, '$1'), 200);
      },
    });
    next();
  }

  /** Escreve a linha do pedido quando a resposta termina. */
  function pedidos(req, res, next) {
    const inicio = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Math.round(Number(process.hrtime.bigint() - inicio) / 1e6);
      linha('info', { evento: 'pedido', id: req.id, metodo: req.method, rota: rotaDoPedido(req), status: res.statusCode, ms });
    });
    next();
  }

  /** Erro inesperado (500): quem, onde e a pilha, sem dado sensível. */
  function erro(req, err, status = 500) {
    linha('erro', {
      evento: 'erro',
      id: req.id,
      metodo: req.method,
      rota: rotaDoPedido(req),
      status,
      erro: limparTexto(err?.name ?? 'Error', 80),
      pilha: limparTexto(err?.stack ?? err?.message ?? String(err)),
    });
  }

  /** Falha que não derrubou o pedido: o que falhou e a pilha, sem dado sensível. */
  const falha = (evento, err) => linha('erro', { evento, erro: limparTexto(err?.name ?? 'Error', 80), pilha: limparTexto(err?.stack ?? err?.message ?? String(err)) });

  return { comId, pedidos, erro, falha, linha };
}
