// Menu da conta, no alto do próprio Perfil e no fim de Minha conta: é por aqui que se chega à conta, aos Termos, à Privacidade e ao Sair.
// No Perfil fica antes do conteúdo, para ninguém ter de passar por uma lista longa de posts até achar o Sair.
import { EU } from '../dados.js';
import { API, servidor } from '../fonte.js';
import Icone from './Icone.jsx';
import { Link } from 'react-router-dom';
import { Botao } from './ui.jsx';
import { Gaveta } from './ui-telas.jsx';

// modo api: encerra a sessão no servidor e volta ao login do zero
const sair = (e) => {
  if (!API) return;
  e.preventDefault();
  servidor.sair();
};

// O mesmo menu, no botão de três linhas do próprio Perfil: uma folha com um destino por linha.
export function MenuPerfil({ onFechar, onCopiar }) {
  const linhas = [
    ['/conta', 'perfil', 'Minha conta'],
    ...(EU.admin ? [['/admin/resgates', 'grade', 'Admin']] : []),
    ['/termos', 'livro', 'Termos de uso'],
    ['/privacidade', 'cadeado', 'Privacidade'],
    ['/entrar', 'sair', 'Sair', sair],
  ];
  return (
    <Gaveta titulo="Menu da conta" onFechar={onFechar} classe="gaveta--folha gaveta--janela" cabeca={<h2 className="subtitulo cresce">Menu</h2>}>
      <ul className="menu-perfil">
        <li>
          <button type="button" onClick={onCopiar}>
            <Icone nome="compartilhar" /> Copiar link do perfil
          </button>
        </li>
        {linhas.map(([para, icone, nome, onClick]) => (
          <li key={para}>
            <Link to={para} onClick={onClick}>
              <Icone nome={icone} /> {nome}
            </Link>
          </li>
        ))}
      </ul>
    </Gaveta>
  );
}

// naConta: em Minha conta, o primeiro botão leva de volta ao perfil
export default function MenuConta({ naConta = false }) {
  return (
    <nav className="menu-conta" aria-label="Sua conta">
      <Botao tipo="secundario" icone="perfil" para={naConta ? `/u/${EU.usuario}` : '/conta'}>
        {naConta ? 'Meu perfil' : 'Minha conta'}
      </Botao>
      {EU.admin && (
        <Botao tipo="secundario" icone="grade" para="/admin/resgates">
          Admin
        </Botao>
      )}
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
