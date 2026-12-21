/**
 * Envio de e-mail com transporte trocável (EMAIL_TRANSPORTE):
 * - resend: a API do Resend (padrão em produção). Precisa de RESEND_API_KEY e EMAIL_REMETENTE.
 * - console: escreve o e-mail no log, sem enviar (padrão no desenvolvimento).
 * - memoria: guarda os e-mails numa lista (testes).
 * Trocar de serviço é escrever outro transporte com a mesma função enviar({ para, assunto, texto, html }).
 */

export function transporteResend({ chave, remetente, fetch: buscar = globalThis.fetch }) {
  return {
    nome: 'resend',
    async enviar({ para, assunto, texto, html }) {
      if (!chave) throw new Error('RESEND_API_KEY não foi definida');
      if (!remetente) throw new Error('EMAIL_REMETENTE não foi definido');
      const r = await buscar('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: remetente, to: [para], subject: assunto, text: texto, html }),
      });
      if (!r.ok) throw new Error(`Resend respondeu ${r.status}`);
    },
  };
}

export function transporteConsole({ log = console.log } = {}) {
  return {
    nome: 'console',
    async enviar({ para, assunto, texto }) {
      log(`[e-mail para ${para}] ${assunto}\n${texto}`);
    },
  };
}

export function transporteMemoria() {
  const enviados = [];
  return {
    nome: 'memoria',
    enviados,
    async enviar(msg) {
      enviados.push(msg);
    },
  };
}

/** Escolhe o transporte pelas variáveis de ambiente. */
export function transporteDoAmbiente(env) {
  const tipo = env.EMAIL_TRANSPORTE || (env.NODE_ENV === 'production' ? 'resend' : 'console');
  if (tipo === 'resend') return transporteResend({ chave: env.RESEND_API_KEY, remetente: env.EMAIL_REMETENTE });
  if (tipo === 'console') return transporteConsole();
  throw new Error(`EMAIL_TRANSPORTE desconhecido: ${tipo}`);
}

const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** E-mail com um botão: o mesmo texto em HTML simples e em texto puro (para quem não abre HTML). */
export function mensagemComLink({ para, assunto, saudacao, paragrafos, rotuloLink, link, rodape }) {
  const texto = [saudacao, '', ...paragrafos, '', `${rotuloLink}: ${link}`, '', rodape].join('\n');
  const html = `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.5">
<p>${escapar(saudacao)}</p>
${paragrafos.map((p) => `<p>${escapar(p)}</p>`).join('\n')}
<p><a href="${escapar(link)}" style="display:inline-block;padding:12px 20px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:8px">${escapar(rotuloLink)}</a></p>
<p style="font-size:13px;color:#475569">Se o botão não abrir, copie este endereço: ${escapar(link)}</p>
<p style="font-size:13px;color:#475569">${escapar(rodape)}</p>
</body></html>`;
  return { para, assunto, texto, html };
}
