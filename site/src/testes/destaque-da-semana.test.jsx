// Post Destaque no modo exemplo: a mesma regra do backend. Curtida e comentário do próprio autor não contam.
import { describe, it, expect, afterEach } from 'vitest';
import { POSTS, COMENTARIOS, EXTRATO } from '../dados.js';
import { postDestaque } from '../post-destaque.js';

const originais = [...POSTS];
const usar = (...posts) => POSTS.splice(0, POSTS.length, ...posts);
const post = (id, autor, curtidas, comentarios, quando = 'há 2 h') => ({ id, autor, quando, titulo: id, curtidas, comentarios });
const deQuem = (...autores) => autores.map((autor) => ({ autor, quando: 'há 1 h', texto: 'Oi' }));

afterEach(() => {
  usar(...originais);
  delete COMENTARIOS.a;
  delete COMENTARIOS.b;
  EXTRATO[0].itens = EXTRATO[0].itens.filter((i) => i.post !== 'a');
});

describe('Destaque da semana ignora o próprio autor', () => {
  it('comentário do autor não escolhe, e a contagem do post continua a real', () => {
    COMENTARIOS.a = deQuem('biaramos', 'biaramos', 'biaramos');
    usar(post('a', 'biaramos', 1, 3), post('b', 'caiomendes', 2, 0));
    expect(postDestaque().post.id).toBe('b');
    usar(post('a', 'biaramos', 3, 3), post('b', 'caiomendes', 2, 0));
    expect(postDestaque().post).toMatchObject({ id: 'a', curtidas: 3, comentarios: 3 });
  });

  it('comentário do autor não desempata: vale o de outra pessoa', () => {
    COMENTARIOS.a = deQuem('biaramos', 'biaramos');
    COMENTARIOS.b = deQuem('dudaalves');
    usar(post('a', 'biaramos', 2, 2, 'há 5 h'), post('b', 'caiomendes', 1, 1));
    expect(postDestaque().post.id).toBe('b');
  });

  it('só com curtida e comentário da própria pessoa, não há destaque', () => {
    COMENTARIOS.a = deQuem('eu');
    EXTRATO[0].itens = [...EXTRATO[0].itens, { tipo: 'curtida', post: 'a', pts: 0 }];
    usar(post('a', 'anasouza', 1, 1));
    expect(postDestaque()).toBeNull();
  });
});
