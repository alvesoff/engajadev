// Auditoria de texto estourando o bloco: abre TODAS as telas e estados (gaveta, modal, aviso, erros, vazios,
// carregando, painel do histórico) em 320, 360, 390, 768, 1024, 1080, 1280 e 1440 px, com os textos de exemplo e com textos longos
// (?longos: nome de 40+ letras, título de 120, mensagem de 200, 1.234.567 pts, em português e inglês).
// Acusa: texto cortado pelo próprio elemento, texto fora do bloco (card, botão, chip, selo, aviso, campo...),
// texto para fora da tela e texto sobre texto. Também: nome de pessoa ou título de post na notificação com mais de
// 2 linhas, número de pontos sem formatação, placar fora de ordem ou "faltam 0", fileira que rola sem esmaecido e palavra
// quebrada no meio (Marca, número de lista e títulos), palavra curta sozinha numa linha do título de destaque e número de
// lista colado no avatar (menos de 12 px); e, nos vazios, número que contradiz o estado (COERENCIA_VAZIO em cenarios.mjs). E botão ocupado (aria-busy) com o
// giro ou o texto a menos de 8 px da borda. Falha (código 1) se achar qualquer estouro.
// Uso: npm run estouro            (gera o build antes: npm run build)
//      npm run estouro -- --relatorio caminho/relatorio.md
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CENARIOS, COERENCIA_VAZIO } from './cenarios.mjs';

const args = process.argv.slice(2);
const iRel = args.indexOf('--relatorio');
const RELATORIO = iRel >= 0 ? args[iRel + 1] : path.join(os.tmpdir(), 'engajadev-auditoria-estouro.md');
const LARGURAS = [320, 360, 390, 768, 1024, 1080, 1280, 1440];
const PORTA = Number(process.env.PORTA_AUDITORIA) || 5420; // PORTA_AUDITORIA: outra porta, se a padrão estiver ocupada


