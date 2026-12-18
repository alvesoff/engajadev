// Resgate de prêmios: no topo, o painel de saldo com o prêmio mais perto de você em destaque;
// embaixo, o catálogo em lista (cabem no saldo / ainda faltam pontos) e, na lateral, os últimos resgates.
import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Segmentado, Progresso, Carregando, Erro, Vazio, Modal, Alerta, AvisoEnvio, Campo, PainelSaldo, ParteDoPainel, FaltaParaPremio } from '../componentes/ui.jsx';
import { PREMIOS, RESGATES, formatar, plural, umOuVarios, proximoPremio, bastamComentarios } from '../dados.js';
import { useEstado, useEstadoTela, useEnvio } from '../estado.jsx';
import { PaginaLista, Voltar } from '../componentes/Paginas.jsx';

const CATEGORIAS = ['Todos', 'Brindes', 'Experiências', 'Cursos', 'Destaques'].map((c) => ({ valor: c, nome: c }));
const POR_PRECO = (a, b) => a.pts - b.pts;

// Destaque: o prêmio mais perto de você (o mais barato que o saldo ainda não cobre), com a barra e o que falta.
// Quando o saldo já cobre o catálogo todo, o destaque é o prêmio mais caro, já com "Resgatar".
function PremioEmDestaque({ saldo, premio, cabe, onResgatar }) {
  return (
    <ParteDoPainel titulo={cabe ? 'Já cabe no seu saldo' : 'Mais perto de você'} classe="destaque-premio">
      <div className="destaque-premio__cabeca">
        <span className="icone-quadro icone-quadro--g" aria-hidden="true">
          <Icone nome={premio.icone} />
        </span>
        <div className="pilha pilha--p">
          <p className="destaque-premio__nome">
            {premio.nome}
            {premio.selo && <span className="selo selo--aviso">{premio.selo}</span>}
          </p>
          <p className="legenda">{premio.descricao}</p>
        </div>
      </div>
      {cabe ? (
        <div className="destaque-premio__pe">
          <span className="linha-premio__preco">
            {formatar(premio.pts)} <span className="linha-premio__unidade">pts</span>
          </span>
          <Botao tipo="primario" onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
            Resgatar
          </Botao>
        </div>
      ) : (
        <>
          <FaltaParaPremio saldo={saldo} premio={premio} grande />
          <p className="legenda destaque-premio__dica">
            {bastamComentarios(premio.pts - saldo)}{' '}
            <Link to="/feed" className="link-toque">
              Ganhar pontos no feed
            </Link>
          </p>
        </>
      )}
    </ParteDoPainel>
  );
}

// Uma linha do catálogo: ícone, nome (com o selo junto), descrição e, se ainda falta, a barra;
// à direita, o preço e a ação, em colunas de largura fixa (alinhados de uma linha para outra).
function LinhaPremio({ premio, saldo, onResgatar }) {
  const falta = premio.pts - saldo;
  return (
    <li className="linha-premio">
      <span className={`icone-quadro ${premio.tipo === 'Brindes' ? '' : 'icone-quadro--ciano'}`.trim()} aria-hidden="true">
        <Icone nome={premio.icone} />
      </span>
      <div className="linha-premio__texto">
        <h3 className="linha-premio__nome">
          {premio.nome}
          {premio.selo && <span className="selo selo--aviso">{premio.selo}</span>}
        </h3>
        <p className="legenda">{premio.descricao}</p>
        {falta > 0 && <Progresso valor={saldo} max={premio.pts} rotulo={`Progresso até ${premio.nome}: ${formatar(saldo)} de ${formatar(premio.pts)} pontos`} />}
      </div>
      <div className="linha-premio__pe">
        <span className="linha-premio__preco">
          {formatar(premio.pts)} <span className="linha-premio__unidade">pts</span>
        </span>
        {falta > 0 ? (
          <span className="linha-premio__falta">
            {umOuVarios(falta, 'falta', 'faltam')} <span className="pts">{formatar(falta)}</span> {umOuVarios(falta, 'pt', 'pts')}
          </span>
        ) : (
          <Botao tipo="secundario" classe="linha-premio__resgatar" onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
            Resgatar
          </Botao>
        )}
      </div>
    </li>
  );
}

