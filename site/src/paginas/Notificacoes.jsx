// Tela de Notificações: o destino do sino no celular e do "Ver todas" do painel.
import { useEffect, useRef, useState } from 'react';
import Atalhos from '../componentes/Atalhos.jsx';
import Icone from '../componentes/Icone.jsx';
import { Botao, Vazio } from '../componentes/ui.jsx';
import { EU, comPts, plural } from '../dados.js';
import { ListaNotificacoes, MarcarTodas } from '../componentes/Notificacoes.jsx';
import { useEstado, useEstadoTela } from '../estado.jsx';
import '../estilos/pessoas-preto.css';
import '../estilos/avisos-preto.css';
import { PaginaConteudo, Voltar } from '../componentes/Paginas.jsx';

export default function Notificacoes() {
  const { naoLidas, notificacoes, maisNotificacoes, carregarNotificacoes, saldo } = useEstado();
  const { fase, tentar } = useEstadoTela(300, carregarNotificacoes);
  const [mais, setMais] = useState('pronto'); // 'pronto' | 'carregando' | 'erro'
  const lista = useRef(null);
  const pediu = useRef(null); // { botao, antes }: quem pediu a página seguinte e quantas havia na tela
  // Igual a "Ver mais comentários": o texto do botão não muda e a falha é dita logo embaixo.
  const verMais = (e) => {
    if (mais === 'carregando') return;
    pediu.current = { botao: e.currentTarget, antes: notificacoes.length };
    setMais('carregando');
    carregarNotificacoes(maisNotificacoes).then(() => setMais('pronto'), () => setMais('erro'));
  };
  // Quem pediu continua a leitura na primeira que chegou, a não ser que já tenha ido para outro lugar. Na última página o
  // botão some junto com a chegada da lista, e o foco dele cai no body.
  useEffect(() => {
    const { botao, antes } = pediu.current || {};
    if (!botao || notificacoes.length <= antes) return;
    pediu.current = null;
    if (document.activeElement === (botao.isConnected ? botao : document.body)) lista.current?.querySelectorAll('.notif')[antes]?.focus({ preventScroll: true });
  }, [notificacoes]);
  // contagem e "Marcar todas" só com a lista na tela: no vazio, no erro e no carregando não há o que marcar
  const vazia = fase === 'vazio' || (fase === 'pronto' && !notificacoes.length);
  const comLista = fase === 'pronto' && !vazia;
  return (
    <PaginaConteudo classe="em-preto avisos-preto" titulo="Notificações" idTitulo="titulo-notificacoes"
        apoio={comLista ? (naoLidas ? plural(naoLidas, 'não lida', 'não lidas') : 'Tudo lido por aqui') : undefined}
        acoes={comLista && <MarcarTodas focar="titulo-notificacoes" />} voltar={<Voltar />}>
      {vazia ? (
        <Vazio
          icone="sino"
          titulo="Nenhuma notificação por aqui"
          texto="Poste um link para a comunidade curtir e comentar. O que ele render entra na sua Carteira."
          acao={<Botao tipo="primario" icone="link" para="/postar">Postar link</Botao>}
        >
          <Atalhos
            solta
            rotulo="Enquanto isso, acompanhe"
            itens={[
              { para: '/carteira', icone: 'coracao', nome: 'O que seus posts receberam', legenda: 'Curtidas e comentários, no extrato da Carteira' },
              { para: '/placar', icone: 'placar', nome: 'Sua posição na semana', legenda: EU.lugar ? `${EU.lugar}º entre os engajadores` : 'Curta e comente para entrar no placar' },
              { para: '/premios', icone: 'premio', nome: 'Prêmios para o seu saldo', legenda: saldo === null ? 'Veja o que dá para trocar' : `Você tem ${comPts(saldo)} para trocar` },
            ]}
          />
        </Vazio>
      ) : (
        <section className="pilha notificacoes-pagina" aria-label="Lista de notificações" ref={lista}>
          <ListaNotificacoes fase={fase} onTentar={tentar} nivel={2} />
          {comLista && maisNotificacoes && (
            <div className="pilha pilha--p notificacoes-pagina__mais">
              <Botao tipo="secundario" icone={mais === 'erro' ? 'recarregar' : 'sino'} carregando={mais === 'carregando'} aria-describedby={mais === 'erro' ? 'erro-mais-notif' : undefined} onClick={verMais}>
                Ver mais notificações
              </Botao>
              {mais === 'erro' && (
                <p className="campo__ajuda campo__ajuda--erro" id="erro-mais-notif" role="alert">
                  <Icone nome="alerta" classe="ic--p" />
                  <span>Não deu para carregar mais notificações. Tente de novo.</span>
                </p>
              )}
            </div>
          )}
        </section>
      )}
    </PaginaConteudo>
  );
}
