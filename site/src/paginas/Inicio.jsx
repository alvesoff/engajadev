// Início (/): a página pública de apresentação, para quem ainda não entrou (quem já entrou vai ao Feed, App.jsx).
// A ideia: curtir e comentar marca ponto dos dois lados. Na abertura um post de exemplo fica no meio, com o placar
// de quem engaja de um lado e o de quem escreveu do outro, e o visitante marca os pontos. O resto da página segue daí: a
// tabela dos dois lados, o pódio e o recibo do saldo.
// Todo número de regra sai de REGRAS (dados.js; no modo api, GET /api/regras). Pessoas, posts e contas do dia são
// inventados e levam o selo "Exemplo". Nada de prêmio, número de usuários ou depoimento: o que não existe não aparece.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Avatar, Botao, MarcaGigante, NumeroSobe, Segmentado, Selo, useVisto } from '../componentes/ui.jsx';
import { REGRAS, comPts, formatar, plural, resetSemanal } from '../dados.js';
import { servidor } from '../fonte.js';
import '../estilos/publica.css';

/* ---------- Exemplos (inventados) ---------- */
const LIVIA = { nome: 'Lívia Rocha', iniciais: 'LR', cor: 5 };
const DAVI = { nome: 'Davi Moura', iniciais: 'DM', cor: 2 };
const IARA = { nome: 'Iara Reis', iniciais: 'IR', cor: 4 };
const COMENTARIO = 'Passei por isso no mês passado. Separar os testes lentos dos rápidos ajudou bastante.';
const PODIOS = {
  engajador: [[DAVI, 96], [IARA, 81], [LIVIA, 64]],
  criador: [[LIVIA, 148], [DAVI, 103], [IARA, 77]],
};
const DIA = { curtidas: 4, comentarios: 3, curtidasRecebidas: 6, comentariosRecebidos: 4 };

const teto = (n) => (n ? comPts(n) : 'sem teto');

/* ---------- Abertura: um post, dois placares ---------- */
// O pulso da marca liga o post ao placar de cada lado. A cada clique ele se desenha de novo (a troca de key recomeça a animação).
const Pulso = () => (
  <svg className="lado__pulso" viewBox="0 0 240 96" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path pathLength="1" d="M0 48 H92 L104 16 L118 78 L134 4 L148 48 H172 L182 34 L192 48 H240" />
  </svg>
);

function Lado({ lado, quem, pts, porque, vez }) {
  return (
    <div className={`lado lado--${lado}`}>
      <div className="lado__conta">
        <p className="lado__quem">{quem}</p>
        <p className="lado__pts">
          <NumeroSobe valor={pts} visto />
          <small> {pts === 1 ? 'pt' : 'pts'}</small>
        </p>
        <p className="lado__porque">{porque}</p>
      </div>
      <Pulso key={vez} />
    </div>
  );
}

