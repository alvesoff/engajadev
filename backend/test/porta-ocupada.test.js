// Porta ocupada: a API tem de avisar e sair com erro, para a hospedagem (ou quem abriu o terminal) saber que ela não subiu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('porta ocupada: diz o motivo e sai com erro, sem dizer que subiu', { timeout: 60_000 }, async () => {
  const outro = createServer();
  await new Promise((ok) => outro.listen(0, ok));
  const { port } = outro.address();
  const pasta = mkdtempSync(path.join(tmpdir(), 'engajadev-porta-'));
  const { PATH, SystemRoot, TEMP, TMP } = process.env;
  const api = spawn(process.execPath, ['src/index.js'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { PATH, SystemRoot, TEMP, TMP, PORT: String(port), PGLITE_DIR: path.join(pasta, 'banco'), EMAIL_TRANSPORTE: 'console' },
  });
  let log = '';
  for (const s of [api.stdout, api.stderr]) s.on('data', (d) => (log += d));
  const saiu = new Promise((ok) => api.once('close', ok));
  try {
    const depressa = new Promise((ok) => setTimeout(ok, 40_000, 'continua viva').unref());
    assert.equal(await Promise.race([saiu, depressa]), 1, log);
    assert.match(log, new RegExp(`a API não subiu: a porta ${port} já está em uso`));
    assert.doesNotMatch(log, /EngajaDev API na porta/);
  } finally {
    if (api.exitCode === null) api.kill();
    await saiu;
    await new Promise((ok) => outro.close(ok));
    rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
