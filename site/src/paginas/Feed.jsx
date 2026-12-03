// Feed (PROVISÓRIO): base "Feed 2 · Grade de cartões". Mais opções de layout vêm do Penpot; aqui só o funcional.
import { useMemo, useState, useCallback } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Segmentado, Provisorio, Carregando, Vazio, Erro, Gaveta, Progresso, Avatar } from '../componentes/ui.jsx';
import { CardPost, CabecaPost, Comentarios, PontosPost, QuemPostou, LimitesHoje } from '../componentes/Post.jsx';
import { POSTS, EU, PLATAFORMAS, post as acharPost, formatar, plural, umOuVarios, placarDaSemana, frasePlacar } from '../dados.js';
import { useEstado, useEstadoTela } from '../estado.jsx';

const FILTROS = [
  { valor: 'todas', nome: 'Todas' },
  { valor: 'linkedin', nome: 'LinkedIn' },
  { valor: 'instagram', nome: 'Instagram' },
  { valor: 'devto', nome: 'Dev.to' },
  { valor: 'x', nome: 'X' },
];

export function TopDaSemana() {
  const { semana } = useEstado();
  const todos = placarDaSemana(semana);
  const posEu = todos.findIndex((l) => l.p.eu);
  // os 3 primeiros; se você não está entre eles, sua linha entra no fim com a posição real
  const linhas = todos.slice(0, 3).map((l, i) => ({ ...l, pos: i + 1 }));
  if (posEu > 2) linhas.push({ ...todos[posEu], pos: posEu + 1 });
  const frase = frasePlacar(todos);
  return (
    <section className="card" aria-labelledby="top-semana">
      <div className="card__cabeca">
        <h2 className="rotulo" id="top-semana">
          Top da semana
        </h2>
        <span className="rotulo rotulo--neutro">zera na segunda</span>
      </div>
      <ol className="placar-mini__lista">
        {linhas.map((l) => (
          <li key={l.p.usuario || l.p.nome} className={l.p.eu ? 'placar-mini__eu' : ''}>
            <span className="mono texto-2">{String(l.pos).padStart(2, '0')}</span>
            <Avatar pessoa={l.p} tamanho="p" />
            <span className="pessoa__nome nome-pessoa cresce" title={l.p.nome}>
              {l.p.nome}
            </span>
            <span className="mono">{formatar(l.pts)}</span>
          </li>
        ))}
      </ol>
      <div className="pilha pilha--p topo-semana__falta">
        <p className="legenda">
          Semana {formatar(semana)} · {frase.texto}
        </p>
        <Progresso valor={Math.min(frase.valor, frase.max)} max={frase.max} rotulo="Progresso até a próxima posição" />
      </div>
      <Link to="/placar" className="btn btn--texto">
        Ver placar completo <Icone nome="direita" />
      </Link>
    </section>
  );
}

