// Admin de regras (os dados são fictícios e ficam só nesta aba; o aviso disso mora no README, não na tela).
// Edita pontos por ação, limites diários, cooldown, limiar do Top geral e prazos de reset,
// com validação por campo e confirmação antes de aplicar. Dados fictícios e locais (dados.js).
import { useState } from 'react';
import { Botao, Campo, Modal, Alerta, Chips } from '../componentes/ui.jsx';
import { REGRAS, FAIXAS_REGRAS, DIAS_SEMANA, formatar, plural, umOuVarios } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { PaginaLista } from '../componentes/Paginas.jsx';

// Cada campo: onde mora em REGRAS, rótulo, unidade, faixa aceita e ajuda.
const GRUPOS = [
  {
    id: 'pontos',
    titulo: 'Pontos por ação',
    apoio: 'Quanto cada ação rende para quem a faz.',
    campos: [
      { caminho: ['pontos', 'curtir'], rotulo: 'Curtir um post', unidade: 'pts', faixa: FAIXAS_REGRAS.pontos },
      { caminho: ['pontos', 'comentar'], rotulo: 'Comentar um post', unidade: 'pts', faixa: FAIXAS_REGRAS.pontos },
      { caminho: ['pontos', 'postar'], rotulo: 'Postar um link', unidade: 'pts', faixa: FAIXAS_REGRAS.pontos },
      { caminho: ['pontos', 'primeiroPost'], rotulo: 'Bônus do 1º post da conta', unidade: 'pts', faixa: FAIXAS_REGRAS.pontos },
    ],
  },
  {
    id: 'limites',
    titulo: 'Limites diários',
    apoio: 'Quantas vezes por dia cada ação ainda rende pontos.',
    campos: [
      { caminho: ['limites', 'curtidas'], rotulo: 'Curtidas por dia', unidade: 'por dia', faixa: FAIXAS_REGRAS.limites },
      { caminho: ['limites', 'comentarios'], rotulo: 'Comentários por dia', unidade: 'por dia', faixa: FAIXAS_REGRAS.limites },
      { caminho: ['limites', 'posts'], rotulo: 'Posts por dia', unidade: 'por dia', faixa: FAIXAS_REGRAS.limites },
    ],
  },
  {
    id: 'cooldown',
    titulo: 'Espera entre ações',
    apoio: 'Tempo mínimo entre duas ações iguais da mesma pessoa.',
    campos: [
      { caminho: ['cooldown', 'comentarioSeg'], rotulo: 'Entre comentários', unidade: 'segundos', faixa: FAIXAS_REGRAS.comentarioSeg },
      { caminho: ['cooldown', 'postMin'], rotulo: 'Entre posts', unidade: 'minutos', faixa: FAIXAS_REGRAS.postMin },
    ],
  },
  {
    id: 'post',
    titulo: 'Campos do post',
    apoio: 'Tamanho máximo do título e da descrição, iguais no Postar link e no Cadastro.',
    campos: [
      { caminho: ['post', 'titulo'], rotulo: 'Título do post', unidade: 'caracteres', faixa: FAIXAS_REGRAS.titulo },
      { caminho: ['post', 'descricao'], rotulo: 'Descrição curta', unidade: 'caracteres', faixa: FAIXAS_REGRAS.descricao },
    ],
  },
  {
    id: 'top',
    titulo: 'Mínimo para entrar no Top geral',
    apoio: 'O mínimo para aparecer no Top geral do Placar.',
    campos: [
      { caminho: ['topGeral', 'minimoPts'], rotulo: 'Pontos totais', unidade: 'pts', faixa: FAIXAS_REGRAS.minimoPts },
      { caminho: ['topGeral', 'minimoPosts'], rotulo: 'Posts publicados', unidade: 'posts', faixa: FAIXAS_REGRAS.minimoPosts },
    ],
  },
];

const CAMPOS = GRUPOS.flatMap((g) => g.campos);
const chave = (c) => c.caminho.join('.');
const ler = (regras, [a, b]) => regras[a][b];
const copiar = (r) => JSON.parse(JSON.stringify(r));
const HORA_OK = /^([01]\d|2[0-3]):[0-5]\d$/;

