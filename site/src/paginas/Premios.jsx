// Resgate de prêmios: Layout 1 "Vitrine em grade" com a carteira lateral do Layout 2.
import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Segmentado, Progresso, Carregando, Erro, Vazio, Modal, Alerta, CabecalhoPagina, Pontos, Campo } from '../componentes/ui.jsx';
import { PREMIOS, RESGATES, formatar } from '../dados.js';
import { useEstado, useEstadoTela } from '../estado.jsx';

const CATEGORIAS = ['Todos', 'Brindes', 'Experiências', 'Cursos', 'Destaques'].map((c) => ({ valor: c, nome: c }));

function CardPremio({ premio, saldo, onResgatar }) {
  const falta = premio.pts - saldo;
  return (
    <li className="card card-premio">
      <div className={`card-premio__imagem card-premio__imagem--${premio.tipo === 'Brindes' ? 'azul' : 'ciano'}`} aria-hidden="true">
        {premio.selo && <span className="selo selo--neutro card-premio__selo">{premio.selo}</span>}
        <Icone nome={premio.icone} classe="ic--g" />
      </div>
      <div className="pilha pilha--p cresce">
        <span className="rotulo">{premio.tipo}</span>
        <h3 className="subtitulo">{premio.nome}</h3>
        <p className="legenda">{premio.descricao}</p>
        {premio.selo && <span className="sr-only">{premio.selo}</span>}
      </div>
      {falta > 0 && (
        <div className="pilha pilha--p">
          <Progresso valor={saldo} max={premio.pts} rotulo={`Progresso até ${premio.nome}`} />
          <span className="rotulo rotulo--neutro">
            {formatar(saldo)} de {formatar(premio.pts)}
          </span>
        </div>
      )}
      <div className="linha entre card-premio__pe">
        <span className="mono destaque">{formatar(premio.pts)} pts</span>
        {falta > 0 ? (
          <Botao tipo="primario" icone="cadeado" disabled aria-label={`${premio.nome}: faltam ${falta} pontos`}>
            Faltam {formatar(falta)}
          </Botao>
        ) : (
          <Botao tipo="primario" onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
            Resgatar
          </Botao>
        )}
      </div>
    </li>
  );
}

function CarteiraLateral({ saldo, resgates }) {
  const proximo = PREMIOS.filter((p) => p.pts > saldo).sort((a, b) => a.pts - b.pts)[0];
  return (
    <aside className="pilha pilha--g" aria-label="Sua carteira">
      <section className="card pilha" aria-labelledby="saldo-lateral">
        <h2 className="rotulo" id="saldo-lateral">
          Seu saldo
        </h2>
        <p className="numero">
          {formatar(saldo)}
          <small>pts</small>
        </p>
        <span className="selo selo--pts">
          <Icone nome="sobe" classe="ic--p" /> +48 esta semana
        </span>
        {proximo && (
          <div className="pilha pilha--p separador">
            <span className="rotulo">Próximo prêmio</span>
            <span className="subtitulo">{proximo.nome}</span>
            <Progresso valor={saldo} max={proximo.pts} rotulo={`Progresso até ${proximo.nome}`} />
            <span className="rotulo rotulo--neutro">
              {formatar(saldo)} de {formatar(proximo.pts)} · faltam {formatar(proximo.pts - saldo)}
            </span>
          </div>
        )}
        <div className="pilha pilha--p separador">
          <span className="rotulo">Como ganhar</span>
          <ul className="lista-regras">
            <li>
              <Icone nome="coracao" /> <span className="cresce">Curtir um post</span> <Pontos valor={1} />
            </li>
            <li>
              <Icone nome="comentario" /> <span className="cresce">Comentar um post</span> <Pontos valor={3} />
            </li>
          </ul>
          <Botao tipo="secundario" bloco icone="feed" para="/feed">
            Ganhar pontos no feed
          </Botao>
        </div>
      </section>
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
                <span className="mono">−{formatar(r.pts)}</span>
              </li>
            );
          })}
        </ul>
        <Link to="/carteira" className="btn btn--texto">
          <Icone nome="historico" /> Ver histórico completo
        </Link>
      </section>
    </aside>
  );
}

