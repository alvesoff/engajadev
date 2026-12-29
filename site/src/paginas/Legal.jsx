// Termos de uso e Política de privacidade: telas públicas (abrem sem conta), ligadas pelo Cadastro, pelo rodapé das telas de entrada e, para
// quem já entrou, pelo menu da conta (MenuConta).
// TEXTO PROVISÓRIO: descreve o que o produto faz hoje (o que o backend guarda e o que aparece para os outros).
// A versão final precisa de revisão jurídica antes de abrir o cadastro ao público.
// Os pontos ainda em aberto dos Termos (idade mínima e contato) e as datas ficam em ../textos-legais.js: edite lá, não aqui.
// A Privacidade só diz o que o código faz: a exclusão está em backend/src/rotas/conta.js (excluirConta); a cópia dos dados, em
// backend/src/copia-dos-dados.js; o uso do IP, em app.js (limitesGerais), rotas/auth.js e rotas/recuperar.js, sempre em memória e com
// janela de no máximo 1 hora; os serviços, em render.yaml, site/middleware.js e backend/src/email.js. Trocou de serviço? Mude aqui.
// Prazo, só quando houver quem garanta.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { RodapeEntrada } from '../componentes/Entrada.jsx';
import { Alerta, Erro, Marca } from '../componentes/ui.jsx';
import { EU } from '../dados.js';
import { API, servidor } from '../fonte.js';
import { IndicePagina, PaginaConteudo } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import { CONTATO_EMAIL } from '../contato.js';
import { semPartir } from '../sem-partir.jsx';
import { CANAL_DE_CONTATO, IDADE_MINIMA, PRIVACIDADE_ATUALIZADA, TERMOS_ATUALIZADOS } from '../textos-legais.js';
import '../estilos/documento.css';

// Termos no modo api: a versão em vigor vem do servidor (GET /api/termos). O texto da página não depende dela e fica
// sempre na tela; se a conexão falhar, o aviso de erro traz "Tentar de novo".
function VersaoEmVigor() {
  const [versao, setVersao] = useState(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    setErro(false);
    servidor.versaoTermos().then(
      (v) => vivo && setVersao(v),
      (e) => vivo && setErro(e),
    );
    return () => {
      vivo = false;
    };
  }, [tentativa]);
  if (erro) return <Erro titulo="Não deu para ver a versão em vigor" falha={erro} texto="O texto abaixo continua valendo; tente de novo para conferir a versão." onTentar={() => setTentativa((n) => n + 1)} />;
  return versao ? <p className="legenda">Versão em vigor: {versao}</p> : null;
}

// Índice tirado das próprias seções: texto novo entra aqui sozinho. "Sua conta" vira "sua-conta".
const idSecao = (titulo) =>
  titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function Documento({ titulo, apoio, secoes, atualizado, outro, versao = false }) {
  // link direto para uma seção (/termos#sua-conta): o texto chega depois do endereço, então a tela rola até ela ao abrir
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView?.();
  }, []);
  return (
    <>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="topo">
        <div className="topo__barra">
          <Marca para={API && EU.usuario ? '/feed' : '/entrar'} icone={false} />
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <PaginaConteudo coluna classe="modelo--documento" voltar={<Voltar />} titulo={titulo} apoio={apoio}>
          <IndicePagina rotulo="Seções desta página" secoes={secoes.map(([subtitulo]) => [idSecao(subtitulo), subtitulo])} />
          <article className="card pilha documento">
            <Alerta tipo="aviso">Texto provisório. A versão final ainda vai ser revisada antes de o cadastro abrir para todo mundo.</Alerta>
            {versao && <VersaoEmVigor />}
            {secoes.map(([subtitulo, paragrafos]) => (
              <section key={subtitulo} id={idSecao(subtitulo)} className="pilha pilha--p documento__secao">
                <h2>{subtitulo}</h2>
                <div className="pilha">
                  {paragrafos.map((p) => (
                    <p key={p}>{semPartir(p)}</p>
                  ))}
                </div>
              </section>
            ))}
            <div className="documento__secao documento__pe">
              <p className="legenda">
                Atualizado em {atualizado}. Veja também {outro.artigo} <Link to={outro.para} className="link-toque">{outro.nome}</Link>.
              </p>
            </div>
          </article>
        </PaginaConteudo>
      </main>
      {/* só para visitante: as telas de quem está logado não têm rodapé (o modo exemplo mostra a do visitante) */}
      {!(API && EU.usuario) && <RodapeEntrada />}
    </>
  );
}

const TERMOS = [
  ['O que é o EngajaDev', [
    'O EngajaDev é uma iniciativa independente da comunidade AceleraDev. Você divulga links dos seus posts de tecnologia, engaja nos posts de outras pessoas e ganha pontos que sobem no placar e podem ser trocados por prêmios.',
  ]],
  ['Sua conta', [
    'Cada pessoa tem uma conta só. Você é responsável pela sua senha e por tudo o que for feito pela sua conta.',
    `Idade mínima para criar conta: ${IDADE_MINIMA}.`,
  ]],
  ['O que pode ser postado', [
    'Links para conteúdo de tecnologia, de preferência seu. Cada link entra uma vez só no EngajaDev, mesmo escrito de outro jeito.',
    'Não pode: spam, conteúdo fora do tema, link quebrado, conteúdo ofensivo ou que desrespeite outras pessoas. Qualquer pessoa pode denunciar um post, e a moderação pode tirar do ar o que quebrar estas regras.',
  ]],
  ['Pontos e prêmios', [
    'Pontos não são dinheiro, não têm valor fora do EngajaDev e não podem ser vendidos ou passados para outra conta. As regras de pontos ficam públicas no site e podem mudar; a mudança vale dali em diante.',
    'Combinar curtidas e comentários só para ganhar pontos, usar mais de uma conta ou automatizar ações pode fazer a conta perder pontos, ficar fora do placar ou ser suspensa.',
  ]],
  ['Mudanças nestes termos', [
    'Quando estes termos mudarem, a data no fim da página muda e, se a mudança for importante, avisamos pelo site.',
  ]],
  ['Contato', [
    `Dúvidas sobre estes termos: ${CANAL_DE_CONTATO}.`,
  ]],
];

