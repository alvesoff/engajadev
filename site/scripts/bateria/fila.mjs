// A fila da bateria: roda várias tarefas ao mesmo tempo sem passar do número de processos combinado.
import os from 'node:os';

/** 70% dos processadores deste PC, para sobrar máquina para quem está usando. */
export const processosDestePC = (total = os.availableParallelism()) => Math.max(1, Math.floor(total * 0.7));

/** Primeiro o que falhou há menos tempo e mais vezes; depois, o que demora mais (assim o fim não fica esperando um arquivo longo). */
export function ordenar(tarefas, historico = {}) {
  const de = (t) => historico[t.id] ?? {};
  return [...tarefas].sort((a, b) => (de(b).falhas ?? 0) - (de(a).falhas ?? 0) || (de(b).ms ?? b.ms ?? Infinity) - (de(a).ms ?? a.ms ?? Infinity) || a.id.localeCompare(b.id));
}

/** A nota de falhas de uma tarefa depois desta rodada: falhar soma 1 e passar corta pela metade, até sumir. */
export const notaDeFalhas = (antes = 0, falhou) => (falhou ? antes + 1 : antes < 0.2 ? 0 : antes / 2);

/**
 * Roda as tarefas na ordem dada. Cada uma ocupa `peso` lugares dos `lugares`; quando a próxima não cabe, passa na frente a
 * primeira que couber. `depende` são ids que precisam terminar bem antes; se um deles falhar, a tarefa não roda e sai como falha.
 * `juntas` limita quantas de um mesmo tipo andam ao mesmo tempo.
 */
export async function rodarFila(tarefas, { lugares, juntas = {}, rodar }) {
  const espera = [...tarefas];
  const resultados = new Map();
  const rodando = new Map();
  let ocupados = 0;
  const cabe = (t) =>
    ocupados + Math.min(t.peso, lugares) <= lugares &&
    (t.depende ?? []).every((id) => resultados.has(id)) &&
    [...rodando.values()].filter((r) => r.tipo === t.tipo).length < (juntas[t.tipo] ?? Infinity);
  while (espera.length || rodando.size) {
    for (let i = espera.findIndex(cabe); i >= 0; i = espera.findIndex(cabe)) {
      const [t] = espera.splice(i, 1);
      const faltou = (t.depende ?? []).find((id) => !resultados.get(id).ok);
      if (faltou) {
        resultados.set(t.id, { ok: false, naoRodou: true, ms: 0, falhas: [{ falhou: t.id, erro: `não rodou: ${faltou} falhou antes` }] });
        continue;
      }
      ocupados += Math.min(t.peso, lugares);
      const fim = rodar(t)
        .catch((e) => ({ ok: false, ms: 0, falhas: [{ falhou: t.id, erro: String(e?.message ?? e) }] }))
        .then((r) => {
          resultados.set(t.id, r);
          ocupados -= Math.min(t.peso, lugares);
          rodando.delete(t.id);
        });
      rodando.set(t.id, { tipo: t.tipo, fim });
    }
    if (rodando.size) await Promise.race([...rodando.values()].map((r) => r.fim));
    else if (espera.length) throw new Error(`Tarefas que dependem de algo que não existe: ${espera.map((t) => t.id).join(', ')}`);
  }
  return resultados;
}
