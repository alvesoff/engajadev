import { useLocation } from 'react-router-dom';
import Atalhos, { ATALHOS } from '../componentes/Atalhos.jsx';
import { EU } from '../dados.js';
import { Botao } from '../componentes/ui.jsx';
import { PaginaConteudo } from '../componentes/ModelosDePagina.jsx';
import { PaginaEntrada, Voltar } from '../componentes/Paginas.jsx';
import '../estilos/nao-encontrada.css';

// As telas que abrem sem conta
const ABERTAS = [
  { para: '/cadastro', icone: 'perfil', nome: 'Criar conta', legenda: 'Para postar, curtir, comentar e ganhar pontos' },
  { para: '/esqueci-senha', icone: 'cadeado', nome: 'Esqueci a senha', legenda: 'Você recebe um link por e-mail para criar outra' },
  { para: '/termos', icone: 'livro', nome: 'Termos de uso', legenda: 'As regras para usar o EngajaDev' },
  { para: '/privacidade', icone: 'olho', nome: 'Política de privacidade', legenda: 'O que guardamos, o que fica público e como apagar' },
];

// semConta (modo api, sem sessão): no arranjo das telas de entrada, com o caminho para entrar. "Voltar" só quando há tela anterior.
// A lista ao lado só aparece onde cabem duas partes (nao-encontrada.css).
export default function NaoEncontrada({ semConta = false }) {
  const { pathname } = useLocation();
  if (semConta) {
    return (
      <PaginaEntrada>
        <div className="form-entrada">
          <div className="pilha pilha--p">
            <h1 className="titulo">Essa página não existe</h1>
            <p className="apoio">Confira o endereço ou entre na sua conta para ver o feed.</p>
          </div>
          <Botao tipo="turquesa" bloco para="/entrar">
            Entrar
          </Botao>
          {window.history.length > 1 && <Voltar />}
        </div>
        <div className="nao-encontrada__abertas">
          <Atalhos rotulo="Talvez você procurasse" itens={ABERTAS} />
        </div>
      </PaginaEntrada>
    );
  }
  // Feed e Placar já são os botões do alto: a lista traz as outras telas
  const outras = [
    { para: '/postar', icone: 'mais', nome: 'Postar', legenda: 'Divulgue o link de um post seu' },
    { para: `/u/${EU.usuario}`, icone: 'perfil', nome: 'Meu perfil', legenda: 'Seus posts e sua posição na semana' },
    ...ATALHOS.filter((x) => !['/feed', '/placar'].includes(x.para)),
  ];
  return (
    <PaginaConteudo
      coluna
      classe="nao-encontrada"
      titulo="Essa página não existe"
      apoio={<>Você abriu <b>{pathname}</b>. Pode ser um link antigo ou uma letra trocada.</>}
      acoes={
        <>
          <Botao tipo="secundario" icone="placar" para="/placar">Ver placar</Botao>
          <Botao tipo="primario" para="/feed">Ir para o feed</Botao>
        </>
      }
    >
      <Atalhos rotulo="Talvez você procurasse" itens={outras} />
    </PaginaConteudo>
  );
}
