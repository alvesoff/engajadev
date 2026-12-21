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

/**
 * E-mail com um botão: o mesmo texto em HTML simples e em texto puro (para quem não abre HTML).
 * O HTML não usa imagem nem script; o botão é uma tabela com cor de fundo (aparece também no Outlook)
 * e o endereço aparece por extenso logo abaixo, para quem não vê o botão.
 * `previa` é a frase que a caixa de entrada mostra ao lado do assunto.
 */
export function mensagemComLink({ para, assunto, saudacao, paragrafos, rotuloLink, link, rodape, previa }) {
  const texto = [saudacao, '', ...paragrafos, '', `${rotuloLink}:`, link, '', '--', rodape].join('\n');
  const html = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(assunto)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
${previa ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapar(previa)}</div>\n` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:8px"><tr><td style="padding:28px 28px 24px;font-size:16px;line-height:1.6">
<p style="margin:0 0 16px;font-size:20px;font-weight:bold">${escapar(saudacao)}</p>
${paragrafos.map((p) => `<p style="margin:0 0 16px">${escapar(p)}</p>`).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td bgcolor="#1d4ed8" style="background:#1d4ed8;border-radius:8px"><a href="${escapar(link)}" style="display:inline-block;padding:14px 24px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${escapar(rotuloLink)}</a></td></tr></table>
<p style="margin:0 0 4px;font-size:14px;color:#334155">Se o botão não abrir, copie este endereço no navegador:</p>
<p style="margin:0 0 24px;font-size:14px;word-break:break-all"><a href="${escapar(link)}" style="color:#1d4ed8">${escapar(link)}</a></p>
<hr style="border:0;border-top:1px solid #e2e8f0;margin:0 0 16px">
<p style="margin:0;font-size:14px;color:#334155">${escapar(rodape)}</p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#475569">EngajaDev. Este e-mail foi enviado por um endereço que não recebe respostas.</p>
</td></tr></table>
</body></html>
`;
  return { para, assunto, texto, html };
}
