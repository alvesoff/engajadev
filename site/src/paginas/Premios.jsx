// Resgate de prêmios: o prêmio mais perto do saldo no único cartão da tela; os outros em lista, um grupo embaixo do outro. No computador, o cartão
// fica à esquerda e a lista à direita.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import EscolherPost, { ateQuando, useEscolhaDePost } from '../componentes/EscolherPost.jsx';
import { Botao, Carregando, Erro, Alerta, Campo } from '../componentes/ui.jsx';
import { Abas, Chips, Progresso, Modal, AvisoEnvio } from '../componentes/ui-telas.jsx';
import { PREMIOS, RESGATES, comPts, formatar, plural, umOuVarios } from '../dados.js';
import { bastamComentarios } from '../contas-do-jogo.js';
import { useEstado, useEstadoTela, useEnvio } from '../estado.jsx';
import { falhaDoServidor } from '../api.js';
import { INTERVALO } from '../clique-duplo.js';
import { PaginaLista } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import '../estilos/tela-grande.css';
import '../estilos/premios.css';
import { API, servidor } from '../fonte.js';
import { apagarTentativa, guardarTentativa, lerTentativa } from '../tentativas.js';

// resgate de um prêmio que saiu do catálogo (modo api): mostra o nome que o servidor mandou
const premioDo = (r) => PREMIOS.find((x) => x.id === r.premio) || { nome: r.nome, descricao: '' };
const CATEGORIAS = ['Todos', 'Brindes', 'Experiências', 'Cursos', 'Destaques'].map((c) => ({ valor: c, nome: c }));
const ABAS = [
  { valor: 'catalogo', nome: 'Catálogo' },
  { valor: 'resgates', nome: 'Meus resgates' },
];

const novaChave = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const RECENTE_MS = 24 * 60 * 60 * 1000; // pedido do mesmo prêmio neste prazo: a tela avisa antes de cobrar outro
const semEstoque = (p) => p.selo === 'Esgotado'; // modo api: estoque 0
const diaDe = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }); // "12 de dez."

// Número de pontos: todos terminam na mesma beirada da direita. --l = letras do número, para o comprido diminuir em vez de sair da tela.
function Pts({ valor, menos = false, tamanho = '' }) {
  const numero = valor === null ? '—' : `${menos ? '−' : ''}${formatar(valor)}`;
  return (
    <span className={`premios__pts ${tamanho && `premios__pts--${tamanho}`}`.trim()} style={{ '--l': numero.length }}>
      <b>{numero}</b> <small>{umOuVarios(valor, 'pt', 'pts')}</small>
    </span>
  );
}

// Uma linha da lista: o prêmio do catálogo ou o pedido de Meus resgates.
function Linha({ nome, texto, acao, pts, menos, apagada, titulo: Titulo = 'h3' }) {
  return (
    <li className={apagada ? 'premios__apagada' : undefined}>
      <div>
        <Titulo className="premios__nome">{nome}</Titulo>
        {texto && <p>{texto}</p>}
      </div>
      <div className="premios__acao">{acao}</div>
      <Pts valor={pts} menos={menos} />
    </li>
  );
}

function LinhaPremio({ premio, saldo, onResgatar }) {
  const falta = premio.pts - saldo;
  let acao;
  if (semEstoque(premio)) acao = premio.selo;
  else if (falta > 0) {
    acao = (
      <span>
        {umOuVarios(falta, 'Falta', 'Faltam')} {formatar(falta)}
        <span className="sr-only"> {umOuVarios(falta, 'ponto', 'pontos')}</span>
      </span>
    );
  } else {
    acao = (
      <Botao tipo="secundario" onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
        Resgatar
      </Botao>
    );
  }
  return <Linha nome={premio.nome} texto={premio.descricao} acao={acao} pts={premio.pts} apagada={semEstoque(premio)} />;
}

// O mais perto do saldo: o mais barato que ainda falta; se todos já cabem, o mais caro deles. Esgotado não vira destaque.
function maisPerto(lista, saldo) {
  const ordem = lista.filter((p) => !semEstoque(p)).sort((a, b) => a.pts - b.pts);
  return ordem.find((p) => p.pts > saldo) || ordem.at(-1);
}

