// Perfil público: Layout 1 "Capa + abas" (Posts, Conquistas, Atividade) com a lateral de posição.
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, BotaoIcone, Avatar, Abas, Carregando, Erro, Vazio, Selo, Plataforma, AcaoCurtir, AcaoComentar, Assinatura } from '../componentes/ui.jsx';
import { POSTS, CONQUISTAS, REGRAS, PONTOS_PRIMEIRO_POST, pessoa, formatar, comPts, plural, EU } from '../dados.js';
import { useEstado, useEstadoTela } from '../estado.jsx';
import { PaginaConteudo } from '../componentes/Paginas.jsx';

function ItemPost({ post }) {
  const { curtidos, totais, curtir } = useEstado();
  const t = totais[post.id];
  return (
    <li className="card item-post">
      <div className="pilha pilha--p cresce">
        <div className="linha linha--p">
          <Plataforma id={post.plataforma} />
          <span className="rotulo rotulo--neutro">{post.quando}</span>
        </div>
        <h3 className="subtitulo">
          <Link className="card-post__link" to={`/feed/p/${post.id}`}>
            {post.titulo}
          </Link>
        </h3>
        <p className="legenda">{post.resumo}</p>
      </div>
      <div className="linha linha--p">
        <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} onClick={() => curtir(post.id)} />
        <AcaoComentar total={t.comentarios} onClick={() => document.querySelector(`[href="/feed/p/${post.id}"]`)?.click()} />
      </div>
    </li>
  );
}

