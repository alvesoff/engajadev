// A raiz do site (/) é a página de quem ainda não tem conta. Quem já entrou neste navegador (sessao.js lembra a conta) vai ao
// Feed antes de qualquer tela ser desenhada: com o servidor lento, espera na casca do Feed; com ele fora do ar, vê o aviso; com
// a sessão vencida, o Entrar. App.jsx importa este arquivo antes de o roteador montar.
import { API } from './fonte.js';
import { contaConectada } from './sessao.js';

if (API && typeof window !== 'undefined' && window.location.pathname === '/' && contaConectada()) window.history.replaceState(null, '', '/feed');
