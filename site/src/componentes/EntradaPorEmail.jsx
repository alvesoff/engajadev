// O que só as telas de senha e de confirmar e-mail usam: o placar da semana que vem do servidor e como um link do e-mail terminou.
// Fica fora de Entrada.jsx para não pesar na primeira carga do site.
import { useEffect, useRef } from 'react';
import Icone from './Icone.jsx';
import { Lugar, PODIO_EXEMPLO } from './Entrada.jsx';
import { Botao, Selo, useVisto } from './ui.jsx';
import { EU, formatar, placarDaSemana } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import '../estilos/entrada-por-email.css';

// Prévia do placar em Recuperar senha e Confirmar e-mail: o pódio da semana (v3), com as 3 primeiras pessoas pelo nome (sem "Você": quem ainda não
// entrou não tem posição). A lista segue a ordem do placar (1º, 2º, 3º) para o leitor de tela; o CSS põe o 1º no meio.
// Todo mundo com o avatar neutro: a foto de quem usa o site não aparece para quem está sem conta.
// Os degraus sobem e os pontos contam quando o pódio aparece. A 3ª é a Ana Souza com os mesmos pontos do Placar.
// O bloco aparece sempre, com os 3 lugares e do mesmo tamanho: com 1 ou 2 pessoas, o lugar vago diz "pode ser você"; sem
// ninguém, mostra o pódio de exemplo. Pessoa inventada aparece sempre com o selo "Exemplo" (o pódio de exemplo e, no modo
// demonstração, as pessoas de dados.js); placar que veio do servidor, com gente de verdade, nunca leva o selo.
// Carregando ou com erro, diz isso: nunca o exemplo, nem que o placar está vazio.
export function PlacarMini() {
  const [ref, visto] = useVisto();
  const { fase, tentar } = useEstadoTela(450, () => servidor.carregarPlacar(), undefined, !API || servidor.placarPronto);
  const carregando = fase === 'carregando';
  const erro = fase === 'erro';
  // modo api sem sessão: só as pessoas do placar real (sem uma linha "Você" vazia)
  const reais = carregando || erro || fase === 'vazio'
    ? []
    : placarDaSemana(EU.semana)
        .filter((l) => !l.p.eu || EU.usuario)
        .map((l) => (l.p.eu ? { ...l, p: { ...EU, cor: 5 } } : l));
  const pronto = !carregando && !erro;
  const mostraExemplo = pronto && (!API || !reais.length);
  const linhas = pronto && !reais.length ? PODIO_EXEMPLO : reais;
  const aviso = !linhas.length;
  return (
    <section ref={ref} className={`placar-mini ${aviso ? 'placar-mini--aviso' : ''} ${visto ? 'visto' : ''}`.trim()} aria-label={mostraExemplo ? 'Placar da semana (exemplo)' : 'Placar da semana'} aria-busy={carregando}>
      <h2 className="rotulo">
        Placar da semana <span className="placar-mini__zera">zera toda segunda</span>
        {mostraExemplo && <> <Selo tipo="vidro">Exemplo</Selo></>}
      </h2>
      <ol className="placar-mini__lista" style={linhas[0] && { '--letras': formatar(linhas[0].pts).length }} aria-hidden={carregando || erro || undefined}>
        {[0, 1, 2].map((i) => (
          <Lugar key={i} i={i} l={linhas[i]} visto={visto} carregando={carregando} erro={erro} />
        ))}
      </ol>
      <div className="placar-mini__aviso" role="status">
        {carregando && 'Carregando o placar…'}
        {mostraExemplo && <span className="sr-only">Placar de exemplo, com pessoas e pontos inventados.{!reais.length && ' Ainda ninguém pontuou nesta semana.'}</span>}
        {erro && (
          <>
            Não deu para carregar o placar.
            <Botao tipo="texto" onClick={tentar}>
              Tentar de novo
            </Botao>
          </>
        )}
      </div>
    </section>
  );
}

const CORES_RESULTADO = {
  ok: { color: 'var(--sucesso)', '--mancha': 'var(--sucesso-fundo)' },
  aviso: { color: 'var(--aviso)', '--mancha': 'var(--aviso-fundo)' },
};

// Como um link do e-mail terminou: deu certo (ok), venceu (aviso) ou veio incompleto. Um título, uma frase e uma ação só.
// O foco vai para o título, para o leitor de tela contar o que mudou.
export function ResultadoEntrada({ tipo = '', icone, titulo, acao, nivel = 1, children }) {
  const Titulo = `h${nivel}`; // na /padrao, um nível abaixo e sem levar o foco
  const ref = useRef(null);
  useEffect(() => {
    if (nivel === 1) ref.current?.focus();
  }, [nivel]);
  return (
    <section className="form-entrada resultado" aria-labelledby="titulo-resultado">
      <span className="estado__icone">
        <span className="estado__icone--mancha" style={CORES_RESULTADO[tipo]}>
          <Icone nome={icone} classe="ic--g" />
        </span>
      </span>
      <div className="pilha pilha--p">
        <Titulo className="titulo" id="titulo-resultado" tabIndex={-1} ref={ref}>
          {titulo}
        </Titulo>
        <p className="apoio" role={tipo === 'ok' ? 'status' : 'alert'}>
          {children}
        </p>
      </div>
      <div style={{ marginTop: 'var(--e-2)' }}>{acao}</div>
    </section>
  );
}
