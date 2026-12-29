// Admin · Prêmios: tudo o que já entrou no catálogo (o que está fora também) e o formulário de criar e editar, numa gaveta.
// Ao editar vai só o que a pessoa mudou: o estoque da tela pode estar velho se alguém resgatou no meio.
import { useId, useState } from 'react';
import { Botao, Campo, Carregando, Erro, Selo } from '../componentes/ui.jsx';
import { AvisoEnvio, Gaveta, Segmentado, Vazio } from '../componentes/ui-telas.jsx';
import { PaginaAdmin, soAdmin, useListaAdmin } from '../componentes/Admin.jsx';
import { useSairSemSalvar } from '../componentes/SairSemSalvar.jsx';
import { acoesAdmin } from '../admin-acoes.js';
import { falhaDoServidor } from '../api.js';
import { comPts, formatar, plural } from '../dados.js';
import { useEnvio, useEstado } from '../estado.jsx';
import { useRascunho } from '../sessao.js';

// As faixas do backend (validarPremio, em backend/src/premios.js).
const NOME = [3, 80];
const DESCRICAO_MAX = 300;
const MAXIMO = 1000000;
const DIAS_MAX = 30;
const NOVO = { nome: '', descricao: '', custo: '', estoque: '', tipo: 'brinde', diasDestaque: '', ativo: true };

const paraRascunho = (p) => ({ ...p, custo: String(p.custo), estoque: p.estoque === null ? '' : String(p.estoque), diasDestaque: p.diasDestaque === null ? '' : String(p.diasDestaque) });
// Aceita o ponto de milhar que a própria tela escreve ("1.000" = mil). O resto ("1.5", "1,000", "10.00") não vira número: a
// tela pede para corrigir em vez de gravar outro valor.
const numero = (v) => {
  const t = v.trim();
  if (t === '') return null;
  return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(t) ? Number(t.replaceAll('.', '')) : NaN;
};
const paraCorpo = (r) => ({
  nome: r.nome.trim(),
  descricao: r.descricao.trim(),
  custo: numero(r.custo),
  estoque: numero(r.estoque),
  tipo: r.tipo,
  diasDestaque: r.tipo === 'destaque' ? numero(r.diasDestaque) : null,
  ativo: r.ativo,
});
const entre = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
function validar(c) {
  const erros = {};
  if (c.nome.length < NOME[0]) erros.nome = `Use pelo menos ${NOME[0]} letras no nome.`;
  if (!entre(c.custo, 1, MAXIMO)) erros.custo = `Use um número inteiro de 1 a ${formatar(MAXIMO)}.`;
  if (c.estoque !== null && !entre(c.estoque, 0, MAXIMO)) erros.estoque = `Use um número inteiro de 0 a ${formatar(MAXIMO)}, ou deixe vazio.`;
  if (c.tipo === 'destaque' && !entre(c.diasDestaque, 1, DIAS_MAX)) erros.diasDestaque = `Use um número inteiro de 1 a ${DIAS_MAX}.`;
  return erros;
}

function FormPremio({ premio, jaTinha, onFechar, onSalvo }) {
  const envio = useEnvio();
  const idForm = useId();
  const [inicial] = useState(() => (premio ? paraRascunho(premio) : NOVO));
  const [r, setR] = useRascunho(`admin:premio:${premio?.id ?? 'novo'}`, inicial);
  const [erros, setErros] = useState({});
  const mudar = (campo, valor) => {
    setR((x) => ({ ...x, [campo]: valor }));
    setErros((e) => ({ ...e, [campo]: undefined }));
  };
  const corpo = paraCorpo(r);
  const antes = paraCorpo(inicial);
  const mudou = Object.keys(corpo).filter((k) => corpo[k] !== antes[k]);
  const { confirmar, dialogo } = useSairSemSalvar(mudou.length > 0, {
    titulo: 'Sair sem salvar o prêmio?',
    texto: 'O que você escreveu ainda não foi salvo e se perde.',
    sair: 'Sair sem salvar',
  });
  const fechar = () => !envio.enviando && confirmar(onFechar);
  const salvar = (e) => {
    e.preventDefault();
    if (envio.enviando) return;
    const novos = validar(corpo);
    setErros(novos);
    const primeiro = Object.keys(novos)[0];
    if (primeiro) {
      document.getElementById(`premio-${primeiro}`)?.focus();
      return;
    }
    if (premio && !mudou.length) {
      onFechar();
      return;
    }
    const pedido = premio ? acoesAdmin.editarPremio(premio.id, Object.fromEntries(mudou.map((k) => [k, corpo[k]]))) : acoesAdmin.criarPremio(corpo, jaTinha);
    pedido.catch((x) => x.campo && setErros({ [x.campo]: x.message }));
    envio.enviar('premio', onSalvo, pedido);
  };
  // atributos de um campo de texto do formulário
  const campo = (nome) => ({ id: `premio-${nome}`, value: r[nome], onChange: (e) => mudar(nome, e.target.value), erro: erros[nome] });
  return (
    <>
    <Gaveta
      titulo={premio ? `Editar ${premio.nome}` : 'Criar prêmio'}
      classe="gaveta--leve gaveta--folha"
      onFechar={fechar}
      cabeca={<h2 className="subtitulo cresce">{premio ? 'Editar prêmio' : 'Criar prêmio'}</h2>}
      pe={
        <div className="linha entre">
          <Botao tipo="texto" onClick={fechar} disabled={envio.enviando}>
            Cancelar
          </Botao>
          <Botao tipo="primario" type="submit" form={idForm} carregando={envio.enviando}>
            {envio.enviando ? 'Salvando' : premio ? 'Salvar mudanças' : 'Criar prêmio'}
          </Botao>
        </div>
      }
    >
      <form id={idForm} className="pilha detalhe-gaveta" onSubmit={salvar} noValidate>
        {!(envio.recusado && Object.values(erros).some(Boolean)) && (
          <AvisoEnvio
            envio={envio}
            falha={
              envio.incerto
                ? `${falhaDoServidor(envio.causa) || 'A conexão falhou antes da resposta'} e não sabemos se o prêmio foi salvo. Tente de novo: ${premio ? 'salvar outra vez não repete nada' : 'se ele já foi criado, não se repete'}.`
                : `${falhaDoServidor(envio.causa) || 'A conexão falhou'}, mas conferimos: o prêmio ainda não foi salvo. O que você escreveu continua aqui; pode tentar de novo.`
            }
          />
        )}
        <Campo rotulo="Nome" maxLength={NOME[1]} contador={`${r.nome.length}/${NOME[1]}`} {...campo('nome')} />
        <Campo rotulo="Descrição" multilinha rows={3} maxLength={DESCRICAO_MAX} contador={`${r.descricao.length}/${DESCRICAO_MAX}`} {...campo('descricao')} />
        <div className="grupo">
          <span className="campo__rotulo">Tipo</span>
          <Segmentado
            bloco
            rotulo="Tipo do prêmio"
            valor={r.tipo}
            onChange={(v) => mudar('tipo', v)}
            opcoes={[
              { valor: 'brinde', nome: 'Brinde' },
              { valor: 'destaque', nome: 'Post em destaque' },
            ]}
          />
        </div>
        {r.tipo === 'destaque' && <Campo rotulo="Tempo no topo do feed" inputMode="numeric" sufixo="dias" ajuda={`De 1 a ${DIAS_MAX}`} {...campo('diasDestaque')} />}
        <Campo rotulo="Custo" inputMode="numeric" sufixo="pts" {...campo('custo')} />
        <Campo rotulo="Estoque" inputMode="numeric" sufixo="unidades" ajuda={premio ? 'Vazio = sem limite. Se você não mexer, os resgates continuam descontando daqui.' : 'Vazio = sem limite.'} {...campo('estoque')} />
        <label className="caixa-marcar opcao">
          <input type="checkbox" checked={r.ativo} onChange={(e) => mudar('ativo', e.target.checked)} />
          Mostrar no catálogo
        </label>
      </form>
    </Gaveta>
    {dialogo}
    </>
  );
}

