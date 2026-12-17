// Resgate de prêmios: o prêmio mais perto de sair em destaque, com o saldo; embaixo, a vitrine em lista agrupada por categoria
// (no lugar da grade de cards iguais) e, na lateral, os últimos resgates.
import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Botao, Chips, Segmentado, Progresso, Carregando, Erro, Vazio, Modal, Alerta, AvisoEnvio, Campo } from '../componentes/ui.jsx';
import { PREMIOS, RESGATES, formatar, plural, umOuVarios, bastamComentarios } from '../dados.js';
import { useEstado, useEstadoTela, useEnvio } from '../estado.jsx';
import { PaginaLista, Voltar } from '../componentes/Paginas.jsx';

const ORDEM = ['Brindes', 'Experiências', 'Cursos', 'Destaques'];
const CATEGORIAS = ['Todos', ...ORDEM].map((c) => ({ valor: c, nome: c }));

// Destaque da vitrine: o saldo e o prêmio mais perto de sair, com a barra e quanto falta (no celular fica no topo da tela).
// É o único lugar com "próximo prêmio": a lista embaixo só diz quanto falta em cada um.
function Destaque({ saldo }) {
  const proximo = PREMIOS.filter((p) => p.pts > saldo).sort((a, b) => a.pts - b.pts)[0];
  const falta = proximo ? proximo.pts - saldo : 0;
  return (
    <section className="card destaque-premio" aria-labelledby="destaque-premio">
      <div className="destaque-premio__saldo">
        <p className="rotulo">Seu saldo</p>
        <p className="numero">
          {formatar(saldo)}
          <small>pts</small>
        </p>
      </div>
      {proximo ? (
        <div className="destaque-premio__proximo">
          <p className="rotulo">Mais perto de sair</p>
          <h2 className="destaque-premio__nome" id="destaque-premio">
            {proximo.nome}
          </h2>
          <p className="apoio">{proximo.descricao}</p>
          <Progresso valor={saldo} max={proximo.pts} rotulo={`Progresso até ${proximo.nome}: ${formatar(saldo)} de ${formatar(proximo.pts)}`} />
          <p className="legenda">
            <strong className="texto">
              {formatar(saldo)} de {formatar(proximo.pts)} pts · {umOuVarios(falta, 'falta', 'faltam')} {formatar(falta)}.
            </strong>{' '}
            {bastamComentarios(falta)}
          </p>
        </div>
      ) : (
        <div className="destaque-premio__proximo">
          <h2 className="destaque-premio__nome" id="destaque-premio">
            Seu saldo cobre o catálogo inteiro
          </h2>
          <p className="apoio">Escolha um prêmio na lista.</p>
        </div>
      )}
    </section>
  );
}

