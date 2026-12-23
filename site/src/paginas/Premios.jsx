// Resgate de prêmios: Layout 1 "Vitrine em grade" com a carteira lateral do Layout 2.
import { useState, useLayoutEffect } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Anel, Botao, Chips, Segmentado, Progresso, Carregando, Erro, Vazio, Modal, Alerta, AvisoEnvio, CabecalhoPagina, Campo } from '../componentes/ui.jsx';
import { PREMIOS, RESGATES, formatar, plural, umOuVarios } from '../dados.js';
import { useEstado, useEstadoTela, useEnvio } from '../estado.jsx';
import { PaginaLista, Voltar } from '../componentes/Paginas.jsx';
import { API, servidor } from '../fonte.js';

// resgate de um prêmio que saiu do catálogo (modo api): mostra o nome que o servidor mandou, com o ícone de prêmio
const premioDo = (r) => PREMIOS.find((x) => x.id === r.premio) || { nome: r.nome, descricao: '', icone: 'premio' };
const CATEGORIAS = ['Todos', 'Brindes', 'Experiências', 'Cursos', 'Destaques'].map((c) => ({ valor: c, nome: c }));

function CardPremio({ premio, saldo, onResgatar }) {
  const falta = premio.pts - saldo;
  return (
    <li className="card card-premio">
      <div className={`card-premio__imagem card-premio__imagem--${premio.tipo === 'Brindes' ? 'azul' : 'ciano'}`} aria-hidden="true">
        <Icone nome={premio.icone} classe="ic--premio" />
      </div>
      <div className="pilha pilha--p cresce">
        <h2 className="subtitulo">{premio.nome}</h2>
        <p className="legenda">{premio.descricao}</p>
      </div>
      {/* a barra tem lugar em todo card (vazio quando já dá para resgatar): o pé fica na mesma altura em toda a fileira */}
      {falta > 0 ? (
        <Progresso valor={saldo} max={premio.pts} rotulo={`Progresso até ${premio.nome}: ${formatar(saldo)} de ${formatar(premio.pts)}`} />
      ) : (
        <div className="progresso card-premio__barra-vaga" aria-hidden="true" />
      )}
      {/* preço e ação na mesma linha: "Resgatar" (secundário, para a grade não virar uma fileira de primários iguais) quando o saldo cobre; senão, o que falta, sem cara de botão */}
      <div className="card-premio__pe">
        <span className="card-premio__preco">
          {formatar(premio.pts)} <span className="card-premio__unidade">pts</span>
        </span>
        {falta > 0 ? (
          <span className="card-premio__travado" role="img" aria-label={`${premio.nome}: ${umOuVarios(falta, 'falta', 'faltam')} ${plural(falta, 'ponto', 'pontos')}`}>
            <Icone nome="cadeado" classe="ic--p" />
            <span aria-hidden="true">
              {umOuVarios(falta, 'Falta', 'Faltam')} {formatar(falta)}
              {/* na grade de 3 colunas o card é estreito: o "pts" do preço ao lado basta */}
              <span className="card-premio__travado-pts"> pts</span>
            </span>
          </span>
        ) : (
          <Botao tipo="secundario" classe="card-premio__resgatar" onClick={() => onResgatar(premio)} aria-label={`Resgatar ${premio.nome}`}>
            Resgatar
          </Botao>
        )}
        {/* a linha do selo existe em todos os cards (vazia quando não há selo): o rodapé tem a mesma altura em toda a fileira */}
        {premio.selo ? (
          <span className="selo selo--aviso card-premio__selo">{premio.selo}</span>
        ) : (
          <span className="selo card-premio__selo card-premio__selo--vaga" aria-hidden="true">&nbsp;</span>
        )}
      </div>
    </li>
  );
}

