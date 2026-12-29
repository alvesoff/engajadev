// Admin de regras: as mesmas regras do backend (ESQUEMA em backend/src/regras.js), com os mesmos nomes e faixas.
// Edita pontos por ação, limites diários, espera entre ações, campos do post, Top geral e prazos de reset,
// com validação por campo e confirmação antes de aplicar.
// Modo exemplo: valores fictícios que ficam só nesta aba (o aviso disso mora no README, não na tela).
// Modo api: lê e grava em /api/admin/regras (só para contas de admin); o servidor confere tudo de novo.
import { useEffect, useState } from 'react';
import { Botao, Campo, Alerta, Carregando, Erro } from '../componentes/ui.jsx';
import { Modal, Chips } from '../componentes/ui-telas.jsx';
import { REGRAS, FAIXAS_REGRAS, DIAS_SEMANA, formatar, plural, umOuVarios } from '../dados.js';
import { useEstado, useEnvio } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { falhaDoServidor } from '../api.js';
import { useRascunho } from '../sessao.js';
import { PaginaAdmin, soAdmin } from '../componentes/Admin.jsx';
import { useSairSemSalvar } from '../componentes/SairSemSalvar.jsx';
import Icone from '../componentes/Icone.jsx';
import '../estilos/admin-regras.css';

// Cada campo: a chave do backend (grupo.nome), rótulo e unidade. A faixa aceita vem de FAIXAS_REGRAS (a do backend).
const GRUPOS = [
  {
    id: 'pontos',
    titulo: 'Pontos por ação',
    apoio: 'Quanto cada ação rende: para quem curte e comenta, e para quem postou e recebe.',
    campos: [
      { chave: 'pontos.curtir', rotulo: 'Curtir um post', unidade: 'pts' },
      { chave: 'pontos.comentar', rotulo: 'Comentar um post', unidade: 'pts' },
      { chave: 'pontos.curtidaRecebida', rotulo: 'Receber uma curtida', unidade: 'pts' },
      { chave: 'pontos.comentarioRecebido', rotulo: 'Receber um comentário', unidade: 'pts' },
      { chave: 'pontos.publicarPost', rotulo: 'Publicar um post', unidade: 'pts' },
    ],
  },
  {
    id: 'limites',
    titulo: 'Limites diários',
    apoio: 'O máximo por pessoa a cada dia. 0 = sem limite.',
    campos: [
      { chave: 'limites.pontosDiariosEngajador', rotulo: 'Pontos curtindo e comentando', unidade: 'pts por dia' },
      { chave: 'limites.pontosDiariosCriador', rotulo: 'Pontos recebidos nos posts', unidade: 'pts por dia' },
      { chave: 'limites.postsPorDia', rotulo: 'Posts por dia', unidade: 'por dia' },
      { chave: 'limites.comentariosPontuadosPorPost', rotulo: 'Comentários que pontuam por post', unidade: 'por post' },
      { chave: 'limites.denunciasPorDia', rotulo: 'Denúncias por pessoa', unidade: 'por dia' },
      { chave: 'limites.cadastrosPorIpHora', rotulo: 'Contas novas por IP', unidade: 'por hora' },
    ],
  },
  {
    id: 'espera',
    titulo: 'Espera entre ações',
    apoio: 'Tempo mínimo entre duas curtidas ou comentários da mesma pessoa, e o tamanho do comentário que pontua.',
    campos: [
      { chave: 'limites.cooldownSegundos', rotulo: 'Entre curtidas e comentários', unidade: 'segundos' },
      { chave: 'limites.comentarioMinCaracteres', rotulo: 'Comentário que pontua', unidade: 'caracteres' },
    ],
  },
  {
    id: 'texto',
    titulo: 'Campos do post',
    apoio: 'Tamanho máximo do título, da descrição e do comentário, iguais no Postar link e no Cadastro.',
    campos: [
      { chave: 'texto.tituloMax', rotulo: 'Título do post', unidade: 'caracteres' },
      { chave: 'texto.descricaoMax', rotulo: 'Descrição curta', unidade: 'caracteres' },
      { chave: 'texto.comentarioMax', rotulo: 'Comentário', unidade: 'caracteres' },
    ],
  },
  {
    id: 'top',
    titulo: 'Mínimo para entrar no Top geral',
    apoio: 'Quem tem menos pontos que isso não aparece no Top geral do Placar; o placar mostra até o tamanho abaixo.',
    campos: [
      { chave: 'ranking.limiarTopGeral', rotulo: 'Pontos totais', unidade: 'pts' },
      { chave: 'ranking.tamanho', rotulo: 'Pessoas por placar', unidade: 'pessoas' },
    ],
  },
];
const RESET = [
  { chave: 'periodo.inicioSemanaHora', rotulo: 'Placar da semana zera às', unidade: 'h' },
  { chave: 'periodo.fusoHorarioMinutos', rotulo: 'Fuso horário (minutos do UTC)', unidade: 'min' },
];
const DIA = 'periodo.inicioSemanaDia';

