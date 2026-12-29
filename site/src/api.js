// Conversa com o backend do EngajaDev (modo api). Mesmo formato do frontend antigo (frontend/src/api.js):
// em erro lança um Error com a mensagem do servidor (em português), mais .status, .campo e .dados.
//
// A API grátis da Render dorme depois de 15 min parada e o 1º pedido pode levar até ~50 s. Quando um pedido passa de
// AVISO_APOS_MS sem resposta, aparece um aviso embaixo (região viva, sem bloquear a tela) que some quando o servidor responde.
// O limite de espera é folgado (TEMPO_MAX_MS): passou dele, o pedido falha como falta de conexão e cada tela oferece "Tentar de novo".
// O aviso e o limite valem até o corpo terminar de chegar: resposta que começa e para no meio também solta a tela. Num arquivo,
// contam só o tempo sem chegar nada: em conexão lenta ele pode levar minutos, e cada pedaço recomeça a conta.
export const AVISO_APOS_MS = 4000;
export const TEMPO_MAX_MS = 70000;
export const TEXTO_ACORDANDO = 'O servidor estava dormindo e está acordando, isso leva até 1 minuto na primeira visita.';

let esperando = 0;
let relogio = null;
let regiao = null;
const mostrarAviso = (texto) => {
  if (typeof document === 'undefined') return;
  if (!regiao?.isConnected) {
    regiao = document.createElement('div');
    regiao.className = 'aviso-servidor';
    regiao.setAttribute('role', 'status');
    regiao.setAttribute('aria-live', 'polite');
    document.body.appendChild(regiao);
  }
  regiao.textContent = texto;
  regiao.hidden = !texto;
};
function comecouEspera() {
  if (++esperando === 1) relogio = setTimeout(() => mostrarAviso(TEXTO_ACORDANDO), AVISO_APOS_MS);
}
function terminouEspera() {
  if (--esperando > 0) return;
  esperando = 0;
  clearTimeout(relogio);
  if (regiao) mostrarAviso('');
}

// quieto = pedido que a pessoa não fez (a contagem do sino): não mostra o aviso do servidor acordando.
// Sessão vencida (401), num lugar só para todas as telas: fonte-api.js confere com o servidor, guarda o que a pessoa escrevia
// e leva ao Entrar. Aí o pedido não responde mais (a página vai ser trocada), e nenhuma tela mostra um erro no caminho.
// Fora daqui ficam os dois pedidos em que 401 é resposta normal: a senha errada e o "quem está conectado".
const SEM_SESSAO = ['/auth/entrar', '/auth/eu'];
let aoPerderSessao = null;
export const ouvirSessaoVencida = (ouvinte) => {
  aoPerderSessao = ouvinte;
};

// Tudo o que muda alguma coisa vai com a conta desta tela (X-Conta). Se outra aba entrou com outra conta, o servidor recusa em
// vez de gravar no nome dela: é ele quem confere, porque só ele sabe, na hora, de quem é a sessão. A tela então recomeça.
let contaDaTela = () => undefined;
let aoTrocarConta = null;
export const ouvirContaTrocada = (qualConta, ouvinte) => {
  contaDaTela = qualConta;
  aoTrocarConta = ouvinte;
};

// Quando quem falhou foi o servidor, a mesma frase em toda tela, janela e aviso (sem o ponto final). '' = não foi ele.
export const falhaDoServidor = (falha) => (falha?.status === 500 ? 'O servidor teve um problema' : falha?.status > 500 ? 'O servidor não está respondendo' : '');

// O aviso de uma ação de um toque (curtir, seguir) que não deu certo: o que falhou e por quê. A recusa vem do servidor já explicada.
export const avisoDeFalha = (oQue, falha) => {
  const servidor = falhaDoServidor(falha);
  return falha?.status && !servidor ? falha.message : `${oQue}. ${servidor || 'Confira a conexão'}.`;
};

const semResposta = (mensagem) => Object.assign(new Error(mensagem), { status: 0 });
const DEMOROU = 'O servidor demorou demais para responder. Tente de novo.';