const PRIVACIDADE = [
  ['Quais dados guardamos', [
    'Da sua conta: nome, nome de usuário, e-mail e senha. A senha é guardada só como um código embaralhado (hash), que ninguém consegue ler de volta, nem a equipe.',
    'Do que você faz: os links que posta (endereço, título e descrição), curtidas, comentários, quem você segue, pontos ganhos, prêmios resgatados e denúncias que fizer. Sua bio, se você escrever uma, também fica guardada.',
    'Foto de perfil, se você quiser enviar uma. Guardamos só versões quadradas e menores, sem a localização nem outros dados do arquivo original.',
    'Quando você cola, digita ou publica um link do YouTube, do Dev.to, do GitHub ou do TabNews, buscamos no site de origem o que ele mostra em público, como título, resumo, imagem ou dados do repositório. Se você publicar, guardamos isso para mostrar no Feed e podemos buscar de novo depois, para completar ou atualizar. Se você não publicar, o que buscamos fica só por um tempo na memória do servidor, sem ligação com a sua conta, e não vai para o nosso banco de dados.',
    'Usamos o seu endereço IP por até uma hora, para barrar cadastros em massa, tentativas repetidas de entrar e excesso de pedidos. Não gravamos o IP no nosso banco de dados.',
  ]],
  ['O que fica público', [
    'Qualquer pessoa, mesmo sem conta, pode ver seu nome, seu nome de usuário, sua bio, sua foto, seus posts, seus comentários, seus pontos, sua posição no placar, quem você segue e quem segue você. Seu e-mail não aparece para outras pessoas.',
    'O placar da semana aparece também na tela Entrar e nas de recuperar a senha e confirmar o e-mail, com a posição, o nome e os pontos das três primeiras pessoas.',
    'Sua foto de perfil. Ela aparece junto do seu nome: nos seus posts, nos comentários, no placar, no seu perfil, nas listas de quem segue quem e nas notificações. Você pode trocar ou remover a foto quando quiser, em Minha conta, e ela é apagada junto com a conta.',
  ]],
  ['Para que usamos', [
    'Para a sua conta funcionar, para montar o feed e o placar, para evitar fraude nos pontos, para moderar denúncias e para combinar a entrega de prêmios pelo seu e-mail.',
    'Não vendemos seus dados e não usamos seus dados para propaganda.',
    'Três serviços cuidam dos dados para o EngajaDev funcionar: a Vercel, que hospeda o site e por onde passam os pedidos; a Render, onde ficam o servidor e o banco de dados, nos Estados Unidos; e o Resend, que envia os nossos e-mails e para isso recebe seu e-mail, seu nome e seu nome de usuário.',
  ]],
  ['Seus direitos', [
    'Pela LGPD, você pode pedir para ver, corrigir, levar ou apagar os seus dados, e saber com quem eles são compartilhados.',
    'Em Minha conta, você corrige o seu perfil, baixa um arquivo com uma cópia dos seus dados e exclui a conta, sem precisar pedir a ninguém.',
    ...(CONTATO_EMAIL ? [`Para outros pedidos, escreva para ${CONTATO_EMAIL}.`] : []),
  ]],
  ['Por quanto tempo', [
    'Os dados ficam guardados enquanto a sua conta existir.',
    'Quando você exclui a conta, saem do site na hora: seu nome, seu nome de usuário, seu e-mail, sua bio, sua foto, suas curtidas, seus comentários, as denúncias que você fez, quem você segue, quem segue você, seus pontos e seus resgates.',
    'Seus posts também saem do ar na hora, sem o título e a descrição. Os pontos que outras pessoas ganharam curtindo ou comentando com você ficam com elas.',
    'O link de cada post fica guardado sem prazo depois da exclusão, só para impedir a repetição: ninguém pode postar o mesmo link de novo. O endereço do link pode conter o seu nome, como nos posts do LinkedIn.',
    'As cópias de segurança feitas antes da exclusão ainda guardam os seus dados até serem apagadas.',
  ]],
];

// Um arquivo para as duas telas: o endereço diz qual documento mostrar.
export default function Legal() {
  const privacidade = useLocation().pathname.startsWith('/privacidade');
  return privacidade ? (
    <Documento
      titulo="Política de privacidade"
      apoio="Quais dados o EngajaDev guarda, o que fica público e como apagar."
      secoes={PRIVACIDADE}
      atualizado={PRIVACIDADE_ATUALIZADA}
      outro={{ para: '/termos', artigo: 'os', nome: 'Termos de uso' }}
    />
  ) : (
    <Documento
      titulo="Termos de uso"
      apoio="As regras para usar o EngajaDev."
      secoes={TERMOS}
      versao={API}
      atualizado={TERMOS_ATUALIZADOS}
      outro={{ para: '/privacidade', artigo: 'a', nome: 'Política de privacidade' }}
    />
  );
}
