/**
 * Envio de e-mail com transporte trocável (EMAIL_TRANSPORTE):
 * - resend: a API do Resend (padrão em produção). Precisa de RESEND_API_KEY e de um remetente (src/ambiente.js).
 * - console: escreve o e-mail no log, sem enviar (padrão no desenvolvimento).
 * - memoria: guarda os e-mails numa lista (testes).
 * Trocar de serviço é escrever outro transporte com a mesma função enviar({ para, assunto, texto, html }).
 */

import { identidadeDoAmbiente } from './ambiente.js';
import { limparTexto } from './registro.js';

const LIMITE_RESEND_MS = 10_000;

/**
 * Único ponto que escreve no log uma falha de e-mail: código, tipo e motivo, numa linha só. O motivo vem de fora
 * (Resend, banco) e às vezes cita o endereço de quem ia receber: todo pedaço de texto com @ sai inteiro.
 * O corte de tamanho vem depois da limpeza, para não deixar meio e-mail no fim da linha.
 * @param {string} oque completa "não deu para ..." (ex.: "enviar o link de senha nova")
 */
export function registrarFalhaDeEmail(oque, e, escrever = console.error) {
  const codigo = typeof e?.code === 'string' && /^\w{1,40}$/.test(e.code) ? `${e.code}: ` : '';
  const motivo = limparTexto(String(e?.message ?? e).replace(/\S*(?:@|%40)\S*/gi, '[e-mail-removido]').replace(/\s+/g, ' '), 300);
  escrever(`[e-mail] não deu para ${oque}: ${codigo}${motivo}`);
}