// Um prêmio por linha: nome e descrição, preço e a ação na mesma linha (no celular, preço e ação descem juntos).
function LinhaPremio({ premio, saldo, onResgatar }) {
  const falta = premio.pts - saldo;
  return (
    <li className="linha-premio">
      <div className="linha-premio__texto">
        <h3 className="subtitulo">{premio.nome}</h3>
        <p className="legenda">{premio.descricao}</p>
        {premio.selo && <span className="selo selo--aviso">{premio.selo}</span>}
      </div>
      <div className="linha-premio__pe">
        <span className="valor linha-premio__preco">
          {formatar(premio.pts)}
          <small> pts</small>
        </span>
        {falta > 0 ? (
          <span className="linha-premio__falta">
            {umOuVarios(falta, 'Falta', 'Faltam')} {formatar(falta)}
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

// Uma folha só, agrupada por categoria (como o Feed por dia); dentro do grupo, do mais barato ao mais caro.
function Vitrine({ lista, saldo, onResgatar }) {
  const grupos = ORDEM.map((c) => ({ c, itens: lista.filter((p) => p.tipo === c).sort((a, b) => a.pts - b.pts) })).filter((g) => g.itens.length);
  return (
    <div className="card lista-premios">
      {grupos.map((g) => (
        <section key={g.c} className="lista-premios__grupo" aria-labelledby={`grupo-${g.c}`}>
          <div className="lista-premios__cabeca">
            <h2 className="lista-premios__categoria" id={`grupo-${g.c}`}>
              {g.c}
            </h2>
            <span className="legenda">{plural(g.itens.length, 'prêmio', 'prêmios')}</span>
          </div>
          <ul className="lista-premios__itens">
            {g.itens.map((p) => (
              <LinhaPremio key={p.id} premio={p} saldo={saldo} onResgatar={onResgatar} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function LinhaResgate({ r, completa = false }) {
  const p = PREMIOS.find((x) => x.id === r.premio);
  return (
    <li>
      <span className="pilha pilha--junta cresce">
        <span className={completa ? 'subtitulo' : 'pessoa__nome'}>{p.nome}</span>
        {completa && <span className="legenda">{p.descricao}</span>}
      </span>
      <span className="selo selo--info">{r.status}</span>
      <span className="valor">
        −{formatar(r.pts)}
        <small> pts</small>
      </span>
    </li>
  );
}

function UltimosResgates({ resgates }) {
  return (
    <section className="card pilha" aria-labelledby="ultimos">
      <h2 className="rotulo" id="ultimos">
        Últimos resgates
      </h2>
      <ul className="lista-div lista-resgates">
        {resgates.map((r, i) => (
          <LinhaResgate key={i} r={r} />
        ))}
      </ul>
      <Link to="/carteira" className="btn btn--texto">
        Ver histórico completo
      </Link>
    </section>
  );
}

export default function Premios() {
  const { saldo, gastar, avisar } = useEstado();
  const { fase, tentar } = useEstadoTela();
  const [categoria, setCategoria] = useState('Todos');
  const [aba, setAba] = useState('catalogo');
  // ?estado=vazio = uma busca sem resultado: o vazio diz "tente outra busca", então a busca vem preenchida e "Limpar filtros" traz o catálogo.
  const [busca, setBusca] = useState(fase === 'vazio' ? 'teclado mecânico' : '');
  const [escolhido, setEscolhido] = useState(null);
  const [concluido, setConcluido] = useState(null);
  const [resgates, setResgates] = useState(RESGATES);
  const envio = useEnvio();

  const lista = useMemo(
    () => PREMIOS.filter((p) => (categoria === 'Todos' || p.tipo === categoria) && p.nome.toLowerCase().includes(busca.trim().toLowerCase())),
    [categoria, busca],
  );
  const podem = PREMIOS.filter((p) => p.pts <= saldo).length;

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
    <PaginaLista titulo="Troque seus pontos por prêmios"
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
        } rotuloLateral="Últimos resgates" lateral={<UltimosResgates resgates={resgates} />} depois={<>{escolhido && (
        <Modal titulo={`Resgatar ${escolhido.nome}?`} onFechar={fecharEscolha}>
          <div className="pilha pilha--g">
            <p className="apoio">{escolhido.descricao}</p>
            <dl className="resumo-resgate">
              <div>
                <dt>Seu saldo</dt>
                <dd className="valor">{formatar(saldo)} pts</dd>
              </div>
              <div>
                <dt>Custo</dt>
                <dd className="valor">−{formatar(escolhido.pts)} pts</dd>
              </div>
              <div>
                <dt>Depois do resgate</dt>
                <dd className="valor">{formatar(saldo - escolhido.pts)} pts</dd>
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
              {(fase === 'vazio' || fase === 'pronto') && <Destaque saldo={saldo} />}
              <div className="barra-feed barra-premios">
                <Chips opcoes={CATEGORIAS} valor={categoria} onChange={setCategoria} rotulo="Filtrar prêmios" />
                <div className="busca-premio">
                  <Campo rotulo="Buscar prêmio" icone="busca" type="search" placeholder="Caneca, mentoria…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
              </div>
              {fase === 'carregando' && <Carregando texto="Carregando prêmios" blocos={2} />}
              {fase === 'erro' && <Erro titulo="Não deu para carregar o catálogo" onTentar={tentar} />}
              {(fase === 'vazio' || fase === 'pronto') && lista.length === 0 && (
                <Vazio icone="premio" titulo="Nenhum prêmio encontrado" texto="Tente outra categoria ou outra busca." acao={<Botao tipo="secundario" onClick={() => { setCategoria('Todos'); setBusca(''); }}>Limpar filtros</Botao>} />
              )}
              {(fase === 'vazio' || fase === 'pronto') && lista.length > 0 && (
                <Vitrine lista={lista} saldo={saldo} onResgatar={(x) => { envio.limpar(); setEscolhido(x); }} />
              )}
            </>
          ) : (
            <section className="card" aria-label="Meus resgates">
              <ul className="lista-div lista-resgates">
                {resgates.map((r, i) => (
                  <LinhaResgate key={i} r={r} completa />
                ))}
              </ul>
            </section>
          )}
        
</PaginaLista>
  );
}
