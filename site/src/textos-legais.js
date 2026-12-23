// Pontos em aberto dos Termos de uso e da Política de privacidade: edite só aqui, as duas páginas leem deste arquivo.
// Cada valor entra no meio de uma frase pronta, mais abaixo neste arquivo (a frase está no comentário). Troque o texto
// entre aspas inteiro, com os parênteses, e não ponha ponto final: a frase já tem.
// O passo a passo está em docs/lancamento.md, passo 6.
import { CONTATO_EMAIL } from './contato.js';

// Termos, "Quem pode usar"; Privacidade, "Se você tem 16 ou 17 anos": Idade mínima para criar conta: ___.
// Se mudar, reveja também as frases que falam de 16 e 17 anos, nos dois textos.
export const IDADE_MINIMA = '16 anos';

// Termos, "Contato": Dúvidas sobre estes termos: ___.
// Privacidade, "Seus direitos": Como pedir: ___.
// O e-mail não se escreve aqui: preencha VITE_CONTATO_EMAIL na Vercel. O texto entre aspas só aparece sem ela.
export const CANAL_DE_CONTATO = CONTATO_EMAIL || '(canal de contato a definir)';

// Quem responde pelo EngajaDev e pelos dados (pessoa ou empresa). Termos, "O que é o EngajaDev"; Privacidade, "Quem cuida dos seus dados".
export const RESPONSAVEL_PELOS_DADOS = '(responsável a definir)';
export const DOCUMENTO_DO_RESPONSAVEL = '(CNPJ ou CPF a definir)';
export const ENDERECO_DO_RESPONSAVEL = '(endereço a definir)';

// Privacidade, "Quem cuida dos seus dados": Encarregado pelos dados (DPO): ___.
export const ENCARREGADO = '(encarregado a definir)';

// Termos, "Lei e foro": Foro, a cidade onde um processo seria julgado: ___.
export const FORO = '(foro a definir)';

// Privacidade, "Por quanto tempo": Os seus dados saem dessas cópias e desses registros em ___ depois que você exclui a conta.
// Nada apaga as cópias sozinho: o prazo só vale com a limpeza semanal de docs/operacao.md, "Apagar as cópias antigas".
export const PRAZO_DE_EXCLUSAO = 'até 30 dias';

// Privacidade, "Por quanto tempo": os e-mails trocados com a equipe (com o endereço de entrega) e as provas de idade ou de
// responsável. São apagados à mão: docs/operacao.md, "Apagar e-mails e documentos".
export const PRAZO_DOS_EMAILS = '(prazo a definir)';
export const PRAZO_DOS_DOCUMENTOS = '(prazo a definir)';

// Data no fim das duas páginas. Mude junto com TERMOS_VERSAO em backend/src/termos.js (o mesmo dia, no formato 2026-12-18).
// Ao publicar o texto final as duas mudam, e todo mundo precisa aceitar de novo.
export const ATUALIZADO = '18 de dezembro de 2026';

const RESPONSAVEL = `${RESPONSAVEL_PELOS_DADOS}, ${DOCUMENTO_DO_RESPONSAVEL}, ${ENDERECO_DO_RESPONSAVEL}`;

