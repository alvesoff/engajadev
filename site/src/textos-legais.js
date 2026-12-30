// Pontos em aberto dos Termos de uso e as datas das duas páginas: edite só aqui, elas leem deste arquivo.
// Cada valor entra no meio de uma frase pronta de paginas/Legal.jsx (a frase está no comentário). Troque o texto
// entre aspas inteiro, com os parênteses, e não ponha ponto final: a frase já tem.
// O passo a passo está em docs/lancamento.md, passo 6.
import { CONTATO_EMAIL } from './contato.js';

// Termos, "Sua conta": Idade mínima para criar conta: ___.
export const IDADE_MINIMA = '(a definir)';

// Termos, "Contato": Dúvidas sobre estes termos: ___.
// O e-mail não se escreve aqui: preencha VITE_CONTATO_EMAIL na Vercel. O texto entre aspas só aparece sem ela.
export const CANAL_DE_CONTATO = CONTATO_EMAIL || '(canal de contato a definir)';

// A Privacidade não tem ponto em aberto: só diz o que o site já faz. O e-mail de contato entra nela sozinho quando VITE_CONTATO_EMAIL
// existe; sem ele, a frase não aparece.

// Data no fim de cada página: o dia em que o texto dela mudou. As duas são separadas.
// A dos Termos muda junto com TERMOS_VERSAO em backend/src/termos.js (o mesmo dia, no formato 2026-12-18), e aí todo mundo
// precisa aceitar de novo. A da Privacidade muda sozinha e não pede novo aceite.
export const TERMOS_ATUALIZADOS = '18 de dezembro de 2026';
export const PRIVACIDADE_ATUALIZADA = '30 de dezembro de 2026';
