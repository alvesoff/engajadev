// Admin · Atender resgates: a fila dos brindes pedidos, com o total por atender e o contato de quem pediu.
// Entregue e cancelado não têm volta, então os dois pedem confirmação. A lista vem em páginas ("Ver mais resgates").
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Botao, Carregando, Erro } from '../componentes/ui.jsx';
import { Chips, Confirmar, Vazio } from '../componentes/ui-telas.jsx';
import { PaginaAdmin, soAdmin, useListaAdmin } from '../componentes/Admin.jsx';
import { acoesAdmin, dataHora } from '../admin-acoes.js';
import { comPts, formatar, umOuVarios } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { useDepoisDeDesenhar } from '../depois-de-desenhar.js';

const FILTROS = [
  { valor: 'pendente', nome: 'Por atender' },
  { valor: 'entregue', nome: 'Entregues' },
  { valor: 'cancelado', nome: 'Cancelados' },
];
const VAZIOS = {
  pendente: ['Nenhum resgate por atender', 'Quando alguém resgatar um brinde, o pedido aparece aqui.'],
  entregue: ['Nenhum resgate entregue ainda', 'Os brindes marcados como entregues ficam aqui.'],
  cancelado: ['Nenhum resgate cancelado', 'Os pedidos cancelados ficam aqui.'],
};

