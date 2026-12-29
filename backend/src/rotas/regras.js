import { Router } from 'express';
import { erro } from '../erros.js';
import { transacao } from '../db.js';
import { validar, achatar, ESQUEMA } from '../regras.js';
import { exigirAdmin } from './auth.js';
import { auditar } from '../auditoria.js';
import { TERMOS_VERSAO } from '../termos.js';

export function rotasRegras(ctx) {
  const r = Router();
  const admin = exigirAdmin(ctx, 'Só quem administra pode ver e mudar as regras.');

  // Regras em vigor, públicas: a tela "Como pontuar" lê daqui.
  r.get('/regras', (_req, res) => res.json(ctx.regras()));

  // Versão em vigor dos Termos de uso e da Política de privacidade.
  r.get('/termos', (_req, res) => res.json({ versao: TERMOS_VERSAO }));

  r.get('/admin/regras', admin, (_req, res) => res.json({ regras: ctx.regras.detalhe() }));

  /**
   * Muda regras. Aceita { "pontos.curtir": 2 } ou { pontos: { curtir: 2 } }.
   * Valor null tira a mudança feita pelo admin e volta ao arquivo ou ao padrão.
   */
  r.put('/admin/regras', admin, async (req, res) => {
    const corpo = req.body && typeof req.body === 'object' ? req.body : {};
    const plano = {};
    for (const [k, v] of Object.entries(corpo)) {
      if (!k.includes('.') && v && typeof v === 'object') Object.assign(plano, achatar({ [k]: v }));
      else plano[k] = v;
    }
    const erros = [];
    const gravar = [];
    const remover = [];
    for (const [chave, valor] of Object.entries(plano)) {
      if (!ESQUEMA[chave]) erros.push(`Regra desconhecida: ${chave}.`);
      else if (valor === null) remover.push(chave);
      else {
        const v = validar(chave, valor);
        if (v.ok) gravar.push([chave, v.valor]);
        else erros.push(v.erro);
      }
    }
    // As duas regras se cruzam: cada valor cabe na sua faixa, mas juntos podem impedir qualquer comentário de pontuar.
    const [MIN, MAX] = ['limites.comentarioMinCaracteres', 'texto.comentarioMax'];
    if (!erros.length && (MIN in plano || MAX in plano)) {
      const depois = Object.fromEntries(ctx.regras.detalhe().map((d) => [d.chave, plano[d.chave] === null ? (d.arquivo ?? d.padrao) : d.valor]));
      Object.assign(depois, Object.fromEntries(gravar));
      if (depois[MIN] > depois[MAX]) {
        erros.push(`Com o mínimo para pontuar (${depois[MIN]}) maior que o tamanho máximo do comentário (${depois[MAX]}), nenhum comentário pontuaria.`);
      }
    }
    if (erros.length) throw erro(400, erros.join(' '), { erros });
    const mudadas = [...gravar.map(([chave]) => chave), ...remover];
    await transacao(ctx.db, async (db) => {
      for (const [chave, valor] of gravar) {
        await db.run(
          `INSERT INTO regras_override (chave, valor, alterado_por, alterado_em) VALUES (?, ?, ?, ?)
           ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor,
             alterado_por = excluded.alterado_por, alterado_em = excluded.alterado_em`,
          [chave, valor, req.usuario.id, ctx.agora()],
        );
      }
      for (const chave of remover) await db.run('DELETE FROM regras_override WHERE chave = ?', [chave]);
      if (mudadas.length) await auditar({ ...ctx, db }, req.usuario, 'regras_mudadas', { campos: mudadas });
    });
    if (mudadas.length) ctx.registrarAcao(req, 'regras_mudadas');
    await ctx.regras.recarregar();
    res.json({ regras: ctx.regras.detalhe() });
  });

  return r;
}
