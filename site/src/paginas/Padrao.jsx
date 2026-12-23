// /padrao: o Design System do EngajaDev. Tokens, componentes e regras de uso, com base na Tela de Login.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import {
  Botao, BotaoIcone, Campo, Selo, Pontos, Plataforma, Avatar, Pessoa, Progresso, AcaoCurtir, AcaoComentar,
  Chips, Segmentado, Abas, Carregando, Vazio, Erro, Alerta, AvisoEnvio, Gaveta, Modal, IconeMarca, Marca, MarcaGigante, Assinatura, AvisoCarregando, ComoGanhar, LinhasAcao, useVisto, NumeroSobe, Anel, Adesivos } from '../componentes/ui.jsx';
import { PESSOAS, EU, POSTS, PLATAFORMAS, REGRAS as REGRAS_JOGO, tabelaRegras } from '../dados.js';
import EscolherPost from '../componentes/EscolherPost.jsx';
import { PaginaConteudo, Voltar, BarraPassos } from '../componentes/Paginas.jsx';
import Atalhos from '../componentes/Atalhos.jsx';
import { ListaNotificacoes, MarcarTodas, TIPOS_NOTIFICACAO } from '../componentes/Notificacoes.jsx';
import { LinhaPost, PostDestaque, CabecaPost, PontosPost, LimitesHoje, Comentarios, Previa } from '../componentes/Post.jsx';
import { PlacarMini } from '../componentes/Entrada.jsx';
import { useEstado } from '../estado.jsx';
import { API } from '../fonte.js';
import '../estilos/padrao.css';

const REGRA_MARCA = 'Uma marca só, a logo aprovada (Batimento duas cores): no cabeçalho do app, no Login e no Cadastro. No fundo claro, linha azul e seta ciano; no azul, linha clara e seta ciano claro.';
const REGRA_ASSINATURA = 'O batimento da marca vira assinatura discreta só no pódio, na capa do perfil e no aviso de carregando, sempre ao lado do texto; nunca solto e apagado (saiu dos estados vazios). Nada de arcos, pontinhos ou pílulas com bolinha.';

const CORES = [
  ['Marca', [
    ['--azul-700', 'Primária: botão primário, links, rótulos, destaque do título'],
    ['--azul-600', 'Botão primário ao passar o mouse'],
    ['--azul-950', 'Texto principal e botão secundário'],
    ['--azul-900', 'Botão secundário ao passar o mouse'],
    ['--azul-300', 'Detalhes sobre o azul (passo atual do Cadastro)'],
    ['--azul-150', 'Borda de selo e aviso informativo'],
    ['--azul-100', 'Item ativo do menu, linha "Você", texto sobre azul'],
    ['--azul-50', 'Fundo da página'],
    ['--ciano-300', '"Dev" e a seta da marca sobre o azul'],
    ['--ciano-400', 'Detalhes sobre azul (progresso no azul)'],
    ['--ciano-700', '"Dev" e a seta da marca no fundo claro; início das barras de progresso'],
    ['--branco', 'Superfícies: card, campo, menu'],
  ]],
  ['Texto e linhas', [
    ['--texto-2', 'Frase de apoio, subtítulo da página, legendas'],
    ['--texto-3', 'Rótulos neutros e metadados'],
    ['--texto-dica', 'Placeholder dos campos'],
    ['--borda', 'Contorno de cards e divisórias (não é controle)'],
    ['--borda-campo', 'Contorno dos campos: no mínimo 3:1 no branco, no fundo da página e na superfície 2'],
    ['--borda-controle', 'Contorno de chip, botão de ícone e curtir/comentar com contorno: o mesmo 3:1 do campo'],
    ['--trilho', 'Trilho da barra de progresso: visível no card branco; o preenchimento tem 3:1 sobre ele'],
    ['--superficie-2', 'Fundo do segmentado, das abas e do selo neutro'],
  ]],
  ['Sentido', [
    ['--sucesso', 'Pontos ganhos (+1, +3, +10)'],
    ['--sucesso-fundo', 'Fundo do selo de pontos e do aviso de sucesso'],
    ['--erro', 'Erro de campo e queda no placar'],
    ['--erro-fundo', 'Fundo de erro e da curtida marcada'],
    ['--aviso', 'Texto de aviso (limite, espera)'],
    ['--aviso-fundo', 'Fundo de aviso'],
    ['--curtir', 'Coração da curtida e ponto de notificação'],
  ]],
  ['Avatares', [
    ['--av-1', 'Avatar 1'], ['--av-2', 'Avatar 2'], ['--av-3', 'Avatar 3'], ['--av-4', 'Avatar 4'], ['--av-5', 'Avatar 5'], ['--av-6', 'Avatar 6'],
  ]],
];

const TIPOS = [
  ['entrada', 'Frase de entrada', 'Seu post de tecnologia, lido por quem programa.', 'Só Login e Cadastro, na vitrine azul ao lado do formulário.'],
  ['titulo', 'Título', 'Entrar', 'UM por tela (o h1): 34 px no celular, 56 no desktop, Barlow Condensed 800 (letra de placar). Os números de destaque usam a mesma letra em 32 px.'],
  ['subtitulo', 'Subtítulo', 'Um feed com os posts da comunidade', 'Título de card, de post, de item de lista.'],
  ['corpo', 'Corpo', 'Bom te ver de novo.', 'Texto corrido. Em cinza (apoio) logo abaixo do título.'],
  ['legenda', 'Legenda', 'Cole o link público de um post do LinkedIn.', 'Ajuda de campo, metadados, notas.'],
  ['rotulo', 'Rótulo', 'Comunidade AceleraDev', 'Barlow 14 semibold, caixa normal: nome de seção dentro de card, passo, botão escuro, selo. Nada de maiúsculas.'],
];

const ESPACOS = ['--e-1', '--e-2', '--e-3', '--e-4', '--e-5', '--e-6', '--e-8', '--e-10', '--e-12', '--e-16'];
const RAIOS = [['--r-secundario', 'Item do segmentado: pílula'], ['--r-botao', 'Aviso, alerta, item de lista com fundo'], ['--r-campo', 'Campo de texto (14 px)'], ['--r-balao', 'Balão de comentário'], ['--r-card', 'Card, gaveta, modal: cantos alternados 28 e 12'], ['--r-folha', 'Folha da entrada, capa do post, saldo: 36 e 14'], ['--r-total', 'Selo, avatar, adesivo'], ['--r-acao', 'Todo botão, chip e segmentado: pílula']];
const SOMBRAS = [['--sombra-card', 'Card'], ['--sombra-botao', 'Botão primário'], ['--sombra-flutuante', 'Gaveta, modal, aviso'], ['--sombra-leve', 'Item ativo do segmentado']];
const BREAKPOINTS = [
  ['--bp-mini', 'até 359 px', 'Celular pequeno: a marca do menu mostra só o ícone.'],
  ['(base)', '360 px em diante', 'Celular: uma coluna, barra inferior.'],
  ['--bp-tablet', '600 px', 'Duas colunas em grades de cards.'],
  ['--bp-medio', '768 px', 'Cards com respiro de 32 px; gaveta com cantos.'],
  ['--bp-desktop', '1080 px', 'Menu no topo (até 1279), sem barra inferior; vitrine azul no Login e no Cadastro.'],
  ['--bp-largo', '1280 px', 'Menu na coluna lateral e a tela num painel branco recuado.'],
];

