// Tela de Notificações: o destino do sino no celular e do "Ver todas" do painel.
import Atalhos from '../componentes/Atalhos.jsx';
import { Botao, Vazio } from '../componentes/ui.jsx';
import { EU, comPts, plural } from '../dados.js';
import { ListaNotificacoes, MarcarTodas } from '../componentes/Notificacoes.jsx';
import { useEstado, useEstadoTela } from '../estado.jsx';
import { PaginaConteudo, Voltar } from '../componentes/Paginas.jsx';

export default function Notificacoes() {
  const { naoLidas, notificacoes, saldo } = useEstado();
  const { fase, tentar } = useEstadoTela(300);
  // contagem e "Marcar todas" só com a lista na tela: no vazio, no erro e no carregando não há o que marcar
  const vazia = fase === 'vazio' || (fase === 'pronto' && !notificacoes.length);
  const comLista = fase === 'pronto' && !vazia;
  return (
    <PaginaConteudo titulo="Notificações" idTitulo="titulo-notificacoes"
        apoio={comLista ? (naoLidas ? `${plural(naoLidas, 'não lida', 'não lidas')}.` : 'Tudo lido por aqui.') : undefined}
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
        <section className="card notificacoes-pagina" aria-label="Lista de notificações">
          <ListaNotificacoes fase={fase} onTentar={tentar} nivel={2} />
        </section>
      )}
    </PaginaConteudo>
  );
}