// O texto só promete o que o código cumpre: ao mudar o que o site guarda, mostra ou apaga, confira as frases daqui.
// Cada item é [subtítulo, [parágrafos]]; um parágrafo que é uma lista entre colchetes vira lista com marcadores na tela.
// Mudou o texto? Mude também a data: "npm run termos" reprova texto novo com a data antiga (docs/lancamento.md, passo 6).
export const TERMOS = [
  ['O que é o EngajaDev', [
    'O EngajaDev é uma iniciativa independente da comunidade AceleraDev. Você divulga links dos seus posts de tecnologia, curte e comenta os posts de outras pessoas e ganha pontos, que contam no placar e podem ser trocados por prêmios. Usar o site é de graça.',
    `Quem responde pelo EngajaDev: ${RESPONSAVEL}.`,
  ]],
  ['Quem pode usar', [
    `Idade mínima para criar conta: ${IDADE_MINIMA}.`,
    'Ao aceitar estes termos, você declara que tem essa idade. O site não pede a data de nascimento.',
    'Se você tem 16 ou 17 anos, leia estes termos e a Política de privacidade com a sua mãe, o seu pai ou outro responsável legal. Só crie a conta e só troque pontos por prêmio se essa pessoa concordar. Isso não vale para quem é emancipado.',
    'Quem tem menos de 16 anos não pode ter conta. Se a equipe souber de uma conta assim, escreve para o e-mail dela e, se a idade não for comprovada, exclui a conta. Não é automático: uma pessoa confere. Para avisar de um caso, use o contato no fim da página.',
  ]],
  ['Sua conta', [
    'Cada pessoa tem uma conta só. Use um e-mail seu e que funcione: é por ele que você troca a senha esquecida e combina a entrega de prêmios.',
    'Cuide da sua senha e não a passe para ninguém. Se achar que alguém entrou na sua conta, troque a senha: os outros aparelhos são desconectados.',
    'Você pode excluir a conta em Minha conta, com a sua senha. É na hora, e não dá para desfazer. Os seus pontos e os prêmios que ainda não foram entregues se perdem. Se você for a única pessoa que administra o site, precisa antes passar esse acesso para outra.',
  ]],
  ['O que você posta', [
    'Poste links para conteúdo de tecnologia, de preferência seu. O mesmo endereço entra uma vez só: tirar o www ou mudar o código de rastreio não faz dele um link novo. Se o post for removido, esse endereço não pode ser postado de novo.',
    'O que é seu continua seu. O EngajaDev não copia o conteúdo do link: guarda o endereço, o título e a descrição que você escreveu, e os seus comentários.',
    'Ao postar ou comentar, você deixa o EngajaDev guardar e mostrar esse texto no site, de graça, só para o site funcionar. Para qualquer outro uso, precisamos pedir a você.',
    'Você responde pelo que posta. Não publique texto de outra pessoa sem permissão nem dados pessoais de outra pessoa.',
    'Você pode remover os seus posts. Se for você quem remove, todos mantêm os pontos que ganharam com ele. O site ainda não tem botão para editar um post, nem para editar ou apagar um comentário: o comentário some quando você exclui a conta.',
  ]],
  ['O que não pode', [
    'Spam, conteúdo fora do tema, link quebrado, conteúdo ofensivo ou que desrespeite outras pessoas, e tudo o que a lei proíbe.',
    'Também não pode usar mais de uma conta, combinar curtidas e comentários só para ganhar pontos, automatizar ações ou tentar burlar os limites e a segurança do site.',
  ]],
  ['Denúncia e moderação', [
    'Quem tem conta pode denunciar o post de outra pessoa, no botão Denunciar. A denúncia não tira o post do ar sozinha: uma pessoa da equipe olha e decide. Só quem administra vê quem denunciou.',
    'A equipe pode remover o post que quebrar estas regras. Quem postou perde os pontos que ganhou com ele e, se já gastou, o saldo pode ficar negativo. Quem curtiu ou comentou mantém os seus.',
    'O site ainda não avisa quem postou nem quem denunciou sobre a decisão. Para saber o motivo, pedir uma nova análise ou denunciar um comentário, um perfil, algo contra a lei ou que faça mal a uma criança ou adolescente, use o contato no fim da página. Para isso não precisa ter conta. O site ainda não tem como devolver um post ao ar: se a equipe errou, ela combina a solução com você.',
  ]],
  ['Suspensão', [
    'Hoje o EngajaDev não suspende contas. Quando alguém quebra as regras, a equipe remove o post, e a pessoa perde os pontos que ganhou com ele. A exceção é a conta de quem tem menos de 16 anos, explicada em "Quem pode usar".',
    'Se um dia houver suspensão, ela vai estar explicada aqui antes de começar a valer.',
  ]],
  ['Pontos', [
    'Pontos não são dinheiro e não têm valor fora do EngajaDev. Não podem ser vendidos, trocados por dinheiro nem passados para outra conta.',
    'As regras principais ficam em Como pontuar e podem mudar. A mudança vale para os pontos ganhos dali em diante, mas pode mudar a posição no placar. Desfazer uma curtida tira os pontos que ela deu. O placar da semana recomeça do zero toda semana; os pontos da carteira, não.',
  ]],
  ['Prêmios', [
    'Você troca pontos pelos prêmios da página Prêmios, pelo preço em pontos que aparece lá e enquanto houver estoque. Não há sorteio.',
    'Há dois tipos. O destaque põe um post seu no espaço de destaque do feed, por até os dias informados. O espaço mostra um post por vez: se houver mais de um, aparece o que termina por último. O brinde é entregue pela equipe, que combina a entrega pelo e-mail da sua conta.',
    'Depois de trocar, você não consegue cancelar pelo site. A equipe pode cancelar um brinde que ainda não entregou, e os pontos voltam para você. Os pontos gastos num destaque não voltam, nem se o post for removido.',
    'Se você tem 16 ou 17 anos, avise a equipe quando combinar a entrega do brinde. Ela pode pedir que o seu responsável confirme por e-mail.',
  ]],
  ['Links e funcionamento', [
    'Os links levam a sites de outras pessoas, com regras próprias. O EngajaDev pode ficar fora do ar às vezes, para manutenção ou por falha.',
    'Nada nestes termos tira direitos que a lei dá a você.',
  ]],
  ['Mudanças nestes termos', [
    'Quando estes termos ou a Política de privacidade mudarem, a data no fim da página muda, e o site mostra um aviso para você ler e aceitar a versão nova. Se não concordar, você pode excluir a conta.',
  ]],
  ['Lei e foro', [
    `Valem as leis do Brasil. Foro, a cidade onde um processo seria julgado: ${FORO}. Se a lei der a você o direito de usar outro foro, como o da sua cidade, esse direito continua valendo.`,
  ]],
  ['Contato', [
    `Dúvidas sobre estes termos: ${CANAL_DE_CONTATO}.`,
  ]],
];