// Catálogo em dois grupos, do mais barato ao mais caro: o que já cabe no saldo e o que ainda falta.
function ListaPremios({ premios, saldo, onResgatar }) {
  const grupos = [
    { id: 'cabem', titulo: 'Cabem no seu saldo', itens: premios.filter((p) => p.pts <= saldo) },
    { id: 'faltam', titulo: 'Ainda faltam pontos', itens: premios.filter((p) => p.pts > saldo) },
  ].filter((g) => g.itens.length);
  return (
    <div className="card lista-premios">
      {grupos.map((g) => (
        <section key={g.id} className="lista-premios__grupo" aria-labelledby={`premios-${g.id}`}>
          <h2 className="rotulo lista-premios__titulo" id={`premios-${g.id}`}>
            {g.titulo} <span className="rotulo--neutro num">· {g.itens.length}</span>
          </h2>
          <ul className="lista-div">
            {g.itens.map((p) => (
              <LinhaPremio key={p.id} premio={p} saldo={saldo} onResgatar={onResgatar} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function UltimosResgates({ resgates }) {
  return (
    <section className="card pilha" aria-labelledby="ultimos">
      <h2 className="rotulo" id="ultimos">
        Últimos resgates
      </h2>
      <ul className="lista-div lista-resgates">
        {resgates.map((r, i) => {
          const p = PREMIOS.find((x) => x.id === r.premio);
          return (
            <li key={i}>
              <span className="icone-quadro">
                <Icone nome={p.icone} />
              </span>
              <span className="pilha pilha--junta cresce">
                <span className="pessoa__nome">{p.nome}</span>
                <span className="selo selo--info">{r.status}</span>
              </span>
              <span className="pts">−{formatar(r.pts)}</span>
            </li>
          );
        })}
      </ul>
      <Link to="/carteira" className="btn btn--texto">
        <Icone nome="historico" /> Ver histórico completo
      </Link>
    </section>
  );
}

export default function Premios() {
  const { saldo, hoje, gastar, avisar } = useEstado();
  const { fase, tentar } = useEstadoTela();
  const [categoria, setCategoria] = useState('Todos');
  const [aba, setAba] = useState('catalogo');
  // ?estado=vazio = uma busca sem resultado: o vazio diz "tente outra busca", então a busca vem preenchida e "Limpar filtros" traz o catálogo.
  const [busca, setBusca] = useState(fase === 'vazio' ? 'teclado mecânico' : '');
  const [escolhido, setEscolhido] = useState(null);
  const [concluido, setConcluido] = useState(null);
  const [resgates, setResgates] = useState(RESGATES);
  const envio = useEnvio();

  // destaque: o mais perto de você; se o saldo já cobre tudo, o mais caro (já dá para resgatar)
  const proximo = proximoPremio(saldo);
  const destaque = proximo || [...PREMIOS].sort(POR_PRECO).at(-1);
  // sem filtro, o destaque não se repete na lista; com filtro ou busca, a lista mostra tudo o que bate
  const semFiltro = categoria === 'Todos' && !busca.trim();
  const lista = useMemo(
    () =>
      PREMIOS.filter((p) => (categoria === 'Todos' || p.tipo === categoria) && p.nome.toLowerCase().includes(busca.trim().toLowerCase()))
        .filter((p) => !(semFiltro && p.id === destaque.id))
        .sort(POR_PRECO),
    [categoria, busca, semFiltro, destaque.id],
  );
  const podem = PREMIOS.filter((p) => p.pts <= saldo).length;
  const escolher = (x) => {
    envio.limpar();
    setEscolhido(x);
  };

  // o saldo só sai quando o resgate é confirmado; se a conexão falha, nada é descontado e dá para tentar de novo
  const confirmar = () => {
    if (envio.enviando) return;
    const premio = escolhido;
    envio.enviar(`resgatar:${premio.id}`, () => {
      gastar(premio.pts);
      setResgates((r) => [{ premio: premio.id, pts: premio.pts, status: 'Pedido feito' }, ...r]);
      setConcluido(premio);
      setEscolhido(null);
      avisar(`Resgate de ${premio.nome} confirmado`);
    });
  };
  // enquanto confirma, o modal não fecha (o pedido já saiu)
  const fecharEscolha = () => !envio.enviando && setEscolhido(null);

  return (
    <PaginaLista
      titulo="Troque seus pontos por prêmios"
      // no celular e no tablet, os Prêmios abrem pela Carteira (não estão na barra de baixo): o Voltar leva de volta.
      // No desktop, Prêmios é um item do menu do topo, ao lado da Carteira: não há para onde voltar.
      voltar={<Voltar para="/carteira" classe="so-ate-desktop">Voltar à Carteira</Voltar>}
      apoio={`${plural(PREMIOS.length, 'prêmio', 'prêmios')} no catálogo · ${podem ? `você já pode resgatar ${podem}` : 'ainda não dá para resgatar nenhum'}`}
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
      }
      antes={
        <PainelSaldo saldo={saldo} hoje={hoje}>
          <PremioEmDestaque saldo={saldo} premio={destaque} cabe={!proximo} onResgatar={escolher} />
        </PainelSaldo>
      }
      rotuloLateral="Últimos resgates"
      lateral={<UltimosResgates resgates={resgates} />}
      depois={
        <>
          {escolhido && (
            <Modal titulo={`Resgatar ${escolhido.nome}?`} onFechar={fecharEscolha}>
              <div className="pilha pilha--g">
                <p className="apoio">{escolhido.descricao}</p>
                <dl className="resumo-resgate">
                  <div>
                    <dt>Seu saldo</dt>
                    <dd className="pts">{formatar(saldo)} pts</dd>
                  </div>
                  <div>
                    <dt>Custo</dt>
                    <dd className="pts">−{formatar(escolhido.pts)} pts</dd>
                  </div>
                  <div>
                    <dt>Depois do resgate</dt>
                    <dd className="pts destaque">{formatar(saldo - escolhido.pts)} pts</dd>
                  </div>
                </dl>
                {envio.falhou || envio.demorou ? (
                  <AvisoEnvio envio={envio} falha="Não deu para confirmar o resgate: a conexão falhou. Nenhum ponto saiu do seu saldo; é só tentar de novo." demora="A conexão está lenta. Ainda confirmando; não precisa tocar de novo." />
                ) : (
                  <Alerta tipo="info">Resgatar não muda sua posição no placar da semana.</Alerta>
                )}
                <div className="acoes-form">
                  <Botao tipo="texto" onClick={fecharEscolha} disabled={envio.enviando}>
                    Cancelar
                  </Botao>
                  <Botao tipo="primario" icone={envio.falhou ? 'recarregar' : 'check'} onClick={confirmar} carregando={envio.enviando}>
                    {envio.enviando ? 'Confirmando' : envio.falhou ? 'Tentar de novo' : 'Confirmar resgate'}
                  </Botao>
                </div>
              </div>
            </Modal>
          )}
          {concluido && (
            <Modal titulo="Resgate confirmado" onFechar={() => setConcluido(null)}>
              <div className="pilha pilha--g">
                <Alerta tipo="ok">
                  <strong>{concluido.nome}</strong> está a caminho. Você recebe um e-mail com os próximos passos.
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
          )}
        </>
      }
    >
      {aba === 'catalogo' ? (
        <>
          <div className="barra-feed barra-premios">
            <Chips opcoes={CATEGORIAS} valor={categoria} onChange={setCategoria} rotulo="Filtrar prêmios" />
            <div className="busca-premio">
              <Campo rotulo="Buscar prêmio" icone="busca" type="search" placeholder="Caneca, mentoria…" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
          </div>
          {fase === 'carregando' && <Carregando texto="Carregando prêmios" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o catálogo" onTentar={tentar} />}
          {(fase === 'vazio' || fase === 'pronto') && lista.length === 0 && (
            <Vazio
              icone="premio"
              titulo="Nenhum prêmio encontrado"
              texto="Tente outra categoria ou outra busca."
              acao={
                <Botao
                  tipo="secundario"
                  onClick={() => {
                    setCategoria('Todos');
                    setBusca('');
                  }}
                >
                  Limpar filtros
                </Botao>
              }
            />
          )}
          {(fase === 'vazio' || fase === 'pronto') && lista.length > 0 && <ListaPremios premios={lista} saldo={saldo} onResgatar={escolher} />}
        </>
      ) : (
        <section className="card" aria-label="Meus resgates">
          <ul className="lista-div lista-resgates">
            {resgates.map((r, i) => {
              const p = PREMIOS.find((x) => x.id === r.premio);
              return (
                <li key={i}>
                  <span className="icone-quadro">
                    <Icone nome={p.icone} />
                  </span>
                  <span className="pilha pilha--junta cresce">
                    <span className="subtitulo">{p.nome}</span>
                    <span className="legenda">{p.descricao}</span>
                  </span>
                  <span className="selo selo--info">{r.status}</span>
                  <span className="pts">−{formatar(r.pts)} pts</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </PaginaLista>
  );
}