export default function Premios() {
  const { saldo, gastar, avisar } = useEstado();
  const { fase, tentar } = useEstadoTela();
  const [categoria, setCategoria] = useState('Todos');
  const [aba, setAba] = useState('catalogo');
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState(null);
  const [concluido, setConcluido] = useState(null);
  const [resgates, setResgates] = useState(RESGATES);

  const lista = useMemo(
    () => PREMIOS.filter((p) => (categoria === 'Todos' || p.tipo === categoria) && p.nome.toLowerCase().includes(busca.trim().toLowerCase())),
    [categoria, busca],
  );
  const podem = PREMIOS.filter((p) => p.pts <= saldo).length;

  const confirmar = () => {
    gastar(escolhido.pts);
    setResgates((r) => [{ premio: escolhido.id, pts: escolhido.pts, status: 'Pedido feito' }, ...r]);
    setConcluido(escolhido);
    setEscolhido(null);
    avisar(`Resgate de ${escolhido.nome} confirmado`);
  };

  return (
    <div className="conteiner pagina">
      <CabecalhoPagina
        titulo="Troque seus pontos por prêmios"
        apoio={`${PREMIOS.length} prêmios no catálogo · você já pode resgatar ${podem}. Curtir vale +1 e comentar vale +3.`}
        acoes={
          <Segmentado
            rotulo="Ver"
            valor={aba}
            onChange={setAba}
            opcoes={[
              { valor: 'catalogo', nome: 'Catálogo', icone: 'premio' },
              { valor: 'resgates', nome: 'Meus resgates', icone: 'historico' },
            ]}
          />
        }
      />
      <div className="grade-lateral grade-lateral--esquerda">
        <CarteiraLateral saldo={saldo} resgates={resgates} />
        <div className="pilha pilha--g">
          {aba === 'catalogo' ? (
            <>
              <div className="barra-feed">
                <Chips opcoes={CATEGORIAS} valor={categoria} onChange={setCategoria} rotulo="Filtrar prêmios" />
                <div className="busca-premio">
                  <Campo rotulo="Buscar prêmio" icone="busca" type="search" placeholder="Caneca, mentoria…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
              </div>
              {fase === 'carregando' && <Carregando texto="Carregando prêmios" blocos={2} />}
              {fase === 'erro' && <Erro titulo="Não deu para carregar o catálogo" onTentar={tentar} />}
              {(fase === 'vazio' || (fase === 'pronto' && lista.length === 0)) && (
                <Vazio icone="premio" titulo="Nenhum prêmio encontrado" texto="Tente outra categoria ou outra busca." acao={<Botao tipo="secundario" onClick={() => { setCategoria('Todos'); setBusca(''); }}>Limpar filtros</Botao>} />
              )}
              {fase === 'pronto' && lista.length > 0 && (
                <ul className="grade-premios">
                  {lista.map((p) => (
                    <CardPremio key={p.id} premio={p} saldo={saldo} onResgatar={setEscolhido} />
                  ))}
                </ul>
              )}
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
                      <span className="mono">−{formatar(r.pts)} pts</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      {escolhido && (
        <Modal titulo={`Resgatar ${escolhido.nome}?`} onFechar={() => setEscolhido(null)}>
          <div className="pilha pilha--g">
            <p className="apoio">{escolhido.descricao}</p>
            <dl className="resumo-resgate">
              <div>
                <dt>Seu saldo</dt>
                <dd className="mono">{formatar(saldo)} pts</dd>
              </div>
              <div>
                <dt>Custo</dt>
                <dd className="mono">−{formatar(escolhido.pts)} pts</dd>
              </div>
              <div>
                <dt>Depois do resgate</dt>
                <dd className="mono destaque">{formatar(saldo - escolhido.pts)} pts</dd>
              </div>
            </dl>
            <Alerta tipo="info">Resgatar não muda sua posição no placar da semana.</Alerta>
            <div className="acoes-form">
              <Botao tipo="secundario" onClick={() => setEscolhido(null)}>
                Cancelar
              </Botao>
              <Botao tipo="primario" icone="check" onClick={confirmar}>
                Confirmar resgate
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
              <Botao tipo="secundario" para="/carteira">
                Ver carteira
              </Botao>
              <Botao tipo="primario" onClick={() => setConcluido(null)}>
                Continuar
              </Botao>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