const CAMPOS = [...GRUPOS.flatMap((g) => g.campos), ...RESET];
const ler = (regras, k) => regras[k.split('.')[0]][k.split('.')[1]];
// chips de segunda a domingo; o backend conta 0 = domingo, 1 = segunda ... 6 = sábado
const diaDoBackend = (n) => DIAS_SEMANA[(Number(n) + 6) % 7];
const diaParaBackend = (nome) => (DIAS_SEMANA.indexOf(nome) + 1) % 7;

const COMENTARIO_MIN = 'limites.comentarioMinCaracteres';
const COMENTARIO_MAX = 'texto.comentarioMax';

// base = os valores em vigor: numa regra que cruza dois campos, o erro fica no que a pessoa mudou
function validar(rascunho, faixas, base) {
  const erros = {};
  CAMPOS.forEach(({ chave }) => {
    const v = rascunho[chave];
    const [min, max] = faixas[chave];
    if (v === '' || !/^-?\d+$/.test(String(v))) erros[chave] = 'Use um número inteiro, sem vírgula.';
    else if (Number(v) < min || Number(v) > max) erros[chave] = `Use um valor entre ${formatar(min)} e ${formatar(max)}.`;
  });
  if (!erros['pontos.comentar'] && !erros['pontos.curtir'] && Number(rascunho['pontos.comentar']) < Number(rascunho['pontos.curtir']))
    erros['pontos.comentar'] = 'Comentar precisa valer pelo menos o mesmo que curtir.';
  const [min, max] = [COMENTARIO_MIN, COMENTARIO_MAX].map((k) => Number(rascunho[k]));
  if (!erros[COMENTARIO_MIN] && !erros[COMENTARIO_MAX] && min > max) {
    if (rascunho[COMENTARIO_MAX] !== base[COMENTARIO_MAX] && rascunho[COMENTARIO_MIN] === base[COMENTARIO_MIN])
      erros[COMENTARIO_MAX] = `Não pode ser menor que o mínimo para pontuar (${formatar(min)}).`;
    else erros[COMENTARIO_MIN] = `Não pode passar do tamanho máximo do comentário (${formatar(max)}).`;
  }
  return erros;
}

function paraRascunho(regras) {
  const r = Object.fromEntries(CAMPOS.map(({ chave }) => [chave, String(ler(regras, chave))]));
  r[DIA] = diaDoBackend(ler(regras, DIA));
  return r;
}

// No resumo e na confirmação: só o nome do campo; a unidade vai junto do valor (30 → 40 pts por dia).
const ROTULOS = { ...Object.fromEntries(CAMPOS.map((c) => [c.chave, c.rotulo])), [DIA]: 'Dia do reset semanal' };
const UNIDADES = Object.fromEntries(CAMPOS.map((c) => [c.chave, c.unidade]));
// número inteiro com ponto de milhar (100.000); o dia fica como está
const valorLegivel = (v) => (/^-?[0-9]+$/.test(String(v)) ? formatar(Number(v)) : v);
const comUnidade = (k, v) => (UNIDADES[k] ? `${valorLegivel(v)} ${UNIDADES[k]}` : valorLegivel(v));
const copiar = (r) => JSON.parse(JSON.stringify(r));

