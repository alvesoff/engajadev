// Reprova quando o texto dos Termos ou da Privacidade muda e a data continua a mesma: quem aceitou a versão anterior
// apareceria como se tivesse aceitado a nova. Roda no CI de todo pull request e com "npm run termos".
// "npm run termos -- --registrar" anota a versão que vai ao ar (docs/lancamento.md, passo 6).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** O que está errado, ou null. `registro` é a última versão anotada; `atual`, a do código. */
export function problema(registro, atual) {
  if (atual.impressao === registro.impressao && atual.versao === registro.versao) return null;
  if (atual.versao === registro.versao) return `O texto mudou, mas a data continua ${atual.versao}. Mude ATUALIZADO e TERMOS_VERSAO e rode "npm run termos -- --registrar".`;
  if (atual.versao < registro.versao) return `A data ${atual.versao} é mais antiga que a última registrada (${registro.versao}).`;
  return `A versão ${atual.versao} ainda não foi registrada. Rode "npm run termos -- --registrar".`;
}

async function versaoAtual() {
  globalThis.__CONTATO_EMAIL__ = ''; // o e-mail vem do ambiente: preencher ou trocar não muda a versão
  const { TERMOS, PRIVACIDADE } = await import('../src/textos-legais.js');
  const termos = fs.readFileSync(new URL('../../backend/src/termos.js', import.meta.url), 'utf8');
  return {
    versao: termos.match(/TERMOS_VERSAO = '(\d{4}-\d{2}-\d{2})'/)[1],
    impressao: createHash('sha256').update(JSON.stringify([TERMOS, PRIVACIDADE])).digest('hex'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const REGISTRO = fileURLToPath(new URL('./termos-registrados.json', import.meta.url));
  const registro = JSON.parse(fs.readFileSync(REGISTRO, 'utf8'));
  const atual = await versaoAtual();
  if (process.argv.includes('--registrar') && atual.versao > registro.versao) {
    fs.writeFileSync(REGISTRO, `${JSON.stringify(atual, null, 2)}\n`);
    console.log(`Versão ${atual.versao} registrada.`);
  } else {
    const erro = problema(registro, atual);
    if (erro) console.error(erro);
    else console.log(`Termos e Privacidade: o texto é o da versão ${atual.versao}.`);
    process.exitCode = erro ? 1 : 0;
  }
}