const REGRAS = [
  'Um título por tela: o h1 usa sempre o Título (34 a 56 px, Barlow Condensed 800). Nada de outro tamanho de título. A escala tem saltos que se veem: 12, 14, 16, 18, 32 e 34 a 56 (sem 15 e 17, que ficavam colados no 14 e no 16).',
  'Vermelho só para erro e queda no placar: barras de progresso (curtidas, comentários, prêmio) usam azul e ciano.',
  'Alvo de toque de no mínimo 44 px e foco visível (anel azul) em tudo que é clicável: link no meio do texto com a classe link-toque, caixa de marcar dentro de um rótulo de 44 x 44 e título do card como área clicável. A auditoria (npm run estouro) acusa o que ficar abaixo.',
  'Bastidor fora da vista do usuário: nada de link para /padrao nem faixa "provisório" nas telas do produto. O botão Admin do topo só aparece para quem administra.',
  'Nada repetido na mesma tela: uma informação aparece num lugar só. Em telas de passos, só a barra de passos diz "Passo N de 3"; o rótulo acima do título não repete o passo (no Postar link não há rótulo, porque o menu já diz "Postar"; no Cadastro o cartão não tem rótulo, porque o painel ao lado já diz "Criar conta"). A rede do post aparece uma vez (no link original); as redes aceitas, uma vez (na ajuda do campo); pontos por ação e limite do dia, uma vez cada (na faixa do Postar link).',
  'Estado vazio, erro ou carregando nunca convive com número que o contradiz: some a lateral que lista o que não existe (Mais comentados, Sua posição, Faltam X pts), a contagem de não lidas, o Marcar todas e o ponto do sino; o subtítulo não repete a mensagem do erro; e o único primário é a ação do vazio.',
  'Palavra nunca quebra no meio: a Marca não quebra (o tamanho acompanha a largura da coluna, e Engaja cabe inteiro em 1080, 1280 e 1440), o número de lista (01, 02) tem coluna fixa e não parte, e título só parte palavra que sozinha não cabe na linha. A auditoria de estouro confere.',
  'Dentro de card, o nome do card (h2) é o Rótulo de card: Barlow 16 bold na cor do texto, um degrau acima do que está dentro. Rótulo comum (Barlow 14 semibold, caixa normal) é cinza: azul fica para o que se clica. O que se lê como título de item é Subtítulo. Nada de rótulo acima do título da tela repetindo o menu.',
  'Número de pontos, saldo e valor em Barlow (classe pts), com algarismos de largura fixa (tabular-nums): o mesmo "312 pts" tem a mesma cara em todas as telas. Mono (JetBrains Mono) só em índice de lista (01, 02, 03) e contador de caracteres. Texto nunca vai em mono nem em maiúsculas.',
  'Ação desabilitada mostra o motivo no próprio botão (ex.: "Faltam 220").',
  'Carregando: o botão mostra o giro e troca o texto ("Entrando", "Publicando"), mantém a largura e não aceita novo clique.',
  'Campo sempre com rótulo visível em cima; o erro aparece embaixo, em vermelho, e diz como corrigir.',
  'Pontos ganhos são sempre verdes (+1 curtir, +3 comentar, +10 postar). Sem estrelas.',
  'Cores só pelos tokens. Se faltar uma, ela entra em tokens.css e aqui, nunca solta numa tela.',
  'Toda tela tem os três estados: carregando (esqueleto), vazio (o que fazer agora) e erro (tentar de novo). Vazio e erro são um card normal, igual aos outros (borda contínua, fundo branco e a sombra do card; nada de borda tracejada); dentro de outro card ficam sem borda e sem sombra: nada de moldura dentro de moldura.',
  'Texto nunca ultrapassa o bloco: o bloco cresce (altura mínima, nunca altura fixa) ou o texto quebra; resumo longo usa reticências. Palavra, link ou número sem espaço quebram em qualquer ponto, e todo filho de flex/grid pode encolher. No topo, com número grande, o resumo da semana encolhe com reticências e o celular mostra o número curto (1,2 mi). A auditoria npm run estouro confere todas as telas e estados em 320 a 1440 px, com textos longos em português e inglês, e falha se algum texto sair do bloco.',
  'Nome de pessoa: no máximo 2 linhas, com reticências; o nome completo fica no title (e inteiro para o leitor de tela). Título de post dentro de uma notificação: no máximo 2 linhas, com reticências, igual à linha do Feed.',
  'Todo número de pontos passa pela mesma formatação (formatar e comPts em dados.js): 1.234.567 pts e 1 pt, sempre com ponto de milhar.',
  'Placar sempre em ordem de pontos, do maior para o menor; a posição de cada pessoa sai dessa ordem. A frase do que falta nunca diz "faltam 0": empate pede 1 pt para passar e quem lidera vê a vantagem sobre o 2º.',
  'Fileira que rola para o lado (chips, abas, segmentado): a borda esmaece onde há mais conteúdo (token --esmaecido) e o item cortado fica sempre à mostra sob ele (--espiar), nunca um corte limpo que pareça o fim.',
  'Datas dos exemplos: um "agora" só (AGORA em dados.js, domingo à tarde). Carteira, Placar e notificações derivam dele; o Placar da semana zera na virada para segunda (REGRAS.periodo, igual ao backend).',
  'Card azul (azul-700 liso; o marinho fica na vitrine da Login e do Cadastro e no pódio do Placar) no máximo um por tela, para o número que mais importa. Card branco fica apoiado na página: borda fina, canto de 10 px e sem sombra; sombra grande só no que flutua (gaveta, modal, aviso).',
  'Botões: UMA ação principal por área = primário azul (Entrar, Continuar, Publicar, Confirmar resgate), nunca dois lado a lado. Ação que se repete em fileira (Resgatar em cada prêmio) é secundário: cinco primários iguais lado a lado viram ruído. Ações de apoio = secundário de contorno (Ver perfil, Ver todas as redes), que nunca chama mais atenção que o primário. Cancelar, Voltar e ação de baixo risco = botão de texto (Esqueci a senha, Pular por agora), alinhado à esquerda com os campos em toda largura. O botão escuro existe só no topo da Login e do Cadastro (Criar conta / Entrar); abaixo de 1280 o mesmo caminho fica no card ("Ainda não tem conta? Criar conta").',
  'Pontos: Saldo = total para trocar por prêmios (980). Semana = pontos ganhos desde segunda, que valem para o placar (312 · 3º). Toda tela usa esses dois nomes, e todo "+X esta semana" mostra o mesmo número da semana.',
  'A tela do pódio se chama Placar em todo lugar: menu, título, barra de baixo e links ("Ver placar completo").',
  'Postar link em 2 passos: Colar (só o link) e Conferir e publicar (título, descrição, prévia e Publicar). O Cadastro segue com as 3 etapas dele.',
  'Campo de número (Admin): em linha, rótulo à esquerda e campo curto à direita, com a unidade dentro do campo e a faixa como dica.',
  'Card de prêmio: ícone pequeno no canto, na cor da categoria e sem faixa de fundo, sem rótulo de categoria (o filtro já diz); preço (Barlow forte, números alinhados) e ação na mesma linha, com a escassez (Poucas unidades) logo abaixo do preço. Com saldo, "Resgatar" é secundário (a ação se repete em todos os cards da grade); sem saldo, "Faltam 220 pts" com cadeado em fundo neutro, sem cara de botão. A barra de progresso tem lugar em todo card, vazio quando já dá para resgatar.',
  'Gaveta do post: leve, 640 px, uma coluna (conteúdo, ações, comentários). A lateral de pontos aparece só na página inteira do post.',
  'Menu do topo (desktop): 5 itens, Feed, Postar, Placar, Prêmios e Carteira; o perfil abre pelo avatar. Barra de baixo (celular): Feed, Placar, Postar, Carteira, Perfil; Prêmios abre pela Carteira ("Ver prêmios") e, nos Prêmios, a Carteira fica marcada.',
  'Regras de pontos: UMA fonte (REGRAS em dados.js, no mesmo formato e com os mesmos números do backend; no modo api, vêm de /api/regras). Como ganhar pontos, Cadastro, Postar, Detalhe, Admin e Carteira leem dela; nenhum número de ponto escrito à mão.',
  `Campos do post com um limite só (REGRAS.texto em dados.js): título até ${REGRAS_JOGO.texto.tituloMax} e descrição até ${REGRAS_JOGO.texto.descricaoMax} caracteres, com o mesmo contador (0/${REGRAS_JOGO.texto.tituloMax}, 0/${REGRAS_JOGO.texto.descricaoMax}) no Postar link e no Cadastro; o Admin edita os dois.`,
  'Postar não rende ponto (publicarPost = 0): quem posta ganha com o que o post recebe (curtida recebida +1, comentário recebido +2), até o teto diário de criador. Curtir e comentar rendem para quem engaja até o teto de engajador; comentário só pontua com 20+ caracteres e 1 vez por post. Não existe bônus de primeiro post.',
  'Como ganhar pontos é a tabela inteira (curtir, comentar, curtida recebida e comentário recebido, com os tetos do dia): fica na Carteira e na lateral do Placar (abaixo de 1080 px, o Placar tem o link "Como ganhar pontos", que leva até ela na Carteira).',
  'Topo do app: só o saldo ("Saldo 980", abre a Carteira). A posição (3º) aparece só no Placar; nada de cartão de pontos no Feed.',
  'Aviso (toast): no máximo 1 por vez; um aviso novo troca o anterior e nunca empilha. Só responde a uma ação de pontos ou a um erro; o sino nunca gera aviso.',
  'Notificações: no desktop o sino abre um painel e fica no estado aberto (fundo azul-100, borda azul, aria-expanded=true); no celular leva à tela /notificacoes com Voltar. Grupo sem item nunca mostra título. Notificação do sistema usa o ícone do tipo na cor do tipo, sem selinho. Não lida = fundo azul claro, texto forte e ponto azul. O ponto vermelho do sino some quando tudo está lido.',
  'Endereço de link (link original, linha do link no Conferir): uma linha com reticências; o endereço inteiro fica no title e no botão "Abrir no ...".',
  'Números da mesma pessoa contam uma história só (dados.js): o "+N hoje" do saldo é a soma do extrato de hoje e dos limites (curtidas, comentários e posts); o total de cada dia do extrato é a soma do que está listado (também com filtro); pontos totais = saldo + resgates; Top geral = ordem dos pontos totais; conquistas e atividade do perfil saem dos números da pessoa (Pódio só do 1º ao 3º); post com comentários sempre lista os mais recentes; nenhum horário depois do "agora" dos dados.',
  'Estados de todo botão: normal, hover, pressionado (o primário escurece e baixa a sombra; contorno, ícone e chip ganham fundo), foco (anel) e desativado (não reage a hover nem a clique). Limites de hoje com o mesmo nome, ordem (curtidas, comentários) e formato (1/20) na Carteira e no Detalhe.',
  'Envio pela rede (comentar, curtir, publicar, resgatar): enquanto envia, o botão mostra o giro e "Enviando", "Publicando" ou "Confirmando" e o campo fica só de leitura; passou de 1,5 s, um aviso amarelo diz que a conexão está lenta. Se falha, uma frase vermelha diz o que houve e que nada se perdeu (o texto continua no campo; nenhum ponto saiu do saldo) e o botão vira "Tentar de novo". A curtida muda na hora e, se falha, volta como estava, com um aviso que tem "Tentar de novo". Para ver: ?rede=lenta ou ?rede=falha em qualquer tela.',
  'Celular com teclado aberto: a barra de baixo sai enquanto um campo de texto está focado, a página encolhe com o teclado (interactive-widget) e o campo focado rola com folga do topo e da barra; a folha do post sobe junto com o teclado. A folha fecha ao arrastar o puxador ou a cabeça para baixo (um quarto da altura ou um puxão rápido); menos que isso, volta ao lugar. Fechar e Esc continuam.',
  'Esta página é o catálogo inteiro: todo componente que uma tela usa aparece aqui com os estados que as telas usam (num exemplo, dentro de um exemplo, na tabela da moldura ou no esquema dos modelos), e nada aparece aqui sem uso numa tela. Componente usado por mais de uma tela mora em src/componentes. O teste padrao-cobertura falha se uma tela usar componente ou variante que não está aqui. Também não sobra estilo: token de tokens.css ou classe CSS que nenhuma tela usa sai (só a /padrao usar não basta, fora as classes ds-* dela mesma); a auditoria npm run sobras falha se achar algum. No código vale o mesmo: export que ninguém importa, ícone que nenhuma tela desenha, chave de dados.js que ninguém lê e cenário das auditorias que aponta para tela ou estado que não existe.',
  'Palavras: "pontos" no texto e "pts" só colado a um número (+3 pts, 980 pts). Post é o que aparece no feed; link é o endereço que se cola (Postar link, Link do post), e o que se conta é post (Posts hoje, +10 pts por post publicado). Limites e placar "zeram" (à meia-noite, toda segunda). Botão diz a ação que faz (Conferir o post, Confirmar resgate), não só "Continuar" onde há um nome melhor; erro diz o que houve e o que fazer (tentar de novo, corrigir o campo).',
  'Só tema claro, por enquanto. Marca e pulso como assinatura: regra na seção 0.',
];

