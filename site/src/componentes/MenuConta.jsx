// Menu da conta, no alto do próprio Perfil e no fim de Minha conta: é por aqui que se chega à conta, aos Termos, à Privacidade e ao Sair.
// No Perfil fica antes do conteúdo, para ninguém ter de passar por uma lista longa de posts até achar o Sair.
import { EU } from '../dados.js';
import { API, servidor } from '../fonte.js';
import { Botao } from './ui.jsx';

// naConta: em Minha conta, o primeiro botão leva de volta ao perfil
export default function MenuConta({ naConta = false }) {
  // modo api: encerra a sessão no servidor e volta ao login do zero
  const sair = (e) => {
    if (!API) return;
    e.preventDefault();
    servidor.sair();
  };
  return (
    <nav className="menu-conta" aria-label="Sua conta">
      <Botao tipo="secundario" icone="perfil" para={naConta ? `/u/${EU.usuario}` : '/conta'}>
        {naConta ? 'Meu perfil' : 'Minha conta'}
      </Botao>
      <Botao tipo="secundario" icone="livro" para="/termos">
        Termos
      </Botao>
      <Botao tipo="secundario" icone="cadeado" para="/privacidade">
        Privacidade
      </Botao>
      <Botao tipo="secundario" icone="sair" para="/entrar" onClick={sair}>
        Sair
      </Botao>
    </nav>
  );
}
