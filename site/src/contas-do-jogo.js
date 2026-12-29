// Contas e frases do jogo que só as telas de dentro, a página inicial e o Cadastro mostram: a tabela de pontos, os tetos do dia, quando o
// Placar zera e o que falta para passar quem está acima. Fora de dados.js, que toda visita baixa antes de ver qualquer coisa.
import { AGORA, REGRAS, comPts, plural, umOuVarios } from './dados.js';

const SEM_EXEMPLO = import.meta.env.VITE_FONTE === 'api'; // a mesma constante do build de dados.js

const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
// A hora no fuso das regras (o do servidor), para ler com getUTC*: o placar vira na mesma hora para todo mundo, esteja o
// aparelho no fuso que for. Os dados de exemplo são escritos no horário de quem vê, e ficam nele.
const noFusoDasRegras = (ms) => new Date(ms + (SEM_EXEMPLO ? REGRAS.periodo.fusoHorarioMinutos : -AGORA.getTimezoneOffset()) * 60000);
const hojeNasRegras = () => noFusoDasRegras(AGORA.getTime()).getUTCDay();
// Segundos até o próximo reset semanal (dia e hora de REGRAS.periodo), contados de "agora" (ms).
export function segundosAteReset(agora = AGORA.getTime()) {
  const l = noFusoDasRegras(agora);
  const dias = (REGRAS.periodo.inicioSemanaDia - l.getUTCDay() + 7) % 7;
  const falta = Math.round((Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() + dias, REGRAS.periodo.inicioSemanaHora) - l) / 1000);
  return falta > 0 ? falta : falta + 7 * 86400;
}
// Quanto falta, a partir dos minutos: "9h 32min"; de 24 h em diante, dias e horas: "4 dias e 13h".
export function tempoQueFalta(minutos) {
  const h = Math.floor(minutos / 60);
  if (h < 24) return `${h}h ${String(minutos % 60).padStart(2, '0')}min`;
  return plural(Math.floor(h / 24), 'dia', 'dias') + (h % 24 ? ` e ${h % 24}h` : '');
}
// "Hoje, domingo · zera à meia-noite (Brasília)" ou "Hoje, terça · zera segunda às 00:00 (Brasília)"
export function fraseReset() {
  const { dia, hora, fuso } = resetSemanal();
  const amanha = DIAS_LONGOS[(hojeNasRegras() + 1) % 7];
  const quando = amanha === dia && hora === '00:00' ? 'zera à meia-noite' : `zera ${dia} às ${hora}`;
  return `Hoje, ${DIAS_LONGOS[hojeNasRegras()]} · ${quando} (${fuso})`;
}

// Reset da semana em texto: { dia: 'segunda', hora: '00:00', fuso: 'Brasília' }. O dia zera à meia-noite.
export function resetSemanal() {
  const { inicioSemanaDia, inicioSemanaHora, fusoHorarioMinutos: f } = REGRAS.periodo;
  const fuso = f === -180 ? 'Brasília' : `UTC${f < 0 ? '−' : '+'}${Math.abs(f) / 60}`;
  return { dia: DIAS_LONGOS[inicioSemanaDia], hora: `${String(inicioSemanaHora).padStart(2, '0')}:00`, fuso };
}

// UMA tabela de regras de pontos (a tela Como pontuar e os estados vazios), lida na hora de mostrar (no modo api as
// regras chegam do servidor depois que este arquivo carrega). Nada de número de ponto escrito à mão; sem bônus de post.
export function tabelaRegras() {
  const { pontos: p, limites: l } = REGRAS;
  const porPost = l.comentariosPontuadosPorPost;
  const linhas = [
    { acao: 'curtir', icone: 'coracao', nome: 'Curtir um post', pts: p.curtir, limite: 'pontua uma vez por post' },
    { acao: 'comentar', icone: 'comentario', nome: 'Comentar um post', pts: p.comentar, limite: `com ${l.comentarioMinCaracteres}+ caracteres${porPost ? ` · ${plural(porPost, 'comentário pontua', 'comentários pontuam')} por post` : ''}` },
    { acao: 'curtidaRecebida', icone: 'coracao', nome: 'Receber uma curtida', pts: p.curtidaRecebida, limite: 'num post seu' },
    { acao: 'comentarioRecebido', icone: 'comentario', nome: 'Receber um comentário', pts: p.comentarioRecebido, limite: 'num post seu' },
  ];
  if (p.publicarPost > 0) linhas.push({ acao: 'publicar', icone: 'link', nome: 'Postar um link', pts: p.publicarPost, limite: l.postsPorDia ? `até ${l.postsPorDia} por dia` : 'sem limite por dia' });
  return linhas;
}
// "Até 30 pts por dia engajando e 60 pts recebendo." (os tetos diários do backend; 0 = sem teto)
export function fraseTetos() {
  const { pontosDiariosEngajador: e, pontosDiariosCriador: c } = REGRAS.limites;
  const parte = (n, onde) => (n ? `${comPts(n)} por dia ${onde}` : `sem teto ${onde}`);
  return `Até ${parte(e, 'curtindo e comentando')} e ${parte(c, 'com o que seus posts recebem')}.`;
}

// Quantos comentários (+3 cada) cobrem os pontos que faltam. No placar de criador só conta o que os seus posts recebem:
// são comentários recebidos (+2 cada). Comentário sem ponto nas regras não cobre nada: devolve vazio.
export const bastamComentarios = (faltaPts, tipo) => {
  const recebido = tipo === 'criador';
  const c = recebido ? REGRAS.pontos.comentarioRecebido : REGRAS.pontos.comentar;
  if (!(c > 0)) return '';
  const n = Math.ceil(faltaPts / c);
  const vale = n === 1 ? `(+${c})` : `(+${c} cada)`;
  if (recebido) return `Basta receber ${plural(n, 'comentário', 'comentários')} ${vale}.`;
  return `${umOuVarios(n, 'Basta', 'Bastam')} ${plural(n, 'comentário', 'comentários')} ${vale}.`;
};

// "Sua posição" no Placar: o que falta para passar quem está logo acima (nunca "faltam 0"): empate pede 1 pt;
// quem lidera vê a vantagem sobre o 2º. A lista vem em ordem de pontos: [{ p: pessoa (eu: true para você), pts }].
// falta: pts para passar quem está acima (0 para quem lidera); valor e max: a barra de progresso.
export function frasePlacar(lista) {
  const i = lista.findIndex((l) => l.p.eu);
  const primeiroNome = (l) => l.p.nome.split(' ')[0];
  if (i < 0) return null;
  if (i === 0) {
    const segundo = lista[1];
    if (!segundo) return { texto: 'Você lidera', valor: 1, max: 1, falta: 0 };
    const vantagem = lista[0].pts - segundo.pts;
    return vantagem === 0
      ? { texto: `Empate com ${primeiroNome(segundo)} no 1º lugar · ${comPts(1)} para ficar na frente`, valor: lista[0].pts, max: lista[0].pts + 1, falta: 1 }
      : { texto: `Você lidera · ${comPts(vantagem)} à frente do 2º lugar`, valor: 1, max: 1, falta: 0 };
  }
  const acima = lista[i - 1];
  const falta = acima.pts - lista[i].pts + 1;
  return {
    texto: acima.pts === lista[i].pts ? `Empate com ${primeiroNome(acima)} · ${comPts(falta)} para passar` : `Faltam ${comPts(falta)} para passar ${primeiroNome(acima)}`,
    valor: lista[i].pts,
    max: acima.pts + 1,
    falta,
  };
}