const estoqueDe = (p) => (p.estoque === null ? 'sem limite de estoque' : p.estoque === 0 ? 'esgotado' : `${formatar(p.estoque)} em estoque`);

export default soAdmin(function AdminPremios() {
  const { avisar } = useEstado();
  const { fase, dados, mudar, falha, tentar } = useListaAdmin(acoesAdmin.premios);
  const [aberto, setAberto] = useRascunho('admin:premio-aberto', null); // 'novo' ou o prêmio em edição, como estava ao abrir
  const lista = fase === 'vazio' ? [] : dados || [];
  const noAr = lista.filter((p) => p.ativo).length;
  const [feitas, setFeitas] = useState(0);
  const salvo = (p) => {
    setFeitas((n) => n + 1);
    const novo = aberto === 'novo';
    setAberto(null);
    avisar(novo ? `${p.nome} criado` : `${p.nome} atualizado`);
    mudar((l) => (novo ? [p, ...l] : l.map((x) => (x.id === p.id ? p : x))));
  };
  const criar = (
    <Botao tipo="primario" icone="mais" onClick={() => setAberto('novo')}>
      Criar prêmio
    </Botao>
  );
  return (
    <PaginaAdmin
      secao="premios"
      versao={feitas}
      titulo="Cuidar dos prêmios"
      apoio={fase === 'pronto' && lista.length ? `${plural(noAr, 'prêmio', 'prêmios')} no catálogo${noAr < lista.length ? ` · ${lista.length - noAr} fora` : ''}` : 'O que a comunidade pode trocar por pontos.'}
      acoes={lista.length > 0 && criar}
      depois={aberto && <FormPremio premio={aberto === 'novo' ? null : aberto} jaTinha={lista.map((p) => p.id)} onFechar={() => setAberto(null)} onSalvo={salvo} />}
    >
      {fase === 'carregando' && <Carregando texto="Carregando os prêmios" blocos={2} />}
      {fase === 'erro' && <Erro titulo="Não deu para carregar os prêmios" falha={falha} texto="O catálogo não mudou; tente de novo." onTentar={tentar} />}
      {(fase === 'pronto' || fase === 'vazio') &&
        (lista.length === 0 ? (
          <Vazio icone="premio" titulo="Nenhum prêmio ainda" texto="Crie o primeiro para a comunidade ter o que resgatar." acao={criar} />
        ) : (
          <ul className="card lista-div lista-admin" aria-label="Prêmios">
            {lista.map((p) => (
              <li key={p.id} className="linha entre">
                <div className="pilha pilha--p lista-admin__texto">
                  <h2 className="subtitulo">{p.nome}</h2>
                  {p.descricao && <p className="legenda">{p.descricao}</p>}
                  <p className="legenda">
                    <strong>{comPts(p.custo)}</strong> · {estoqueDe(p)}
                    {p.tipo === 'destaque' && ` · ${plural(p.diasDestaque, 'dia', 'dias')} no topo do feed`}
                  </p>
                </div>
                <div className="linha linha--p">
                  {!p.ativo && <Selo tipo="neutro">Fora do catálogo</Selo>}
                  <Botao tipo="secundario" aria-label={`Editar ${p.nome}`} onClick={() => setAberto(p)}>
                    Editar
                  </Botao>
                </div>
              </li>
            ))}
          </ul>
        ))}
    </PaginaAdmin>
  );
});