// O corpo de uma resposta. Cortado, vazio (fora do 204) ou que não é JSON não é sucesso: o servidor pode ter gravado, mas a
// tela não sabe o quê. Falha como falta de conexão (status 0), e quem envia trata como envio sem resposta. Recusa sem corpo
// legível continua recusa: o status já diz o que houve.
async function lerDados(res) {
  try {
    const txt = await res.text();
    return txt || res.status !== 204 ? JSON.parse(txt) : null;
  } catch {
    if (res.ok) throw semResposta('A conexão caiu antes do fim da resposta. Confira sua internet e tente de novo.');
    return null;
  }
}
async function lerArquivo(res, chegouAlgo) {
  const nome = res.headers.get('content-disposition')?.match(/filename="?([\w.-]+)/)?.[1];
  const partes = [];
  try {
    const leitor = res.body.getReader();
    for (;;) {
      chegouAlgo();
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value);
    }
  } catch {
    throw semResposta('A conexão caiu antes do fim do arquivo. Tente de novo.');
  }
  return { blob: new Blob(partes, { type: res.headers.get('content-type') ?? '' }), nome };
}

// arquivo: true devolve o corpo como veio, para salvar no aparelho: { blob, nome }. Erro continua igual.
export async function api(caminho, { metodo = 'GET', corpo, quieto = false, arquivo = false } = {}) {
  let res;
  let dados;
  const controle = new AbortController();
  const contarLimite = () => setTimeout(() => controle.abort(), TEMPO_MAX_MS);
  let limite = contarLimite();
  const conta = metodo === 'GET' ? undefined : contaDaTela();
  if (!quieto) comecouEspera();
  const chegouAlgo = () => {
    clearTimeout(limite);
    limite = contarLimite();
    if (quieto) return;
    terminouEspera();
    comecouEspera();
  };
  try {
    res = await fetch(`/api${caminho}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: { ...(corpo !== undefined && { 'content-type': 'application/json' }), ...(conta && { 'x-conta': String(conta) }) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: controle.signal,
    });
    dados = await (arquivo && res.ok ? lerArquivo(res, chegouAlgo) : lerDados(res));
  } catch (e) {
    const falha = controle.signal.aborted ? semResposta(DEMOROU) : res ? e : semResposta('Sem conexão com o servidor. Confira sua internet e tente de novo.');
    // aceito: o começo da resposta chegou, e era a do servidor dizendo que fez. Só o resto se perdeu.
    falha.aceito = Boolean(res?.ok && res.headers.get('content-type')?.includes('json'));
    throw falha;
  } finally {
    clearTimeout(limite);
    if (!quieto) terminouEspera();
  }
  if (res.status === 401 && aoPerderSessao && !SEM_SESSAO.includes(caminho) && (await aoPerderSessao())) return new Promise(() => {});
  if (dados?.outraConta && aoTrocarConta) {
    aoTrocarConta();
    return new Promise(() => {}); // como na sessão vencida: a página vai ser trocada
  }
  if (!res.ok) {
    const mensagem = dados?.erro ?? 'O servidor não respondeu como esperado. Tente de novo em instantes.';
    throw Object.assign(new Error(mensagem), { status: res.status, campo: dados?.campo, dados });
  }
  return dados;
}

// Envio que não dá para repetir às cegas (resgatar, atender um resgate): sem resposta (conexão, prazo, erro no meio do
// caminho) não se sabe se o servidor fez. Antes de deixar a pessoa repetir, confere. conferir() devolve o que o servidor
// tem desse envio, ou null se ele não aconteceu. O erro sai com incerto: true só quando nem conferir deu, e com causa = o erro
// do envio (ou o da conferência, se foi só ela), para a tela dizer se foi a conexão ou o servidor.
export async function enviarConferindo(enviar, conferir) {
  try {
    return (await enviar()) || (await conferirEnvio(conferir));
  } catch (e) {
    if (e.conferido || e.incerto || (e.status > 0 && e.status < 500)) throw e; // já conferido, ou o servidor recusou
    return conferirEnvio(conferir, e);
  }
}
export async function conferirEnvio(conferir, causa) {
  let feito;
  try {
    feito = await conferir();
  } catch (e) {
    throw Object.assign(new Error('Sem resposta do servidor.'), { status: 0, incerto: true, causa: causa || e });
  }
  if (!feito) throw Object.assign(new Error('O envio não chegou ao servidor.'), { status: 0, conferido: true, causa });
  return feito;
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
