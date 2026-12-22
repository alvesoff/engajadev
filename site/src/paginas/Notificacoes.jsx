// Tela de Notificações: o destino do sino no celular e do "Ver todas" do painel.
import { CabecalhoPagina } from '../componentes/ui.jsx';
import { plural } from '../dados.js';
import { ListaNotificacoes, MarcarTodas } from '../componentes/Notificacoes.jsx';
import { useEstado, useEstadoTela } from '../estado.jsx';
import { PaginaConteudo, Voltar } from '../componentes/Paginas.jsx';

export default function Notificacoes() {
  const { naoLidas } = useEstado();
  const { fase, tentar } = useEstadoTela(300);
  // contagem e "Marcar todas" só com a lista na tela: no vazio, no erro e no carregando não há o que marcar
  const comLista = fase === 'pronto';
  return (
    <PaginaConteudo titulo="Notificações" idTitulo="titulo-notificacoes"
        apoio={comLista ? (naoLidas ? `${plural(naoLidas, 'não lida', 'não lidas')}.` : 'Tudo lido por aqui.') : undefined}
        acoes={comLista && <MarcarTodas focar="titulo-notificacoes" />} voltar={<Voltar />} estreita>
<section className="card notificacoes-pagina" aria-label="Lista de notificações">
        <ListaNotificacoes fase={fase} onTentar={tentar} nivel={2} />
      </section>
</PaginaConteudo>
  );
}
