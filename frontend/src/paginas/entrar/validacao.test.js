import { describe, expect, it } from 'vitest';
import { CAMPOS_VAZIOS, conferir, corpoDoEnvio } from './validacao.js';

const cadastroOk = { nome: 'Ana Teste', usuario: '@ana_teste', email: 'ana@exemplo.com', senha: 'senha-de-teste' };

describe('conferir', () => {
  it('no modo entrar só cobra e-mail e senha, na ordem da tela', () => {
    expect(Object.keys(conferir('entrar', CAMPOS_VAZIOS))).toEqual(['email', 'senha']);
  });

  it('no modo cadastro cobra os quatro campos', () => {
    expect(Object.keys(conferir('cadastro', CAMPOS_VAZIOS))).toEqual(['nome', 'usuario', 'email', 'senha']);
  });

  it('aceita um cadastro válido (o @ do usuário é opcional)', () => {
    expect(conferir('cadastro', cadastroOk)).toEqual({});
  });

  it('explica cada regra com uma mensagem clara', () => {
    const e = conferir('cadastro', { nome: 'A', usuario: 'a b', email: 'ana@', senha: 'curta' });
    expect(e).toEqual({
      nome: 'O nome deve ter de 2 a 60 caracteres.',
      usuario: 'O @usuário deve ter de 3 a 20 caracteres, só letras sem acento, números ou _.',
      email: 'Este e-mail não parece válido. Confira se digitou certo.',
      senha: 'A senha precisa ter pelo menos 8 caracteres.',
    });
  });

  it('ao entrar não aplica a regra de tamanho da senha (quem decide é o servidor)', () => {
    expect(conferir('entrar', { ...CAMPOS_VAZIOS, email: 'ana@exemplo.com', senha: '123' })).toEqual({});
  });
});

describe('corpoDoEnvio', () => {
  it('ao entrar manda só e-mail e senha', () => {
    expect(corpoDoEnvio('entrar', { ...cadastroOk, email: ' ana@exemplo.com ' })).toEqual({
      email: 'ana@exemplo.com',
      senha: 'senha-de-teste',
    });
  });

  it('não mexe nos espaços da senha', () => {
    expect(corpoDoEnvio('entrar', { ...CAMPOS_VAZIOS, email: 'a@b.co', senha: ' com espaço ' }).senha).toBe(' com espaço ');
  });
});
