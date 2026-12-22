#!/usr/bin/env node
// Teste de fumaça de produção: roda o fluxo real contra uma URL já no ar (Vercel ou Render).
//
//   node scripts/fumaca.js https://engajadev.vercel.app
//   npm run fumaca -- https://engajadev.vercel.app
//
// Passos: saúde (com versão), cadastro de uma conta de teste, entrar, feed, postar um link, placar,
// carteira, remover o post, sair e excluir a conta de teste. Sai com código 0 se tudo passou e 1 se algo falhou.
//
// Variáveis opcionais:
//   FUMACA_VERSAO_ESPERADA  a versão (commit) que o /api/saude deve mostrar; falha se for outra
//   FUMACA_PROXY_SEGREDO    só para testar direto na Render (manda o segredo no cabeçalho do proxy)
//   FUMACA_TIMEOUT_MS       tempo máximo de cada pedido (padrão 90000: a Render grátis demora a acordar)
//
// Nunca imprime senha, cookie, segredo nem e-mail: o relatório só tem o nome do passo e o status.

import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const CABECALHO_PROXY = 'x-engajadev-proxy';

export async function rodarFumaca({ base, versaoEsperada, segredoProxy, timeoutMs = 90_000, log = console.log } = {}) {
  const raiz = String(base ?? '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+$/.test(raiz)) {
    throw new Error('Informe a URL base, por exemplo: node scripts/fumaca.js https://engajadev.vercel.app');
  }

  // Dados da conta de teste: únicos a cada rodada. O domínio .invalid nunca recebe e-mail.
  const sufixo = randomBytes(4).toString('hex');
  const conta = {
    nome: 'Conta de fumaça',
    usuario: `fumaca_${sufixo}`,
    email: `fumaca-${sufixo}@engajadev.invalid`,
    senha: randomBytes(18).toString('base64url'),
    aceitouTermos: true,
  };
  const linkDoPost = `https://exemplo.com.br/fumaca/${sufixo}`;

  let cookie = '';
  const resultados = [];

  async function pedir(metodo, caminho, corpo) {
    const cabecalhos = { accept: 'application/json' };
    if (corpo !== undefined) cabecalhos['content-type'] = 'application/json';
    if (cookie) cabecalhos.cookie = cookie;
    if (segredoProxy) cabecalhos[CABECALHO_PROXY] = segredoProxy;
    const r = await fetch(raiz + caminho, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // Guarda só o par nome=valor do cookie de sessão (nunca é impresso).
    for (const sc of r.headers.getSetCookie?.() ?? []) {
      const par = sc.split(';')[0];
      const valor = par.slice(par.indexOf('=') + 1);
      cookie = valor ? par : '';
    }
    let json = null;
    const texto = await r.text();
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      /* resposta que não é JSON: json fica null */
    }
    return { status: r.status, json };
  }

  /** Roda um passo; registra ok/falha sem nunca mostrar corpo de resposta. */
  async function passo(nome, fn) {
    const inicio = Date.now();
    try {
      const detalhe = await fn();
      resultados.push({ nome, ok: true });
      log(`  ok     ${nome}${detalhe ? ` (${detalhe})` : ''} [${Date.now() - inicio}ms]`);
      return true;
    } catch (e) {
      resultados.push({ nome, ok: false });
      const motivo = e?.name === 'TimeoutError' ? `sem resposta em ${timeoutMs}ms` : String(e?.message ?? e);
      log(`  FALHOU ${nome}: ${motivo}`);
      return false;
    }
  }
  const exigir = (cond, msg) => {
    if (!cond) throw new Error(msg);
  };
  const status = (r, esperado, o = 'o servidor') => exigir(r.status === esperado, `${o} respondeu ${r.status} (esperado ${esperado})`);

  log(`Fumaça em ${raiz}`);
  let postId = null;
  let logada = false;
  let excluida = false;

  const saudeOk = await passo('saúde da API', async () => {
    const r = await pedir('GET', '/api/saude');
    status(r, 200);
    exigir(r.json?.ok === true, 'a resposta não tem ok:true');
    exigir(typeof r.json.versao === 'string' && r.json.versao.length > 0, 'a resposta não mostra a versão (RENDER_GIT_COMMIT)');
    if (versaoEsperada) exigir(r.json.versao === versaoEsperada.slice(0, 7), `a versão no ar é ${r.json.versao}, esperada ${versaoEsperada.slice(0, 7)}`);
    return `versão ${r.json.versao}`;
  });

  // Sem API no ar, o resto só repetiria o mesmo erro.
  if (saudeOk) {
    const cadastrou = await passo('cadastro da conta de teste', async () => {
      const r = await pedir('POST', '/api/auth/cadastro', conta);
      status(r, 201);
      exigir(r.json?.usuario === conta.usuario, 'a conta criada não é a enviada');
      exigir(!('senha' in r.json) && !('senhaHash' in r.json), 'a resposta expõe a senha');
      exigir(cookie !== '', 'a API não abriu sessão no cadastro');
    });

    if (cadastrou) {
      // Sai e entra de novo, para provar o login de verdade (não só a sessão aberta no cadastro).
      await passo('sair logo após o cadastro', async () => {
        status(await pedir('POST', '/api/auth/sair'), 204);
        cookie = '';
      });
      logada = await passo('entrar', async () => {
        const r = await pedir('POST', '/api/auth/entrar', { email: conta.email, senha: conta.senha });
        status(r, 200);
        exigir(r.json?.usuario === conta.usuario, 'entrou em outra conta');
        exigir(cookie !== '', 'a API não abriu sessão no login');
        const eu = await pedir('GET', '/api/auth/eu');
        status(eu, 200, 'a conferência da sessão (/api/auth/eu)');
      });
    }

    if (logada) {
      await passo('ler o feed', async () => {
        const r = await pedir('GET', '/api/posts');
        status(r, 200);
        exigir(Array.isArray(r.json?.posts), 'o feed não trouxe a lista de posts');
        return `${r.json.posts.length} posts`;
      });

      await passo('postar um link', async () => {
        const r = await pedir('POST', '/api/posts', { url: linkDoPost, titulo: 'Post de fumaça', descricao: 'Criado pelo teste de fumaça; pode ser ignorado.' });
        status(r, 201);
        postId = r.json?.post?.id;
        exigir(Number.isInteger(postId), 'a resposta não trouxe o id do post');
        const feed = await pedir('GET', '/api/posts');
        exigir(feed.json?.posts?.some((p) => p.id === postId), 'o post novo não apareceu no feed');
      });

      await passo('ver o placar', async () => {
        const r = await pedir('GET', '/api/rankings?periodo=semana&tipo=criador');
        status(r, 200);
        exigir(Array.isArray(r.json?.pessoas), 'o placar não trouxe a lista de pessoas');
        return `${r.json.pessoas.length} pessoas`;
      });

      await passo('ver a carteira', async () => {
        const r = await pedir('GET', '/api/carteira');
        status(r, 200);
        exigir(Number.isFinite(r.json?.saldo), 'a carteira não trouxe o saldo');
        exigir(Array.isArray(r.json?.extrato), 'a carteira não trouxe o extrato');
      });

      // Limpeza: o post sai do feed; a conta é excluída no fim.
      if (postId !== null) {
        await passo('remover o post de teste', async () => {
          const r = await pedir('DELETE', `/api/posts/${postId}`);
          status(r, 200);
          const feed = await pedir('GET', '/api/posts');
          exigir(!feed.json?.posts?.some((p) => p.id === postId), 'o post removido continua no feed');
        });
      }

      await passo('sair', async () => {
        status(await pedir('POST', '/api/auth/sair'), 204);
        const eu = await pedir('GET', '/api/auth/eu');
        status(eu, 401, 'a conferência depois de sair (/api/auth/eu)');
      });
    }

    // Mesmo que um passo do meio tenha falhado: a conta de teste não fica no banco.
    if (cadastrou) {
      excluida = await passo('excluir a conta de teste', async () => {
        const credenciais = { email: conta.email, senha: conta.senha };
        status(await pedir('POST', '/api/auth/entrar', credenciais), 200, 'o login antes de excluir');
        status(await pedir('DELETE', '/api/conta', { senha: conta.senha }), 204);
        cookie = '';
        status(await pedir('POST', '/api/auth/entrar', credenciais), 401, 'o login na conta excluída');
      });
    }
  }

  const falhas = resultados.filter((r) => !r.ok);
  log(falhas.length ? `\nFALHOU: ${falhas.length} de ${resultados.length} passos.` : `\nTudo certo: ${resultados.length} passos.`);
  if (resultados.some((r) => r.nome === 'cadastro da conta de teste' && r.ok)) {
    log(`Conta de teste @${conta.usuario}: ${excluida ? 'criada e excluída' : 'ficou no banco; veja docs/operacao.md, "Limpar as contas de teste"'}.`);
  }
  return { ok: falhas.length === 0, resultados, usuario: conta.usuario };
}

// Só roda quando chamado pela linha de comando (importar para testar não dispara nada).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  try {
    const { ok } = await rodarFumaca({
      base: process.argv[2],
      versaoEsperada: env.FUMACA_VERSAO_ESPERADA || undefined,
      segredoProxy: env.FUMACA_PROXY_SEGREDO || undefined,
      timeoutMs: Number(env.FUMACA_TIMEOUT_MS) || undefined,
    });
    process.exit(ok ? 0 : 1);
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}