// Prêmio de destaque, na confirmação do resgate: um post marcado, um livre e um que já está em destaque.
const ESCOLHA = {
  dados: { total: 3, posts: [{ id: 'a', titulo: 'Filas no Node sem dor de cabeça' }, { id: 'b', titulo: 'Como revisar PR sem travar o time' }, { id: 'c', titulo: 'Logs que ajudam', destaqueAte: new Date(2026, 11, 8, 12).getTime() }] },
  post: { id: 'a' },
  escolher: () => {},
};

// Índice da /padrao: lista vertical no celular (um item por linha, 44 px) e grade de colunas a partir de 600 px.
const INDICE = [
  ['marca', '0', 'Marca'],
  ['cores', '1', 'Cores'],
  ['tipografia', '2', 'Tipografia'],
  ['espacos', '3', 'Espaços e breakpoints'],
  ['raios', '4', 'Raios e sombras'],
  ['botoes', '5', 'Botões'],
  ['campos', '6', 'Campos'],
  ['cards', '7', 'Cards'],
  ['selos', '8', 'Selos, avatar e progresso'],
  ['navegacao', '9', 'Menu e escolhas'],
  ['camadas', '10', 'Gaveta, modal e aviso'],
  ['estados', '11', 'Estados'],
  ['notificacoes', '12', 'Notificações'],
  ['post', '13', 'Post e comentários'],
  ['modelos', '14', 'Modelos de página'],
  ['regras', '15', 'Regras de uso'],
  ['ajustes', '16', 'Ajustes por tela'],
];

// Moldura do app: estes componentes não se repetem num exemplo porque já estão nesta própria página
// (a /padrao abre dentro da Moldura). O teste de cobertura da /padrao confere que cada um é mesmo da Moldura.
const NA_MOLDURA = [
  ['Moldura', 'A moldura das telas logadas: topo, conteúdo, rodapé, barra de baixo e avisos. Esta página abre dentro dela.'],
  ['Topo', 'Topo do app: marca, menu, saldo, sino e avatar. Faixa no topo até 1279; coluna lateral a partir de 1280.'],
  ['MenuTopo', 'Menu do topo (a partir de 1080): Feed, Postar, Placar, Prêmios e Carteira. O da tela aberta fica marcado.'],
  ['Sino', 'Sino do topo com o ponto vermelho das não lidas; abre o painel no desktop e leva a /notificacoes no celular.'],
  ['PainelNotificacoes', 'Painel que abre do sino no desktop (as 5 mais novas e "Ver todas"). Toque no sino do topo para ver.'],
  ['BarraBaixo', 'Barra de baixo do celular (abaixo de 1080): Feed, Placar, Postar, Carteira, Perfil. Some com o teclado aberto.'],
  ['Rodape', 'Rodapé de todas as telas logadas. É o rodapé desta página.'],
  ['Avisos', 'Aviso (toast) de baixo: 1 por vez. Os botões "Mostrar aviso" e "Mostrar aviso de falha" da seção 10 abrem os dois estados.'],
];

