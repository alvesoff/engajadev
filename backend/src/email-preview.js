/**
 * npm run email:preview: grava cada e-mail (HTML e texto puro) numa pasta temporária para abrir no navegador.
 * Não envia nada e não usa chave de serviço nenhum. Opcional: o primeiro argumento é a pasta de saída.
 */
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { emailsDeExemplo } from './emails-exemplos.js';

const pasta = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), 'engajadev-emails-'));
mkdirSync(pasta, { recursive: true });
const indice = [];
for (const [nome, msg] of Object.entries(emailsDeExemplo())) {
  writeFileSync(join(pasta, `${nome}.html`), msg.html);
  writeFileSync(join(pasta, `${nome}.txt`), `Assunto: ${msg.assunto}\nPara: ${msg.para}\n\n${msg.texto}\n`);
  indice.push(`<li><a href="${nome}.html">${msg.assunto}</a> (<a href="${nome}.txt">texto puro</a>)</li>`);
}
writeFileSync(join(pasta, 'index.html'), `<!doctype html><meta charset="utf-8"><title>E-mails do EngajaDev</title><ul>\n${indice.join('\n')}\n</ul>\n`);
console.log(`Prévia gravada em ${pasta}\nAbra: ${pathToFileURL(join(pasta, 'index.html')).href}`);
