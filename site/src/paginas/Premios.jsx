// Resgate de prêmios, numa coluna: o prêmio mais perto do saldo num bloco só dele; os outros em lista, um bloco por grupo.
import { useEffect, useLayoutEffect, useState } from 'react';
import EscolherPost, { ateQuando, useEscolhaDePost } from '../componentes/EscolherPost.jsx';
import Icone from '../componentes/Icone.jsx';
import { Botao, Carregando, Erro, Alerta, Campo } from '../componentes/ui.jsx';
import { Chips, Segmentado, Progresso, Vazio, Modal, AvisoEnvio, LinhasAcao } from '../componentes/ui-telas.jsx';
import { PREMIOS, REGRAS, RESGATES, comPts, formatar, plural, umOuVarios } from '../dados.js';
import { bastamComentarios } from '../contas-do-jogo.js';
import { useEstado, useEstadoTela, useEnvio } from '../estado.jsx';
import { falhaDoServidor } from '../api.js';
import { PaginaLista } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import '../estilos/carteira.css';
import { API, servidor } from '../fonte.js';
import { apagarTentativa, guardarTentativa, lerTentativa } from '../tentativas.js';

// resgate de um prêmio que saiu do catálogo (modo api): mostra o nome que o servidor mandou, com o ícone de prêmio
const premioDo = (r) => PREMIOS.find((x) => x.id === r.premio) || { nome: r.nome, descricao: '', icone: 'premio' };
const CATEGORIAS = ['Todos', 'Brindes', 'Experiências', 'Cursos', 'Destaques'].map((c) => ({ valor: c, nome: c }));

const novaChave = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const RECENTE_MS = 24 * 60 * 60 * 1000; // pedido do mesmo prêmio neste prazo: a tela avisa antes de cobrar outro
const semEstoque = (p) => p.selo === 'Esgotado'; // modo api: estoque 0

function CardPremio({ premio, saldo, onResgatar }) {
  const acabou = semEstoque(premio);
  const falta = acabou ? 0 : premio.pts - saldo;
  return (
    <li className="card card-premio">
      <div className={`card-premio__imagem card-premio__imagem--${premio.tipo === 'Brindes' ? 'azul' : 'ciano'}`} aria-hidden="true">
        <Icone nome={premio.icone} classe="ic--premio" />
      </div>
      <div className="pilha pilha--p cresce">
        <h2 className="subtitulo">{premio.nome}</h2>
        <p className="legenda">{premio.descricao}</p>
      </div>
      {/* a barra só existe no grupo do que ainda falta: dentro de um grupo, ou todos têm ou nenhum tem */}
      {falta > 0 && <Progresso valor={saldo} max={premio.pts} rotulo={`Progresso até ${premio.nome}: ${formatar(saldo)} de ${formatar(premio.pts)}`} />}
      {/* preço e ação na mesma linha: "Resgatar" (secundário, para a grade não virar uma fileira de primários iguais) quando o saldo cobre; senão, o que falta ou "Esgotado", sem cara de botão */}
      <div className="card-premio__pe">
        <span className="card-premio__preco">
          {formatar(premio.pts)} <span className="card-premio__unidade">pts</span>
        </span>
        {acabou ? (
          <span className="card-premio__travado">
            <Icone nome="cadeado" classe="ic--p" /> {premio.selo}
          </span>
        ) : falta > 0 ? (
          <span className="card-premio__travado" role="img" aria-label={`${premio.nome}: ${umOuVarios(falta, 'falta', 'faltam')} ${plural(falta, 'ponto', 'pontos')}`}>
            <Icone nome="cadeado" classe="ic--p" />
            <span aria-hidden="true">
              {umOuVarios(falta, 'Falta', 'Faltam')} {formatar(falta)}
              {/* no celular a linha é estreita: o "pts" do preço ao lado basta */}
              <span className="card-premio__travado-pts"> pts</span>
            </span>
          </span>
        ) : (
          <Botao tipo="secundario" classe="card-premio__resgatar" onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
            Resgatar
          </Botao>
        )}
        {/* o selo fica colado sobre o picote: não ocupa linha, e o pé tem a mesma altura em toda a fileira */}
        {premio.selo && !acabou && <span className="selo selo--aviso card-premio__selo">{premio.selo}</span>}
      </div>
    </li>
  );
}

// O mais perto do saldo: o mais barato que ainda falta; se todos já cabem, o mais caro deles. Esgotado não vira destaque.
function maisPerto(lista, saldo) {
  const ordem = lista.filter((p) => !semEstoque(p)).sort((a, b) => a.pts - b.pts);
  return ordem.find((p) => p.pts > saldo) || ordem.at(-1);
}