function CarteiraLateral({ saldo, resgates, semCatalogo }) {
  const proximo = !semCatalogo && PREMIOS.filter((p) => p.pts > saldo).sort((a, b) => a.pts - b.pts)[0];
  return (
    <>
      <section className="card pilha" aria-labelledby="saldo-lateral">
        <h2 className="rotulo" id="saldo-lateral">
          Seu saldo
        </h2>
        <div className="saldo-anel">
          <Anel tamanho="g" valor={saldo} max={proximo ? proximo.pts : saldo || 1} rotulo={proximo ? `Progresso até ${proximo.nome}` : 'Saldo'}>
            <span className="anel__numero">{formatar(saldo)}</span> <span className="anel__legenda">pts no saldo</span>
          </Anel>
        </div>
        {proximo && (
          <div className="pilha pilha--p separador">
            <span className="rotulo">Próximo prêmio</span>
            <span className="subtitulo">{proximo.nome}</span>
            <span className="rotulo rotulo--neutro">
              {formatar(saldo)} de {formatar(proximo.pts)} · {umOuVarios(proximo.pts - saldo, 'falta', 'faltam')} {formatar(proximo.pts - saldo)}
            </span>
          </div>
        )}
      </section>
      {/* sem resgate, o cartão ficaria só com o título: ele aparece a partir do primeiro */}
      {resgates.length > 0 && <section className="card pilha" aria-labelledby="ultimos">
        <h2 className="rotulo" id="ultimos">
          Últimos resgates
        </h2>
        <ul className="lista-div lista-resgates">
          {resgates.map((r, i) => {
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
                <span className="pts">−{formatar(r.pts)}</span>
              </li>
            );
          })}
        </ul>
        <Link to="/carteira" className="btn btn--texto">
          <Icone nome="historico" /> Ver histórico completo
        </Link>
      </section>}
    </>
  );
}

