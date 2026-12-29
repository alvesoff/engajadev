// Moldura das telas de administrador: título, as quatro seções no mesmo lugar e a porta fechada para quem não administra.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Botao } from './ui.jsx';
import { Segmentado, Vazio } from './ui-telas.jsx';
import { PaginaConteudo, PaginaLista } from './ModelosDePagina.jsx';
import { API } from '../fonte.js';
import { useEstadoTela } from '../estado.jsx';
import { acoesAdmin, podeAdministrar } from '../admin-acoes.js';
import '../estilos/admin.css';

const SECOES = [
  ['resgates', 'Resgates'],
  ['denuncias', 'Denúncias'],
  ['premios', 'Prêmios'],
  ['regras', 'Regras'],
];

// Quem não administra não vê a tela nem faz pedido nenhum às rotas de admin (o servidor também recusa: 403).
export const soAdmin = (Tela) =>
  function TelaDeAdmin() {
    if (podeAdministrar()) return <Tela />;
    return (
      <PaginaConteudo coluna>
        <Vazio nivel={1} icone="cadeado" titulo="Esta página é só de quem administra" texto="Sua conta não tem esse acesso." acao={<Botao tipo="primario" para="/feed">Voltar ao feed</Botao>} />
      </PaginaConteudo>
    );
  };

// secao: qual das quatro está aberta. Fora dos Resgates (que já mostram o total no título), a seção diz quantos esperam.
// versao: a tela soma 1 a cada ação feita, e o número é buscado de novo (outra pessoa pode ter pedido ou atendido no meio).
export function PaginaAdmin({ secao, versao = 0, children, ...resto }) {
  const [pendentes, setPendentes] = useState(0);
  useEffect(() => {
    if (secao === 'resgates') return undefined;
    let vivo = true;
    acoesAdmin.resgates({ status: 'pendente', limite: 1 }).then((r) => vivo && setPendentes(r.pendentes), () => {});
    return () => {
      vivo = false;
    };
  }, [secao, versao]);
  return (
    <PaginaLista
      coluna
      rotulo="Admin"
      barra={
        <Segmentado
          rotulo="Seções do Admin"
          valor={secao}
          opcoes={SECOES.map(([valor, nome]) => ({ valor, para: `/admin/${valor}`, nome: valor === 'resgates' && secao !== valor && pendentes ? `${nome} (${pendentes})` : nome }))}
        />
      }
      {...resto}
    >
      {children}
    </PaginaLista>
  );
}

// Lista de uma tela de admin. chave: o que muda a busca (o filtro). dados = null até chegar a resposta dessa chave.
export function useListaAdmin(buscar, chave = '') {
  const [resposta, setResposta] = useState(null);
  const vez = useRef(0);
  const carregar = () => {
    vez.current += 1;
    const minha = vez.current;
    return buscar().then((dados) => minha === vez.current && setResposta({ chave, dados }));
  };
  const { fase, falha, tentar } = useEstadoTela(0, carregar, chave);
  useEffect(() => {
    if (!API) carregar();
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const dados = resposta?.chave === chave ? resposta.dados : null;
  const mudar = useCallback((f) => setResposta((r) => r && { ...r, dados: f(r.dados) }), []);
  return { fase: fase === 'pronto' && !dados ? 'carregando' : fase, dados, mudar, falha, tentar };
}