// Modelos de página (componentes em componentes/Paginas.jsx): toda tela usa um deles.
const GRADE = [
  ['Largura máxima', 'Nenhuma: o .conteiner ocupa a tela toda.'],
  ['Margens laterais', '16 px no celular · 32 px a partir de 768, também dentro do painel branco a partir de 1280 (menu lateral de 232 px e 8 px em volta do painel).'],
  ['Distância entre blocos', '24 px no celular · 32 px a partir de 768 (título, aviso, filtros, grade).'],
  ['Colunas (Lista e Conteúdo)', 'Principal + lateral de 360 px a partir de 1280, com a lateral SEMPRE à direita (sem opção de lado); 24 px entre colunas no celular e 32 px no desktop; 24 px entre cards de uma coluna.'],
  ['Colunas (Passos)', 'Voltar e título em cima, na largura toda; embaixo, o bloco do formulário e a prévia em duas metades iguais a partir de 1080, 32 px entre elas.'],
  ['Barra de passos', 'Sempre o primeiro item do bloco do formulário, o mesmo componente (BarraPassos) no Postar link e no Cadastro. Uma saída só no fluxo: o Voltar do modelo; dentro do formulário, só "Passo anterior". Abaixo de 480 px, só o passo atual mostra o nome, com "Passo N de T" em cima; os outros ficam só com o número (o nome continua para leitor de tela). A partir de 480 px, a barra completa com os nomes; o Cadastro usa sempre a compacta (BarraPassos compacta), porque três nomes não cabem no card de 456 px. Textos de apoio não dizem "ao lado": no celular a prévia vem embaixo.'],
  ['Coluna estreita', '720 px no centro (Minha conta, Termos e Privacidade).'],
  ['Título e ação principal', 'Título sempre no topo à esquerda; a ação principal da tela fica à direita no desktop, alinhada ao TOPO do bloco do título (o rótulo, ou o título quando não há rótulo), e embaixo do subtítulo no celular.'],
  ['"Voltar"', 'Botão de texto sem sublinhado, sempre acima do título, no canto de cima à esquerda.'],
  ['De 768 a 1279 (P7)', 'A lateral desce para depois do principal e os cards dela ficam 2 por linha, na mesma ordem e com o mesmo conteúdo (24 px entre eles); card sozinho na última linha ocupa a largura toda.'],
  ['Celular', 'Uma coluna (abaixo de 768, 1 card por linha); a coluna lateral vem SEMPRE depois do conteúdo principal.'],
];
const MODELOS = [
  { id: 'entrada', nome: 'a) Entrada', comp: '<PaginaEntrada>', uso: 'Login e Cadastro', esquema: ['cartao', 'painel'] },
  { id: 'lista', nome: 'b) Lista com coluna lateral', comp: '<PaginaLista>', uso: 'Placar, Prêmios, Carteira', esquema: ['cabeca', 'principal', 'lateral'] },
  { id: 'lista', nome: 'b2) Lista do Admin', comp: '<PaginaAdmin>', uso: 'Resgates, Denúncias, Prêmios e Regras: a Lista com as quatro seções no topo; fechada para quem não administra', esquema: ['cabeca', 'principal', 'lateral'] },
  { id: 'passos', nome: 'c) Formulário em passos', comp: '<PaginaPassos>', uso: 'Postar link', esquema: ['cabeca', 'metade', 'metade'] },
  { id: 'conteudo', nome: 'd) Conteúdo único', comp: '<PaginaConteudo>', uso: 'Detalhe do post, Perfil, Notificações, /padrao, Termos, Privacidade, página não encontrada', esquema: ['voltar', 'cabeca', 'objeto'] },
  { id: 'paineis', nome: 'e) Dois painéis', comp: 'Feed.jsx', uso: 'Feed: fila à esquerda e post aberto à direita (768+)', esquema: ['fila', 'objeto'] },
];
const TELAS_MODELO = [
  ['Login', 'Entrada', 'Página branca, formulário à esquerda sem card e, a partir de 1080, a vitrine marinho com a chamada, o placar e o pulso.'],
  ['Cadastro (etapas 1, 2 e 3)', 'Entrada (com passos)', 'Passou a usar <PaginaEntrada>; a barra de passos agora é a mesma do Postar (números e nomes) no topo do formulário, no lugar da barrinha sem nome; a prévia do post da etapa 3 fica no formulário. A vitrine azul mostra a frase e a trilha das etapas. A barra é sempre a compacta ("Passo N de 3"), em toda largura.'],
  ['Feed', 'Dois painéis', 'Fila "Para engajar hoje" (484 px, começando na linha do logo; 384 abaixo de 1080) com o progresso do dia, as abas Hoje, Todos e Mais engajados e o filtro por rede; no alto da lista, o Post Destaque num cartão marinho; no fim, quanto ainda dá para ganhar hoje e por onde seguir; à direita, o post aberto. Sem nenhum post, a tela toda é o ingresso com o caminho do primeiro post. Abaixo de 768, só a fila, e o post abre na gaveta.'],
  ['Placar', 'Lista com coluna lateral', 'Título com o período à direita, alinhado ao topo do título; no pódio, "Zera em 9h 32min" e a frase do reset saem do mesmo dia dos dados (domingo, zera na virada para segunda); pódio (1º a 3º, com o 1º em ciano e maior; lugar sem ninguém mostra só o degrau, em tom suave, com "2º lugar" ou "3º lugar") e uma lista só do 4º em diante no principal, sem repetir o top 3 (a sua linha é o destaque azul na lista; "Perto de você", dentro de "Sua posição", mostra 2 acima e 2 abaixo de você, também quando você está no pódio ou fora do top 10); selo de variação com largura fixa de 40 px, avatares alinhados; "Top geral" troca para os pontos totais desde o início, numa lista só (sem Engajador/Criador, sem variação e sem "Zera em"); "Sua posição" (só com o placar carregado) na lateral a partir de 1280 e logo abaixo do pódio abaixo disso; "Como ganhar pontos" na lateral a partir de 1080 (abaixo disso, link no fim de "Sua posição"); 32 px entre colunas.'],
  ['Prêmios', 'Lista sem coluna lateral', 'Ação alinhada ao topo do título; o prêmio mais perto do saldo num bilhete marinho na largura toda, os outros em ingressos embaixo e os últimos resgates no fim; "Voltar à Carteira" no topo (no celular os Prêmios abrem pela Carteira); modal fora da grade.'],
  ['Carteira', 'Lista com coluna lateral', 'Ação alinhada ao topo do título; datas do extrato saem do mesmo dia dos dados (Hoje · dom, 6 dez); bilhete do saldo (saldo, hoje e próximo prêmio) na largura toda antes da grade; extrato no principal, com "Como ganhar pontos" embaixo dele quando há poucos lançamentos; 32 px entre colunas.'],
  ['Admin de regras', 'Lista com coluna lateral', 'Campos no principal; na lateral, que acompanha a rolagem, a conta do teto do dia em linhas e um cartão só com as mudanças, "Desfazer" e "Revisar e aplicar"; em tela mais estreita a ação vira uma barra no pé; confirmação fora da grade; 32 px entre colunas.'],
  ['Minha conta', 'Conteúdo único com índice', 'No computador, índice à esquerda (Perfil, E-mail, Senha, Aparelhos, Excluir conta); Perfil em cartão próprio, com o único botão cheio; e-mail e senha abrem só em "Trocar"; Excluir conta separado no fim. No celular, uma coluna sem índice.'],
  ['Postar link', 'Formulário em passos', 'Barra de passos saiu de cima da prévia e foi para o topo do formulário; uma saída só ("Voltar ao feed" no lugar do Voltar; saíram o Cancelar e o link embaixo da prévia); voltar um passo = "Passo anterior"; formulário e prévia em duas colunas iguais com 32 px; concluído no mesmo modelo. Fluxo em 2 passos. "Colar" tem só o campo do link (a prévia carrega ao lado e o botão diz "Buscando a prévia"); "Conferir e publicar" tem título, descrição, a prévia do card e o Publicar. Estados: link inválido (aviso no campo, Continuar travado), limite de posts do dia (aviso e campo travado; ?estado=limite mostra), link já divulgado (aviso no campo, vindo do servidor), publicando (botão com giro) e sucesso. No celular, a barra mostra só o nome do passo atual com "Passo N de 2"; placeholder do link curto ("Cole o link do post").'],
  ['Detalhe do post (página)', 'Conteúdo único com lateral', '"Voltar ao feed" passou a ser o Voltar padrão (link de texto acima de tudo); pontos, autor e limites na lateral; 32 px entre colunas.'],
  ['Detalhe do post (gaveta)', 'Gaveta leve sobre o Feed', 'Gaveta de 640 px com uma coluna só (conteúdo, ações, comentários); saiu a coluna de pontos. Pontos deste post, quem postou e limites ficam só na lateral da página inteira ("Abrir em página inteira").'],
  ['Perfil público', 'Conteúdo único com lateral', 'Capa na largura toda; posição e conquistas na coluna lateral à DIREITA (lateral sempre à direita; antes à esquerda); no celular as abas vêm primeiro e a lateral depois.'],
  ['Notificações', 'Conteúdo único, estreito', 'Coluna de 720 px; "Voltar" padrão acima do título, sem sublinhado (antes sublinhado); "Marcar todas como lidas" alinhada ao topo do título, como a ação de todas as telas.'],
  ['/padrao', 'Conteúdo único', 'Título, índice e seções numa coluna só.'],
  ['Página não encontrada', 'Conteúdo único, estreito', 'Coluna de 720 px no centro (antes na largura toda).'],
  ['Termos de uso e Política de privacidade', 'Conteúdo único, estreito', 'Telas públicas (abrem sem conta): topo só com a marca, coluna de 720 px, um card com as seções do documento.'],
];
const AJUSTES = [
  ['/padrao (Design System)', 'Botões: tabela de estados com as 4 colunas rotuladas (Normal, Hover, Desabilitado, Carregando) para primário, secundário, texto, escuro e só ícone. Marca: cada versão sobre o seu fundo e com rótulo (fundo claro sobre o claro; fundo azul sobre o azul).'],
  ['Login', 'Usa a marca Batimento na versão de fundo azul (Engaja branco, Dev e seta em ciano claro, sem brilho); no celular a marca fica menor e centralizada no topo. É a base. Card com o respiro padrão (32 px) e campos de 52 px; nada mudou de estrutura. A prévia do Placar da semana mostra as 3 primeiras pessoas, sem "Você" (quem não entrou não tem posição).'],
  ['Cadastro', 'Título "Comece a pontuar" saiu de 36 px azul para o Título (32 px, cor de texto). "Já tem conta? Entrar" usa o botão escuro do topo da Login a partir de 1280 e fica no card abaixo disso. Voltar = botão de texto, Continuar = primário. A mesma marca do Login (Batimento), uma marca só no produto. Barra de passos sempre compacta ("Passo N de 3").'],
  ['Feed', 'Cada post da fila tem a bolinha de estado (vazia, meia ou feita) e diz o que falta e quanto rende. No post aberto, Curtir e Comentar são tarefas do card "Engajar neste post". Posts da própria pessoa não entram na conta do dia.'],
  ['Detalhe do post', 'Gaveta leve de 640 px sobre o feed, uma coluna (decisão 6); a página inteira tem a lateral Pontos deste post e Limites de hoje (mesmo card da Carteira: curtidas, comentários, 1/20); posts e posição no Top geral de quem postou ficam junto do autor, no topo (saiu o card "Quem postou"). A rede aparece uma vez, no link original ("Link original" + "Abrir no LinkedIn"), com o endereço numa linha com reticências. "Comentários · 12" com "Os 3 mais recentes" quando a lista mostra menos. O único primário é o envio do comentário; "+3 pts por comentário" fica no campo e o limite do dia só no card de limites.'],
  ['Postar link', 'Título de 36 px para 32 px. "Colar" virou ação de campo (como o "Mostrar" da Login). Cancelar/Voltar = botão de texto; Conferir o post/Publicar = primário. As redes aceitas ficam só na ajuda do campo; cabeçalho só com o título, mais baixo; o que o post rende e o limite de hoje numa faixa só, azul-clara. Sem link, a prévia é a forma do post, com barras paradas no lugar do título e da descrição; buscando, as barras pulsam. No limite, a prévia vazia diz quando dá para colar de novo.'],
  ['Perfil público', 'Nome de 32 px mantido (Título). Números 38 / 12.480 / 1º no Número 32. "Seguir" = primário; "Editar perfil" (no meu perfil) = secundário. Abas no componente de abas.'],
  ['Placar', 'Igual ao Penpot "Ranking - final". Nome único "Placar". Engajador/Criador branco com o ativo azul: sempre dentro do pódio, em largura total até 1080. "Zera em 9h 32min" ao lado ("Zera em 4 dias e 13h" quando falta um dia ou mais); no desktop também "Hoje, domingo · zera à meia-noite (Brasília)". No Top geral, "Desde o início · não zera". "Faltam 19 pts para passar Caio" + "Bastam 7 comentários (+3 cada).". Variação com ▲/▼; no celular fica sob os pontos, linhas sem card e "132 curt. · 70 coment.". A posição fica só no degrau do pódio (e na coroa do 1º), sem selo no avatar; pontos da lista numa linha ("296 pts"). Vazio: o próprio pódio na largura toda, com os três degraus sem ninguém, "O 1º lugar pode ser seu", os valores das regras e uma ação (Ir para o feed; no Criador, Postar link). No vazio, no erro e no carregando não há lateral. Pontos lidos de uma fonte única de dados.'],
  ['Notificações', 'Coluna de 720 px; subtítulo só com a contagem ("3 não lidas."). Vazio, erro e carregando sem contagem, sem "Marcar todas" e sem o ponto do sino; vazio e erro sem a segunda moldura dentro do card.'],
  ['Prêmios', 'Título de 32 px mantido. "Resgatar" de cada prêmio = secundário quando o saldo cobre; no modal, "Confirmar resgate" é o primário (Cancelar = texto). Busca ao lado dos chips a partir de 1280. No bilhete do mais perto do saldo, uma ação cheia só: "Ganhar pontos" ou, se já cabe, "Resgatar".'],
  ['Carteira', 'Título de 32 px mantido. Bilhete marinho em três partes com picote: saldo em 56 px, anel de hoje e barra do próximo prêmio. Limites de hoje em barras. "Ver prêmios" = secundário de contorno. Chips de filtro do extrato no componente de chips.'],
  ['Cadastro · etapas 2 e 3 (provisórias)', 'Marcadas "Provisório" até o Penpot final. Etapa 2 "Seu perfil dev": avatar de iniciais, @usuario (avisa "já está em uso"), cargo ou área em chips, stack em chips (até 5), links do LinkedIn, Instagram, Dev.to e X (avisa link inválido), Voltar/Continuar e "Pular por agora". Etapa 3 "Primeiro post": link, título, título e descrição curta com o mesmo contador do Postar (0/120 e 0/500), prévia do cartão do feed, o que o post rende (por curtida e comentário recebidos), Publicar e "Pular, ir para o feed". "Passo N de 3" no topo. Abre direto em /cadastro?etapa=2 ou 3.'],
  ['Admin de regras', 'Tela em /admin/regras, sem a faixa de "provisório" (o aviso de dados fictícios fica no README). Cards de pontos por ação, limites diários, espera entre ações, campos do post, mínimo do Top geral e prazos de reset, com as mesmas chaves e faixas do backend, editáveis com validação por campo (inteiro, faixa aceita, comentar ≥ curtir). Ao lado, a conta do teto do dia e o resumo das mudanças com "Desfazer" (texto, desligado sem mudança) e "Revisar e aplicar" (primário) no mesmo cartão; abaixo de 1280, os dois ficam numa barra no pé da tela com "N mudanças para revisar". A revisão abre a confirmação com o antes → depois. Os valores vêm de REGRAS em dados.js (no modo api, de /api/admin/regras), a mesma fonte do bloco "Como ganhar pontos" e dos limites do dia.'],
];

