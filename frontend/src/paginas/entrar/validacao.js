/** Campos vazios do formulário de entrada. */
export const CAMPOS_VAZIOS = { nome: '', usuario: '', email: '', senha: '' };

/** Quais campos cada modo usa, na ordem em que aparecem na tela. */
export const CAMPOS_DO_MODO = {
  entrar: ['email', 'senha'],
  cadastro: ['nome', 'usuario', 'email', 'senha'],
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USUARIO = /^[a-zA-Z0-9_]{3,20}$/;

const REGRAS = {
  nome(v) {
    const nome = v.trim();
    if (!nome) return 'Informe seu nome.';
    if (nome.length < 2 || nome.length > 60) return 'O nome deve ter de 2 a 60 caracteres.';
    return null;
  },
  usuario(v) {
    const usuario = v.trim().replace(/^@/, '');
    if (!usuario) return 'Escolha um @usuário.';
    if (!USUARIO.test(usuario)) return 'O @usuário deve ter de 3 a 20 caracteres, só letras sem acento, números ou _.';
    return null;
  },
  email(v) {
    const email = v.trim();
    if (!email) return 'Informe seu e-mail.';
    if (email.length > 254 || !EMAIL.test(email)) return 'Este e-mail não parece válido. Confira se digitou certo.';
    return null;
  },
  senha(v, modo) {
    if (modo === 'entrar') return v ? null : 'Informe sua senha.';
    if (!v) return 'Crie uma senha.';
    if (v.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
    if (v.length > 128) return 'A senha pode ter no máximo 128 caracteres.';
    return null;
  },
};

/** Confere um campo. Devolve a mensagem de erro ou null. */
export function conferirCampo(nome, valor, modo) {
  return REGRAS[nome](valor ?? '', modo);
}

/**
 * Confere o formulário com as mesmas regras do servidor, para avisar antes de enviar.
 * O servidor confere de novo. Devolve { campo: mensagem } só com os campos errados, na ordem da tela.
 */
export function conferir(modo, campos) {
  const erros = {};
  for (const nome of CAMPOS_DO_MODO[modo]) {
    const msg = conferirCampo(nome, campos[nome], modo);
    if (msg) erros[nome] = msg;
  }
  return erros;
}

/** O que vai para a API em cada modo (nunca manda campos que o modo não usa). */
export function corpoDoEnvio(modo, campos) {
  return Object.fromEntries(CAMPOS_DO_MODO[modo].map((nome) => [nome, nome === 'senha' ? campos[nome] : campos[nome].trim()]));
}