export default function Premios() {
  const { saldo, gastar, avisar } = useEstado();
  const { fase, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarPremios());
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

  // modo api: PREMIOS e RESGATES são preenchidos quando a carga termina, depois da primeira montagem (por isso a fase aqui)
  useLayoutEffect(() => {
    if (API && fase === 'pronto') setResgates([...RESGATES]);
  }, [fase]);
  const carregado = fase === 'pronto' || fase === 'vazio' || comecando;
  const semCatalogo = comecando || (carregado && PREMIOS.length === 0);
  // sem useMemo: PREMIOS muda por dentro quando o catálogo recarrega, e a lista tem de sair igual ao que chegou
  const lista = PREMIOS.filter((p) => (categoria === 'Todos' || p.tipo === categoria) && p.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const podem = PREMIOS.filter((p) => p.pts <= saldo).length;

  // o saldo só sai quando o resgate é confirmado; se a conexão falha, nada é descontado e dá para tentar de novo
  const confirmar = () => {
    if (envio.enviando) return;
    const premio = escolhido;
    envio.enviar(
      `resgatar:${premio.id}`,
      (resposta) => {
        gastar(premio.pts);
        // modo api: servidor.resgatar já recarregou RESGATES (que agora tem este pedido): copia a lista, sem somar de novo
        setResgates((r) => {
          if (!API) return [{ premio: premio.id, pts: premio.pts, status: 'Pedido feito' }, ...r];
          const novo = resposta?.resgate;
          const jaTem = novo && RESGATES.some((x) => x.id === String(novo.id));
          return jaTem || !novo ? [...RESGATES] : [{ id: String(novo.id), premio: premio.id, nome: premio.nome, pts: premio.pts, status: 'Pedido feito' }, ...RESGATES];
        });
        setConcluido(premio);
        setEscolhido(null);
        avisar(`Resgate de ${premio.nome} confirmado`);
      },
      API ? servidor.resgatar(premio.id) : undefined,
    );
  };
  // enquanto confirma, o modal não fecha (o pedido já saiu)
  const fecharEscolha = () => !envio.enviando && setEscolhido(null);

  return (
    <PaginaLista titulo="Troque seus pontos por prêmios"
        voltar={<Voltar para="/carteira" classe="so-ate-desktop">Voltar à Carteira</Voltar>}
        apoio={semCatalogo || PREMIOS.length === 0 ? 'Os pontos do seu saldo valem prêmios.' : `${plural(PREMIOS.length, 'prêmio', 'prêmios')} no catálogo · ${podem ? `você já pode resgatar ${podem}` : 'ainda não dá para resgatar nenhum'}`}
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
        } rotuloLateral="Sua carteira" lateral={<CarteiraLateral saldo={saldo} resgates={resgates} semCatalogo={semCatalogo} />} depois={<>{escolhido && (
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
      )}</>}>

          {aba === 'catalogo' ? (
            <>
              {/* sem prêmio nenhum, não há o que filtrar nem buscar */}
              {!semCatalogo && <div className="barra-feed barra-premios">
                <Chips opcoes={CATEGORIAS} valor={categoria} onChange={setCategoria} rotulo="Filtrar prêmios" />
                <div className="busca-premio">
                  <Campo rotulo="Buscar prêmio" icone="busca" type="search" placeholder="Caneca, mentoria…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
              </div>}
              {fase === 'carregando' && <Carregando texto="Carregando prêmios" blocos={2} />}
              {fase === 'erro' && <Erro titulo="Não deu para carregar o catálogo" onTentar={tentar} reconectando={reconectando} />}
              {semCatalogo && (
                <Vazio icone="premio" titulo="Os prêmios ainda não foram publicados" texto="Seus pontos ficam guardados no saldo para quando o catálogo abrir." acao={<Botao tipo="primario" para="/feed">Ganhar pontos</Botao>} />
              )}
              {carregado && !semCatalogo && lista.length === 0 && (
                <Vazio icone="premio" titulo="Nenhum prêmio encontrado" texto="Tente outra categoria ou outra busca." acao={<Botao tipo="secundario" onClick={() => { setCategoria('Todos'); setBusca(''); }}>Limpar filtros</Botao>} />
              )}
              {carregado && !semCatalogo && lista.length > 0 && (
                <>
                  {/* v3: primeiro o que já cabe no saldo; a linha do saldo separa do que ainda falta */}
                  {[lista.filter((p) => p.pts <= saldo), lista.filter((p) => p.pts > saldo)].map((grupo, g) =>
                    grupo.length === 0 ? null : (
                      <section key={g} className="pilha pilha--g" aria-labelledby={`grupo-premios-${g}`}>
                        {g === 1 && (
                          <p className="linha-saldo">
                            <span>
                              Seu saldo <b>{formatar(saldo)}</b>
                            </span>
                          </p>
                        )}
                        <h2 className="subtitulo grupo-premios" id={`grupo-premios-${g}`}>
                          {g === 0 ? 'Cabem no seu saldo' : 'Ainda faltam pontos'} <span className="destaque">{grupo.length}</span>
                        </h2>
                        <ul className="grade-premios">
                          {grupo.map((p) => (
                            <CardPremio key={p.id} premio={p} saldo={saldo} onResgatar={(x) => { envio.limpar(); setEscolhido(x); }} />
                          ))}
                        </ul>
                      </section>
                    ),
                  )}
                </>
              )}
            </>
          ) : resgates.length === 0 ? (
            // só diz que não há resgate depois que o servidor respondeu
            fase === 'carregando' ? (
              <Carregando texto="Carregando seus resgates" blocos={1} />
            ) : fase === 'erro' ? (
              <Erro titulo="Não deu para carregar seus resgates" onTentar={tentar} reconectando={reconectando} />
            ) : (
              <Vazio icone="premio" titulo="Você ainda não resgatou" texto="Quando você trocar pontos por um prêmio, o pedido aparece aqui." acao={<Botao tipo="secundario" onClick={() => setAba('catalogo')}>Ver catálogo</Botao>} />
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
