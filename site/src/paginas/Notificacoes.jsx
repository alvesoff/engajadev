// Tela de Notificações: o destino do sino no celular e do "Ver todas" do painel.
import { CabecalhoPagina } from '../componentes/ui.jsx';
import { plural } from '../dados.js';
import { ListaNotificacoes, MarcarTodas, VoltarNotificacoes } from '../componentes/Notificacoes.jsx';
import { useEstado, useEstadoTela } from '../estado.jsx';

export default function Notificacoes() {
  const { naoLidas } = useEstado();
  const { fase, tentar } = useEstadoTela(300);
  return (
    <div className="conteiner pagina pagina--estreita">
      <VoltarNotificacoes />
      <CabecalhoPagina
        titulo="Notificações"
        apoio={naoLidas ? `${plural(naoLidas, 'não lida', 'não lidas')}. Toque numa notificação para abrir o post ou a tela.` : 'Tudo lido por aqui.'}
        acoes={<MarcarTodas />}
      />
      <section className="card" aria-label="Lista de notificações">
        <ListaNotificacoes fase={fase} onTentar={tentar} />
      </section>
    </div>
  );
}