// Roda dentro da página: devolve a lista de estouros.
function auditar() {
  const TOL = 1.5;
  const achados = [];
  const estilo = (el) => getComputedStyle(el);
  const visivel = (el) => {
    const s = estilo(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // texto só para leitor de tela (sr-only, recorte de 1 px) não aparece: não conta
  const escondidoLeitor = (el) => {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const s = estilo(a);
      if (a.classList.contains('sr-only') || (s.clip && s.clip !== 'auto') || s.clipPath !== 'none') return true;
    }
    return false;
  };
  const corta = (s) => s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none');
  const rolavel = (s) => ['auto', 'scroll'].includes(s.overflowX) || ['auto', 'scroll'].includes(s.overflowY);
  const temCaixa = (el) => {
    const s = estilo(el);
    const fundo = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none';
    const borda = ['Top', 'Right', 'Bottom', 'Left'].some((l) => parseFloat(s[`border${l}Width`]) > 0);
    return fundo || borda || s.overflowX !== 'visible' || s.overflowY !== 'visible' || ['BUTTON', 'A', 'LI'].includes(el.tagName) && (fundo || borda);
  };
  const nome = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}`;
  };
  const amostra = (t) => t.replace(/\s+/g, ' ').trim().slice(0, 50);
  const folhas = [...document.body.querySelectorAll('*')].filter(
    (el) => !['SCRIPT', 'STYLE', 'svg', 'path', 'TEXTAREA', 'INPUT', 'OPTION'].includes(el.tagName) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
  );
  const textos = [];
  for (const el of folhas) {
    if (!visivel(el) || escondidoLeitor(el)) continue;
    const s = estilo(el);
    const texto = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ');
    const reticencia = s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none');
    // 1) o próprio elemento corta o texto
    if (!reticencia && !rolavel(s) && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) {
      if (el.scrollWidth > el.clientWidth + TOL) achados.push({ tipo: 'texto cortado (largura)', el: nome(el), texto: amostra(texto) });
      else if (el.scrollHeight > el.clientHeight + TOL) achados.push({ tipo: 'texto cortado (altura)', el: nome(el), texto: amostra(texto) });
    }
    // 2) retângulos do texto x bloco que o contém
    let bloco = el;
    while (bloco && bloco !== document.body && !temCaixa(bloco)) bloco = bloco.parentElement;
    const range = document.createRange();
    const rects = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      range.selectNodeContents(n);
      rects.push(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0));
    }
    // dentro de algo que rola (chips em linha, lista do painel), o que está fora da área visível não é estouro
    let rolador = el;
    while (rolador && rolador !== document.body && !rolavel(estilo(rolador))) rolador = rolador.parentElement;
    const dentroDeRolagem = rolador && rolador !== document.body;
    if (bloco && bloco !== document.body && !rolavel(estilo(bloco)) && !reticencia && !corta(estilo(bloco))) {
      const b = bloco.getBoundingClientRect();
      // na vertical, a caixa da letra pode passar da linha (entrelinha menor que a fonte) sem desenhar nada fora: desconta essa sobra
      const altLinha = s.lineHeight === 'normal' ? parseFloat(s.fontSize) * 1.2 : parseFloat(s.lineHeight);
      const fora = rects.find((r) => {
        const sobra = Math.max(0, (r.height - altLinha) / 2);
        return r.right > b.right + TOL || r.left < b.left - TOL || r.bottom > b.bottom + TOL + sobra || r.top < b.top - TOL - sobra;
      });
      if (fora) achados.push({ tipo: 'texto fora do bloco', el: nome(el), bloco: nome(bloco), texto: amostra(texto) });
    }
    // texto em uma linha com reticências (overflow escondido) só desenha o que cabe na própria caixa: confere a caixa, não o texto
    const cortaComReticencias = s.textOverflow === 'ellipsis' && s.overflowX !== 'visible';
    const medidas = cortaComReticencias ? [el.getBoundingClientRect()] : rects;
    if (!dentroDeRolagem && medidas.some((r) => r.right > window.innerWidth + TOL || r.left < -TOL))
      achados.push({ tipo: 'texto fora da tela', el: nome(el), texto: amostra(texto) });
    // com reticências (line-clamp), as linhas cortadas não aparecem: só conta o que fica dentro da caixa do elemento
    const caixa = el.getBoundingClientRect();
    const vistos = reticencia
      ? rects
          .map((r) => DOMRect.fromRect({ x: Math.max(r.left, caixa.left), y: Math.max(r.top, caixa.top), width: Math.min(r.right, caixa.right) - Math.max(r.left, caixa.left), height: Math.min(r.bottom, caixa.bottom) - Math.max(r.top, caixa.top) }))
          .filter((r) => r.width > 0 && r.height > 0)
      : rects;
    // o que um bloco em volta esconde (a fila do feed rolada, um título cortado) também não aparece: conta só a parte à vista
    const janelas = [];
    for (let b = el.parentElement; b && b !== document.body; b = b.parentElement) {
      if (estilo(b).overflowX !== 'visible' || estilo(b).overflowY !== 'visible') janelas.push(b.getBoundingClientRect());
      if (estilo(b).position === 'fixed') break;
    }
    const aVista = (r) =>
      janelas.reduce((v, j) => {
        const [x, y] = [Math.max(v.left, j.left), Math.max(v.top, j.top)];
        return DOMRect.fromRect({ x, y, width: Math.max(0, Math.min(v.right, j.right) - x), height: Math.max(0, Math.min(v.bottom, j.bottom) - y) });
      }, r);
    vistos.map(aVista).forEach((r) => textos.push({ el, r, dentroDeRolagem }));
  }
  // 3) texto sobre texto (elementos diferentes, nenhum dentro do outro)
  for (let i = 0; i < textos.length; i += 1) {
    for (let j = i + 1; j < textos.length; j += 1) {
      const a = textos[i];
      const c = textos[j];
      if (a.el === c.el || a.el.contains(c.el) || c.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left);
      const h = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top);
      if (w > 3 && h > 3) {
        // a camada de cima (gaveta, modal, painel, aviso) cobre a de baixo de propósito
        const topo = document.elementFromPoint(Math.max(a.r.left, c.r.left) + w / 2, Math.max(a.r.top, c.r.top) + h / 2);
        if (topo && (a.el.contains(topo) || c.el.contains(topo) || topo.contains(a.el) || topo.contains(c.el)) && !(a.el.contains(topo) && c.el.contains(topo))) {
          const ambosVisiveis = [a, c].every((t) => {
            const x = Math.max(a.r.left, c.r.left) + w / 2;
            const y = Math.max(a.r.top, c.r.top) + h / 2;
            const el = document.elementFromPoint(x, y);
            return el && (t.el.contains(el) || el.contains(t.el));
          });
          if (ambosVisiveis) achados.push({ tipo: 'texto sobre texto', el: nome(a.el), bloco: nome(c.el), texto: `${amostra(a.el.textContent)} × ${amostra(c.el.textContent)}` });
        }
      }
    }
  }
  // 5) nome de pessoa e título de post na notificação: no máximo 2 linhas
  for (const el of document.querySelectorAll('.nome-pessoa, .notif__post')) {
    if (!visivel(el) || escondidoLeitor(el)) continue;
    const s = estilo(el);
    const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.4;
    if (el.getBoundingClientRect().height > lh * 2 + TOL * 2) achados.push({ tipo: 'nome ou título com mais de 2 linhas', el: nome(el), texto: amostra(el.textContent) });
  }
  // 6) número de pontos sem formatação (1234567 em vez de 1.234.567)
  for (const el of folhas) {
    if (!visivel(el) || escondidoLeitor(el) || el.closest('.ds-tokens, code, pre')) continue;
    const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
    // número de 4+ dígitos sem ponto: seguido de pts/curtidas/comentários, numa faixa "de X a Y" ou sozinho num número de destaque
    const comUnidade = /(?<![\d.,:])\d{4,}(?![\d.,:])\s*(pts?\b|pontos|curtidas|comentários|curt\.|coment\.)/;
    const faixa = /\bde \d+ a \d{4,}\b|\bde \d{4,} a\b/;
    const sozinho = /^\s*[+−-]?\d{4,}\s*$/.test(t) && /\b(numero|mono|pts|subtitulo)\b/.test(el.className);
    if (comUnidade.test(t) || faixa.test(t) || sozinho) {
      achados.push({ tipo: 'número sem formatação', el: nome(el), texto: amostra(t) });
    }
  }
  // 7) placar: sempre em ordem de pontos e nunca "faltam 0"
  for (const lista of document.querySelectorAll('.placar-mini__lista')) {
    if (!visivel(lista)) continue;
    const pts = [...lista.querySelectorAll('li')].map((li) => [...li.querySelectorAll('.pts')].pop()).filter(Boolean).map((m) => Number((m.title || m.textContent).replace(/\D/g, ''))); // forma curta ("1,2 mi"): o número inteiro fica no title
    if (pts.some((v, i) => i > 0 && v > pts[i - 1])) achados.push({ tipo: 'placar fora de ordem', el: nome(lista), texto: pts.join(' > ') });
  }
  const corpo = document.body.innerText;
  const zero = corpo.match(/faltam?\s+0\s+pts?[^\n]*/i);
  if (zero) achados.push({ tipo: 'frase "faltam 0"', el: 'body', texto: amostra(zero[0]) });
  // 8) fileira que rola para o lado sem esmaecido na borda
  for (const el of document.querySelectorAll('.chips, .segmentado, .abas')) {
    if (!visivel(el)) continue;
    if (el.scrollWidth > el.clientWidth + 1 && !el.dataset.esmaece) achados.push({ tipo: 'fileira rola sem esmaecido', el: nome(el), texto: amostra(el.textContent) });
  }
  // 19) fileira que rola: o item cortado na borda precisa aparecer o bastante (24 px) para o esmaecido mostrar que continua;
  //     se o corte cai no fim de um item, a fileira parece acabar ali (ex.: "Posts" escondido nos filtros do extrato em 390)
  for (const el of document.querySelectorAll('.chips, .segmentado, .abas')) {
    if (!visivel(el) || el.scrollWidth <= el.clientWidth + 1 || el.scrollLeft > 0) continue;
    const borda = el.getBoundingClientRect().right;
    const cortado = [...el.children].find((f) => f.getBoundingClientRect().right > borda + 0.5);
    if (cortado) {
      const aparece = borda - cortado.getBoundingClientRect().left;
      if (aparece < 24) achados.push({ tipo: 'fileira rola sem sinal (item cortado quase some)', el: nome(el), texto: `${amostra(cortado.textContent)} aparece ${Math.max(0, Math.round(aparece))} px` });
    }
  }
  // 9) avatar do topo (o seu) e sobre fundo azul (pódio): círculo com contraste mínimo de 3:1 contra o fundo.
  //    Os avatares do painel do histórico são de lista e não entram aqui.
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contraste = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  for (const av of document.querySelectorAll('.topo .avatar-link .avatar, .card--azul .avatar')) {
    if (!visivel(av)) continue;
    const s = estilo(av);
    const cor = rgb(s.backgroundColor).slice(0, 3);
    const borda = parseFloat(s.borderTopWidth) >= 2 ? rgb(s.borderTopColor).slice(0, 3) : null;
    let fundos = [];
    for (let a = av.parentElement; a && !fundos.length; a = a.parentElement) {
      const sa = estilo(a);
      const cores = sa.backgroundImage !== 'none' ? (sa.backgroundImage.match(/rgba?\([^)]+\)/g) || []).filter((c) => (rgb(c)[3] ?? 1) > 0.5) : []; // textura quase transparente (pontilhado) não é o fundo: vale a cor embaixo dela
      if (cores.length) fundos = cores.map((c) => rgb(c).slice(0, 3));
      else {
        const bg = rgb(sa.backgroundColor);
        if (bg.length === 3 || bg[3] > 0.5) fundos = [bg.slice(0, 3)];
      }
    }
    if (!fundos.length) fundos = [[255, 255, 255]];
    // sem foto, quem desenha a pessoa é a silhueta: ela precisa aparecer no círculo e no fundo em volta dele
    const figura = av.querySelector('.silhueta') ? rgb(s.color).slice(0, 3) : null;
    const minimo = Math.min(...fundos.map((f) => Math.max(contraste(cor, f), borda ? contraste(borda, f) : 0, figura ? Math.min(contraste(figura, f), contraste(figura, cor)) : 0)));
    if (minimo < 3) achados.push({ tipo: 'avatar com pouco contraste', el: nome(av), texto: `${amostra(av.textContent)} ${minimo.toFixed(2)}:1` });
  }
  // 10) ação ao lado do título (desktop): alinhada ao topo do bloco do título, igual em todas as telas
  for (const cab of document.querySelectorAll('.cabecalho-pagina')) {
    const acoes = cab.querySelector(':scope > .cabecalho-pagina__acoes');
    const texto = cab.firstElementChild;
    if (!acoes || !visivel(acoes) || estilo(cab).flexDirection !== 'row') continue;
    const d = Math.abs(acoes.getBoundingClientRect().top - texto.getBoundingClientRect().top);
    if (d > 2) achados.push({ tipo: 'ação fora do topo do título', el: nome(acoes), texto: `${amostra(acoes.textContent)} (${Math.round(d)} px)` });
  }
  // 11) alvo de toque (celular, abaixo de 600 px): todo link, botão e caixa de marcar com no mínimo 44 x 44 px clicáveis.
  // A área clicável da caixa de marcar é o rótulo que a envolve.
  if (window.innerWidth < 600) {
    for (const el of document.querySelectorAll('a[href], button, input[type="checkbox"], input[type="radio"], [role="button"]')) {
      if (!visivel(el) || escondidoLeitor(el) || el.closest('[aria-hidden="true"], [inert]')) continue;
      const area = el.matches('input') ? el.closest('label') || el : el;
      const r = area.getBoundingClientRect();
      if (r.height < 44 - 0.5 || r.width < 44 - 0.5) achados.push({ tipo: 'alvo de toque menor que 44 px', el: nome(el), texto: `${amostra(el.textContent || el.getAttribute('aria-label') || '')} (${Math.round(r.width)} x ${Math.round(r.height)})` });
    }
  }
  // 12) placeholder maior que o campo: o texto de exemplo tem que caber inteiro na caixa (campos de uma linha)
  const regua = document.createElement('canvas').getContext('2d');
  for (const c of document.querySelectorAll('input[placeholder]')) {
    if (!visivel(c) || c.value) continue;
    const s = estilo(c);
    regua.font = s.font || `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const largura = regua.measureText(c.placeholder).width;
    const cabe = c.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    if (largura > cabe + 1) achados.push({ tipo: 'placeholder maior que o campo', el: nome(c), texto: `${amostra(c.placeholder)} (${Math.round(largura)} px em ${Math.round(cabe)} px)` });
  }
  // 13) palavra quebrada no meio: a Marca e o número de lista ("01") nunca quebram; título e nome de pessoa quebram palavra só se ela,
  // sozinha, for mais larga que o bloco e tiver mais de 6 letras (palavra curta partida = bloco estreito demais = erro).
  const NUNCA = '.marca-a, .marca-gigante, .indice-lista, .linha-link-post__rede, .plataforma';
  const TITULOS = 'h1, h2, h3, .frase-entrada, .titulo, .subtitulo, .pessoa__nome, .nome-pessoa';
  for (const el of document.querySelectorAll(`${NUNCA}, ${TITULOS}`)) {
    if (!visivel(el)) continue;
    const sempre = el.matches(NUNCA);
    // O React parte "0{i + 1}" em dois nós de texto ("0" e "1"): os nós seguidos de um mesmo elemento viram um texto só.
    const grupos = [];
    const caminho = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let no = caminho.nextNode(); no; no = caminho.nextNode()) {
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.pai === no.parentElement && ultimo.nos[ultimo.nos.length - 1].nextSibling === no) ultimo.nos.push(no);
      else grupos.push({ pai: no.parentElement, nos: [no] });
    }
    const ponto = (nos, i) => {
      for (const no of nos) {
        if (i <= no.textContent.length) return [no, i];
        i -= no.textContent.length;
      }
      return [nos[nos.length - 1], nos[nos.length - 1].textContent.length];
    };
    let quebrada = null;
    for (const { nos } of grupos) {
      if (quebrada) break;
      const texto = nos.map((n) => n.textContent).join('');
      for (const m of texto.matchAll(/[^\s‐-—-]+/g)) { // quebrar depois de hífen é normal
        const faixa = document.createRange();
        faixa.setStart(...ponto(nos, m.index));
        faixa.setEnd(...ponto(nos, m.index + m[0].length));
        const caixas = [...faixa.getClientRects()].filter((r) => r.width > 0);
        const linhasDaPalavra = new Set(caixas.map((r) => Math.round(r.top)));
        if (linhasDaPalavra.size < 2) continue;
        const larguraPalavra = caixas.reduce((s, r) => s + r.width, 0);
        if (sempre || larguraPalavra <= el.clientWidth || m[0].length <= 6) { quebrada = m[0]; break; }
      }
    }
    if (quebrada) achados.push({ tipo: 'palavra quebrada no meio', el: nome(el), texto: amostra(quebrada) });
  }
  // 15) número de lista colado no que vem depois: entre o fim do número ("01") e o avatar ou o nome, no mínimo 12 px
  for (const num of document.querySelectorAll('.indice-lista')) {
    if (!visivel(num) || !num.nextElementSibling) continue;
    if (num.nextElementSibling.getBoundingClientRect().top >= num.getBoundingClientRect().bottom - TOL) continue; // pódio da Login: o nome fica embaixo da posição, não ao lado
    const faixa = document.createRange();
    faixa.selectNodeContents(num);
    const fimDoNumero = faixa.getBoundingClientRect().right;
    const vao = num.nextElementSibling.getBoundingClientRect().left - fimDoNumero;
    if (vao < 12 - 0.5) achados.push({ tipo: 'número colado no avatar', el: nome(num), texto: `${amostra(num.textContent)} (${Math.round(vao)} px)` });
  }
  // 14) título de destaque com linha de uma palavra só de até 3 letras ("Seu post / de / tecnologia")
  for (const el of document.querySelectorAll('h1, .titulo, .frase-entrada')) {
    if (!visivel(el)) continue;
    const linhasDoTitulo = new Map();
    const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let no = andar.nextNode(); no; no = andar.nextNode()) {
      for (const m of no.textContent.matchAll(/\S+/g)) {
        const faixa = document.createRange();
        faixa.setStart(no, m.index);
        faixa.setEnd(no, m.index + m[0].length);
        const caixa = [...faixa.getClientRects()].find((r) => r.width > 0);
        if (!caixa) continue;
        const topo = Math.round(caixa.top);
        linhasDoTitulo.set(topo, [...(linhasDoTitulo.get(topo) || []), m[0]]);
      }
    }
    if (linhasDoTitulo.size < 2) continue;
    const sozinha = [...linhasDoTitulo.values()].find((ps) => ps.length === 1 && ps[0].replace(/[^\p{L}\p{N}]/gu, '').length <= 3);
    if (sozinha) achados.push({ tipo: 'palavra curta sozinha na linha do título', el: nome(el), texto: amostra(`${sozinha[0]} · ${el.textContent}`) });
  }
  // 18) botão só de ícone é quadrado (nunca espremido) e, ao lado de um botão, tem a altura dele
  for (const ic of document.querySelectorAll('.btn--icone')) {
    if (!visivel(ic)) continue;
    const r = ic.getBoundingClientRect();
    if (Math.abs(r.width - r.height) > 0.5) achados.push({ tipo: 'botão de ícone não é quadrado', el: nome(ic), texto: `${ic.getAttribute('aria-label') || ''} (${Math.round(r.width)}×${Math.round(r.height)})` });
    const vizinho = [ic.previousElementSibling, ic.nextElementSibling].find((v) => v && v.matches('.btn--primario, .btn--secundario') && visivel(v));
    if (vizinho && Math.abs(vizinho.getBoundingClientRect().height - r.height) > 0.5 && Math.abs(vizinho.getBoundingClientRect().top - r.top) < r.height) achados.push({ tipo: 'botão de ícone com altura diferente do botão ao lado', el: nome(ic), texto: `${ic.getAttribute('aria-label') || ''} (${Math.round(r.height)} × ${Math.round(vizinho.getBoundingClientRect().height)})` });
  }
  // 20) cards lado a lado na mesma fileira: o rodapé (linha divisória e botões) começa na mesma altura em todos
  const pes = [...document.querySelectorAll('[class*="__pe"]')].filter((e) => visivel(e) && e.closest('li, article, .card'));
  const porFileira = new Map();
  for (const pe of pes) {
    const card = pe.closest('li, article, .card');
    const chave = `${card.parentElement ? nome(card.parentElement) : ''}@${Math.round(card.getBoundingClientRect().top)}`;
    if (!porFileira.has(chave)) porFileira.set(chave, []);
    porFileira.get(chave).push(pe);
  }
  for (const grupo of porFileira.values()) {
    if (grupo.length < 2) continue;
    const topos = grupo.map((e) => e.getBoundingClientRect().top);
    if (Math.max(...topos) - Math.min(...topos) > 0.5) achados.push({ tipo: 'rodapé de card desalinhado na fileira', el: nome(grupo[0]), texto: `diferença de ${Math.round(Math.max(...topos) - Math.min(...topos))} px` });
  }
  // 17) barra fixa de baixo (celular): rolando até o fim, o último elemento clicável da página fica inteiro acima da barra
  const barra = document.querySelector('.barra-baixo');
  if (barra && visivel(barra)) {
    const topoBarra = barra.getBoundingClientRect().top;
    // painel com rolagem própria (a fila do Feed): também é medido no fim da rolagem dele
    const paineis = [...document.querySelectorAll('main *')].filter((e) => ['auto', 'scroll'].includes(estilo(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map((e) => [e, e.scrollTop]);
    for (const [e] of paineis) e.scrollTop = e.scrollHeight;
    const clicaveis = [...document.querySelectorAll('main a[href], main button, main input, main textarea, main select')].filter((e) => visivel(e) && !e.closest('[aria-hidden="true"], .gaveta, .modal'));
    const ultimo = clicaveis.sort((a, b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom).pop();
    if (ultimo) {
      const fundoPagina = document.documentElement.scrollHeight;
      const rolagem = fundoPagina - innerHeight;
      const baseUltimo = ultimo.getBoundingClientRect().bottom + scrollY - rolagem;
      if (baseUltimo > topoBarra + 0.5) achados.push({ tipo: 'clicável escondido sob a barra fixa', el: nome(ultimo), texto: `${amostra(ultimo.textContent || ultimo.getAttribute('aria-label') || '')} (${Math.round(baseUltimo - topoBarra)} px)` });
    }
    // o último texto da tela (que pode não ser clicável) também fica acima da barra no fim da rolagem, inclusive quando a
    // página é mais curta que a tela (rolagem 0: o texto fica onde está, a barra cobre só o pé da janela)
    const comTexto = [...document.querySelectorAll('main *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && visivel(e) && !e.closest('[aria-hidden="true"], .gaveta, .modal, .sr-only'));
    const ultimoTexto = comTexto.sort((a, b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom).pop();
    if (ultimoTexto) {
      const rolagem = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      const base = ultimoTexto.getBoundingClientRect().bottom + scrollY - rolagem;
      if (base > topoBarra + 0.5) achados.push({ tipo: 'último texto escondido sob a barra fixa', el: nome(ultimoTexto), texto: `${amostra(ultimoTexto.textContent)} (${Math.round(base - topoBarra)} px)` });
    }
    for (const [e, antes] of paineis) e.scrollTop = antes;
  }
  // 21) "Perto de você": nome nunca cortado. Com os dados de exemplo o nome cabe inteiro (sem reticências nem linha
  //     escondida); com ?longos, até 2 linhas, mas sem cortar na largura, e a linha "Você" sempre inteira.
  const longos = location.search.includes('longos');
  for (const el of document.querySelectorAll('.lista-ranking--perto .nome-pessoa')) {
    if (!visivel(el)) continue;
    const eu = !!el.closest('.linha-ranking--eu');
    const largura = el.scrollWidth > el.clientWidth + 1;
    const altura = (!longos || eu) && el.scrollHeight > el.clientHeight + 1;
    if (largura || altura) achados.push({ tipo: 'nome cortado no "Perto de você"', el: nome(el), texto: `${amostra(el.textContent)} (${el.scrollWidth}×${el.scrollHeight} em ${el.clientWidth}×${el.clientHeight})` });
  }
  // 16) rótulo com a mesma Barlow do corpo (decisão 3): mesma família, largura normal (100%, nada de condensada) e sem maiúsculas forçadas
  const doCorpo = getComputedStyle(document.body);
  for (const el of document.querySelectorAll('.rotulo, .selo:not(.selo--pts), .btn--escuro, .plataforma, .pessoa__meta, .rodape, .requisitos, .saldo-chip__palavra')) {
    if (!visivel(el)) continue;
    const c = getComputedStyle(el);
    if (c.fontFamily !== doCorpo.fontFamily || c.fontStretch !== '100%' || c.textTransform !== 'none') achados.push({ tipo: 'rótulo com fonte diferente da do corpo', el: nome(el), texto: `${amostra(el.textContent)} (${c.fontFamily.split(',')[0]}, ${c.fontStretch}, ${c.textTransform})` });
  }
  // 21) o logo do topo é o do Feed em todas as telas: mesma letra (a do token) e mesmo começo de linha
  const faixaTopo = document.querySelector('.topo .topo__barra');
  const logo = faixaTopo?.querySelector('.marca');
  if (logo && visivel(logo)) {
    const raiz = getComputedStyle(document.documentElement);
    const token = (n) => parseFloat(raiz.getPropertyValue(n));
    const inicio = faixaTopo.getBoundingClientRect().left;
    const letra = parseFloat(estilo(logo).fontSize);
    const recuo = logo.getBoundingClientRect().left - inicio;
    if (letra !== token('--t-marca-topo') || Math.abs(inicio - token('--lado-topo')) > 0.5 || Math.abs(recuo - parseFloat(estilo(faixaTopo).paddingLeft)) > 0.5) achados.push({ tipo: 'logo do topo diferente do Feed', el: nome(logo), texto: `letra ${letra} px, barra em ${Math.round(inicio)} px, recuo ${Math.round(recuo)} px` });
  }
  return achados;
}

const servidor = await preview({ preview: { port: PORTA, strictPort: true }, logLevel: 'silent' });
const BASE = `http://localhost:${PORTA}`;
const navegador = await chromium.launch({ channel: 'msedge', headless: true });
const linhas = [];
const erros = [];

async function rodarLargura(largura) {
  const toque = largura < 1080;
  const ctx = await navegador.newContext({ viewport: { width: largura, height: 900 }, hasTouch: toque, isMobile: toque });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(`${largura}px: ${e.message}`));
  for (const modo of ['exemplo', 'longos']) {
    for (const [nome, rota, acao, minimo] of CENARIOS) {
      if (minimo && largura < minimo) continue;
      const url = modo === 'longos' ? `${rota}${rota.includes('?') ? '&' : '?'}longos` : rota;
      try {
        await p.goto(BASE + url, { waitUntil: 'networkidle' });
        await p.waitForTimeout(rota.includes('estado=carregando') ? 100 : 450);
        if (acao) await acao(p);
        const achados = await p.evaluate(auditar);
        // 19) botão ocupado (menos o de texto, que não tem pílula): o giro e o texto ficam dentro da pílula, com folga dos dois lados
        achados.push(...(await p.evaluate(() => [...document.querySelectorAll('.btn[aria-busy="true"]:not(.btn--texto)')].filter((b) => b.offsetWidth).flatMap((b) => {
          const r = b.getBoundingClientRect();
          const miolo = [...b.children].map((f) => f.getBoundingClientRect()).filter((f) => f.width > 2);
          const folga = Math.min(...miolo.map((f) => f.left - r.left), ...miolo.map((f) => r.right - f.right));
          return folga < 8 ? [{ tipo: `botão ocupado sem respiro (${folga.toFixed(1)} px)`, el: b.className, texto: b.textContent }] : [];
        }))));
        // 18) coerência do vazio: nenhum número da tela contradiz o estado (texto visível, nomes de botão e valor da busca)
        if (modo === 'exemplo' && COERENCIA_VAZIO[nome]) {
          const texto = await p.evaluate(() => [
            document.body.innerText,
            ...[...document.querySelectorAll('[aria-label]')].filter((e) => e.getClientRects().length).map((e) => e.getAttribute('aria-label')),
            ...[...document.querySelectorAll('input[type=search]')].map((e) => `Busca: ${e.value}`),
          ].join('\n'));
          for (const [regra, tipo] of COERENCIA_VAZIO[nome]) {
            const m = texto.match(regra);
            if (m) achados.push({ tipo: `número que contradiz o vazio: ${tipo}`, el: 'tela', texto: m[0].trim() || '(vazio)' });
          }
        }
        const vistos = new Set();
        for (const a of achados) {
          const chave = `${a.tipo}|${a.el}|${a.texto}`;
          if (vistos.has(chave)) continue;
          vistos.add(chave);
          linhas.push({ cenario: nome, rota: url, largura, modo, ...a });
        }
      } catch (e) {
        erros.push(`${largura}px ${url}: ${e.message.split('\n')[0]}`);
      }
    }
  }
  await ctx.close();
}

await Promise.all(LARGURAS.map(rodarLargura));
await navegador.close();
await new Promise((r) => servidor.httpServer.close(r));

const total = linhas.length;
const porCenario = {};
linhas.forEach((l) => {
  porCenario[l.cenario] = (porCenario[l.cenario] || 0) + 1;
});
const md = [
  '# Auditoria de texto estourando o bloco',
  '',
  `Gerada em ${new Date().toLocaleString('pt-BR')}. ${CENARIOS.length} cenários × ${LARGURAS.length} larguras (${LARGURAS.join(', ')} px) × 2 modos (textos de exemplo e textos longos).`,
  '',
  `**Total de estouros: ${total}**`,
  '',
  ...(total
    ? [
        '## Por cenário',
        '',
        '| Cenário | Estouros |',
        '|---|---|',
        ...Object.entries(porCenario)
          .sort((a, b) => b[1] - a[1])
          .map(([c, n]) => `| ${c} | ${n} |`),
        '',
        '## Lista (rota × largura × elemento)',
        '',
        '| Rota | Largura | Modo | Tipo | Elemento | Bloco | Texto |',
        '|---|---|---|---|---|---|---|',
        ...linhas.map((l) => `| ${l.rota} | ${l.largura} | ${l.modo} | ${l.tipo} | \`${l.el}\` | ${l.bloco ? `\`${l.bloco}\`` : ''} | ${String(l.texto).replace(/\|/g, '/')} |`),
      ]
    : ['Nenhum texto ultrapassa o próprio bloco em nenhuma tela, estado ou largura.']),
  ...(erros.length ? ['', '## Cenários que não abriram', '', ...erros.map((e) => `- ${e}`)] : []),
  '',
].join('\n');
fs.writeFileSync(RELATORIO, md);
console.log(`Auditoria de estouro: ${total} estouro(s), ${erros.length} cenário(s) com erro. Relatório: ${RELATORIO}`);
process.exit(total || erros.length ? 1 : 0);