function Valor({ token }) {
  const [v, setV] = useState('');
  useEffect(() => {
    setV(getComputedStyle(document.documentElement).getPropertyValue(token).trim());
  }, [token]);
  return <code className="ds-codigo">{v}</code>;
}

function Secao({ id, titulo, children, apoio }) {
  return (
    <section className="card ds-secao" aria-labelledby={id}>
      <div className="pilha pilha--p">
        <h2 className="rotulo" id={id}>
          {titulo}
        </h2>
        {apoio && <p className="legenda">{apoio}</p>}
      </div>
      {children}
    </section>
  );
}

// Card azul com o número que conta de 0 até o valor quando aparece (o mesmo NumeroSobe dos pontos do pódio do Placar).
function CardAzulDemo() {
  const [ref, visto] = useVisto();
  return (
    <div ref={ref} className="card card--azul pilha pilha--p">
      <span className="rotulo rotulo--claro">Card azul</span>
      <p className="numero">
        <NumeroSobe valor={980} visto={visto} />
        <small>pts</small>
      </p>
      <p className="legenda">Um por tela, para o número que mais importa. O número conta até o valor quando o card aparece, uma vez.</p>
    </div>
  );
}

// Os exemplos do guia usam os posts e as pessoas dos dados de exemplo; no modo api esses dados não existem (nada é
// inventado), então o guia avisa em vez de abrir em branco.
export default function Padrao() {
  if (API) {
    return (
      <PaginaConteudo voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}>
        <Vazio nivel={1} icone="info" titulo="O guia de design usa dados de exemplo" texto="Com o site ligado no servidor não há exemplos para mostrar aqui. Abra o guia na versão de exemplo (npm run dev)." acao={<Botao tipo="primario" para="/feed">Voltar ao feed</Botao>} />
      </PaginaConteudo>
    );
  }
  return <PadraoCompleto />;
}

