// Termos de uso e Política de privacidade: telas públicas (abrem sem conta), ligadas pelo Cadastro e pelos rodapés.
// TEXTO PROVISÓRIO: descreve o que o produto faz hoje (o que o backend guarda e o que aparece para os outros).
// A versão final é decisão da dona do produto e precisa de revisão jurídica antes de abrir o cadastro ao público.
// Os pontos ainda em aberto aparecem como "(a definir)" e estão listados no PR.
import { Link, useLocation } from 'react-router-dom';
import { Alerta, Marca } from '../componentes/ui.jsx';
import { PaginaConteudo, Voltar } from '../componentes/Paginas.jsx';

const ATUALIZADO = '18 de dezembro de 2026';

function Documento({ titulo, apoio, secoes, outro }) {
  return (
    <>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="topo">
        <div className="conteiner topo__barra">
          <Marca para="/entrar" />
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <PaginaConteudo estreita voltar={<Voltar />} titulo={titulo} apoio={apoio}>
          <article className="card pilha pilha--g">
            <Alerta tipo="aviso">Texto provisório. A versão final ainda vai ser revisada antes de o cadastro abrir para todo mundo.</Alerta>
            {secoes.map(([subtitulo, paragrafos]) => (
              <section key={subtitulo} className="pilha pilha--p">
                <h2 className="subtitulo">{subtitulo}</h2>
                {paragrafos.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </section>
            ))}
            <p className="legenda">
              Atualizado em {ATUALIZADO}. Veja também a <Link to={outro.para}>{outro.nome}</Link>.
            </p>
          </article>
        </PaginaConteudo>
      </main>
      <footer className="rodape">
        <div className="conteiner">
          <span>Iniciativa independente · comunidade AceleraDev</span>
        </div>
      </footer>
    </>
  );
}

const TERMOS = [
  ['O que é o EngajaDev', [
    'O EngajaDev é uma iniciativa independente da comunidade AceleraDev. Você divulga links dos seus posts de tecnologia, engaja nos posts de outras pessoas e ganha pontos que sobem no placar e podem ser trocados por prêmios.',
  ]],
  ['Sua conta', [
    'Cada pessoa tem uma conta só. Você é responsável pela sua senha e por tudo o que for feito pela sua conta.',
    'Idade mínima para criar conta: (a definir).',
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
    'Dúvidas sobre estes termos: (canal de contato a definir).',
  ]],
];

const PRIVACIDADE = [
  ['Quais dados guardamos', [
    'Da sua conta: nome, nome de usuário, e-mail e senha. A senha é guardada só como um código embaralhado (hash), que ninguém consegue ler de volta, nem a equipe.',
    'Do que você faz: os links que posta (endereço, título e descrição), curtidas, comentários, pontos ganhos, prêmios resgatados e denúncias que fizer. Dados de perfil que você preencher, como cargo, tecnologias e links das suas redes, também ficam guardados.',
    'O endereço IP de quem cria conta fica só na memória do servidor, por até uma hora, para barrar cadastros em massa. Ele não é gravado no banco de dados.',
  ]],
  ['O que fica público', [
    'Seu nome, seu nome de usuário, seus posts, seus comentários, seus pontos e sua posição no placar aparecem para quem usa o EngajaDev. Seu e-mail não aparece para outras pessoas.',
  ]],
  ['Para que usamos', [
    'Para a sua conta funcionar, para montar o feed e o placar, para evitar fraude nos pontos, para moderar denúncias e para combinar a entrega de prêmios pelo seu e-mail.',
    'Não vendemos seus dados e não usamos seus dados para propaganda.',
  ]],
  ['Seus direitos', [
    'Pela LGPD, você pode pedir para ver, corrigir, levar ou apagar os seus dados, e saber com quem eles são compartilhados.',
    'Como pedir: (canal de contato a definir). Responsável pelos dados e encarregado (DPO): (a definir).',
  ]],
  ['Por quanto tempo', [
    'Os dados ficam guardados enquanto a sua conta existir. Prazo de exclusão depois que a conta é apagada: (a definir).',
  ]],
];

// Um arquivo para as duas telas: o endereço diz qual documento mostrar.
export default function Legal() {
  const privacidade = useLocation().pathname.startsWith('/privacidade');
  return privacidade ? (
    <Documento
      titulo="Política de privacidade"
      apoio="Quais dados o EngajaDev guarda, o que fica público e como pedir para apagar."
      secoes={PRIVACIDADE}
      outro={{ para: '/termos', nome: 'Termos de uso' }}
    />
  ) : (
    <Documento
      titulo="Termos de uso"
      apoio="As regras para usar o EngajaDev."
      secoes={TERMOS}
      outro={{ para: '/privacidade', nome: 'Política de privacidade' }}
    />
  );
}