export const PRIVACIDADE = [
  ['Quem cuida dos seus dados', [
    `Responsável pelos dados (controlador): ${RESPONSAVEL}.`,
    `Encarregado pelos dados (DPO): ${ENCARREGADO}.`,
  ]],
  ['Quais dados guardamos e para quê', [
    'Conta: nome, nome de usuário, e-mail, senha, a data em que a conta foi criada e qual versão dos termos você aceitou, e quando. Servem para você entrar, recuperar a senha e receber avisos da conta. A senha não é guardada: fica só um código embaralhado (hash), feito para não dar para descobrir a senha a partir dele.',
    'Acesso: quando cada aparelho entrou e até quando fica conectado, os links que mandamos por e-mail (só como código embaralhado) e o e-mail novo, se você pedir a troca. Servem para manter você conectado e trocar a senha ou o e-mail.',
    'Perfil: a bio, se você escrever uma. Serve para você se apresentar.',
    'O que você faz: posts (endereço do link, título e descrição), curtidas, comentários, pontos e prêmios trocados, com data e hora. Servem para montar o feed, o placar e a carteira e para entregar prêmios. A curtida que você desfaz sai da contagem, mas o registro fica.',
    'Denúncias que você faz: o post, o motivo e o detalhe que escrever. Servem para a moderação.',
    'Endereço IP: serve para barrar excesso de pedidos, de tentativas de senha e de cadastros. O nosso programa conta por até uma hora, só na memória do servidor. Depois, ele sai numa limpeza que roda no máximo uma vez por hora, quando alguém usa a mesma parte do site, ou quando o servidor reinicia. O nosso programa não grava o IP no banco de dados nem nos registros que escreve. O e-mail digitado para entrar ou recuperar a senha passa por um limite parecido.',
    'Registros técnicos: hora, tipo e código do pedido, parte do site usada, resultado, tempo de resposta e detalhes de erro. Servem para achar falhas. O nosso programa não escreve neles o seu nome nem o seu IP, e tira o endereço dos avisos de falha no envio de e-mail.',
    'Administração: quem administra tem as suas ações registradas (quem, o quê e quando). Serve para conferir o trabalho da equipe.',
    'Contato: o que você escrever para a gente e o seu e-mail, para responder.',
    'O cadastro não pede telefone, endereço, documento, data de nascimento nem localização. Se você trocar pontos por um brinde, a equipe pode pedir por e-mail o endereço ou o telefone, só para fazer a entrega.',
    'Se precisar conferir a sua idade ou quem é o seu responsável, a equipe pode pedir uma prova por e-mail. Ela serve só para essa conferência.',
  ]],
  ['Por que podemos usar', [
    'Conta, acesso, perfil, posts, pontos, prêmios e respostas ao seu contato: porque são necessários para entregar o serviço que você pediu (LGPD, art. 7º, V).',
    'Limites, registros técnicos, denúncias, registro do aceite e da administração, conferência de idade e de responsável, cópias de segurança e o endereço dos links depois que a conta é excluída: por interesse legítimo em manter o site seguro e justo, ou seja, sem pedir a sua autorização, porque o site precisa disso para ser seguro (LGPD, art. 7º, IX). Você pode se opor, pelo contato desta página.',
    'Quando a lei ou a Justiça mandar guardar ou entregar um dado: para cumprir essa obrigação (LGPD, art. 7º, II).',
  ]],
  ['O que fica público', [
    'Qualquer pessoa na internet, mesmo sem conta, pode ver:',
    [
      'o seu nome, o seu nome de usuário e a sua bio',
      'a data em que você criou a conta',
      'os seus posts e comentários',
      'os seus pontos e a sua posição no placar',
      'quantas curtidas e comentários você fez e recebeu',
      'se um post seu está em destaque por prêmio',
    ],
    'Seu e-mail não aparece para outras pessoas no site. Nas telas de administração, a equipe vê o e-mail de quem troca pontos por prêmio e quem fez cada denúncia. Quem da equipe cuida do servidor, do banco de dados e das cópias de segurança também consegue ver os dados guardados.',
  ]],
  ['Com quem compartilhamos', [
    'Usamos estas empresas para o site funcionar. A Vercel entrega as páginas e repassa os pedidos ao servidor. A Render hospeda o servidor e o banco de dados e pode guardar cópias automáticas do banco por até 7 dias, conforme o plano. A Resend envia os e-mails da conta e recebe, para isso, o seu e-mail, o seu primeiro nome, o seu nome de usuário e o texto da mensagem. A equipe também faz e guarda cópias do banco.',
    'Para entregar um brinde, passamos o seu nome e endereço a quem faz a entrega.',
    'A Vercel e a Render recebem o seu endereço IP e o tipo do seu navegador e aparelho quando você usa o site, e podem ter registros próprios. Pelo IP, a Vercel estima a cidade de onde você acessa. Nós não usamos nem guardamos essa cidade.',
    'Também entregamos dados quando a lei ou a Justiça mandar.',
    'Não vendemos seus dados, não mostramos anúncios e não usamos ferramentas que seguem você pela internet.',
  ]],
  ['Seus dados fora do Brasil', [
    'O servidor e o banco de dados ficam nos Estados Unidos (Virgínia, na Render). A Vercel e a Resend também tratam dados nos Estados Unidos, e a Vercel pode passar por outros países para entregar as páginas mais rápido.',
    'Os dados vão pela internet, com conexão criptografada, só para as finalidades desta página, e ficam lá pelos prazos de "Por quanto tempo".',
    'O EngajaDev decide como os dados são usados. A Vercel, a Render e a Resend tratam os dados para o site funcionar e também respondem por protegê-los. Se quiser saber mais sobre esse envio, use o contato em "Seus direitos". Lá também está como reclamar à ANPD.',
  ]],
  ['Como protegemos', [
    'Conexão criptografada (HTTPS), senha e links de acesso guardados só como código embaralhado, limite de tentativas, banco de dados fechado para o público (a equipe libera só o próprio acesso, para cópias e manutenção) e telas de administração só para quem administra.',
    'Nenhum site é totalmente seguro. Se houver um incidente que possa trazer risco ou dano relevante para você, avisamos você e a ANPD, como manda a LGPD (art. 48).',
  ]],
  ['Cookies', [
    'O EngajaDev usa um cookie só, o que mantém você conectado (__Host-engajadev_sessao). Ele é criado quando você entra ou cria a conta, dura até 30 dias e é apagado quando você sai. Sem ele não dá para entrar.',
    'Não há cookie de propaganda nem de medição de visitas.',
  ]],
  ['Por quanto tempo', [
    'Os dados ficam guardados enquanto a sua conta existir. O post removido sai do ar, mas o endereço, o título e a descrição continuam guardados até você excluir a conta. Os links que mandamos por e-mail e o e-mail novo são apagados 7 dias depois de vencerem, quando alguém pedir um link novo.',
    'Os registros técnicos ficam na Render e na Vercel, e os e-mails enviados ficam na Resend, por até 30 dias, conforme o plano. O registro das ações de quem administra não tem prazo para sair.',
    'Quando você exclui a conta, saem na hora do banco de dados: nome, nome de usuário, e-mail, bio, senha, aceite dos termos, sessões, links de acesso, curtidas, comentários, denúncias que você fez, pontos e prêmios. Os seus posts saem do ar, sem título nem descrição. Mandamos um último e-mail para avisar.',
    'O que continua guardado:',
    [
      'o endereço dos links que você postou, a rede, as datas e se o post foi removido por você ou pela equipe, para ninguém pontuar de novo com o mesmo link',
      'as denúncias que outras pessoas fizeram desses posts',
      'um número no lugar da conta, com as datas de criação e de exclusão',
      'se você administrava o site, o registro dessas ações',
      'os pontos que outras pessoas ganharam com os seus posts, curtidas e comentários',
      'os comentários e as curtidas que elas fizeram nos seus posts',
    ],
    'O e-mail na lista de quem administra sai quando a equipe o tira de lá. O endereço do link pode ter o seu nome ou nome de usuário. Se tiver, fale com a gente.',
    `Os e-mails que você troca com a equipe, inclusive o endereço e o telefone de entrega, não saem quando você exclui a conta. A equipe apaga à mão. Prazo: ${PRAZO_DOS_EMAILS}. Para a prova de idade ou de responsável, o prazo é outro: ${PRAZO_DOS_DOCUMENTOS}.`,
    `Cópias de segurança feitas antes da exclusão, e os registros técnicos, ainda podem ter os seus dados. A equipe apaga as cópias dela à mão. Se precisar usar uma cópia, exclui a sua conta de novo. Os seus dados saem dessas cópias e desses registros em ${PRAZO_DE_EXCLUSAO} depois que você exclui a conta.`,
  ]],
  ['Se você tem 16 ou 17 anos', [
    `Idade mínima para criar conta: ${IDADE_MINIMA}. O EngajaDev não é para crianças nem para adolescentes mais novos que isso.`,
    'Leia esta página com a sua mãe, o seu pai ou outro responsável legal. Os seus dados são os mesmos de qualquer conta, usados só para o que está aqui.',
    'O seu perfil também é público: o que está em "O que fica público" aparece para qualquer pessoa na internet. O site ainda não tem perfil fechado nem ferramenta para o responsável acompanhar a conta. No nome, você pode usar só o primeiro nome ou um apelido. Não escreva na bio, nos posts nem nos comentários o seu telefone, endereço, escola ou outro dado que ajude alguém a achar você.',
    'Não mostramos anúncios nem usamos os seus dados para escolher propaganda para você.',
    'O seu responsável também pode tirar dúvidas e pedir para ver, corrigir ou apagar os seus dados, pelo contato em "Seus direitos". Podemos pedir uma prova de que é o responsável.',
  ]],
  ['Seus direitos', [
    'Pela LGPD (art. 18), você pode, de graça:',
    [
      'saber se usamos os seus dados e com quem compartilhamos',
      'ver os dados e receber uma cópia',
      'corrigir o que estiver errado',
      'levar os dados para outro serviço',
      'pedir para apagar, bloquear ou tirar a sua identificação de dados que não precisamos ter ou que foram usados de forma irregular',
      'se opor a um uso',
      'reclamar à ANPD ou a um órgão de defesa do consumidor',
    ],
    'No site você já pode mudar o nome e a bio, trocar o e-mail e excluir a conta, em Minha conta. Os outros pedidos são respondidos por uma pessoa.',
    `Como pedir: ${CANAL_DE_CONTATO}. A cópia completa dos dados sai em até 15 dias (LGPD, art. 19). Podemos pedir uma confirmação de que a conta é sua.`,
    'Os pontos, o placar e os limites são calculados automaticamente, pelas regras de Como pontuar. Você pode perguntar como a conta foi feita ou pedir uma revisão pelo mesmo contato.',
  ]],
  ['Mudanças nesta política', [
    'Quando esta política mudar, a data no fim da página muda, e o site mostra um aviso para você ler e aceitar a versão nova.',
  ]],
];