function PremioPerto({ premio, saldo, onResgatar }) {
  const falta = premio.pts - saldo;
  return (
    <section className="premios__cartao" aria-labelledby="premio-perto">
      <p className="premios__porque">{falta > 0 ? 'O mais perto do seu saldo' : 'O maior que cabe no seu saldo'}</p>
      <div className="premios__perto">
        <div>
          <h2 id="premio-perto">{premio.nome}</h2>
          {premio.descricao && <p>{premio.descricao}</p>}
        </div>
        <Pts valor={premio.pts} tamanho="m" />
      </div>
      <div className="premios__pe">
        {falta > 0 ? (
          <>
            <div>
              <Progresso valor={saldo} max={premio.pts} rotulo={`Progresso até ${premio.nome}: ${formatar(saldo)} de ${formatar(premio.pts)}`} />
              <p>
                <strong>{`${umOuVarios(falta, 'Falta', 'Faltam')} ${comPts(falta)}.`}</strong> {bastamComentarios(falta)}
              </p>
            </div>
            <Botao para="/feed">Ganhar pontos</Botao>
          </>
        ) : (
          <Botao onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
            Resgatar
          </Botao>
        )}
      </div>
    </section>
  );
}

// O cartão que diz por que não há lista: catálogo fechado, filtro sem resultado ou nenhum resgate.
function Aviso({ titulo, texto, children }) {
  return (
    <section className="premios__cartao premios__cartao--so">
      <h2>{titulo}</h2>
      <p>{texto}</p>
      <div className="premios__acoes">{children}</div>
    </section>
  );
}

const Leve = (props) => <Botao tipo="texto" classe="btn--texto-sem-linha" {...props} />;

const PERTO = 40; // px: os dois toques do mesmo dedo
// O clique duplo no botão que abre uma janela cai nela: o "Resgatar" da lista pode estar debaixo do "Confirmar resgate", e o
// "Continuar" aparece no lugar dele. Logo depois de a janela abrir, o segundo toque no mesmo lugar não conta. Pelo teclado
// (detail 0) cada vez é de propósito.
function useSoToqueNovo(janela) {
  const ultimo = useRef(null); // o toque de antes, em qualquer lugar da página
  const abriu = useRef(0);
  useEffect(() => {
    const guardar = (e) => (ultimo.current = e);
    window.addEventListener('click', guardar);
    return () => window.removeEventListener('click', guardar);
  }, []);
  useLayoutEffect(() => {
    abriu.current = performance.now();
  }, [janela]);
  return (e) => {
    const antes = ultimo.current;
    if (!e.detail || !antes || e.timeStamp - abriu.current >= INTERVALO || Math.hypot(e.clientX - antes.clientX, e.clientY - antes.clientY) > PERTO) return;
    e.preventDefault();
    e.stopPropagation();
  };
}

