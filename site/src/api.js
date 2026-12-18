// Conversa com o backend do EngajaDev (modo api). Mesmo formato do frontend antigo (frontend/src/api.js):
// em erro lança um Error com a mensagem do servidor (em português), mais .status, .campo e .dados.
export async function api(caminho, { metodo = 'GET', corpo } = {}) {
  let res;
  try {
    res = await fetch(`/api${caminho}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: corpo === undefined ? {} : { 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw Object.assign(new Error('Sem conexão com o servidor. Confira sua internet e tente de novo.'), { status: 0 });
  }
  let dados = null;
  try {
    const txt = await res.text();
    dados = txt ? JSON.parse(txt) : null;
  } catch {
    dados = null;
  }
  if (!res.ok) {
    const mensagem = dados?.erro ?? 'O servidor não respondeu como esperado. Tente de novo em instantes.';
    throw Object.assign(new Error(mensagem), { status: res.status, campo: dados?.campo, dados });
  }
  return dados;
}

// Por que uma curtida ou comentário não pontuou (o "motivo" que o backend devolve). O modo exemplo usa os mesmos textos.
export const MOTIVOS = {
  proprio_post: 'Engajar no próprio post não pontua.',
  ja_curtiu: 'Você já curtiu este post.',
  ja_pontuou: 'Curtida de volta! Ela já tinha pontuado antes, então não soma de novo.',
  comentario_curto: 'Comentário publicado. Comentários curtos não pontuam: capriche mais no próximo!',
  limite_comentarios_post: 'Comentário publicado. Você já pontuou comentando neste post.',
  limite_diario_engajador: 'Você chegou ao limite de pontos de hoje. Amanhã tem mais!',
  limite_diario_criador: 'O autor já chegou ao limite de pontos de hoje.',
};