export default function Perfil() {
  const { usuario } = useParams();
  const p = pessoa(usuario);
  const { avisar } = useEstado();
  const { fase, tentar } = useEstadoTela();
  const [aba, setAba] = useState('posts');
  const [seguindo, setSeguindo] = useState(false);

  if (!p) {
    return (
      <PaginaConteudo >
<Vazio icone="perfil" titulo="Perfil não encontrado" texto="Confira o endereço ou procure a pessoa no placar." acao={<Botao tipo="primario" para="/placar">Ver placar</Botao>} />
</PaginaConteudo>
    );
  }
  const eu = !!p.eu;
  const posts = fase === 'vazio' ? [] : POSTS.filter((x) => x.autor === p.usuario);
  const engajador = eu ? { lugar: EU.lugar, pts: EU.semana } : p.engajador;
  const criador = eu ? { lugar: 10, pts: 214 } : p.criador;
  const pontos = eu ? p.pontosTotais : p.pontos;
  const feitas = CONQUISTAS.slice(0, 9).map((c, i) => ({ ...c, feita: i < p.conquistas }));

  const compartilhar = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      avisar('Link do perfil copiado');
    } catch {
      avisar(`Link do perfil: ${url}`);
    }
  };

  return (
    <PaginaConteudo rotuloLateral="Posição e conquistas" lateral={<>
          <section className="card pilha" aria-labelledby="posicao">
            <h2 className="rotulo" id="posicao">
              Posição no placar
            </h2>
            <div className="linha">
              <span className="numero">{p.topGeral}º</span>
              <div className="pilha pilha--junta">
                <span className="subtitulo">Top geral</span>
                <span className="mono texto-2">{formatar(pontos)} pts</span>
              </div>
            </div>
            <ul className="lista-div lista-posicoes">
              <li>
                <span className="icone-quadro">
                  <Icone nome="raio" />
                </span>
                <span className="pilha pilha--junta cresce">
                  <span className="pessoa__nome">Engajador</span>
                  <span className="rotulo rotulo--neutro">Esta semana</span>
                </span>
                <span className="pilha pilha--junta alinha-fim-texto">
                  <span className="subtitulo">{engajador.lugar}º</span>
                  <span className="mono texto-2">{comPts(engajador.pts)}</span>
                </span>
              </li>
              <li>
                <span className="icone-quadro icone-quadro--ciano">
                  <Icone nome="megafone" />
                </span>
                <span className="pilha pilha--junta cresce">
                  <span className="pessoa__nome">Criador</span>
                  <span className="rotulo rotulo--neutro">Esta semana</span>
                </span>
                <span className="pilha pilha--junta alinha-fim-texto">
                  <span className="subtitulo">{criador.lugar}º</span>
                  <span className="mono texto-2">{comPts(criador.pts)}</span>
                </span>
              </li>
            </ul>
            <Link to="/placar" className="btn btn--texto">
              <Icone nome="placar" /> Ver no placar
            </Link>
          </section>
          <section className="card pilha" aria-labelledby="conquistas-lado">
            <h2 className="rotulo" id="conquistas-lado">
              Conquistas · {p.conquistas} de 9
            </h2>
            <ul className="conquistas-mini">
              {feitas.map((c) => (
                <li key={c.nome} className={c.feita ? '' : 'conquista--bloqueada'} title={c.nome}>
                  <Icone nome={c.feita ? c.icone : 'cadeado'} />
                  <span className="sr-only">
                    {c.nome}
                    {c.feita ? '' : ' (bloqueada)'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>} antes={<section className="perfil" aria-labelledby="nome-perfil">
        <div className="perfil__capa card--azul">
          <Selo tipo="vidro" icone="coroa">
            {p.topGeral}º no top geral · {formatar(pontos)} pts
          </Selo>
          <Assinatura classe="perfil__assinatura" />
        </div>
        <div className="perfil__cabeca">
          <Avatar pessoa={p} tamanho="xg" />
          <div className="perfil__info">
            <div className="linha entre perfil__nome-linha">
              <div className="pilha pilha--p">
                <h1 className="titulo nome-pessoa" id="nome-perfil" title={p.nome}>
                  {p.nome}
                </h1>
                <p className="legenda">
                  @{p.usuario} · {p.cidade} · Membro desde {p.desde}
                </p>
              </div>
              <div className="linha linha--p">
                <BotaoIcone icone="compartilhar" rotulo="Copiar link do perfil" onClick={compartilhar} tamanho={eu ? undefined : 'g'} />
                {eu ? (
                  <Botao tipo="secundario" icone="perfil" onClick={() => avisar('Edição de perfil chega na próxima versão.')}>
                    Editar perfil
                  </Botao>
                ) : (
                  <Botao tipo="primario" icone={seguindo ? 'check' : 'mais'} aria-pressed={seguindo} onClick={() => setSeguindo((s) => !s)}>
                    {seguindo ? 'Seguindo' : 'Seguir'}
                  </Botao>
                )}
              </div>
            </div>
            <div className="perfil__bio-numeros">
              <p className="apoio">{p.bio}</p>
              <dl className="numeros">
                <div>
                  <dt className="rotulo rotulo--neutro">Posts</dt>
                  <dd className="numero">{p.posts}</dd>
                </div>
                <div>
                  <dt className="rotulo rotulo--neutro">Pontos</dt>
                  <dd className="numero">{formatar(pontos)}</dd>
                </div>
                <div>
                  <dt className="rotulo rotulo--neutro">Top geral</dt>
                  <dd className="numero">{p.topGeral}º</dd>
                </div>
                <div>
                  <dt className="rotulo rotulo--neutro">Conquistas</dt>
                  <dd className="numero">{p.conquistas} de 9</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>}>

          <div className="linha entre">
            <Abas
              idBase="perfil"
              rotulo="Conteúdo do perfil"
              ativa={aba}
              onChange={setAba}
              abas={[
                { valor: 'posts', nome: 'Posts', icone: 'grade' },
                { valor: 'conquistas', nome: 'Conquistas', icone: 'medalha' },
                { valor: 'atividade', nome: 'Atividade', icone: 'atividade' },
              ]}
            />
            <span className="rotulo rotulo--neutro">{plural(p.posts, 'post', 'posts')} · mais recentes</span>
          </div>
          <div role="tabpanel" id="perfil-painel" aria-labelledby={`perfil-aba-${aba}`}>
            {fase === 'carregando' && <Carregando texto="Carregando o perfil" blocos={2} />}
            {fase === 'erro' && <Erro titulo="Não deu para carregar o perfil" onTentar={tentar} />}
            {(fase === 'pronto' || fase === 'vazio') && aba === 'posts' &&
              (posts.length ? (
                <ul className="pilha">
                  {posts.map((x) => (
                    <ItemPost key={x.id} post={x} />
                  ))}
                </ul>
              ) : (
                <Vazio
                  icone="link"
                  titulo={eu ? 'Você ainda não postou' : `${p.nome.split(' ')[0]} ainda não postou`}
                  texto={eu ? `Seu 1º post vale +${PONTOS_PRIMEIRO_POST} pts: +${REGRAS.pontos.postar} do post e +${REGRAS.pontos.primeiroPost} de bônus.` : 'Quando postar, os links aparecem aqui.'}
                  acao={eu && <Botao tipo="primario" icone="link" para="/postar">Postar link</Botao>}
                />
              ))}
            {(fase === 'pronto' || fase === 'vazio') && aba === 'conquistas' && (
              <ul className="grade-conquistas">
                {feitas.map((c) => (
                  <li key={c.nome} className={`card conquista ${c.feita ? '' : 'conquista--bloqueada'}`}>
                    <span className="icone-quadro">
                      <Icone nome={c.feita ? c.icone : 'cadeado'} />
                    </span>
                    <span className="subtitulo">{c.nome}</span>
                    <span className="rotulo rotulo--neutro">{c.feita ? 'Conquistada' : 'Bloqueada'}</span>
                  </li>
                ))}
              </ul>
            )}
            {(fase === 'pronto' || fase === 'vazio') && aba === 'atividade' && (
              <ul className="card lista-div atividade">
                <li>
                  <Icone nome="comentario" /> <span className="cresce">Comentou em “Testes de contrato na prática com Node”</span> <span className="selo selo--pts">+{REGRAS.pontos.comentar}</span>
                </li>
                <li>
                  <Icone nome="link" /> <span className="cresce">Postou “{POSTS.find((x) => x.autor === p.usuario)?.titulo || 'Filas no Node sem dor de cabeça'}”</span> <span className="selo selo--pts">+{REGRAS.pontos.postar}</span>
                </li>
                <li>
                  <Icone nome="coroa" /> <span className="cresce">Entrou no pódio da semana</span> <span className="selo selo--info">Conquista</span>
                </li>
                <li>
                  <Icone nome="coracao" /> <span className="cresce">Curtiu “7 atalhos do VS Code que uso todo dia”</span> <span className="selo selo--pts">+{REGRAS.pontos.curtir}</span>
                </li>
              </ul>
            )}
          </div>
          {eu && (
            <p className="legenda">
              Este é o seu perfil como a comunidade vê. Seu saldo e extrato ficam na <Link to="/carteira" className="link-toque">Carteira</Link>.
            </p>
          )}
        
</PaginaConteudo>
  );
}
