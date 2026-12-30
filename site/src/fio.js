// O balanço do fio de Entrar: ele se curva onde o mouse passa (ou onde a pessoa toca) e volta ao lugar. Baixado depois que o fio acaba de andar
// (MolduraEntrar.jsx); sem este arquivo, o fio fica inteiro e parado. Nada roda com o fio parado, e em descanso o desenho é o do SVG, que
// acompanha sozinho o tamanho da janela. Escondida a aba, o navegador para os quadros.
const PERTO = 40; // a distância, em px, em que o mouse alcança o fio
const FORCA = 34; // o quanto ele sai do lugar, no máximo
const VAO = 38; // o comprimento da onda
const DURA = 1.1; // em segundos
const [LARGO, ALTO] = [1440, 280]; // o viewBox

// Os cantos do desenho: só M, L e H.
const cantosDe = (d) => {
  let y;
  return [...d.matchAll(/[MLH]([-\d. ]+)/g)].map(([, n]) => {
    const [a, b = y] = n.split(' ').map(Number);
    y = b;
    return [a, b];
  });
};

export default function fio(svg) {
  let traco, desenho, caixa, pontos, total; // o traço que aparece, o desenho dele e os pontos por onde passa, em px
  let toques = [];
  let quadro = 0;
  let antes, rato;
  let ultimo = 0;
  // já andou: solta a camada do andar, e mudar a largura da janela não o faz andar de novo
  Object.assign(svg.style, { animation: 'none', willChange: 'auto', overflow: 'visible' });

  const medir = () => {
    const nova = svg.getBoundingClientRect();
    const mesma = caixa?.width === nova.width && caixa.left === nova.left;
    caixa = nova;
    if (mesma) return;
    parar();
    traco = [...svg.children].find((p) => getComputedStyle(p).display !== 'none');
    desenho = traco.getAttribute('d');
    const cantos = cantosDe(desenho).map(([x, y]) => [(x * nova.width) / LARGO, (y * nova.height) / ALTO]);
    cantos[0][0] = Math.max(cantos[0][0], -nova.left - 4); // da borda da janela em diante
    pontos = [{ x: cantos[0][0], y: cantos[0][1], s: 0, nx: 0, ny: -1, canto: true }];
    total = 0;
    cantos.slice(1).forEach(([x, y], i) => {
      const [a, b] = cantos[i];
      const q = Math.hypot(x - a, y - b);
      const n = Math.max(1, Math.round(q / 4));
      for (let k = 1; k <= n; k += 1) pontos.push({ x: a + ((x - a) * k) / n, y: b + ((y - b) * k) / n, s: total + (q * k) / n, nx: (y - b) / q, ny: (a - x) / q, canto: k === n });
      total += q;
    });
  };

  const parar = () => {
    cancelAnimationFrame(quadro);
    quadro = 0;
    toques = [];
    traco?.setAttribute('d', desenho);
  };

  const passo = (agora) => {
    const dt = Math.min(0.04, (agora - antes) / 1000);
    antes = agora;
    toques = toques.filter((t) => (t.idade += dt) < DURA);
    if (!toques.length) return parar();
    const fim = pontos.at(-1).x;
    let d = '';
    for (const p of pontos) {
      let e = 0;
      for (const t of toques) {
        const u = (p.s - t.s) / VAO;
        if (u > -3 && u < 3) e += Math.exp(-u * u - 4 * t.idade) * Math.cos(24 * t.idade) * t.forca;
      }
      if (!e && !p.canto) continue;
      e = Math.max(-FORCA, Math.min(FORCA, e)) * Math.min(1, (total - p.s) / 60); // a ponta junto do pódio não sai do lugar
      let dx = p.nx * e;
      if (dx > 0) dx /= 1 + dx / (fim - p.x + 0.01); // e nada passa dela: o fio nunca entra atrás do pódio
      d += `${d ? 'L' : 'M'}${(((p.x + dx) * LARGO) / caixa.width).toFixed(1)} ${(((p.y + p.ny * e) * ALTO) / caixa.height).toFixed(1)}`;
    }
    traco.setAttribute('d', d);
    quadro = requestAnimationFrame(passo);
  };

  const encosta = (e) => {
    if (e.pointerType === 'touch' && e.type !== 'click') return; // o dedo que rola a página não o balança: só a batida, que a rolagem não dispara
    const veio = rato;
    rato = { x: e.clientX, y: e.clientY };
    const v = veio ? Math.hypot(rato.x - veio.x, rato.y - veio.y) : 14;
    if (e.timeStamp - ultimo < 45 || v < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    medir();
    let perto = PERTO;
    let s;
    for (const p of pontos) {
      const q = Math.hypot(p.x + caixa.left - rato.x, p.y + caixa.top - rato.y);
      if (q < perto) [perto, s] = [q, p.s];
    }
    if (s === undefined) return;
    ultimo = e.timeStamp;
    toques = [...toques.slice(-9), { s, forca: (veio && rato.y > veio.y ? -1 : 1) * Math.min(FORCA, 12 + v), idade: 0 }];
    if (quadro) return;
    antes = performance.now();
    quadro = requestAnimationFrame(passo);
  };
  // presos à tela, e não à janela: saem com ela
  const tela = svg.closest('.entrar');
  tela.addEventListener('pointermove', encosta, { passive: true });
  tela.addEventListener('click', encosta);
}
