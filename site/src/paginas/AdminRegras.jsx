// Admin de regras (PROVISÓRIO: o Penpot final desta tela ainda não existe).
// Edita pontos por ação, limites diários, cooldown, limiar do Top geral e prazos de reset,
// com validação por campo e confirmação antes de aplicar. Dados fictícios e locais (dados.js).
import { useState } from 'react';
import { Botao, Campo, CabecalhoPagina, Provisorio, Modal, Alerta, Chips } from '../componentes/ui.jsx';
import { REGRAS, FAIXAS_REGRAS, DIAS_SEMANA } from '../dados.js';
import { useEstado } from '../estado.jsx';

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
      { caminho: ['pontos', 'primeiroPost'], rotulo: 'Bônus do primeiro post', unidade: 'pts', faixa: FAIXAS_REGRAS.pontos },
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
    titulo: 'Cooldown',
    apoio: 'Tempo mínimo entre duas ações iguais da mesma pessoa.',
    campos: [
      { caminho: ['cooldown', 'comentarioSeg'], rotulo: 'Entre comentários', unidade: 'segundos', faixa: FAIXAS_REGRAS.comentarioSeg },
      { caminho: ['cooldown', 'postMin'], rotulo: 'Entre posts', unidade: 'minutos', faixa: FAIXAS_REGRAS.postMin },
    ],
  },
  {
    id: 'top',
    titulo: 'Limiar do Top geral',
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
    else if (Number(v) < c.faixa.min || Number(v) > c.faixa.max) erros[chave(c)] = `Use um valor entre ${c.faixa.min} e ${c.faixa.max}.`;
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

const ROTULOS = {
  ...Object.fromEntries(CAMPOS.map((c) => [chave(c), `${c.rotulo} (${c.unidade})`])),
  'reset.diario': 'Reset diário',
  'reset.semanalDia': 'Dia do reset semanal',
  'reset.semanalHora': 'Hora do reset semanal',
};

export default function AdminRegras() {
  const { avisar } = useEstado();
  const [salvas, setSalvas] = useState(() => copiar(REGRAS));
  const [rascunho, setRascunho] = useState(() => paraRascunho(REGRAS));
  const [erros, setErros] = useState({});
  const [confirmando, setConfirmando] = useState(false);
  const base = paraRascunho(salvas);
  const mudancas = Object.keys(rascunho).filter((k) => rascunho[k] !== base[k]);
  const mudar = (k) => (e) => setRascunho({ ...rascunho, [k]: e.target.value });

  const revisar = () => {
    const n = validar(rascunho);
    setErros(n);
    const primeiro = Object.keys(n)[0];
    if (primeiro) document.getElementById(`regra-${primeiro}`)?.focus();
    else setConfirmando(true);
  };
  const aplicar = () => {
    const novas = copiar(salvas);
    CAMPOS.forEach((c) => {
      novas[c.caminho[0]][c.caminho[1]] = Number(rascunho[chave(c)]);
    });
    novas.reset = { ...novas.reset, diario: rascunho['reset.diario'], semanalDia: rascunho['reset.semanalDia'], semanalHora: rascunho['reset.semanalHora'] };
    setSalvas(novas);
    setConfirmando(false);
    avisar(`Regras aplicadas · ${mudancas.length} ${mudancas.length === 1 ? 'mudança' : 'mudanças'}`);
  };
  const desfazer = () => {
    setRascunho(base);
    setErros({});
  };

  return (
    <div className="conteiner pagina">
      <CabecalhoPagina
        rotulo="Admin"
        titulo="Regras do jogo"
        apoio="Pontos, limites, cooldown, Top geral e reset. Nada muda para a comunidade até você confirmar."
        acoes={
          <Botao tipo="primario" icone="check" onClick={revisar} disabled={mudancas.length === 0}>
            Revisar e aplicar
          </Botao>
        }
      />
      <Provisorio>
        <strong>Admin provisório.</strong> A versão final desta tela ainda vai sair do Penpot. Valores fictícios, salvos só nesta aba.
      </Provisorio>
      <div className="grade-lateral">
        <form
          className="pilha pilha--g"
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
              <div className="grade-regras">
                {g.campos.map((c) => (
                  <Campo
                    key={chave(c)}
                    id={`regra-${chave(c)}`}
                    rotulo={c.rotulo}
                    inputMode="numeric"
                    value={rascunho[chave(c)]}
                    onChange={mudar(chave(c))}
                    erro={erros[chave(c)]}
                    ajuda={rascunho[chave(c)] !== base[chave(c)] ? `Antes: ${base[chave(c)]} ${c.unidade}` : `${c.unidade} · de ${c.faixa.min} a ${c.faixa.max}`}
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
              <p className="legenda">Quando os limites do dia e o Placar da semana voltam a zero (horário de {salvas.reset.fuso}). O Top geral não zera.</p>
            </div>
            <div className="grade-regras">
              <Campo id="regra-reset.diario" rotulo="Limites do dia zeram às" icone="relogio" inputMode="numeric" placeholder="00:00" value={rascunho['reset.diario']} onChange={mudar('reset.diario')} erro={erros['reset.diario']} />
              <Campo id="regra-reset.semanalHora" rotulo="Placar da semana zera às" icone="relogio" inputMode="numeric" placeholder="00:00" value={rascunho['reset.semanalHora']} onChange={mudar('reset.semanalHora')} erro={erros['reset.semanalHora']} />
            </div>
            <fieldset className="grupo">
              <legend className="campo__rotulo">Dia do reset semanal</legend>
              <Chips rotulo="Dia do reset semanal" opcoes={DIAS_SEMANA.map((d) => ({ valor: d, nome: d }))} valor={rascunho['reset.semanalDia']} onChange={(d) => setRascunho({ ...rascunho, 'reset.semanalDia': d })} />
            </fieldset>
          </section>
          <div className="acoes-form">
            <Botao tipo="texto" icone="esquerda" onClick={desfazer} disabled={mudancas.length === 0}>
              Desfazer mudanças
            </Botao>
            <Botao tipo="primario" type="submit" icone="check" disabled={mudancas.length === 0}>
              Revisar e aplicar
            </Botao>
          </div>
        </form>
        <aside className="pilha pilha--g" aria-label="Resumo">
          <section className="card pilha" aria-labelledby="resumo-mudancas">
            <h2 className="rotulo" id="resumo-mudancas">
              Mudanças não aplicadas
            </h2>
            {mudancas.length === 0 ? (
              <p className="legenda">Nenhuma. Edite um valor para ver o resumo aqui.</p>
            ) : (
              <ul className="lista-mudancas">
                {mudancas.map((k) => (
                  <li key={k}>
                    <span className="pessoa__nome">{ROTULOS[k]}</span>
                    <span className="mono legenda">
                      {base[k]} → {rascunho[k]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Alerta tipo="info">Toda mudança vale a partir da confirmação e não mexe em pontos já ganhos.</Alerta>
        </aside>
      </div>
      {confirmando && (
        <Modal titulo="Aplicar as novas regras?" onFechar={() => setConfirmando(false)}>
          <div className="pilha">
            <p className="legenda">
              {mudancas.length} {mudancas.length === 1 ? 'mudança vale' : 'mudanças valem'} para toda a comunidade a partir de agora. Pontos já ganhos não mudam.
            </p>
            <ul className="lista-mudancas">
              {mudancas.map((k) => (
                <li key={k}>
                  <span className="pessoa__nome">{ROTULOS[k]}</span>
                  <span className="mono legenda">
                    {base[k]} → {rascunho[k]}
                  </span>
                </li>
              ))}
            </ul>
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
      )}
    </div>
  );
}