function PostDeExemplo() {
  const { pontos: p } = REGRAS;
  const [curtiu, setCurtiu] = useState(true);
  const [comentou, setComentou] = useState(false);
  const [vez, setVez] = useState(0);
  const mudar = (fn) => () => {
    fn((v) => !v);
    setVez((n) => n + 1);
  };
  const meus = (curtiu ? p.curtir : 0) + (comentou ? p.comentar : 0);
  const dela = (curtiu ? p.curtidaRecebida : 0) + (comentou ? p.comentarioRecebido : 0);
  const feito = [curtiu && 'curtir', comentou && 'comentar'].filter(Boolean).join(' e ');
  const recebido = [curtiu && 'a curtida', comentou && 'o comentário'].filter(Boolean).join(' e ');
  return (
    <section className="lados" aria-label="Exemplo: um post e os pontos dos dois lados">
      <article className="folha-post">
        <div className="folha-post__topo">
          <Avatar pessoa={LIVIA} />
          <span className="cresce">
            <span className="pessoa__nome">{LIVIA.nome}</span>
            <span className="pessoa__meta pessoa__meta-linha">publicou um link do Dev.to</span>
          </span>
          <Selo tipo="info">Exemplo</Selo>
        </div>
        <h2 className="folha-post__titulo">Testes que não quebram a cada refatoração</h2>
        <div className="folha-post__acao">
          <button type="button" className="acao-pts" aria-pressed={curtiu} onClick={mudar(setCurtiu)}>
            <Icone nome="coracao" />
            Curtir
          </button>
          <p className="legenda">
            <span className="junto">{comPts(p.curtir)} para você,</span> <span className="junto">{comPts(p.curtidaRecebida)} para Lívia</span>
          </p>
        </div>
        <div className="folha-post__acao folha-post__acao--comentar">
          <p className={`folha-post__texto ${comentou ? 'folha-post__texto--publicado' : ''}`.trim()}>
            <span className="sr-only">{comentou ? 'Seu comentário: ' : 'Comentário pronto para enviar: '}</span>
            {COMENTARIO}
          </p>
          <Botao tipo={comentou ? 'secundario' : 'primario'} onClick={mudar(setComentou)}>
            {comentou ? 'Desfazer' : 'Comentar'}
          </Botao>
          <p className="legenda">
            <span className="junto">{comPts(p.comentar)} para você,</span> <span className="junto">{comPts(p.comentarioRecebido)} para Lívia</span>
          </p>
        </div>
      </article>
      <Lado lado="voce" quem="Você" pts={meus} porque={feito ? `por ${feito}` : 'curta ou comente o post'} vez={`v${vez}`} />
      <Lado lado="autora" quem="Lívia" pts={dela} porque={recebido ? `por receber ${recebido}` : 'espera alguém engajar'} vez={`l${vez}`} />
      <p className="sr-only" role="status">
        {vez > 0 && `Você tem ${comPts(meus)} e Lívia tem ${comPts(dela)}.`}
      </p>
    </section>
  );
}

function Abertura() {
  return (
    <div className="chao-publico chao-publico--onda">
      <section className="conteiner abertura" aria-labelledby="inicio-titulo">
        <h1 className="abertura__titulo" id="inicio-titulo">
          Divulgue seus posts de tecnologia e ganhe pontos
        </h1>
        <div className="abertura__apoio">
          <p className="abertura__texto">
            No EngajaDev, a comunidade AceleraDev publica links dos próprios posts, curte e comenta os dos colegas. Isso rende pontos para
            você e para quem escreveu, até um máximo por dia.
          </p>
          <div className="linha">
            <Botao tipo="primario" para="/cadastro">
              Criar conta
            </Botao>
            <Botao tipo="texto" para="/entrar">
              Já tenho conta
            </Botao>
          </div>
        </div>
        <PostDeExemplo />
      </section>
    </div>
  );
}

/* ---------- Publicar ---------- */
function Publicar() {
  const { pontos: p, limites: l } = REGRAS;
  return (
    <section className="conteiner publicar" aria-labelledby="publicar-titulo">
      <div className="pilha publicar__texto">
        <h2 className="titulo" id="publicar-titulo">
          Cole o link de um post que você já publicou
        </h2>
        <p className="apoio">Vale LinkedIn, Instagram, Dev.to, X, YouTube, Medium, GitHub, TabNews ou o seu blog. Você dá um título, escreve uma descrição curta e o post entra no feed.</p>
        <p className="apoio">
          {l.postsPorDia > 0 && `Dá para publicar até ${plural(l.postsPorDia, 'post', 'posts')} por dia. `}
          {p.publicarPost > 0 ? `Cada um rende ${comPts(p.publicarPost)}, mais os pontos do que ele receber.` : 'Publicar não dá ponto: os pontos vêm das curtidas e dos comentários que o post recebe.'}
        </p>
      </div>
      <div className="publicar__cena">
        <p className="publicar__link">
          <Icone nome="link" />
          <span>dev.to/liviarocha/testes</span>
        </p>
        <div className="card publicar__post">
          <div className="linha">
            <Avatar pessoa={LIVIA} />
            <span className="cresce">
              <span className="pessoa__nome">{LIVIA.nome}</span>
              <span className="pessoa__meta pessoa__meta-linha">Dev.to, agora</span>
            </span>
            <Selo tipo="info">Exemplo</Selo>
          </div>
          <p className="subtitulo">Testes que não quebram a cada refatoração</p>
          <p className="legenda">O que eu testo, o que deixei de testar e por quê.</p>
        </div>
      </div>
    </section>
  );
}

