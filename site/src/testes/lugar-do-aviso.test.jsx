// O aviso temporário (toast) não cobre o que a pessoa pode tocar: fica embaixo e, se ali há um botão, sobe só o que falta.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useEffect } from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { ProvedorEstado, useEstado } from '../estado.jsx';
import { Avisos } from '../componentes/Moldura.jsx';
import { quantoSubir } from '../componentes/lugar-do-aviso.js';

const r = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const AVISO = r(100, 700, 200, 50);

describe('Quanto o aviso sobe', () => {
  it('sem nada embaixo dele, ou com o botão ao lado, fica no lugar de sempre', () => {
    expect(quantoSubir(AVISO, [])).toBe(0);
    expect(quantoSubir(AVISO, [r(0, 710, 90, 30), r(320, 710, 60, 30), r(120, 640, 60, 44), r(120, 750, 60, 44)])).toBe(0);
  });
  it('em cima de um botão, para logo acima dele, com uma folga', () => {
    expect(quantoSubir(AVISO, [r(120, 720, 80, 44)])).toBe(700 - (720 - 58));
  });
  it('se acima há outro botão, procura o próximo lugar em que não cobre nenhum', () => {
    const controles = [r(120, 720, 80, 44), r(120, 640, 80, 44), r(120, 500, 80, 44)];
    const topo = AVISO.top - quantoSubir(AVISO, controles);
    expect(topo).toBe(640 - 58);
    for (const c of controles) expect(c.bottom <= topo || c.top >= topo + 50).toBe(true);
  });
  it('sem lugar livre de tudo (celular deitado), deixa livre o botão, mesmo por cima do campo', () => {
    const deitado = r(100, 240, 200, 50);
    const campo = r(100, 40, 200, 180);
    const comentar = { ...r(220, 230, 80, 44), botao: true };
    const topo = deitado.top - quantoSubir(deitado, [campo, comentar]);
    expect(topo).toBe(230 - 58);
  });
  it('sem lugar nenhum dentro da tela, não sai do lugar', () => {
    expect(quantoSubir(r(100, 60, 200, 50), [{ ...r(120, 50, 80, 44), botao: true }])).toBe(0);
  });
});

function Tela() {
  const { avisar } = useEstado();
  useEffect(() => avisar('Comentário publicado', 3), [avisar]);
  return (
    <>
      <a href="/p/1" data-r="0,300,390,460">Capa</a>
      <button data-r="110,720,80,44">Responder</button>
      <button data-r="110,650,80,44" data-cortado>Atrás do campo</button>
      <Avisos />
    </>
  );
}
const deTexto = (t) => r(...t.split(',').map(Number));

describe('O aviso na tela', () => {
  let rolou;
  beforeEach(() => {
    vi.useFakeTimers();
    rolou = 0;
    window.innerHeight = 844;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
      if (this.matches('.avisos')) return r(AVISO.left, AVISO.top + (parseFloat(this.style.translate.split(' ')[1]) || 0), AVISO.width, AVISO.height);
      const q = this.dataset?.r ? deTexto(this.dataset.r) : r(0, 0, 0, 0);
      return r(q.left, q.top - rolou, q.width, q.height);
    });
    document.elementsFromPoint = (x, y) => [document.querySelector('.avisos'), ...[...document.querySelectorAll('button[data-r]:not([data-cortado])')].filter((e) => { const q = e.getBoundingClientRect(); return x >= q.left && x <= q.right && y >= q.top && y <= q.bottom; }), document.body];
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete document.elementsFromPoint;
  });
  const lugar = () => document.querySelector('.avisos').style.translate;

  it('nasce acima do Responder; a capa, que é um link grande, e o botão cortado pela rolagem não contam', () => {
    render(<ProvedorEstado><Tela /></ProvedorEstado>);
    expect(document.querySelector('.aviso').textContent).toContain('Comentário publicado');
    expect(lugar()).toBe('0 -38px');
  });
  it('conferir de novo com tudo parado não o devolve para cima do botão', () => {
    render(<ProvedorEstado><Tela /></ProvedorEstado>);
    act(() => vi.advanceTimersByTime(200));
    fireEvent.scroll(document);
    act(() => vi.advanceTimersByTime(200));
    expect(lugar()).toBe('0 -38px');
  });
  it('quando a rolagem para, volta ao lugar de sempre se nada está embaixo; e some do jeito de antes', () => {
    render(<ProvedorEstado><Tela /></ProvedorEstado>);
    rolou = 300;
    fireEvent.scroll(document);
    expect(lugar()).toBe('0 -38px');
    act(() => vi.advanceTimersByTime(200));
    expect(lugar()).toBe('');
    act(() => vi.advanceTimersByTime(3200));
    expect(document.querySelector('.aviso')).toBeNull();
  });
});