function PadraoCompleto() {
  const { avisar } = useEstado();
  const [chip, setChip] = useState('todas');
  const [seg, setSeg] = useState('a');
  const [aba, setAba] = useState('posts');
  const [gaveta, setGaveta] = useState(false);
  const [modal, setModal] = useState(false);
  const [curtido, setCurtido] = useState(false);
  const [gavetaPost, setGavetaPost] = useState(false);

  return (
    <PaginaConteudo rotulo="Design System · EngajaDev"
        titulo="Padrão visual"
        apoio="Um padrão só para o app todo, tirado da Tela de Login. Tokens num arquivo único (src/estilos/tokens.css), componentes feitos só com eles e as regras de uso. Toda tela do site usa estes blocos.">
<nav className="card ds-indice" aria-labelledby="ds-indice-titulo">
        <h2 className="rotulo" id="ds-indice-titulo">
          Nesta página
        </h2>
        <ol className="ds-indice__lista">
          {INDICE.map(([id, num, nome]) => (
            <li key={id}>
              <a className="ds-indice__link" href={`#ds-${id}`}>
                <span className="mono texto-2 ds-indice__num">{num}</span>
                <span>{nome}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
<Secao id="ds-marca" titulo="0 · Marca" apoio="Uma marca só: Batimento duas cores, a logo aprovada. Duas versões de cor, uma para cada fundo.">
        <div className="ds-grade ds-marca">
          <div className="card pilha">
            <span className="rotulo rotulo--neutro">Fundo claro · cabeçalho do app</span>
            <Marca para="/padrao" />
          </div>
          <div className="card card--azul pilha">
            <span className="rotulo rotulo--claro">Fundo azul · gigante · painel do Login e do Cadastro (desktop)</span>
            <MarcaGigante />
            <span className="rotulo rotulo--claro">Fundo azul · celular: menor e centralizada</span>
            <MarcaGigante compacta />
            <span className="rotulo rotulo--claro">Fundo azul · tamanho do cabeçalho</span>
            <Marca clara para="/padrao" />
          </div>
        </div>
        <div className="ds-grade ds-marca">
          <div className="card card--azul pilha">
            <span className="rotulo rotulo--claro">Assinatura · sobre o azul (pódio e capa do perfil)</span>
            <Assinatura classe="ds-assinatura--azul" />
          </div>
          <div className="card pilha">
            <span className="rotulo rotulo--neutro">Assinatura · fundo claro (aviso de carregando)</span>
            <AvisoCarregando />
          </div>
        </div>
        <div className="pilha pilha--p ds-placar-mini">
          <span className="rotulo rotulo--neutro">Prévia do placar · painel azul da Login, a partir de 1080 (as 3 primeiras da semana)</span>
          <PlacarMini />
        </div>
        <Alerta tipo="info">Regra: {REGRA_MARCA} {REGRA_ASSINATURA}</Alerta>
      </Secao>
<Secao id="ds-cores" titulo="1 · Cores" apoio="Linha Oceano Profundo, só tema claro. Contraste AA conferido: texto ≥ 4,5:1, objetos ≥ 3:1.">
        {CORES.map(([grupo, lista]) => (
          <div key={grupo} className="pilha pilha--p">
            <h3 className="subtitulo">{grupo}</h3>
            <ul className="ds-cores">
              {lista.map(([t, uso]) => (
                <li key={t}>
                  <span className="ds-amostra" style={{ background: `var(${t})` }} aria-hidden="true" />
                  <span className="pilha pilha--junta">
                    <code className="ds-codigo">{t}</code>
                    <Valor token={t} />
                    <span className="legenda">{uso}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Secao>
<Secao id="ds-tipografia" titulo="2 · Tipografia" apoio="Barlow para texto, títulos e rótulos; JetBrains Mono só para números. Escala fixa, medida na Login.">
        <div className="ds-tabela" role="table" aria-label="Escala tipográfica">
          {TIPOS.map(([cls, nome, ex, uso]) => (
            <div key={cls} className="ds-tabela__linha" role="row">
              <div role="cell" className="pilha pilha--p">
                <span className="pessoa__nome">{nome}</span>
                <code className="ds-codigo">{cls === 'corpo' ? 'texto sem classe (body)' : `.${cls === 'entrada' ? 'frase-entrada' : cls}`}</code>
                <span className="legenda">
                  <Valor token={`--t-${cls}`} /> · peso <Valor token={`--p-${cls}`} /> · linha <Valor token={`--a-${cls}`} />
                </span>
              </div>
              <div role="cell" className="pilha pilha--p">
                <p className={cls === 'corpo' ? undefined : cls === 'entrada' ? 'frase-entrada' : cls}>{ex}</p>
                <p className="legenda">{uso}</p>
              </div>
            </div>
          ))}
        </div>
      </Secao>
<Secao id="ds-espacos" titulo="3 · Espaços e breakpoints" apoio="Escala de 4 em 4. Margens da página: 16 px no celular, 32 px no tablet, 64 px no desktop largo.">
        <ul className="ds-espacos">
          {ESPACOS.map((e) => (
            <li key={e}>
              <code className="ds-codigo">{e}</code>
              <Valor token={e} />
              <span className="ds-barra" style={{ width: `var(${e})` }} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <div className="ds-tabela" role="table" aria-label="Breakpoints">
          {BREAKPOINTS.map(([t, v, uso]) => (
            <div key={t} className="ds-tabela__linha" role="row">
              <code role="cell" className="ds-codigo">
                {t}
              </code>
              <span role="cell" className="pilha pilha--p">
                <span className="pessoa__nome">{v}</span>
                <span className="legenda">{uso}</span>
              </span>
            </div>
          ))}
        </div>
      </Secao>
<Secao id="ds-raios" titulo="4 · Raios e sombras">
        <ul className="ds-grade">
          {RAIOS.map(([t, uso]) => (
            <li key={t} className="pilha pilha--p">
              <span className="ds-raio" style={{ borderRadius: `var(${t})` }} aria-hidden="true" />
              <code className="ds-codigo">{t}</code>
              <Valor token={t} />
              <span className="legenda">{uso}</span>
            </li>
          ))}
          {SOMBRAS.map(([t, uso]) => (
            <li key={t} className="pilha pilha--p">
              <span className="ds-sombra" style={{ boxShadow: `var(${t})` }} aria-hidden="true" />
              <code className="ds-codigo">{t}</code>
              <span className="legenda">{uso}</span>
            </li>
          ))}
        </ul>
      </Secao>
<Secao id="ds-botoes" titulo="5 · Botões" apoio="Hierarquia: primário (a ação principal, 48 px, azul, sombra) > secundário (contorno, 44 px) > texto (sublinhado). O escuro é só o do topo da Login.">
        <div className="ds-grade">
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Primário</span>
            <Botao tipo="primario">Entrar</Botao>
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Primário de passo (a seta só aparece quando há um próximo passo)</span>
            <Botao tipo="primario" iconeFim="direita">Continuar</Botao>
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Secundário (contorno)</span>
            <Botao tipo="secundario" icone="premio">Ver prêmios</Botao>
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Escuro (só no topo da Login e do Cadastro)</span>
            <Botao tipo="escuro">Criar conta</Botao>
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Perigo (só confirma uma ação sem volta, como excluir a conta)</span>
            <Botao tipo="perigo">Excluir minha conta</Botao>
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Texto</span>
            <Botao tipo="texto">Esqueci a senha</Botao>
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Só ícone (com nome para leitor de tela)</span>
            <BotaoIcone icone="compartilhar" rotulo="Copiar link" />
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Só ícone · grande, ao lado do primário</span>
            <div className="linha linha--p">
              <BotaoIcone icone="compartilhar" rotulo="Copiar link (grande)" tamanho="g" />
              <Botao tipo="primario" icone="mais">Seguir</Botao>
            </div>
          </div>
        </div>
        <div className="ds-estados-botao" role="table" aria-label="Estados dos botões">
          <div className="ds-estados-botao__linha" role="row">
            {['Normal', 'Hover', 'Pressionado', 'Desabilitado', 'Carregando'].map((c) => (
              <span key={c} role="columnheader" className="legenda">
                {c}
              </span>
            ))}
          </div>
          {[
            ['primario', 'Entrar', 'Entrando', {}],
            ['secundario', 'Ver prêmios', 'Carregando', { icone: 'premio' }],
            ['texto', 'Esqueci a senha', 'Carregando', {}],
            ['escuro', 'Criar conta', 'Criando', {}],
          ].map(([tipo, nome, carregando, extra]) => (
            <div key={tipo} className="ds-estados-botao__linha" role="row">
              <span role="cell">
                <Botao tipo={tipo} {...extra}>{nome}</Botao>
              </span>
              <span role="cell">
                <Botao tipo={tipo} classe="btn--mostra-hover" tabIndex={-1} {...extra}>{nome}</Botao>
              </span>
              <span role="cell">
                <Botao tipo={tipo} classe="btn--mostra-ativo" tabIndex={-1} {...extra}>{nome}</Botao>
              </span>
              <span role="cell">
                <Botao tipo={tipo} icone={tipo === 'texto' ? undefined : 'cadeado'} disabled>
                  {tipo === 'primario' || tipo === 'secundario' ? 'Faltam 220' : nome}
                </Botao>
              </span>
              <span role="cell">
                <Botao tipo={tipo} carregando>{carregando}</Botao>
              </span>
            </div>
          ))}
          <div className="ds-estados-botao__linha" role="row">
            <span role="cell"><BotaoIcone icone="compartilhar" rotulo="Copiar link" /></span>
            <span role="cell"><BotaoIcone icone="compartilhar" rotulo="Copiar link (hover)" className="btn btn--icone btn--mostra-hover" tabIndex={-1} /></span>
            <span role="cell"><BotaoIcone icone="compartilhar" rotulo="Copiar link (pressionado)" className="btn btn--icone btn--mostra-ativo" tabIndex={-1} /></span>
            <span role="cell"><BotaoIcone icone="compartilhar" rotulo="Copiar link (desabilitado)" disabled /></span>
            <span role="cell">
              <button type="button" className="btn btn--icone" aria-label="Copiando link" aria-busy="true">
                <span className="giro" aria-hidden="true" />
              </button>
            </span>
          </div>
        </div>
        <Alerta tipo="info">Regra: UMA ação principal por tela = primário. Cancelar e Voltar = botão de texto. Ações de apoio (Ver prêmios, Editar perfil, Resgatar na vitrine) = secundário de contorno, que nunca chama mais atenção que o primário. O escuro fica só no topo da Login e do Cadastro.</Alerta>
      </Secao>
<Secao id="ds-campos" titulo="6 · Campos" apoio="O campo da Login: rótulo em cima (15 px, 600), caixa de 52 px, raio 12, ícone à esquerda e ação à direita.">
        <div className="ds-grade ds-grade--campos">
          <Campo rotulo="E-mail · normal" icone="email" placeholder="voce@exemplo.com" />
          {/* senha dentro de um form, como na Login: o navegador acusa campo de senha solto */}
          <form className="campo--demo-foco" onSubmit={(e) => e.preventDefault()}>
            <Campo rotulo="Senha · foco" icone="cadeado" type="password" autoComplete="off" defaultValue="engaja2026" acao={<button type="button" className="campo__acao">Mostrar</button>} />
          </form>
          <Campo rotulo="E-mail · erro" icone="email" defaultValue="ana@" erro="Digite um e-mail válido, como voce@exemplo.com." />
          <Campo rotulo="Link · certo" icone="link" defaultValue="linkedin.com/posts/ana" ok ajuda="LinkedIn reconhecido · link público." />
          <Campo rotulo="Descrição · com contador" multilinha contador={`0/${REGRAS_JOGO.texto.descricaoMax}`} placeholder="Uma frase curta" />
          <Campo rotulo="Link · desativado (travado)" icone="link" placeholder="Cole o link do post" disabled ajuda="Libera de novo em 7 minutos." />
          <Campo rotulo="Título · enviando (só leitura)" defaultValue="Filas no Node sem dor de cabeça" readOnly ajuda="Enquanto publica, o texto fica como está; se a conexão falhar, ele continua aqui." />
          <Campo rotulo="Número em linha · unidade dentro (Admin)" emLinha sufixo="pts" inputMode="numeric" defaultValue="3" ajuda="De 0 a 50" />
          <div className="pilha pilha--p">
            <div className="caixa-marcar">
              <label className="caixa-marcar__alvo">
                <input id="ds-marcar" type="checkbox" defaultChecked aria-labelledby="ds-marcar-texto" />
              </label>
              <p id="ds-marcar-texto">Caixa de marcar: alvo de 44 na caixa e o texto ligado por aria-labelledby (um rótulo só)</p>
            </div>
          </div>
        </div>
      </Secao>
<Secao id="ds-cards" titulo="7 · Cards e formas" apoio="Folha branca com cantos alternados (28 e 12) e sombra que flutua um pouco sobre o fundo granulado. Cada tela tem uma forma própria no lugar de cards iguais: anel (saldo, limites), adesivo (quanto vale cada ação), ingresso (prêmio), recibo (extrato), balão (comentário).">
        <div className="ds-grade">
          <div className="card pilha pilha--p">
            <span className="rotulo">Card padrão</span>
            <p className="subtitulo">Título do item</p>
            <p className="legenda">Conteúdo comum de qualquer tela.</p>
          </div>
          <CardAzulDemo />
          <div className="card pilha pilha--p centro">
            <span className="rotulo">Anel</span>
            <Anel tamanho="g" valor={15} max={90} rotulo="Hoje: +15 de +90 pts">
              <span className="anel__numero">+15</span>
              <span className="anel__legenda">de 90 possíveis</span>
            </Anel>
          </div>
          <div className="card pilha pilha--p">
            <span className="rotulo">Adesivos</span>
            <Adesivos />
          </div>
        </div>
      </Secao>
<Secao id="ds-selos" titulo="8 · Selos, avatar e progresso">
        <div className="linha">
          <Pontos valor={1} />
          <Pontos valor={3} />
          <Pontos valor={10} />
          <Selo tipo="info">Agendada</Selo>
          <Selo tipo="neutro">Rascunho</Selo>
          <Selo tipo="aviso">Poucas unidades</Selo>
          <Selo tipo="aviso" icone="relogio">Espere 10 s</Selo>
          <Selo tipo="erro" icone="desce">2</Selo>
          <Plataforma id="linkedin" />
          <Plataforma id="instagram" />
          <Plataforma id="devto" />
          <Plataforma id="x" />
        </div>
        <div className="card card--azul linha">
          <span className="rotulo rotulo--claro">Selo de vidro · só sobre o azul (painel do Cadastro)</span>
          <Selo tipo="vidro">O placar zera toda segunda</Selo>
        </div>
        <div className="linha">
          <Avatar pessoa={PESSOAS.biaramos} tamanho="p" />
          <Avatar pessoa={PESSOAS.caiomendes} />
          <Avatar pessoa={PESSOAS.theolima} tamanho="g" />
          <Avatar pessoa={{ ...EU, eu: true }} tamanho="g" />
          <Avatar pessoa={PESSOAS.dudaalves} tamanho="xg" />
          <Pessoa pessoa={PESSOAS.biaramos} meta="@biaramos · há 2 h" />
        </div>
        <div className="linha">
          <AcaoCurtir total={48} curtido={curtido} onClick={() => setCurtido((c) => !c)} />
          <AcaoComentar total={12} onClick={() => avisar('Exemplo: abre os comentários')} />
          <AcaoCurtir total={49} curtido enviando />
        </div>
        <p className="legenda">Curtir: normal, curtido e enviando (o coração já mudou e pulsa até a rede responder). Avatar: p (listas), padrão, g (pódio e cadastro) e xg (capa do perfil).</p>
        <Progresso valor={980} max={1200} rotulo="Exemplo de progresso" />
        <div className="linha">
          <span className="marca__icone-demo">
            <IconeMarca />
          </span>
          <Marca para="/padrao" />
        </div>
      </Secao>
<Secao id="ds-navegacao" titulo="9 · Menu e escolhas" apoio="Menu do topo no desktop (a partir de 1080 px) e barra inferior no celular, com o mesmo destino. Item ativo em azul-100.">
        <nav className="menu ds-menu" aria-label="Exemplo de menu">
          <a href="#ds-navegacao" aria-current="page">
            <Icone nome="feed" /> Feed
          </a>
          <a href="#ds-navegacao">
            <Icone nome="mais" /> Postar
          </a>
          <a href="#ds-navegacao">
            <Icone nome="placar" /> Placar
          </a>
          <a href="#ds-navegacao">
            <Icone nome="premio" /> Prêmios
          </a>
          <a href="#ds-navegacao">
            <Icone nome="carteira" /> Carteira
          </a>
        </nav>
        <p className="legenda">Desktop: Feed, Postar, Placar, Prêmios, Carteira. Celular (barra de baixo): Feed, Placar, Postar, Carteira, Perfil; Prêmios abre pela Carteira.</p>
        <div className="ds-tabela" role="table" aria-label="Moldura do app">
          {NA_MOLDURA.map(([nome, uso]) => (
            <div key={nome} className="ds-tabela__linha" role="row">
              <code role="cell" className="ds-codigo">
                {`<${nome}>`}
              </code>
              <span role="cell" className="legenda">
                {uso}
              </span>
            </div>
          ))}
        </div>
        <div className="ds-grade">
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Voltar (acima do título)</span>
            <Voltar para="/padrao">Voltar ao feed</Voltar>
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Barra de passos (Postar link)</span>
            <BarraPassos passos={['Colar', 'Conferir e publicar']} atual={1} rotulo="Exemplo de passos" />
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Barra de passos compacta (Cadastro)</span>
            <BarraPassos passos={['Sua conta', 'Seu perfil dev', 'Seu primeiro post']} atual={0} rotulo="Exemplo de passos compactos" compacta />
          </div>
        </div>
        <Chips rotulo="Exemplo de chips" valor={chip} onChange={setChip} opcoes={[{ valor: 'todas', nome: 'Todas' }, { valor: 'linkedin', nome: 'LinkedIn' }, { valor: 'devto', nome: 'Dev.to' }]} />
        <Segmentado rotulo="Exemplo de segmentado" valor={seg} onChange={setSeg} opcoes={[{ valor: 'a', nome: 'Top da semana' }, { valor: 'b', nome: 'Top geral' }]} />
        <Abas idBase="ds" rotulo="Exemplo de abas" ativa={aba} onChange={setAba} abas={[{ valor: 'posts', nome: 'Posts' }, { valor: 'conquistas', nome: 'Conquistas' }]} />
        <div role="tabpanel" id="ds-painel" aria-labelledby={`ds-aba-${aba}`} className="legenda">
          Painel da aba “{aba}”. Use as setas ← → para trocar de aba pelo teclado.
        </div>
      </Secao>
<Secao id="ds-camadas" titulo="10 · Gaveta, modal e aviso" apoio="Gaveta: detalhe por cima de uma lista (o post sobre o feed). Modal: confirmar uma ação. Aviso: resposta curta depois de uma ação. Esc fecha; o foco volta para onde estava.">
        <div className="linha">
          <Botao tipo="secundario" onClick={() => setGaveta(true)}>
            Abrir gaveta
          </Botao>
          <Botao tipo="secundario" onClick={() => setModal(true)}>
            Abrir modal
          </Botao>
          <Botao tipo="secundario" onClick={() => avisar('Curtida registrada', 1)}>
            Mostrar aviso
          </Botao>
          <Botao tipo="secundario" onClick={() => avisar('Não deu para curtir. Confira a conexão.', null, { erro: true, acao: { rotulo: 'Tentar de novo', onClick: () => avisar('Curtida registrada', 1) } })}>
            Mostrar aviso de falha
          </Botao>
          <Botao tipo="secundario" onClick={() => setGavetaPost(true)}>
            Abrir gaveta do post
          </Botao>
        </div>
        <p className="legenda">Gaveta do post: leve (640 px) no desktop; no celular vira folha que sobe de baixo, com puxador, e fecha ao arrastar para baixo.</p>
      </Secao>
<Secao id="ds-estados" titulo="11 · Estados: carregando, vazio, erro" apoio="Toda tela aceita ?estado=carregando, ?estado=vazio ou ?estado=erro no endereço para mostrar o estado (ex.: /feed?estado=erro).">
        <div className="ds-grade ds-grade--estados">
          <Carregando blocos={1} />
          <Vazio icone="feed" titulo="Nenhum post por aqui ainda" texto="Diga o que fazer agora." acao={<Botao tipo="primario">Postar link</Botao>} />
          <Erro onTentar={() => avisar('Tentando de novo')} />
        </div>
        <Vazio icone="carteira" titulo="Vazio com conteúdo ao lado" texto="A ação fica no canhoto; depois do picote, o que ajuda a sair do vazio." acao={<Botao tipo="primario">Ir para o feed</Botao>}>
          <LinhasAcao rotulo="Quanto vale cada ação" itens={tabelaRegras().map((r) => ({ ...r, legenda: r.limite }))} />
        </Vazio>
        <Atalhos rotulo="Atalhos: para onde ir quando a tela não tem o que mostrar" />
        <Alerta tipo="ok">Aviso de sucesso: +10 pts entraram na sua carteira.</Alerta>
        <Alerta tipo="aviso">Aviso de atenção: você postou 5 de 5 hoje.</Alerta>
        <Alerta tipo="erro">Aviso de erro: não deu para publicar.</Alerta>
        <span className="rotulo rotulo--neutro">Envio pela rede (useEnvio): conexão lenta e falha</span>
        <EscolherPost escolha={ESCOLHA} />
        <AvisoEnvio envio={{ enviando: true, demorou: true }} falha="" />
        <AvisoEnvio envio={{ falhou: true }} falha="Não deu para publicar: a conexão falhou. O link, o título e a descrição continuam aqui; é só tentar de novo." />
        <p className="legenda">Enquanto envia, o botão do formulário mostra o giro e "Publicando" (coluna Carregando da seção 5); na falha, vira "Tentar de novo" com o ícone de recarregar, o mesmo do erro de carregar.</p>
      </Secao>
<Secao id="ds-notificacoes" titulo="12 · Notificações" apoio="Sino com ponto vermelho enquanto houver não lidas. Desktop: painel que abre do sino (Esc ou clique fora fecha). Celular: tela /notificacoes com Voltar. Lista agrupada por Hoje, Ontem e Antes (grupo sem item não mostra título; o painel mostra as 5 mais novas e Ver todas abre o resto). Notificação de pessoa: avatar + selinho do tipo. Notificação do sistema (Placar, pontos, prêmio): o ícone grande é o do tipo, na cor do tipo, sem selinho. Sino aberto: fundo azul-100, borda azul e aria-expanded=true enquanto o painel está aberto.">
        <ul className="linha linha--p">
          {Object.values(TIPOS_NOTIFICACAO).map((t) => (
            <li key={t.nome} className="selo selo--neutro">
              <Icone nome={t.icone} classe="ic--p" /> {t.nome}
            </li>
          ))}
        </ul>
        <div className="linha">
          <span className="rotulo rotulo--neutro">Sino fechado e aberto</span>
          <button type="button" className="btn btn--icone sino__botao ds-sino" aria-label="Exemplo: sino fechado" aria-expanded="false"><Icone nome="sino" /></button>
          <button type="button" className="btn btn--icone sino__botao ds-sino" aria-label="Exemplo: sino aberto" aria-expanded="true"><Icone nome="sino" /></button>
        </div>
        <div className="ds-grade">
          <div className="card pilha">
            <div className="linha entre">
              <span className="rotulo">Lista</span>
              <MarcarTodas />
            </div>
            <ListaNotificacoes />
          </div>
          <div className="pilha">
            <span className="rotulo rotulo--neutro">Estados</span>
            <ListaNotificacoes fase="vazio" />
            <ListaNotificacoes fase="erro" onTentar={() => {}} />
          </div>
        </div>
      </Secao>
<Secao id="ds-post" titulo="13 · Post e comentários" apoio="Os blocos do post (componentes/Post.jsx), os mesmos do Feed, do Detalhe e do Postar link. Linha da fila com o que falta fazer; cabeça do post com o link original; pontos do post e limites de hoje (lateral do Detalhe); comentários com o formulário (caixa na página, barra na gaveta) e o vazio.">
        <div className="card lista-feed">
          <LinhaPost post={POSTS[3]} aberto />
          <LinhaPost post={POSTS[4]} />
        </div>
        <p className="legenda">Linha da fila do feed: o post aberto e outro com uma ação feita.</p>
        <div className="fila__destaque">
          <PostDestaque post={POSTS[0]} />
        </div>
        <p className="legenda">Post Destaque, no alto da fila: o único cartão marinho da coluna, um por tela.</p>
        <div className="ds-grade ds-grade--duas">
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Prévia no feed · pronta</span>
            <Previa rede={{ id: 'linkedin', ...PLATAFORMAS.linkedin }} titulo="Filas no Node sem dor de cabeça" resumo="BullMQ, tentativas com espera crescente e o que monitorar." />
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Prévia no feed · buscando</span>
            <Previa carregando />
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Prévia no feed · sem link (Postar)</span>
            <Previa forma textoVazio="O título e a descrição do seu post entram aqui." />
          </div>
          <div className="pilha pilha--p">
            <span className="rotulo rotulo--neutro">Prévia no feed · sem link (Cadastro)</span>
            <Previa />
          </div>
        </div>
        <div className="card pilha">
          <CabecaPost post={POSTS[1]} comoTitulo="h3" comAutor />
        </div>
        <div className="ds-grade ds-grade--duas">
          <PontosPost post={POSTS[1]} />
          <LimitesHoje />
        </div>
        <div className="card">
          <Comentarios post={POSTS[1]} />
        </div>
        <div className="card">
          <Comentarios post={POSTS[2]} vazio />
        </div>
      </Secao>
<Secao id="ds-modelos" titulo="14 · Modelos de página" apoio="Toda tela usa um dos cinco modelos, com grade fixa em px. Os componentes de layout ficam em componentes/Paginas.jsx; a tela só entrega o conteúdo.">
        <div className="ds-modelos">
          {MODELOS.map((m) => (
            <div key={m.nome} className="ds-modelo">
              <div className={`ds-modelo__esquema ds-modelo__esquema--${m.id}`} aria-hidden="true">
                {m.esquema.map((b, i) => (
                  <span key={i} className={`ds-modelo__bloco ds-modelo__bloco--${b}`} />
                ))}
              </div>
              <p className="pessoa__nome">{m.nome}</p>
              <p className="mono texto-2">{m.comp}</p>
              <p className="legenda">{m.uso}</p>
            </div>
          ))}
        </div>
        <div className="ds-tabela" role="table" aria-label="Medidas da grade">
          {GRADE.map(([item, medida]) => (
            <div key={item} className="ds-tabela__linha" role="row">
              <span role="cell" className="pessoa__nome">
                {item}
              </span>
              <span role="cell" className="legenda">
                {medida}
              </span>
            </div>
          ))}
        </div>
        <h3 className="subtitulo">Tela × modelo × o que foi ajustado</h3>
        <div className="ds-tabela" role="table" aria-label="Tela, modelo e ajuste">
          {TELAS_MODELO.map(([tela, modelo, ajuste]) => (
            <div key={tela} className="ds-tabela__linha ds-tabela__linha--3" role="row">
              <span role="cell" className="pessoa__nome">
                {tela}
              </span>
              <span role="cell">
                <span className="selo selo--neutro">{modelo}</span>
              </span>
              <span role="cell" className="legenda">
                {ajuste}
              </span>
            </div>
          ))}
        </div>
      </Secao>
<Secao id="ds-regras" titulo="15 · Regras de uso">
        <div className="ds-como-ganhar">
          <ComoGanhar />
        </div>
        <ol className="ds-regras">
          {REGRAS.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
      </Secao>
<Secao id="ds-ajustes" titulo="16 · O que foi ajustado em cada tela para seguir o padrão" apoio="A estrutura de cada tela é a escolhida no Penpot; tamanhos, botões, fontes e cores foram trocados pelos da Login.">
        <div className="ds-tabela" role="table" aria-label="Ajustes por tela">
          {AJUSTES.map(([tela, ajuste]) => (
            <div key={tela} className="ds-tabela__linha" role="row">
              <span role="cell" className="pessoa__nome">
                {tela}
              </span>
              <span role="cell" className="legenda">
                {ajuste}
              </span>
            </div>
          ))}
        </div>
        <p className="legenda ds-indice-telas">
          Telas: <Link className="link-toque" to="/entrar">Login</Link> · <Link className="link-toque" to="/cadastro">Cadastro</Link> · <Link className="link-toque" to="/feed">Feed</Link> · <Link className="link-toque" to="/feed/p/build-monorepo">Detalhe (gaveta)</Link> · <Link className="link-toque" to="/p/build-monorepo">Detalhe (página)</Link> · <Link className="link-toque" to="/postar">Postar link</Link> · <Link className="link-toque" to="/u/biaramos">Perfil público</Link> · <Link className="link-toque" to="/placar">Placar</Link> · <Link className="link-toque" to="/premios">Prêmios</Link> · <Link className="link-toque" to="/carteira">Carteira</Link> · <Link className="link-toque" to="/notificacoes">Notificações</Link> · <Link className="link-toque" to="/admin/regras">Admin de regras</Link>
        </p>
      </Secao>
{gaveta && (
        <Gaveta titulo="Exemplo de gaveta" onFechar={() => setGaveta(false)} cabeca={<span className="rotulo cresce">Exemplo de gaveta</span>} pe={<Botao tipo="primario" bloco onClick={() => setGaveta(false)}>Fechar</Botao>}>
          <div className="pilha">
            <p className="titulo">Título dentro da gaveta</p>
            <p className="apoio">A gaveta abre por cima da tela, sem perder o lugar. Use para ver um item de uma lista.</p>
          </div>
        </Gaveta>
      )}
{gavetaPost && (
        <Gaveta titulo={POSTS[0].titulo} classe="gaveta--leve gaveta--folha" onFechar={() => setGavetaPost(false)} cabeca={<span className="rotulo cresce">Post</span>}>
          <div className="detalhe-gaveta">
            <CabecaPost post={POSTS[0]} comoTitulo="h2" enxuta onPaginaInteira={() => setGavetaPost(false)} />
            <Comentarios post={POSTS[0]} modo="gaveta" />
          </div>
        </Gaveta>
      )}
{modal && (
        <Modal titulo="Confirmar a ação?" onFechar={() => setModal(false)}>
          <div className="pilha pilha--g">
            <p className="apoio">O modal pede uma decisão. Texto cancela, primário confirma.</p>
            <div className="acoes-form">
              <Botao tipo="texto" onClick={() => setModal(false)}>
                Cancelar
              </Botao>
              <Botao tipo="primario" onClick={() => setModal(false)}>
                Confirmar
              </Botao>
            </div>
          </div>
        </Modal>
      )}
</PaginaConteudo>
  );
}