export function transporteResend({ chave, remetente, fetch: buscar = globalThis.fetch, limiteMs = LIMITE_RESEND_MS }) {
  return {
    nome: 'resend',
    async enviar({ para, assunto, texto, html }) {
      if (!chave) throw new Error('RESEND_API_KEY não foi definida');
      if (!remetente) throw new Error('sem remetente: defina SITE_URL com o domínio próprio ou EMAIL_REMETENTE');
      const r = await buscar('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: remetente, to: [para], subject: assunto, text: texto, html }),
        // Sem limite, um Resend fora do ar deixava o pedido (ex.: mudar e-mail) pendurado até a hospedagem desistir.
        signal: AbortSignal.timeout(limiteMs),
      }).catch((e) => {
        if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new Error(`Resend não respondeu em ${limiteMs / 1000} s`);
        // Só o código do erro: a mensagem original pode trazer o cabeçalho com a RESEND_API_KEY (ex.: chave com quebra de linha).
        const codigo = [e?.cause?.code, e?.code].find((c) => typeof c === 'string' && /^[A-Z][A-Z0-9_]*$/.test(c)) ?? 'sem código';
        throw new Error(`não deu para falar com o Resend (${codigo})`);
      });
      if (!r.ok) {
        // O Resend explica o motivo (ex.: domínio do remetente não verificado) no corpo; vai para o log (registrarFalhaDeEmail), nunca para a tela.
        // Sem a chave, mesmo que a resposta repita o que recebeu (ex.: chave colada no campo do remetente).
        const semChave = (t) => t.replaceAll(chave, '[chave]').replace(/\bre_\w+/g, '[chave]');
        const corpo = await r.json().catch(() => null);
        const tipo = /^\w{1,60}$/.test(corpo?.name ?? '') ? ` (${corpo.name})` : '';
        const motivo = semChave(String(corpo?.message ?? '').slice(0, 2000));
        throw new Error(`Resend respondeu ${r.status}${tipo}${motivo ? `: ${motivo}` : ''}`);
      }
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

/** Transporte que recusa todo envio e diz por quê: melhor falhar claro do que mandar um e-mail que não funciona. */
export function transporteIndisponivel(motivo) {
  return {
    nome: 'indisponivel',
    async enviar() {
      throw new Error(motivo);
    },
  };
}

/** Escolhe o transporte pelas variáveis de ambiente. */
export function transporteDoAmbiente(env) {
  const tipo = env.EMAIL_TRANSPORTE || (env.NODE_ENV === 'production' ? 'resend' : 'console');
  const { siteUrl, remetente, chaveResend } = identidadeDoAmbiente(env);
  // Sem SITE_URL os links dos e-mails apontariam para localhost: não envia nada até o endereço ser definido.
  if (env.NODE_ENV === 'production' && tipo === 'resend' && !siteUrl) {
    return transporteIndisponivel('SITE_URL não foi definida: o e-mail não é enviado para não levar um link para localhost');
  }
  if (tipo === 'resend') return transporteResend({ chave: chaveResend, remetente });
  if (tipo === 'console') return transporteConsole();
  throw new Error(`EMAIL_TRANSPORTE desconhecido: ${tipo}`);
}

const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// As cores do site (site/src/estilos/tokens.css, tema escuro), por extenso: programa de e-mail não lê variável de CSS.
const COR = { pagina: '#000000', cartao: '#0a1a33', texto: '#f2f5fa', apoio: '#9dadc8', link: '#8fa8d3', linha: '#1e3761', botao: '#41b9c4', letraDoBotao: '#03131a' };

/**
 * E-mail com um botão: o mesmo texto em HTML simples e em texto puro (para quem não abre HTML).
 * O HTML não usa imagem nem script; o botão é uma tabela com cor de fundo (aparece também no Outlook)
 * e o endereço aparece por extenso logo abaixo, para quem não vê o botão.
 * Cada fundo vai também em bgcolor e cada texto leva a própria cor: se o programa ignora ou troca uma delas, nada some.
 * `previa` é a frase que a caixa de entrada mostra ao lado do assunto.
 */
export function mensagemComLink({ para, assunto, saudacao, paragrafos, rotuloLink, link, rodape, previa }) {
  const texto = [saudacao, '', ...paragrafos, '', `${rotuloLink}:`, link, '', '--', rodape].join('\n');
  const html = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${escapar(assunto)}</title></head>
<body bgcolor="${COR.pagina}" style="margin:0;padding:0;background:${COR.pagina};font-family:Arial,Helvetica,sans-serif;color:${COR.texto}">
${previa ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapar(previa)}</div>\n` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${COR.pagina}" style="background:${COR.pagina}"><tr><td align="center" bgcolor="${COR.pagina}" style="padding:24px 12px">
<p style="margin:0 0 20px;font-size:26px;line-height:1.2;font-weight:bold;color:${COR.texto}">Engaja<span style="font-weight:normal;color:${COR.botao}">Dev</span></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${COR.cartao}" style="max-width:520px;background:${COR.cartao};border-radius:24px"><tr><td bgcolor="${COR.cartao}" style="padding:28px 28px 24px;border-radius:24px;font-size:16px;line-height:1.6;color:${COR.texto}">
<p style="margin:0 0 16px;font-size:20px;font-weight:bold;color:${COR.texto}">${escapar(saudacao)}</p>
${paragrafos.map((p) => `<p style="margin:0 0 16px;color:${COR.texto}">${escapar(p)}</p>`).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td bgcolor="${COR.botao}" style="background:${COR.botao};border-radius:24px"><a href="${escapar(link)}" style="display:inline-block;padding:14px 24px;font-size:16px;font-weight:bold;color:${COR.letraDoBotao};text-decoration:none">${escapar(rotuloLink)}</a></td></tr></table>
<p style="margin:0 0 4px;font-size:14px;color:${COR.apoio}">Se o botão não abrir, copie este endereço no navegador:</p>
<p style="margin:0 0 24px;font-size:14px;word-break:break-all;color:${COR.link}"><a href="${escapar(link)}" style="color:${COR.link}">${escapar(link)}</a></p>
<hr style="border:0;border-top:1px solid ${COR.linha};margin:0 0 16px">
<p style="margin:0;font-size:14px;color:${COR.apoio}">${escapar(rodape)}</p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:${COR.apoio}">EngajaDev. Este e-mail foi enviado por um endereço que não recebe respostas.</p>
</td></tr></table>
</body></html>
`;
  return { para, assunto, texto, html };
}