export default soAdmin(function AdminResgates() {
  const { avisar } = useEstado();
  const [status, setStatus] = useState('pendente');
  const { fase, dados, mudar, falha, tentar } = useListaAdmin(() => acoesAdmin.resgates({ status }), status);
  const [pendentes, setPendentes] = useState();
  const [escolha, setEscolha] = useState(null); // { resgate, novo: 'entregue' | 'cancelado' }
  const [buscandoMais, setBuscandoMais] = useState(false);
  const total = dados?.pendentes ?? pendentes;
  const lista = fase === 'vazio' ? [] : dados?.resgates || [];

  const trocar = (novo) => {
    setPendentes(total); // o número do título continua enquanto a outra lista chega
    setStatus(novo);
  };
  const verMais = () => {
    setBuscandoMais(true);
    acoesAdmin
      .resgates({ status, antes: dados.proximo })
      .then(
        (r) => mudar((d) => ({ ...r, resgates: [...d.resgates, ...r.resgates] })),
        (e) => avisar(e.message, null, { erro: true, acao: { rotulo: 'Tentar de novo', onClick: verMais } }),
      )
      .finally(() => setBuscandoMais(false));
  };
  const fechar = () => setEscolha(null);
  // o pedido atendido some com o botão que tinha o foco: ele vai para o que ficou no lugar (ou o anterior) e, sem nenhum, para o filtro
  const itens = useRef(null);
  const filtros = useRef(null);
  const depoisDeDesenhar = useDepoisDeDesenhar();
  const focar = (achar) => depoisDeDesenhar(() => achar()?.focus({ preventScroll: true }));
  const focarFiltro = () => focar(() => filtros.current?.querySelector('[aria-pressed="true"]'));
  const feito = () => {
    const { resgate, novo } = escolha;
    fechar();
    avisar(novo === 'entregue' ? `${resgate.premio.nome} entregue` : `Resgate cancelado: ${comPts(resgate.custo)} de volta para ${resgate.usuario.nome}`);
    // acabou a página e ainda há pedidos por atender: busca os próximos
    const i = dados.resgates.indexOf(resgate);
    if (dados.resgates.length === 1) focarFiltro();
    else focar(() => itens.current?.children[i] || itens.current?.children[i - 1]);
    if (dados.resgates.length === 1 && dados.proximo) return tentar();
    return mudar((d) => ({ ...d, pendentes: d.pendentes - 1, resgates: d.resgates.filter((r) => r.id !== resgate.id) }));
  };
  const jaAtendido = (e) => {
    fechar();
    avisar(e.message, null, { erro: true });
    focarFiltro();
    tentar();
  };

  return (
    <PaginaAdmin
      secao="resgates"
      titulo="Atender resgates"
      apoio="Combine a entrega por e-mail e marque aqui quando o brinde chegar."
      acoes={
        fase !== 'vazio' &&
        total !== undefined && (
          <p className="equacao__termo">
            <b>{formatar(total)}</b>
            <span>{umOuVarios(total, 'resgate por atender', 'resgates por atender')}</span>
          </p>
        )
      }
      depois={
        escolha && (
          <Confirmar
            {...(escolha.novo === 'entregue'
              ? { titulo: 'Marcar como entregue?', rotulo: 'Marcar como entregue', fazendo: 'Marcando' }
              : { titulo: 'Cancelar este resgate?', rotulo: 'Cancelar resgate', fazendo: 'Cancelando', tipo: 'perigo' })}
            acao={() => acoesAdmin.atender(escolha.resgate.id, escolha.novo)}
            conferir={(causa) => acoesAdmin.conferirAtendido(escolha.resgate.id, escolha.novo, causa)}
            onFeito={feito}
            onMudou={jaAtendido}
            onFechar={fechar}
          >
            <p className="pessoa__nome">
              {escolha.resgate.premio.nome}, de {escolha.resgate.usuario.nome}
            </p>
            <p className="legenda">
              {escolha.novo === 'entregue' ? 'O pedido sai da fila.' : `${comPts(escolha.resgate.custo)} voltam para o saldo de ${escolha.resgate.usuario.nome} e o brinde volta para o estoque.`} Não dá para desfazer.
            </p>
          </Confirmar>
        )
      }
    >
      <div ref={filtros}>
        <Chips rotulo="Situação dos resgates" opcoes={FILTROS} valor={status} onChange={trocar} />
      </div>
      {fase === 'carregando' && <Carregando texto="Carregando os resgates" blocos={2} />}
      {fase === 'erro' && <Erro titulo="Não deu para carregar os resgates" falha={falha} texto="Nenhum pedido mudou; tente de novo." onTentar={tentar} />}
      {(fase === 'pronto' || fase === 'vazio') &&
        (lista.length === 0 ? (
          <Vazio icone="premio" titulo={VAZIOS[status][0]} texto={VAZIOS[status][1]} />
        ) : (
          <>
            <ul className="card lista-div lista-admin" aria-label={FILTROS.find((f) => f.valor === status).nome} ref={itens}>
              {lista.map((r) => (
                <li key={r.id} tabIndex={-1} className="linha entre">
                  <div className="pilha pilha--p lista-admin__texto">
                    <h2 className="subtitulo">{r.premio.nome}</h2>
                    <p className="legenda">
                      <Link className="link-toque" to={`/u/${r.usuario.usuario}`}>
                        {r.usuario.nome}
                      </Link>{' '}
                      · {comPts(r.custo)} · pedido em {dataHora(r.criadoEm)}
                    </p>
                    <a className="link-toque legenda" href={`mailto:${r.usuario.email}`}>
                      {r.usuario.email}
                    </a>
                  </div>
                  {status === 'pendente' && (
                    <div className="linha linha--p">
                      <Botao tipo="texto" classe="btn--texto-sem-linha" aria-label={`Cancelar o resgate de ${r.premio.nome}, de ${r.usuario.nome}`} onClick={() => setEscolha({ resgate: r, novo: 'cancelado' })}>
                        Cancelar
                      </Botao>
                      <Botao tipo="secundario" icone="check" aria-label={`Marcar como entregue: ${r.premio.nome}, de ${r.usuario.nome}`} onClick={() => setEscolha({ resgate: r, novo: 'entregue' })}>
                        Marcar como entregue
                      </Botao>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {dados.proximo && (
              <Botao tipo="secundario" classe="lista-admin__mais" onClick={verMais} carregando={buscandoMais} disabled={buscandoMais}>
                {buscandoMais ? 'Carregando' : 'Ver mais resgates'}
              </Botao>
            )}
          </>
        ))}
    </PaginaAdmin>
  );
});