function PremioPerto({ premio, saldo, onResgatar }) {
  const falta = premio.pts - saldo;
  return (
    <section className="card card--azul bilhete bilhete--premio" aria-labelledby="premio-perto">
      <div className="pilha">
        <span className="card-premio__imagem" aria-hidden="true">
          <Icone nome={premio.icone} classe="ic--premio" />
        </span>
        <p className="rotulo rotulo--claro">{falta > 0 ? 'O mais perto do seu saldo' : 'O maior que cabe no seu saldo'}</p>
        <h2 className="bilhete__nome" id="premio-perto">
          {premio.nome}
        </h2>
        <p className="apoio">{premio.descricao}</p>
        {premio.selo && <span className="selo selo--aviso">{premio.selo}</span>}
      </div>
      <div className="estado__lado">
        <div className="pilha">
          <p className="numero">{falta > 0 ? `${umOuVarios(falta, 'Falta', 'Faltam')} ${comPts(falta)}` : 'Pronto para resgatar'}</p>
          <Progresso valor={Math.min(saldo, premio.pts)} max={premio.pts} rotulo={`Progresso até ${premio.nome}: ${formatar(saldo)} de ${formatar(premio.pts)}`} />
          <p className="legenda">
            {formatar(saldo)} de {comPts(premio.pts)}
            {falta > 0 && REGRAS.pontos.comentar > 0 && `. ${bastamComentarios(falta)}`}
          </p>
          {falta > 0 ? (
            <Botao para="/feed">Ganhar pontos</Botao>
          ) : (
            <Botao onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
              Resgatar
            </Botao>
          )}
        </div>
      </div>
    </section>
  );
}

// O que o resgate custou. O cancelado não custou nada: os pontos voltaram.
const CustoResgate = ({ r }) => (r.status === 'Cancelado' ? <span className="legenda">{comPts(r.pts)} de volta</span> : <span className="pts">−{comPts(r.pts)}</span>);

