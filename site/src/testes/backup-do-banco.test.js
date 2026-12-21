// Backup e restauração do Postgres (scripts/backup-banco.sh e restaurar-banco.sh). Rodam com pg_dump/pg_restore de mentira no PATH:
// o teste confere o que os scripts pedem a eles, sem precisar de um banco.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const raiz = path.resolve(__dirname, '../../..');
const SEGREDO = 'postgres://usuario:SENHA-SECRETA@banco.exemplo:5432/engajadev';
const temBash = spawnSync('bash', ['-c', 'echo ok']).stdout?.toString().trim() === 'ok';
const doBash = (p) => p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);

let pasta;
let falsos;
beforeAll(() => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'engajadev-backup-'));
  falsos = path.join(pasta, 'bin');
  fs.mkdirSync(falsos);
  // pg_dump de mentira: grava o que recebeu e cria o arquivo pedido em --file
  fs.writeFileSync(
    path.join(falsos, 'pg_dump'),
    '#!/usr/bin/env bash\necho "$@" > "$FALSO_LOG.dump"\nwhile [ $# -gt 0 ]; do if [ "$1" = "--file" ]; then echo conteudo > "$2"; fi; shift; done\n',
    { mode: 0o755 },
  );
  fs.writeFileSync(path.join(falsos, 'pg_restore'), '#!/usr/bin/env bash\necho "$@" >> "$FALSO_LOG.restore"\n', { mode: 0o755 });
});
afterAll(() => fs.rmSync(pasta, { recursive: true, force: true }));

function rodar(script, args, env) {
  const log = path.join(pasta, `log-${Math.random().toString(36).slice(2)}`);
  const r = spawnSync('bash', [doBash(path.join(raiz, 'scripts', script)), ...args], {
    env: { ...process.env, PATH: `${doBash(falsos)}:${process.env.PATH}`, FALSO_LOG: doBash(log), DATABASE_URL: '', CONFIRMO_APAGAR: '', ...env },
    encoding: 'utf8',
  });
  const ler = (ext) => (fs.existsSync(log + ext) ? fs.readFileSync(log + ext, 'utf8') : '');
  return { ...r, saida: `${r.stdout}${r.stderr}`, dump: ler('.dump'), restore: ler('.restore') };
}

describe.skipIf(!temBash)('backup do banco', () => {
  it('sem DATABASE_URL não roda e explica onde achar', () => {
    const r = rodar('backup-banco.sh', [path.join(pasta, 'a')], {});
    expect(r.status).toBe(1);
    expect(r.saida).toMatch(/DATABASE_URL.*painel da Render/);
    expect(r.dump).toBe('');
  });

  it('gera um .dump com data na pasta pedida, confere se abre e nunca mostra o endereço do banco', () => {
    const destino = path.join(pasta, 'backups');
    const r = rodar('backup-banco.sh', [doBash(destino)], { DATABASE_URL: SEGREDO });
    expect(r.status).toBe(0);
    const arquivos = fs.readdirSync(destino);
    expect(arquivos).toHaveLength(1);
    expect(arquivos[0]).toMatch(/^engajadev-\d{8}-\d{6}\.dump$/);
    expect(r.dump).toContain('--format=custom');
    expect(r.dump).toContain('--no-owner');
    expect(r.restore).toContain('--list'); // conferiu que o arquivo abre
    expect(r.saida).toMatch(/Backup pronto/);
    expect(r.saida).not.toContain('SENHA-SECRETA');
    expect(r.saida).not.toContain('banco.exemplo');
  });

  it('se o pg_dump falhar, não deixa arquivo pela metade', () => {
    fs.writeFileSync(path.join(falsos, 'pg_dump'), '#!/usr/bin/env bash\nwhile [ $# -gt 0 ]; do if [ "$1" = "--file" ]; then echo meio > "$2"; fi; shift; done\nexit 1\n', { mode: 0o755 });
    const destino = path.join(pasta, 'falha');
    const r = rodar('backup-banco.sh', [doBash(destino)], { DATABASE_URL: SEGREDO });
    expect(r.status).not.toBe(0);
    expect(fs.readdirSync(destino)).toEqual([]);
  });
});

describe.skipIf(!temBash)('restaurar o banco', () => {
  const dump = () => {
    const f = path.join(pasta, 'engajadev-teste.dump');
    fs.writeFileSync(f, 'x');
    return doBash(f);
  };

  it('pede o arquivo, o banco de destino e a confirmação de que vai apagar', () => {
    expect(rodar('restaurar-banco.sh', [], { DATABASE_URL: SEGREDO, CONFIRMO_APAGAR: 'sim' }).status).toBe(1);
    expect(rodar('restaurar-banco.sh', [dump()], {}).saida).toMatch(/DATABASE_URL/);
    const sem = rodar('restaurar-banco.sh', [dump()], { DATABASE_URL: SEGREDO });
    expect(sem.status).toBe(1);
    expect(sem.saida).toMatch(/CONFIRMO_APAGAR=sim/);
    expect(sem.restore).toBe('');
  });

  it('com tudo certo, restaura numa transação só e para no primeiro erro, sem mostrar o endereço', () => {
    const r = rodar('restaurar-banco.sh', [dump()], { DATABASE_URL: SEGREDO, CONFIRMO_APAGAR: 'sim' });
    expect(r.status).toBe(0);
    for (const opcao of ['--clean', '--if-exists', '--single-transaction', '--exit-on-error', '--no-owner']) expect(r.restore).toContain(opcao);
    expect(r.restore).toContain('engajadev-teste.dump');
    expect(r.saida).not.toContain('SENHA-SECRETA');
  });
});

describe('arquivos de backup', () => {
  it('a pasta backups/ fica fora do git', () => {
    expect(fs.readFileSync(path.join(raiz, '.gitignore'), 'utf8')).toMatch(/^backups\/$/m);
  });
});