function validar(rascunho) {
  const erros = {};
  CAMPOS.forEach((c) => {
    const v = rascunho[chave(c)];
    if (v === '' || !/^\d+$/.test(String(v))) erros[chave(c)] = 'Use um número inteiro, sem vírgula.';
    else if (Number(v) < c.faixa.min || Number(v) > c.faixa.max) erros[chave(c)] = `Use um valor entre ${formatar(c.faixa.min)} e ${formatar(c.faixa.max)}.`;
  });
  if (!erros['pontos.comentar'] && !erros['pontos.curtir'] && Number(rascunho['pontos.comentar']) < Number(rascunho['pontos.curtir']))
    erros['pontos.comentar'] = 'Comentar precisa valer pelo menos o mesmo que curtir.';
  if (!HORA_OK.test(rascunho['reset.diario'])) erros['reset.diario'] = 'Use o formato 00:00.';
  if (!HORA_OK.test(rascunho['reset.semanalHora'])) erros['reset.semanalHora'] = 'Use o formato 00:00.';
  return erros;
}

function paraRascunho(regras) {
  const r = Object.fromEntries(CAMPOS.map((c) => [chave(c), String(ler(regras, c.caminho))]));
  r['reset.diario'] = regras.reset.diario;
  r['reset.semanalDia'] = regras.reset.semanalDia;
  r['reset.semanalHora'] = regras.reset.semanalHora;
  return r;
}

// No resumo e na confirmação: só o nome do campo; a unidade vai junto do valor (20 → 25 por dia).
const ROTULOS = {
  ...Object.fromEntries(CAMPOS.map((c) => [chave(c), c.rotulo])),
  'reset.diario': 'Limites do dia zeram às',
  'reset.semanalDia': 'Dia do reset semanal',
  'reset.semanalHora': 'Placar da semana zera às',
};
const UNIDADES = Object.fromEntries(CAMPOS.map((c) => [chave(c), c.unidade]));
// número inteiro com ponto de milhar (100.000); horário e dia ficam como estão
const valorLegivel = (v) => (/^[0-9]+$/.test(String(v)) ? formatar(Number(v)) : v);
const comUnidade = (k, v) => (UNIDADES[k] ? `${valorLegivel(v)} ${UNIDADES[k]}` : valorLegivel(v));