function GavetaPost({ id, onFechar, focar }) {
  const p = acharPost(id);
  const navegar = useNavigate();
  if (!p) return null;
  const rede = p.plataforma === 'devto' ? 'Dev.to' : p.plataforma === 'x' ? 'X' : PLATAFORMAS[p.plataforma]?.nome || p.plataforma;
  const paginaInteira = () => navegar(`/p/${p.id}`);
  return (
    <Gaveta
      titulo={`Post: ${p.titulo}`}
      onFechar={onFechar}
      classe="gaveta--larga gaveta--folha"
      cabeca={
        <>
          <span className="rotulo cresce">Post · {rede}</span>
          <button type="button" className="btn btn--texto btn--texto-sem-linha oculto-celular" onClick={paginaInteira}>
            <Icone nome="expandir" /> Abrir em página inteira
          </button>
        </>
      }
    >
      <div className="detalhe-gaveta">
        <div className="detalhe-gaveta__principal">
          <CabecaPost post={p} comoTitulo="h2" enxuta onPaginaInteira={paginaInteira} />
          <div className="detalhe-gaveta__compacto">
            <PontosPost post={p} />
          </div>
          <Comentarios post={p} focar={focar} modo="gaveta" />
        </div>
        <aside className="detalhe-gaveta__lateral" aria-label="Pontos, autor e limites">
          <PontosPost post={p} />
          <QuemPostou post={p} />
          <LimitesHoje />
        </aside>
      </div>
    </Gaveta>
  );
}
export default function Feed() {
  const { id } = useParams();
  const local = useLocation();
  const navegar = useNavigate();
  const { saldo, semana, hoje, limites } = useEstado();
  const restamCurtidas = Math.max(0, limites.curtidasMax - limites.curtidas);
  const { fase, tentar } = useEstadoTela();
  const [filtro, setFiltro] = useState('todas');
  const [ordem, setOrdem] = useState('recentes');
  const fechar = useCallback(() => navegar('/feed'), [navegar]);

  const lista = useMemo(() => {
    const base = POSTS.filter((p) => filtro === 'todas' || p.plataforma === filtro);
    return ordem === 'engajados' ? [...base].sort((a, b) => b.curtidas + b.comentarios * 3 - (a.curtidas + a.comentarios * 3)) : base;
  }, [filtro, ordem]);
  const mostrar = fase === 'vazio' ? [] : lista;

  return (
    <>
      <section className="faixa-azul" aria-labelledby="titulo-feed">
        <div className="conteiner faixa-azul__miolo">
          <div className="pilha pilha--p">
            <p className="rotulo rotulo--claro">Feed da comunidade</p>
            <h1 className="titulo" id="titulo-feed">
              O que a comunidade está postando
            </h1>
            <p className="apoio">Posts do LinkedIn, Instagram, Dev.to e X. Cada curtida vale +1 e cada comentário +3.</p>
          </div>
          <Link to="/carteira" className="sua-semana">
            <span className="rotulo rotulo--claro">Sua semana</span>
            <span className="linha entre">
              <span className="numero">
                {formatar(semana)}
                <small>pts</small>
              </span>
              <span className="pilha pilha--junta alinha-fim-texto">
                <span className="subtitulo">{EU.lugar}º lugar</span>
                <span className="mono">+{formatar(hoje)} hoje</span>
              </span>
            </span>
            <span className="mono">Saldo {formatar(saldo)} pts</span>
          </Link>
        </div>
      </section>

      <div className="conteiner pagina">
        <Provisorio>
          <strong>Feed provisório.</strong> Mais opções de layout estão vindo do Penpot; esta versão é só para navegar entre as telas.
        </Provisorio>
        <div className="barra-feed">
          <Chips opcoes={FILTROS} valor={filtro} onChange={setFiltro} rotulo="Filtrar por rede" />
          <div className="linha">
            <Segmentado
              rotulo="Ordenar posts"
              valor={ordem}
              onChange={setOrdem}
              opcoes={[
                { valor: 'recentes', nome: 'Mais recentes', icone: 'relogio' },
                { valor: 'engajados', nome: 'Mais engajados', icone: 'raio' },
              ]}
            />
            <Botao tipo="primario" icone="link" para="/postar">
              Postar link
            </Botao>
          </div>
        </div>

        <div className="grade-lateral">
          <div className="pilha" aria-live="polite">
            {fase === 'carregando' && <Carregando texto="Carregando posts" blocos={2} />}
            {fase === 'erro' && <Erro titulo="Não deu para carregar o feed" onTentar={tentar} />}
            {fase !== 'carregando' && fase !== 'erro' && mostrar.length === 0 && (
              <Vazio
                icone="feed"
                titulo="Nenhum post por aqui ainda"
                texto="Quando alguém postar um link nesta rede, ele aparece aqui. Que tal ser a primeira pessoa?"
                acao={
                  <Botao tipo="primario" icone="link" para="/postar">
                    Postar link
                  </Botao>
                }
              />
            )}
            {(fase === 'pronto' || fase === 'vazio') && mostrar.length > 0 && (
              <div className="grade-posts">
                {mostrar.map((p, i) => (
                  <CardPost key={p.id} post={p} espera={i === 1 ? 10 : undefined} />
                ))}
              </div>
            )}
          </div>
          <aside className="pilha pilha--g" aria-label="Seu resumo">
            <TopDaSemana />
            <div className="pilha pilha--p">
              <span className="selo selo--info">
                <Icone nome="raio" classe="ic--p" /> {umOuVarios(restamCurtidas, 'Falta', 'Faltam')} {plural(restamCurtidas, 'curtida', 'curtidas')} hoje
              </span>
              <span className="selo selo--neutro">
                <Icone nome="relogio" classe="ic--p" /> Você pode curtir de novo em 10 s
              </span>
            </div>
          </aside>
        </div>
      </div>
      {id && <GavetaPost id={id} onFechar={fechar} focar={local.state?.comentar} />}
    </>
  );
}