export default function Premios() {
  const { saldo, versaoConta, gastar, sincronizar } = useEstado();
  const { fase, tentar, falha, reconectando } = useEstadoTela(450, () => servidor.carregarPremios(), undefined, ['premios', 'carteira']);
  const [categoria, setCategoria] = useState('Todos');
  const [aba, setAba] = useState('catalogo');
  // ?estado=vazio = uma busca sem resultado: o vazio diz "tente outra busca", então a busca vem preenchida e "Limpar filtros" traz o catálogo.
  const [busca, setBusca] = useState(fase === 'vazio' ? 'teclado mecânico' : '');
  const [escolhido, setEscolhido] = useState(null);
  const [concluido, setConcluido] = useState(null);
  // ?estado=sem-premios = site começando: catálogo sem nenhum prêmio e conta sem nenhum resgate.
  const comecando = fase === 'sem-premios';
  const [resgates, setResgates] = useState(() => (comecando ? [] : [...RESGATES]));
  const envio = useEnvio();
  const soToqueNovo = useSoToqueNovo(concluido ? 'feito' : escolhido ? 'escolha' : '');
  const escolha = useEscolhaDePost(escolhido); // prêmio de destaque: qual post vai para o topo do feed

  // modo api: PREMIOS e RESGATES são preenchidos quando a carga termina, depois da primeira montagem (por isso a fase aqui)
  useLayoutEffect(() => {
    if (API && fase === 'pronto') setResgates([...RESGATES]);
  }, [fase, versaoConta]);
  // Meus resgates busca de novo ao entrar na aba: a equipe pode ter entregue ou cancelado um pedido com esta tela aberta
  // (o saldo volta junto, se um foi cancelado). A lista que já estava na tela fica até a nova chegar.
  const [desatualizados, setDesatualizados] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const verResgates = aba === 'resgates' && fase === 'pronto';
  useEffect(() => {
    if (!API || !verResgates) return undefined;
    let vivo = true;
    sincronizar().then((chegou) => {
      if (!vivo) return;
      if (chegou) setResgates([...RESGATES]);
      setDesatualizados(!chegou);
    });
    return () => {
      vivo = false;
    };
  }, [verResgates, tentativa, sincronizar]);
  const carregado = fase === 'pronto' || fase === 'vazio' || comecando;
  const semCatalogo = comecando || (carregado && PREMIOS.length === 0);
  // sem useMemo: PREMIOS muda por dentro quando o catálogo recarrega, e a lista tem de sair igual ao que chegou
  const lista = PREMIOS.filter((p) => (categoria === 'Todos' || p.tipo === categoria) && p.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const perto = maisPerto(lista, saldo);
  const abrirEscolha = (p) => {
    envio.limpar();
    setEscolhido(p);
    // uma tentativa ficou sem resposta (a pessoa fechou, saiu da tela ou recarregou): confere antes de oferecer de novo
    if (API && lerTentativa(p.id)?.incerta) enviarResgate(p, true);
    // um pedido que chegou atrasado, ou feito em outro aparelho, pode não estar na lista que esta tela já tinha
    else sincronizar();
  };
  const grupoDe = (p) => (semEstoque(p) ? 2 : p.pts > saldo ? 1 : 0); // cabe no saldo, ainda falta, esgotado

  // Falha sem resposta não quer dizer que nada saiu do saldo: o pedido confere sozinho (servidor.resgatar) e, se nem conferir
  // deu, o botão só confere. conferindo = só olha se a tentativa anterior foi feita, sem pedir de novo.
  const enviarResgate = (premio, conferindo = false) => {
    const { post } = escolha;
    const anterior = API && lerTentativa(premio.id);
    const chave = anterior?.chave || novaChave();
    // guardada antes de enviar, e incerta até o servidor responder: o pedido pode chegar lá depois de a tela desistir dele
    if (API) guardarTentativa(premio.id, { chave, incerta: true });
    const pedido = !API
      ? undefined
      : (conferindo ? servidor.conferirResgate(premio.id, chave, envio.causa) : servidor.resgatar(premio.id, { postId: post?.id, custo: premio.pts, chave })).catch((e) => {
          // Recusado: esta tentativa acabou. Sessão vencida e excesso de pedidos param antes do resgate e não dizem nada da
          // tentativa anterior: se havia uma sem resposta, ela continua valendo.
          const recusou = !conferindo && !e.incerto && e.status > 0 && e.status < 500;
          if (recusou && !(anterior?.incerta && [401, 403, 429].includes(e.status))) apagarTentativa(premio.id);
          const custo = e.dados?.custo; // o preço mudou: a tela passa a mostrar o novo, e a pessoa decide de novo
          if (custo) {
            PREMIOS.filter((x) => x.id === premio.id).forEach((x) => (x.pts = custo));
            setEscolhido((x) => x && { ...x, pts: custo });
          }
          // acabou ou saiu do catálogo: a lista atrás do aviso passa a dizer isso também
          if (!custo && (e.status === 404 || e.status === 409)) return servidor.carregarCatalogo().then(() => Promise.reject(e), () => Promise.reject(e));
          throw e;
        });
    const status = post ? 'Entregue' : 'Pedido feito'; // o destaque vale na hora
    envio.enviar(
      `resgatar:${premio.id}`,
      (resposta) => {
        apagarTentativa(premio.id);
        gastar(premio.pts);
        // modo api: servidor.resgatar já recarregou RESGATES (que agora tem este pedido): copia a lista, sem somar de novo
        setResgates((r) => {
          if (!API) return [{ premio: premio.id, pts: premio.pts, status }, ...r];
          const novo = resposta?.resgate;
          const jaTem = novo && RESGATES.some((x) => x.id === String(novo.id));
          return jaTem || !novo ? [...RESGATES] : [{ id: String(novo.id), premio: premio.id, nome: premio.nome, pts: premio.pts, status }, ...RESGATES];
        });
        // a equipe pode ter cancelado o pedido antes de a pessoa conferir
        const cancelado = API && /^cancelado$/i.test(resposta?.resgate?.status);
        setConcluido({ ...premio, cancelado, post: resposta?.resgate?.post?.titulo ? resposta.resgate.post : post, ate: resposta?.resgate?.destaqueAte });
        setEscolhido(null);
      },
      pedido,
    );
  };
  const confirmar = () => {
    if (envio.enviando) return;
    if (envio.incerto) enviarResgate(escolhido, true);
    else if (escolha.conferir()) enviarResgate(escolhido);
  };
  const saiuDoCatalogo = API && envio.falhou && !envio.incerto && !!escolhido && !PREMIOS.some((x) => x.id === escolhido.id && !semEstoque(x));
  const recente = escolhido && resgates.find((r) => r.premio === escolhido.id && r.status !== 'Cancelado' && Date.now() - r.criadoEm < RECENTE_MS);
  const doServidor = falhaDoServidor(envio.causa);
  const precoMudou = !!envio.recusado?.dados?.custo;
  // com o resgate já cobrado e a resposta perdida, o saldo de agora pode não cobrir outro: conferir continua valendo
  const cobre = !escolhido || saldo >= escolhido.pts || envio.enviando || envio.incerto;
  // enquanto confirma, o modal não fecha (o pedido já saiu)
  const fecharEscolha = () => !envio.enviando && setEscolhido(null);

  // A aba escolhida pelo cartão, ou que some junto com o catálogo, leva o foco: para a aba aberta ou, sem abas, para o título.
  const mudou = useRef(false);
  const irPara = (nova) => {
    mudou.current = true;
    setAba(nova);
  };
  useEffect(() => {
    if (!mudou.current) return;
    mudou.current = false;
    document.getElementById(`premios-aba-${aba}`)?.focus();
    if (!document.activeElement?.closest('.premios')) document.getElementById('premios-titulo')?.focus();
  }, [aba]);
  const comAbas = !semCatalogo || aba === 'resgates';
  const comPremios = carregado && !semCatalogo;
  const temNomes = !comecando && PREMIOS.length > 0; // também enquanto recarrega: o título não muda
  const limparFiltros = () => {
    setCategoria('Todos');
    setBusca('');
    document.getElementById('busca-premio')?.focus();
  };
  const linhas = [...lista].sort((a, b) => a.pts - b.pts).filter((p) => p !== perto);

  return (
    <PaginaLista
      coluna
      classe="tela-grande premios"
      antes={
        <>
          <header className="premios__alto">
            <Voltar para="/carteira">Voltar à Carteira</Voltar>
            <h1 className="tela-grande__titulo" id="premios-titulo" tabIndex={-1}>
              {temNomes ? 'Troque seus pontos por prêmios' : 'Prêmios'}
            </h1>
            <p className="premios__saldo">
              <span>Seu saldo</span> <Pts valor={saldo} tamanho="g" />
            </p>
          </header>
          {comAbas && <Abas rotulo="Ver" abas={ABAS} ativa={aba} onChange={irPara} idBase="premios" />}
        </>
      }
      depois={
        <>
          {escolhido && (
            <Modal classe="premios-janela" titulo={`Resgatar ${escolhido.nome}?`} onFechar={fecharEscolha}>
              {escolhido.descricao && <p>{escolhido.descricao}</p>}
              {escolha.precisa && <EscolherPost escolha={escolha} onMudar={envio.limpar} desligado={envio.enviando || envio.incerto} />}
              {!escolha.semOpcao && (
                <dl>
                  <div>
                    <dt>Seu saldo</dt>
                    <dd>
                      <Pts valor={saldo} />
                    </dd>
                  </div>
                  <div>
                    <dt>Custo</dt>
                    <dd>
                      <Pts valor={escolhido.pts} menos />
                    </dd>
                  </div>
                  <div>
                    <dt>{cobre ? 'Depois do resgate' : umOuVarios(escolhido.pts - saldo, 'Falta', 'Faltam')}</dt>
                    <dd>
                      <Pts valor={Math.abs(saldo - escolhido.pts)} tamanho="m" />
                    </dd>
                  </div>
                </dl>
              )}
              {escolha.semOpcao ? null : envio.falhou || envio.demorou ? (
                <AvisoEnvio envio={envio} falha={envio.incerto ? `${doServidor || 'A conexão falhou antes da resposta'} e não sabemos se o resgate foi feito. Confira antes de pedir de novo.` : `${doServidor || 'A conexão falhou'}, mas conferimos: nenhum ponto saiu do seu saldo. Pode tentar de novo, você não paga duas vezes.`} demora="A conexão está lenta. Ainda confirmando; não precisa tocar de novo." />
              ) : recente ? (
                <Alerta tipo="aviso">
                  Você já pediu este prêmio ({recente.quando}). Confirmar faz outro pedido e tira mais {comPts(escolhido.pts)} do seu saldo.
                </Alerta>
              ) : (
                <p className="premios__nota">Resgatar não muda sua posição no placar da semana.</p>
              )}
              <div className="premios__acoes" onClickCapture={soToqueNovo}>
                {saiuDoCatalogo ? null : escolha.semOpcao ? (
                  <Botao para="/postar">Postar link</Botao>
                ) : (
                  <Botao onClick={confirmar} carregando={envio.enviando} disabled={!escolha.pronta || !cobre}>
                    {envio.enviando ? 'Confirmando' : envio.incerto ? 'Conferir' : envio.falhou && !precoMudou ? 'Tentar de novo' : 'Confirmar resgate'}
                  </Botao>
                )}
                <Leve onClick={fecharEscolha} disabled={envio.enviando}>
                  {saiuDoCatalogo ? 'Voltar ao catálogo' : 'Cancelar'}
                </Leve>
              </div>
            </Modal>
          )}
          {concluido && (
            <Modal classe="premios-janela" titulo={concluido.cancelado ? 'Resgate cancelado' : 'Resgate confirmado'} onFechar={() => setConcluido(null)}>
              <p role="status">
                {concluido.cancelado ? (
                  <>
                    Seu pedido de {concluido.nome} foi feito, mas a equipe cancelou. Os pontos voltaram para o seu saldo.
                  </>
                ) : concluido.post ? (
                  <>
                    <strong>{concluido.post.titulo}</strong> já está em destaque{concluido.ate ? ` até ${ateQuando(concluido.ate)}` : ''}.
                  </>
                ) : (
                  <>
                    Pedido de {concluido.nome} feito. Os administradores combinam a entrega pelo <span className="inteiro">e-mail</span> da sua conta.
                  </>
                )}
              </p>
              <dl>
                <div>
                  <dt>Saldo agora</dt>
                  <dd>
                    <Pts valor={saldo} tamanho="m" />
                  </dd>
                </div>
              </dl>
              <div className="premios__acoes" onClickCapture={soToqueNovo}>
                <Botao onClick={() => setConcluido(null)}>Continuar</Botao>
                <Leve para="/carteira">Ver carteira</Leve>
              </div>
            </Modal>
          )}
        </>
      }
    >
      {/* a região fica sempre na tela e só o texto muda: o leitor de tela anuncia o resultado do filtro */}
      <p className="sr-only" role="status" id="premios-resultado">
        {aba !== 'catalogo' || !comPremios || (categoria === 'Todos' && !busca.trim()) ? '' : lista.length ? `${plural(lista.length, 'prêmio encontrado', 'prêmios encontrados')}.` : 'Nenhum prêmio com esse filtro.'}
      </p>
      <div id="premios-painel" className={comAbas ? undefined : 'premios__painel--sem-abas'} role={comAbas ? 'tabpanel' : undefined} aria-labelledby={comAbas ? `premios-aba-${aba}` : undefined}>
        {verResgates && desatualizados && (
          <Alerta tipo="aviso">
            Não deu para atualizar os resgates agora: o status pode ter mudado.{' '}
            <button type="button" className="link-toque" onClick={() => setTentativa((n) => n + 1)}>
              Tentar de novo
            </button>
          </Alerta>
        )}
        {aba === 'catalogo' ? (
          <>
            {/* sem prêmio nenhum, não há o que filtrar nem buscar */}
            {!semCatalogo && (
              <div className="premios__filtros">
                <Chips opcoes={CATEGORIAS.filter((c) => c.valor === 'Todos' || PREMIOS.some((p) => p.tipo === c.valor))} valor={categoria} onChange={setCategoria} rotulo="Filtrar prêmios" />
                <Campo id="busca-premio" rotulo="Buscar prêmio" icone="busca" type="search" placeholder="Buscar prêmio" value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
            )}
            {fase === 'carregando' && <Carregando texto="Carregando prêmios" blocos={2} />}
            {fase === 'erro' && <Erro titulo="Não deu para carregar o catálogo" falha={falha} onTentar={tentar} reconectando={reconectando} />}
            {semCatalogo && (
              <Aviso titulo="Os prêmios ainda não foram publicados" texto="Seus pontos ficam guardados no saldo para quando o catálogo abrir.">
                <Botao para="/feed">Ganhar pontos</Botao>
                <Leve onClick={() => irPara('resgates')}>Meus resgates</Leve>
              </Aviso>
            )}
            {comPremios && lista.length === 0 && (
              <Aviso titulo="Nenhum prêmio encontrado" texto="Tente outra categoria ou outra busca.">
                <Botao tipo="secundario" onClick={limparFiltros}>
                  Limpar filtros
                </Botao>
              </Aviso>
            )}
            {comPremios && lista.length > 0 && (
              <div className={perto && linhas.length > 0 ? 'premios__lados' : undefined}>
                {perto && <PremioPerto premio={perto} saldo={saldo} onResgatar={abrirEscolha} />}
                {/* um grupo para o que já cabe no saldo, um para o que ainda falta e, no fim, o esgotado. O do cartão não se repete */}
                <div>
                  {[0, 1, 2].map((g) => {
                    const grupo = linhas.filter((p) => grupoDe(p) === g);
                    return grupo.length === 0 ? null : (
                      <section key={g} className="premios__grupo" aria-labelledby={`grupo-premios-${g}`}>
                        <h2 id={`grupo-premios-${g}`}>{g === 2 ? 'Esgotados' : g === 1 ? 'Faltam mais pontos' : perto?.pts <= saldo ? 'Também cabem no seu saldo' : 'Cabem no seu saldo'}</h2>
                        <ul className="premios__lista">
                          {grupo.map((p) => (
                            <LinhaPremio key={p.id} premio={p} saldo={saldo} onResgatar={abrirEscolha} />
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : resgates.length > 0 ? (
          <ul className="premios__lista">
            {resgates.map((r, i) => {
              const p = premioDo(r);
              const cancelado = r.status === 'Cancelado'; // não custou nada: os pontos voltaram
              return (
                <Linha
                  key={r.id || i}
                  titulo="h2"
                  nome={p.nome}
                  texto={[r.criadoEm ? `Pedido em ${diaDe(r.criadoEm)}` : p.descricao, cancelado && 'Os pontos voltaram para o seu saldo.'].filter(Boolean).join(' ')}
                  acao={r.status}
                  pts={r.pts}
                  menos={!cancelado}
                  apagada={cancelado}
                />
              );
            })}
          </ul>
        ) : fase === 'carregando' ? (
          // só diz que não há resgate depois que o servidor respondeu
          <Carregando texto="Carregando seus resgates" blocos={1} />
        ) : fase === 'erro' ? (
          <Erro titulo="Não deu para carregar seus resgates" falha={falha} onTentar={tentar} reconectando={reconectando} />
        ) : (
          <Aviso titulo="Você ainda não resgatou" texto="Quando você trocar pontos por um prêmio, o pedido aparece aqui.">
            {semCatalogo ? (
              <Botao para="/feed">Ganhar pontos</Botao>
            ) : (
              <Botao tipo="secundario" onClick={() => irPara('catalogo')}>
                Ver catálogo
              </Botao>
            )}
          </Aviso>
        )}
      </div>
    </PaginaLista>
  );
}