function UltimosResgates({ resgates, onVerTodos }) {
  return (
    <section className="card pilha" aria-labelledby="ultimos">
      <div className="linha entre">
        <h2 className="rotulo" id="ultimos">
          Últimos resgates
        </h2>
        <Botao tipo="texto" icone="historico" onClick={onVerTodos}>
          Ver todos os resgates
        </Botao>
      </div>
      <ul className="grade-premios lista-resgates">
        {resgates.slice(0, 3).map((r, i) => {
          const p = premioDo(r);
          return (
            <li key={i}>
              <span className="icone-quadro">
                <Icone nome={p.icone} />
              </span>
              <span className="pilha pilha--junta cresce">
                <span className="pessoa__nome">{p.nome}</span>
                <span className="selo selo--info">{r.status}</span>
              </span>
              <CustoResgate r={r} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Catálogo ainda fechado: o que já está guardado e quanto dá para juntar por dia, com os tetos das regras.
function SaldoGuardado({ saldo }) {
  const { pontosDiariosEngajador: engajando, pontosDiariosCriador: recebendo } = REGRAS.limites;
  const teto = (n) => (n > 0 ? `até ${comPts(n)} por dia` : 'sem teto por dia');
  return (
    <>
      <p className="rotulo">Já guardado no seu saldo</p>
      <p className="numero numero--g">
        {formatar(saldo)}
        <small>pts</small>
      </p>
      <LinhasAcao
        itens={[
          { nome: 'Curtindo e comentando', icone: 'raio', legenda: teto(engajando) },
          { nome: 'Com o que seus posts recebem', icone: 'link', legenda: teto(recebendo) },
        ]}
      />
    </>
  );
}

const COMO_RESGATAR = [
  { nome: 'Escolha um prêmio que cabe no saldo', icone: 'premio', legenda: 'o catálogo mostra quanto falta para os outros' },
  { nome: 'Confirme o resgate', icone: 'carteira', legenda: 'o custo sai do saldo; sua posição no placar não muda' },
  { nome: 'Acompanhe o pedido aqui', icone: 'email', legenda: 'a equipe combina a entrega pelo e-mail da sua conta' },
];

export default function Premios() {
  const { saldo, versaoConta, gastar, avisar, sincronizar } = useEstado();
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
  const podem = PREMIOS.filter((p) => p.pts <= saldo && !semEstoque(p)).length;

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
        avisar(`Resgate de ${premio.nome} ${cancelado ? 'cancelado' : 'confirmado'}`);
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

  return (
    <PaginaLista coluna titulo="Troque seus pontos por prêmios"
        voltar={<Voltar para="/carteira" classe="so-ate-desktop">Voltar à Carteira</Voltar>}
        apoio={semCatalogo || PREMIOS.length === 0 ? 'Os pontos do seu saldo valem prêmios.' : `${plural(PREMIOS.length, 'prêmio', 'prêmios')} no catálogo${saldo === null ? '' : ` · ${podem ? `você já pode resgatar ${podem}` : 'ainda não dá para resgatar nenhum'}`}`}
        acoes={
          <Segmentado
            rotulo="Ver"
            valor={aba}
            onChange={setAba}
            opcoes={[
              { valor: 'catalogo', nome: 'Catálogo' },
              { valor: 'resgates', nome: 'Meus resgates' },
            ]}
          />
        } depois={<>{escolhido && (
        <Modal titulo={`Resgatar ${escolhido.nome}?`} onFechar={fecharEscolha}>
          <div className="pilha pilha--g">
            <p className="apoio">{escolhido.descricao}</p>
            {escolha.precisa && <EscolherPost escolha={escolha} onMudar={envio.limpar} desligado={envio.enviando || envio.incerto} />}
            {!escolha.semOpcao && <dl className="resumo-resgate">
              <div>
                <dt>Seu saldo</dt>
                <dd className="pts">{formatar(saldo)} pts</dd>
              </div>
              <div>
                <dt>Custo</dt>
                <dd className="pts">−{formatar(escolhido.pts)} pts</dd>
              </div>
              <div>
                <dt>{cobre ? 'Depois do resgate' : umOuVarios(escolhido.pts - saldo, 'Falta', 'Faltam')}</dt>
                <dd className="pts destaque">{formatar(Math.abs(saldo - escolhido.pts))} pts</dd>
              </div>
            </dl>}
            {escolha.semOpcao ? null : envio.falhou || envio.demorou ? (
              <AvisoEnvio envio={envio} falha={envio.incerto ? `${doServidor || 'A conexão falhou antes da resposta'} e não sabemos se o resgate foi feito. Confira antes de pedir de novo.` : `${doServidor || 'A conexão falhou'}, mas conferimos: nenhum ponto saiu do seu saldo. Pode tentar de novo, você não paga duas vezes.`} demora="A conexão está lenta. Ainda confirmando; não precisa tocar de novo." />
            ) : recente ? (
              <Alerta tipo="aviso">
                Você já pediu este prêmio ({recente.quando}). Confirmar faz outro pedido e tira mais {comPts(escolhido.pts)} do seu saldo.
              </Alerta>
            ) : (
              <Alerta tipo="info">Resgatar não muda sua posição no placar da semana.</Alerta>
            )}
            <div className="acoes-form">
              <Botao tipo="texto" onClick={fecharEscolha} disabled={envio.enviando}>
                {saiuDoCatalogo ? 'Voltar ao catálogo' : 'Cancelar'}
              </Botao>
              {saiuDoCatalogo ? null : escolha.semOpcao ? (
                <Botao tipo="primario" icone="mais" para="/postar">
                  Postar link
                </Botao>
              ) : (
                <Botao tipo="primario" icone={envio.falhou && !precoMudou ? 'recarregar' : 'check'} onClick={confirmar} carregando={envio.enviando} disabled={!escolha.pronta || !cobre}>
                  {envio.enviando ? 'Confirmando' : envio.incerto ? 'Conferir' : envio.falhou && !precoMudou ? 'Tentar de novo' : 'Confirmar resgate'}
                </Botao>
              )}
            </div>
          </div>
        </Modal>
      )}
{concluido && (
        <Modal titulo={concluido.cancelado ? 'Resgate cancelado' : 'Resgate confirmado'} onFechar={() => setConcluido(null)}>
          <div className="pilha pilha--g">
            <Alerta tipo={concluido.cancelado ? 'info' : 'ok'}>
              {concluido.cancelado ? (
                <>
                  Seu pedido de <strong>{concluido.nome}</strong> foi feito, mas a equipe cancelou. Os pontos voltaram para o seu saldo.
                </>
              ) : concluido.post ? (
                <>
                  <strong>{concluido.post.titulo}</strong> já está em destaque{concluido.ate ? ` até ${ateQuando(concluido.ate)}` : ''}.
                </>
              ) : (
                <>
                  Pedido de <strong>{concluido.nome}</strong> feito. A equipe combina a entrega pelo e-mail da sua conta.
                </>
              )}
            </Alerta>
            <p className="apoio">
              Saldo agora: <strong>{formatar(saldo)} pts</strong>.
            </p>
            <div className="acoes-form">
              <Botao tipo="texto" para="/carteira">
                Ver carteira
              </Botao>
              <Botao tipo="primario" onClick={() => setConcluido(null)}>
                Continuar
              </Botao>
            </div>
          </div>
        </Modal>
      )}</>}>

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
              {/* a região fica sempre na tela e só o texto muda: o leitor de tela anuncia o resultado do filtro */}
              <p className="sr-only" role="status" id="premios-resultado">
                {!carregado || semCatalogo || (categoria === 'Todos' && !busca.trim()) ? '' : lista.length ? `${plural(lista.length, 'prêmio encontrado', 'prêmios encontrados')}.` : 'Nenhum prêmio com esse filtro.'}
              </p>
              {/* sem prêmio nenhum, não há o que filtrar nem buscar */}
              {!semCatalogo && <div className="barra-feed barra-premios">
                <Chips opcoes={CATEGORIAS.filter((c) => c.valor === 'Todos' || PREMIOS.some((p) => p.tipo === c.valor))} valor={categoria} onChange={setCategoria} rotulo="Filtrar prêmios" />
                <div className="busca-premio">
                  <Campo id="busca-premio" rotulo="Buscar prêmio" icone="busca" type="search" placeholder="Caneca, mentoria…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
              </div>}
              {fase === 'carregando' && <Carregando texto="Carregando prêmios" blocos={2} />}
              {fase === 'erro' && <Erro titulo="Não deu para carregar o catálogo" falha={falha} onTentar={tentar} reconectando={reconectando} />}
              {semCatalogo && (
                <Vazio icone="premio" titulo="Os prêmios ainda não foram publicados" texto="Seus pontos ficam guardados no saldo para quando o catálogo abrir." acao={<Botao tipo="primario" para="/feed">Ganhar pontos</Botao>}>
                  <SaldoGuardado saldo={saldo} />
                </Vazio>
              )}
              {carregado && !semCatalogo && lista.length === 0 && (
                <Vazio icone="premio" titulo="Nenhum prêmio encontrado" texto="Tente outra categoria ou outra busca." acao={<Botao tipo="secundario" onClick={() => { setCategoria('Todos'); setBusca(''); document.getElementById('busca-premio')?.focus(); }}>Limpar filtros</Botao>} />
              )}
              {carregado && !semCatalogo && lista.length > 0 && (
                <>
                  {perto && <PremioPerto premio={perto} saldo={saldo} onResgatar={abrirEscolha} />}
                  {/* um bloco por grupo: o que já cabe no saldo, o que ainda falta e, no fim, o esgotado. O do bilhete não se repete */}
                  {[0, 1, 2].map((g) => lista.filter((p) => p !== perto && grupoDe(p) === g)).map((grupo, g) =>
                    grupo.length === 0 ? null : (
                      <section key={g} className="card pilha" aria-labelledby={`grupo-premios-${g}`}>
                        <h2 className="subtitulo grupo-premios" id={`grupo-premios-${g}`}>
                          {g === 2 ? 'Esgotados' : g === 1 ? 'Faltam mais pontos' : perto?.pts <= saldo ? 'Também cabem no seu saldo' : 'Cabem no seu saldo'} <span className="destaque">{grupo.length}</span>
                        </h2>
                        <ul className="grade-premios">
                          {grupo.map((p) => (
                            <CardPremio key={p.id} premio={p} saldo={saldo} onResgatar={abrirEscolha} />
                          ))}
                        </ul>
                      </section>
                    ),
                  )}
                </>
              )}
              {carregado && !semCatalogo && resgates.length > 0 && <UltimosResgates resgates={resgates} onVerTodos={() => setAba('resgates')} />}
            </>
          ) : resgates.length === 0 ? (
            // só diz que não há resgate depois que o servidor respondeu
            fase === 'carregando' ? (
              <Carregando texto="Carregando seus resgates" blocos={1} />
            ) : fase === 'erro' ? (
              <Erro titulo="Não deu para carregar seus resgates" falha={falha} onTentar={tentar} reconectando={reconectando} />
            ) : (
              <Vazio icone="premio" titulo="Você ainda não resgatou" texto="Quando você trocar pontos por um prêmio, o pedido aparece aqui." acao={<Botao tipo="secundario" onClick={() => setAba('catalogo')}>Ver catálogo</Botao>}>
                <LinhasAcao rotulo="Como funciona" itens={COMO_RESGATAR} />
              </Vazio>
            )
          ) : (
            <section className="card" aria-label="Meus resgates">
              <ul className="lista-div lista-resgates">
                {resgates.map((r, i) => {
                  const p = premioDo(r);
                  return (
                    <li key={i}>
                      <span className="icone-quadro">
                        <Icone nome={p.icone} />
                      </span>
                      <span className="pilha pilha--junta cresce">
                        <span className="subtitulo">{p.nome}</span>
                        <span className="legenda">{r.criadoEm ? `Pedido em ${ateQuando(r.criadoEm)}` : p.descricao}</span>
                      </span>
                      <span className="selo selo--info">{r.status}</span>
                      <CustoResgate r={r} />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        
</PaginaLista>
  );
}