function ListaMudancas({ chaves, base, rascunho }) {
  return (
    <ul className="lista-mudancas">
      {chaves.map((k) => (
        <li key={k}>
          <span className="pessoa__nome">{ROTULOS[k]}</span>
          <span className="pts legenda">
            {valorLegivel(base[k])} → {comUnidade(k, rascunho[k])}
          </span>
        </li>
      ))}
    </ul>
  );
}

const CABECA = {
  classe: 'admin-regras',
  secao: 'regras',
  titulo: 'Regras do jogo',
  apoio: 'Pontos, limites, espera entre ações, Top geral e reset. Nada muda para a comunidade até você confirmar.',
};

// Teto de um dia: a soma dos dois tetos, uma linha para cada um. Muda enquanto você edita, e a linha editada acende.
// Teto 0 = sem limite (regra do backend): aí a soma também não tem limite.
const ENG = 'limites.pontosDiariosEngajador';
const CRI = 'limites.pontosDiariosCriador';
function TetoDoDia({ rascunho, base }) {
  const n = (k) => Math.max(0, Number(rascunho[k]) || 0);
  const pontos = (v) => (v ? `${formatar(v)} pts` : 'sem limite');
  const linhas = [
    [ENG, 'Curtindo e comentando', n(ENG), rascunho[ENG] !== base[ENG]],
    [CRI, 'Recebendo nos posts', n(CRI), rascunho[CRI] !== base[CRI]],
    ['total', 'Teto num dia', n(ENG) && n(CRI) && n(ENG) + n(CRI), true],
  ];
  return (
    <section className="card card--azul teto-dia" aria-labelledby="teto-dia">
      <h2 className="sr-only" id="teto-dia">
        Teto de pontos num dia
      </h2>
      <dl className="resumo-resgate">
        {linhas.map(([k, nome, valor, acesa]) => (
          <div key={k}>
            <dt>{nome}</dt>
            <dd className={acesa ? 'pts teto-dia__acesa' : 'pts'}>{pontos(valor)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default soAdmin(function AdminRegras() {
  // modo api: as regras salvas e as faixas vêm do servidor (só admin); até chegarem, a tela carrega
  const [carga, setCarga] = useState(API ? { fase: 'carregando' } : { fase: 'pronto', regras: copiar(REGRAS), faixas: FAIXAS_REGRAS });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (!API) return undefined;
    let vivo = true;
    setCarga({ fase: 'carregando' });
    servidor.regrasAdmin().then(
      (r) => vivo && setCarga({ fase: 'pronto', ...r }),
      (e) => vivo && setCarga({ fase: 'erro', erro: e }),
    );
    return () => {
      vivo = false;
    };
  }, [tentativa]);
  if (carga.fase === 'pronto') return <Formulario salvasIniciais={carga.regras} faixas={carga.faixas} />;
  const semAcesso = carga.erro?.status === 401 || carga.erro?.status === 403;
  return (
    <PaginaAdmin {...CABECA}>
      {carga.fase === 'carregando' ? (
        <Carregando texto="Carregando as regras" blocos={2} />
      ) : (
        <Erro
          titulo={semAcesso ? 'Só o time do EngajaDev pode mudar as regras' : 'Não deu para carregar as regras'}
          {...(carga.erro?.status ? { texto: carga.erro.message } : {})}
          onTentar={() => setTentativa((n) => n + 1)}
        />
      )}
    </PaginaAdmin>
  );
});

const SEM_MUDANCA = {};

function Formulario({ salvasIniciais, faixas }) {
  const { avisar } = useEstado();
  const envio = useEnvio();
  const [salvas, setSalvas] = useState(salvasIniciais);
  const [confirmando, setConfirmando] = useState(false);
  const [aplicadas, setAplicadas] = useState(0);
  const base = paraRascunho(salvas);
  // Só os campos mudados: se a sessão vence, eles voltam por cima das regras que valerem na hora.
  const [mudados, setMudados] = useRascunho('admin:regras', SEM_MUDANCA);
  const rascunho = { ...base, ...mudados };
  const setRascunho = (r) => setMudados(Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== base[k])));
  // A validação roda a cada tecla: valor inválido mostra o erro no campo, não entra no resumo e trava o Aplicar.
  const erros = validar(rascunho, faixas, base);
  const temErro = Object.keys(erros).length > 0;
  const alteradas = Object.keys(rascunho).filter((k) => rascunho[k] !== base[k]);
  const mudancas = alteradas.filter((k) => !erros[k]);
  const podeAplicar = mudancas.length > 0 && !temErro;
  const { dialogo } = useSairSemSalvar(alteradas.length > 0, {
    titulo: 'Sair sem aplicar as mudanças?',
    texto: 'O que você mudou nas regras ainda não vale para a comunidade e se perde se você sair.',
    sair: 'Sair sem aplicar',
  });
  const mudar = (k) => (e) => setRascunho({ ...rascunho, [k]: e.target.value });

  const revisar = () => {
    if (podeAplicar) setConfirmando(true);
  };
  const aplicar = () => {
    // o backend recebe só o que mudou, no formato dele: { "pontos.curtir": 2, "periodo.inicioSemanaDia": 1 }
    const corpo = Object.fromEntries(mudancas.map((k) => [k, k === DIA ? diaParaBackend(rascunho[k]) : Number(rascunho[k])]));
    envio.enviar(
      'regras',
      (resposta) => {
        let novas = resposta;
        if (!novas) {
          novas = copiar(salvas);
          Object.entries(corpo).forEach(([k, v]) => {
            novas[k.split('.')[0]][k.split('.')[1]] = v;
          });
        }
        setSalvas(novas);
        setMudados(SEM_MUDANCA);
        setConfirmando(false);
        setAplicadas((n) => n + 1);
        avisar(`Regras aplicadas · ${plural(Object.keys(corpo).length, 'mudança', 'mudanças')}`);
      },
      API ? servidor.salvarRegrasAdmin(corpo) : undefined,
    );
  };
  const desfazer = () => setMudados(SEM_MUDANCA);
  const nErros = Object.keys(erros).length;
  const estadoBarra = temErro
    ? `${umOuVarios(nErros, 'Um valor tem erro', `${nErros} valores têm erro`)}: corrija para aplicar`
    : mudancas.length
      ? `${plural(mudancas.length, 'mudança', 'mudanças')} para revisar`
      : 'Nenhuma mudança';
  // v3: botões redondos de − e + dos dois lados do valor, de 1 em 1, sem sair da faixa aceita
  const passo = (k, d) => () => {
    const [min, max] = faixas[k];
    setRascunho({ ...rascunho, [k]: String(Math.min(max, Math.max(min, (Number(rascunho[k]) || 0) + d))) });
  };
  const botaoPasso = (c, d) => (
    <button type="button" className="passo" aria-label={`${d < 0 ? 'Diminuir' : 'Aumentar'} ${c.rotulo}`} onClick={passo(c.chave, d)}>
      <Icone nome={d < 0 ? 'menos' : 'mais'} />
    </button>
  );
  const campo = (c) => (
    <Campo
      inicio={botaoPasso(c, -1)}
      acao={botaoPasso(c, 1)}
      key={c.chave}
      id={`regra-${c.chave}`}
      rotulo={c.rotulo}
      emLinha
      sufixo={c.unidade}
      inputMode="numeric"
      value={rascunho[c.chave]}
      onChange={mudar(c.chave)}
      erro={erros[c.chave]}
      ajuda={rascunho[c.chave] !== base[c.chave] ? `Antes: ${valorLegivel(base[c.chave])} ${c.unidade}` : `De ${formatar(faixas[c.chave][0])} a ${formatar(faixas[c.chave][1])}`}
    />
  );

  return (
    <PaginaAdmin {...CABECA} versao={aplicadas}
        rotuloLateral="Resumo" lateral={<>
          {/* lista comprida rola dentro do card: a ação embaixo dela nunca sai da tela */}
          <section className="card pilha resumo-mudancas" aria-labelledby="resumo-mudancas" tabIndex={mudancas.length > 3 ? 0 : undefined}>
            <h2 className="rotulo" id="resumo-mudancas">
              Mudanças não aplicadas
            </h2>
            {/* antes da lista: numa janela baixa a barra de ações pode cobrir o fim do cartão, nunca o erro */}
            {temErro && (
              <p className="campo__ajuda campo__ajuda--erro">
                {nErros === 1 ? 'Um valor tem erro e não entra' : `${nErros} valores têm erro e não entram`} no resumo. Corrija para poder aplicar.
              </p>
            )}
            {mudancas.length === 0 ? (
              <p className="legenda">Nenhuma. Edite um valor válido para ver o resumo aqui.</p>
            ) : (
              <ListaMudancas chaves={mudancas} base={base} rascunho={rascunho} />
            )}
            <p className="legenda">Vale a partir da confirmação e não mexe em pontos já ganhos.</p>
          </section>
          {/* presa no pé da tela enquanto há mudança; sem mudança, no fim da página */}
          {/* os dois ficam com aria-disabled, e não disabled: ao desfazer e ao aplicar, o botão que tem o foco se desliga */}
          <div className={`acoes-form barra-aplicar ${alteradas.length ? '' : 'barra-aplicar--parada'}`.trim()}>
            <p className="barra-aplicar__estado" role="status">
              {estadoBarra}
            </p>
            <div className="barra-aplicar__botoes">
              <Botao tipo="texto" onClick={desfazer} aria-disabled={alteradas.length === 0 || undefined}>
                Desfazer
              </Botao>
              <Botao tipo="primario" type="submit" form="form-regras" icone="check" aria-disabled={!podeAplicar || undefined}>
                Revisar e aplicar
              </Botao>
            </div>
          </div>
          <TetoDoDia rascunho={rascunho} base={base} />
        </>} depois={<>{confirmando && (
        <Modal titulo="Aplicar as novas regras?" onFechar={() => setConfirmando(false)}>
          <div className="pilha">
            <p className="legenda">
              {plural(mudancas.length, 'mudança vale', 'mudanças valem')} para toda a comunidade a partir de agora. Pontos já ganhos não mudam.
            </p>
            <ListaMudancas chaves={mudancas} base={base} rascunho={rascunho} />
            {envio.falhou && <Alerta tipo="erro">{envio.recusado?.status < 500 ? envio.recusado.message : `${falhaDoServidor(envio.recusado) || 'A conexão falhou antes da resposta'}. Tente de novo: se já tiver sido feito, nada se repete.`}</Alerta>}
            <div className="acoes-form">
              <Botao tipo="texto" onClick={() => setConfirmando(false)} disabled={envio.enviando}>
                Cancelar
              </Botao>
              <Botao tipo="primario" icone="check" onClick={aplicar} carregando={envio.enviando}>
                {envio.enviando ? 'Aplicando' : 'Aplicar regras'}
              </Botao>
            </div>
          </div>
        </Modal>
      )}{dialogo}</>}>
<form
          className="pilha pilha--g"
          id="form-regras"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            revisar();
          }}
        >
          {GRUPOS.map((g) => (
            <section key={g.id} className="card pilha" aria-labelledby={`grupo-${g.id}`}>
              <div className="pilha pilha--p">
                <h2 className="subtitulo" id={`grupo-${g.id}`}>
                  {g.titulo}
                </h2>
                <p className="legenda">{g.apoio}</p>
              </div>
              <div className="tabela-regras">{g.campos.map(campo)}</div>
            </section>
          ))}
          <section className="card pilha" aria-labelledby="grupo-reset">
            <div className="pilha pilha--p">
              <h2 className="subtitulo" id="grupo-reset">
                Prazos de reset
              </h2>
              <p className="legenda">Quando o placar da semana zera. Os limites do dia zeram à meia-noite, no mesmo fuso (−180 = Brasília). O Top geral não zera.</p>
            </div>
            <div className="tabela-regras">{RESET.map(campo)}</div>
            <fieldset className="grupo">
              <legend className="grupo__titulo">Dia do reset semanal</legend>
              <Chips rotulo="Dia do reset semanal" opcoes={DIAS_SEMANA.map((d) => ({ valor: d, nome: d }))} valor={rascunho[DIA]} onChange={(d) => setRascunho({ ...rascunho, [DIA]: d })} />
            </fieldset>
          </section>
        </form>
</PaginaAdmin>
  );
}