function ListaMudancas({ chaves, base, rascunho }) {
  return (
    <ul className="lista-mudancas">
      {chaves.map((k) => (
        <li key={k}>
          <span className="pessoa__nome">{ROTULOS[k]}</span>
          <span className="mono legenda">
            {valorLegivel(base[k])} → {comUnidade(k, rascunho[k])}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function AdminRegras() {
  const { avisar } = useEstado();
  const [salvas, setSalvas] = useState(() => copiar(REGRAS));
  const [rascunho, setRascunho] = useState(() => paraRascunho(REGRAS));
  const [confirmando, setConfirmando] = useState(false);
  const base = paraRascunho(salvas);
  // A validação roda a cada tecla: valor inválido mostra o erro no campo, não entra no resumo e trava o Aplicar.
  const erros = validar(rascunho);
  const temErro = Object.keys(erros).length > 0;
  const alteradas = Object.keys(rascunho).filter((k) => rascunho[k] !== base[k]);
  const mudancas = alteradas.filter((k) => !erros[k]);
  const podeAplicar = mudancas.length > 0 && !temErro;
  const mudar = (k) => (e) => setRascunho({ ...rascunho, [k]: e.target.value });

  const revisar = () => {
    if (podeAplicar) setConfirmando(true);
  };
  const aplicar = () => {
    const novas = copiar(salvas);
    CAMPOS.forEach((c) => {
      novas[c.caminho[0]][c.caminho[1]] = Number(rascunho[chave(c)]);
    });
    novas.reset = { ...novas.reset, diario: rascunho['reset.diario'], semanalDia: rascunho['reset.semanalDia'], semanalHora: rascunho['reset.semanalHora'] };
    setSalvas(novas);
    setConfirmando(false);
    avisar(`Regras aplicadas · ${plural(mudancas.length, 'mudança', 'mudanças')}`);
  };
  const desfazer = () => setRascunho(base);
  const nErros = Object.keys(erros).length;
  const estadoBarra = temErro
    ? `${umOuVarios(nErros, 'Um valor tem erro', `${nErros} valores têm erro`)}: corrija para aplicar`
    : mudancas.length
      ? `${plural(mudancas.length, 'mudança', 'mudanças')} para revisar`
      : 'Nenhuma mudança';

  return (
    <PaginaLista classe="admin-regras" rotulo="Admin"
        titulo="Regras do jogo"
        apoio="Pontos, limites, espera entre ações, Top geral e reset. Nada muda para a comunidade até você confirmar."
        rotuloLateral="Resumo" lateral={<>
          <section className="card pilha" aria-labelledby="resumo-mudancas">
            <h2 className="rotulo" id="resumo-mudancas">
              Mudanças não aplicadas
            </h2>
            {mudancas.length === 0 ? (
              <p className="legenda">Nenhuma. Edite um valor válido para ver o resumo aqui.</p>
            ) : (
              <ListaMudancas chaves={mudancas} base={base} rascunho={rascunho} />
            )}
            {temErro && (
              <p className="campo__ajuda campo__ajuda--erro">
                {Object.keys(erros).length === 1 ? 'Um valor tem erro e não entra' : `${Object.keys(erros).length} valores têm erro e não entram`} no resumo. Corrija para poder aplicar.
              </p>
            )}
          </section>
          <Alerta tipo="info">Toda mudança vale a partir da confirmação e não mexe em pontos já ganhos.</Alerta>
        </>} depois={<>{confirmando && (
        <Modal titulo="Aplicar as novas regras?" onFechar={() => setConfirmando(false)}>
          <div className="pilha">
            <p className="legenda">
              {plural(mudancas.length, 'mudança vale', 'mudanças valem')} para toda a comunidade a partir de agora. Pontos já ganhos não mudam.
            </p>
            <ListaMudancas chaves={mudancas} base={base} rascunho={rascunho} />
            <div className="acoes-form">
              <Botao tipo="texto" onClick={() => setConfirmando(false)}>
                Cancelar
              </Botao>
              <Botao tipo="primario" icone="check" onClick={aplicar}>
                Aplicar regras
              </Botao>
            </div>
          </div>
        </Modal>
      )}</>}>
<form
          className="pilha pilha--g form-regras"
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
              <div className="tabela-regras">
                {g.campos.map((c) => (
                  <Campo
                    key={chave(c)}
                    id={`regra-${chave(c)}`}
                    rotulo={c.rotulo}
                    emLinha
                    sufixo={c.unidade}
                    inputMode="numeric"
                    value={rascunho[chave(c)]}
                    onChange={mudar(chave(c))}
                    erro={erros[chave(c)]}
                    ajuda={rascunho[chave(c)] !== base[chave(c)] ? `Antes: ${valorLegivel(base[chave(c)])} ${c.unidade}` : `De ${formatar(c.faixa.min)} a ${formatar(c.faixa.max)}`}
                  />
                ))}
              </div>
            </section>
          ))}
          <section className="card pilha" aria-labelledby="grupo-reset">
            <div className="pilha pilha--p">
              <h2 className="subtitulo" id="grupo-reset">
                Prazos de reset
              </h2>
              <p className="legenda">Quando os limites do dia e o placar da semana zeram (horário de {salvas.reset.fuso}). O Top geral não zera.</p>
            </div>
            <div className="tabela-regras">
              <Campo id="regra-reset.diario" emLinha rotulo="Limites do dia zeram às" icone="relogio" inputMode="numeric" placeholder="00:00" value={rascunho['reset.diario']} onChange={mudar('reset.diario')} erro={erros['reset.diario']} />
              <Campo id="regra-reset.semanalHora" emLinha rotulo="Placar da semana zera às" icone="relogio" inputMode="numeric" placeholder="00:00" value={rascunho['reset.semanalHora']} onChange={mudar('reset.semanalHora')} erro={erros['reset.semanalHora']} />
            </div>
            <fieldset className="grupo">
              <legend className="grupo__titulo">Dia do reset semanal</legend>
              <Chips rotulo="Dia do reset semanal" opcoes={DIAS_SEMANA.map((d) => ({ valor: d, nome: d }))} valor={rascunho['reset.semanalDia']} onChange={(d) => setRascunho({ ...rascunho, 'reset.semanalDia': d })} />
            </fieldset>
          </section>
          {/* barra fixa no pé: o "Revisar e aplicar" fica à mão de qualquer campo, sem rolar até o fim */}
          <div className="acoes-form barra-aplicar">
            <p className="barra-aplicar__estado" role="status">
              {estadoBarra}
            </p>
            <div className="barra-aplicar__botoes">
              <Botao tipo="texto" icone="esquerda" onClick={desfazer} disabled={alteradas.length === 0}>
                Desfazer
              </Botao>
              <Botao tipo="primario" type="submit" icone="check" disabled={!podeAplicar}>
                Revisar e aplicar
              </Botao>
            </div>
          </div>
        </form>
</PaginaLista>
  );
}
