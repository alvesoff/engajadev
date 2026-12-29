// O Post Destaque do Feed (o critério está em DESTAQUE, dados.js).
import { COMENTARIOS, DESTAQUE, EU, EXTRATO, POSTS, idadeMin, post } from './dados.js';
import { segundosAteReset } from './contas-do-jogo.js';

const SEM_EXEMPLO = import.meta.env.VITE_FONTE === 'api'; // a mesma constante do build de dados.js

// Modo exemplo: só se sabe quem comentou por COMENTARIOS e o que a Ana curtiu pelo EXTRATO.
function engajamentoDeOutros(p) {
  const quem = (u) => (u === 'eu' ? EU.usuario : u);
  const autor = quem(p.autor);
  const curtiu = autor === EU.usuario && EXTRATO.some((d) => d.itens.some((i) => i.tipo === 'curtida' && i.post === p.id));
  const comentou = (COMENTARIOS[p.id] || []).filter((c) => quem(c.autor) === autor).length;
  return { curtidas: p.curtidas - (curtiu ? 1 : 0), comentarios: p.comentarios - comentou };
}
export function postDestaque() {
  if (SEM_EXEMPLO) return DESTAQUE.id ? { post: post(DESTAQUE.id), motivo: DESTAQUE.motivo } : null;
  const desde = (7 * 86400 - segundosAteReset()) / 60; // minutos desde o começo da semana
  const total = (l) => l.outros.curtidas + l.outros.comentarios;
  const [melhor] = POSTS.map((p) => ({ p, idade: idadeMin(p.quando, p.hora), outros: engajamentoDeOutros(p) }))
    .filter((l) => l.idade <= desde && total(l) > 0)
    .sort((a, b) => total(b) - total(a) || b.outros.comentarios - a.outros.comentarios || b.idade - a.idade);
  return melhor ? { post: melhor.p, motivo: 'semana' } : null;
}