/* ---------- Quanto vale: a tabela dos dois lados ---------- */
const Ponto = ({ valor, cor }) => (
  <span className={`adesivo tabela-lados__ponto tabela-lados__ponto--${cor}`}>
    <b>+{formatar(valor)}</b>
    <span>{valor === 1 ? 'pt' : 'pts'}</span>
  </span>
);

function QuantoVale() {
  const { pontos: p, limites: l } = REGRAS;
  const { fuso } = resetSemanal();
  const porPost = l.comentariosPontuadosPorPost;
  return (
    <section className="conteiner quanto-vale" aria-labelledby="quanto-vale-titulo">
      <div className="pilha quanto-vale__texto">
        <h2 className="titulo" id="quanto-vale-titulo">
          Quanto vale cada ação
        </h2>
        <p className="apoio">
          {l.comentarioMinCaracteres > 0 && `Comentário pontua a partir de ${plural(l.comentarioMinCaracteres, 'caractere', 'caracteres')}${porPost ? `, ${porPost === 1 ? 'uma vez' : `${porPost} vezes`} por post` : ''}. `}
          Curtir ou comentar o próprio post não conta. O máximo do dia recomeça à <span className="junto">meia-noite</span> ({fuso}).
        </p>
      </div>
      <table className="card tabela-lados" aria-labelledby="quanto-vale-titulo">
        <thead>
          <tr>
            <td />
            <th scope="col">Quem curte ou comenta</th>
            <th scope="col">Quem escreveu</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Curtida</th>
            <td>
              <Ponto valor={p.curtir} cor="branca" />
            </td>
            <td>
              <Ponto valor={p.curtidaRecebida} cor="azul" />
            </td>
          </tr>
          <tr>
            <th scope="row">Comentário</th>
            <td>
              <Ponto valor={p.comentar} cor="ciano" />
            </td>
            <td>
              <Ponto valor={p.comentarioRecebido} cor="ambar" />
            </td>
          </tr>
          <tr className="tabela-lados__teto">
            <th scope="row">Máximo por dia</th>
            <td>{teto(l.pontosDiariosEngajador)}</td>
            <td>{teto(l.pontosDiariosCriador)}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}

/* ---------- Placar ---------- */
const PLACARES = [
  { valor: 'engajador', nome: 'Engajador', texto: 'Engajador soma o que você ganha curtindo e comentando.' },
  { valor: 'criador', nome: 'Criador', texto: 'Criador soma o que os seus posts recebem.' },
];

function Placar() {
  const [tipo, setTipo] = useState('engajador');
  const [ref, visto] = useVisto();
  const { dia, hora, fuso } = resetSemanal();
  return (
    <div className="chao-publico">
      <section className="conteiner placar-publico" aria-labelledby="placar-titulo">
        <div className="pilha placar-publico__texto">
          <h2 className="titulo" id="placar-titulo">
            O placar recomeça toda {dia}
          </h2>
          <p className="apoio">
            Às {hora} ({fuso}) os pontos da semana voltam a zero para todo mundo. Quem entra hoje disputa com quem já estava.
          </p>
        </div>
        <div className="pilha placar-publico__escolha">
          <div className="linha">
            <Segmentado rotulo="Placar de exemplo" opcoes={PLACARES} valor={tipo} onChange={setTipo} />
            <Selo tipo="vidro">Exemplo</Selo>
          </div>
          <p className="apoio">{PLACARES.find((x) => x.valor === tipo).texto}</p>
        </div>
        <div ref={ref} className={`arcos ${visto ? 'visto' : ''}`.trim()}>
          <ol className="arcos__lista" aria-label="Pódio de exemplo">
            {PODIOS[tipo].map(([quem, pts], i) => (
              <li key={i} className={`arcos__lugar arcos__lugar--${i + 1}`}>
                <Avatar pessoa={quem} tamanho="g" />
                <span className="arcos__nome">
                  <span className="arcos__posicao">{i + 1}º</span> {quem.nome}
                </span>
                <span className="arcos__arco">
                  <span className="arcos__pts">
                    <NumeroSobe valor={pts} visto={visto} />
                    <small> pts</small>
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}

/* ---------- Saldo e prêmios ---------- */
function Saldo() {
  const { pontos: p } = REGRAS;
  const linhas = [
    [`${DIA.curtidas} posts curtidos`, DIA.curtidas * p.curtir],
    [`${DIA.comentarios} comentários feitos`, DIA.comentarios * p.comentar],
    [`${DIA.curtidasRecebidas} curtidas recebidas`, DIA.curtidasRecebidas * p.curtidaRecebida],
    [`${DIA.comentariosRecebidos} comentários recebidos`, DIA.comentariosRecebidos * p.comentarioRecebido],
  ];
  return (
    <section className="conteiner saldo-publico" aria-labelledby="saldo-titulo">
      <div className="card recibo saldo-publico__recibo">
        <div className="linha entre">
          <h3 className="subtitulo">Um dia na carteira</h3>
          <Selo tipo="info">Exemplo</Selo>
        </div>
        <ul className="saldo-publico__linhas">
          {linhas.map(([nome, pts]) => (
            <li key={nome}>
              <span>{nome}</span>
              <span className="extrato__pts">+{formatar(pts)}</span>
            </li>
          ))}
        </ul>
        <p className="saldo-publico__total">
          <span>Entra no saldo</span>
          <b>{comPts(linhas.reduce((s, [, n]) => s + n, 0))}</b>
        </p>
      </div>
      <div className="pilha saldo-publico__texto">
        <h2 className="titulo" id="saldo-titulo">
          O placar zera, o saldo fica
        </h2>
        <p className="apoio">Os mesmos pontos entram na sua carteira, e a virada da semana não mexe neles.</p>
        <p className="apoio">
          O saldo serve para resgatar prêmios. Cada prêmio do catálogo tem um preço em pontos: quando o seu saldo chega nele, você pede o resgate e o
          valor sai da carteira. Sua posição no placar continua a mesma.
        </p>
      </div>
    </section>
  );
}

export default function Inicio() {
  // modo api: a página abre com as regras padrão e se acerta quando as do servidor chegam (ele pode estar dormindo)
  const [, acertar] = useState(0);
  useEffect(() => {
    let vivo = true;
    servidor.carregarRegras?.().then(
      () => vivo && acertar((n) => n + 1),
      () => {},
    );
    return () => {
      vivo = false;
    };
  }, []);
  return (
    <div className="publica">
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="chao-publico">
        <div className="conteiner publica__topo">
          <MarcaGigante compacta />
          <nav className="linha" aria-label="Conta">
            <Botao tipo="texto" para="/entrar">
              Entrar
            </Botao>
            <Botao tipo="secundario" para="/cadastro" classe="publica__criar">
              Criar conta
            </Botao>
          </nav>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <Abertura />
        <Publicar />
        <QuantoVale />
        <Placar />
        <Saldo />
      </main>
      <footer className="chao-publico chao-publico--sobe">
        <section className="conteiner fecho" aria-labelledby="fecho-titulo">
          <h2 className="abertura__titulo" id="fecho-titulo">
            Comece pelo seu último post
          </h2>
          <div className="abertura__apoio">
            <p className="abertura__texto">Para criar a conta você informa nome, <span className="junto">e-mail</span>, senha e o seu @. Depois é só colar o primeiro link.</p>
            <div className="linha">
              <Botao tipo="primario" para="/cadastro">
                Criar conta
              </Botao>
              <Botao tipo="texto" para="/entrar">
                Já tenho conta
              </Botao>
            </div>
          </div>
        </section>
        <div className="conteiner publica__pe">
          <p>Iniciativa independente, comunidade AceleraDev</p>
          <p className="linha">
            <Link to="/termos" className="link-toque">
              Termos
            </Link>
            <Link to="/privacidade" className="link-toque">
              Privacidade
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
