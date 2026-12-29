// Backup e restauração do Postgres (scripts/backup-banco.sh e restaurar-banco.sh). Rodam com pg_dump, pg_restore e psql de mentira no PATH:
// o teste confere o que os scripts pedem a eles, sem precisar de um banco. Com um Postgres de verdade: backend/test/restaurar.test.js.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const raiz = path.resolve(__dirname, '../../..');
const SEGREDO = 'postgres://usuario:SENHA-SECRETA@banco.exemplo:5432/engajadev';
const AMBIENTE = 'banco.exemplo|5432|usuario|SENHA-SECRETA|engajadev||';
const temBash = spawnSync('bash', ['-c', 'echo ok']).stdout?.toString().trim() === 'ok';
const doBash = (p) => p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);

// Cada caso abre dezenas de processos do bash. Sozinho leva cerca de 1 s; com o PC cheio já levou 17 s, e o limite padrão de 5 s
// media o PC, não o script. Quem prende um script que travou é o prazo de rodar(), menor que o do teste, para o erro dizer qual foi.
const PRAZO = 50_000;
vi.setConfig({ testTimeout: PRAZO + 10_000 });

let pasta;
let falsos;
beforeAll(() => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'engajadev-backup-'));
  falsos = path.join(pasta, 'bin');
  fs.mkdirSync(falsos);
  // pg_dump de mentira: grava o que recebeu e cria o arquivo pedido em --file
  fs.writeFileSync(
    path.join(falsos, 'pg_dump'),
    '#!/usr/bin/env bash\necho "$@" > "$FALSO_LOG.dump"\necho "$PGHOST|$PGPORT|$PGUSER|$PGPASSWORD|$PGDATABASE|$PGSSLMODE|${DATABASE_URL:-}" > "$FALSO_LOG.amb"\nwhile [ $# -gt 0 ]; do if [ "$1" = "--file" ]; then echo conteudo > "$2"; fi; shift; done\n',
    { mode: 0o755 },
  );
  fs.writeFileSync(path.join(falsos, 'pg_restore'), '#!/usr/bin/env bash\necho "$@" >> "$FALSO_LOG.restore"\necho "$PGHOST|$PGPORT|$PGUSER|$PGPASSWORD|$PGDATABASE|$PGSSLMODE|${DATABASE_URL:-}" >> "$FALSO_LOG.ambr"\n', { mode: 0o755 });
  // psql de mentira: guarda os argumentos e o SQL, e responde com duas contas excluídas
  fs.writeFileSync(
    path.join(falsos, 'psql'),
    '#!/usr/bin/env bash\necho "$@" > "$FALSO_LOG.psql"\ncat > "$FALSO_LOG.sql"\nif [ -n "${PSQL_FALHA:-}" ]; then echo "psql: sem conexao" >&2; exit 2; fi\necho \'{"id":1,"criado_em":5,"excluido_em":9}\'\necho \'{"id":2,"criado_em":6,"excluido_em":10}\'\n',
    { mode: 0o755 },
  );
});
afterAll(() => fs.rmSync(pasta, { recursive: true, force: true }));

function rodar(script, args, env) {
  const log = path.join(pasta, `log-${Math.random().toString(36).slice(2)}`);
  const r = spawnSync('bash', [doBash(path.join(raiz, 'scripts', script)), ...args], {
    env: { ...process.env, PATH: `${doBash(falsos)}:${process.env.PATH}`, FALSO_LOG: doBash(log), DATABASE_URL: '', CONFIRMO_APAGAR: '', ...env },
    encoding: 'utf8',
    timeout: PRAZO,
    killSignal: 'SIGKILL',
  });
  if (r.error) throw new Error(`${script} não terminou: ${r.error.message}`);
  const ler = (ext) => (fs.existsSync(log + ext) ? fs.readFileSync(log + ext, 'utf8') : '');
  return { ...r, saida: `${r.stdout}${r.stderr}`, dump: ler('.dump'), restore: ler('.restore'), amb: ler('.amb'), ambr: ler('.ambr'), psql: ler('.psql'), sql: ler('.sql') };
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
    expect(arquivos).toHaveLength(2);
    expect(arquivos[1]).toBe('excluidas.json');
    expect(arquivos[0]).toMatch(/^engajadev-\d{8}-\d{6}\.dump$/);
    expect(r.dump).toContain('--format=custom');
    expect(r.dump).toContain('--no-owner');
    expect(r.restore).toContain('--list'); // conferiu que o arquivo abre
    expect(r.saida).toMatch(/Backup pronto/);
    expect(r.saida).not.toContain('SENHA-SECRETA');
    expect(r.saida).not.toContain('banco.exemplo');
  });

  it('a senha vai só por variável de ambiente: nunca nos argumentos do pg_dump/pg_restore (ps mostraria)', () => {
    const r = rodar('backup-banco.sh', [doBash(path.join(pasta, 'sem-senha-no-argv'))], { DATABASE_URL: SEGREDO });
    expect(r.status).toBe(0);
    expect(r.amb.trim()).toBe(AMBIENTE);
    for (const argv of [r.dump, r.restore, r.psql]) {
      expect(argv).not.toBe('');
      expect(argv).not.toContain('SENHA-SECRETA');
      expect(argv).not.toContain('postgres://');
      expect(argv).not.toContain('banco.exemplo');
    }
  });

  it('entende senha com caracteres especiais (%40, %2F), porta e sslmode, e recusa endereço que não é de Postgres sem mostrá-lo', () => {
    const r = rodar('backup-banco.sh', [doBash(path.join(pasta, 'especial'))], { DATABASE_URL: 'postgresql://u%40x:p%40ss%2Fw:rd@h.exemplo/engajadev?sslmode=require&outro=1' });
    expect(r.status).toBe(0);
    expect(r.amb.trim()).toBe('h.exemplo||u@x|p@ss/w:rd|engajadev|require|');
    const ruim = rodar('backup-banco.sh', [doBash(path.join(pasta, 'ruim'))], { DATABASE_URL: 'mysql://usuario:SENHA-SECRETA@h/x' });
    expect(ruim.status).toBe(1);
    expect(ruim.saida).toMatch(/postgres:\/\//);
    expect(ruim.saida).not.toContain('SENHA-SECRETA');
  });

  it('a pasta e o arquivo nascem só para o dono (umask 077)', () => {
    if (process.platform === 'win32') return; // no Windows o chmod não faz nada
    const destino = path.join(pasta, 'privado');
    expect(rodar('backup-banco.sh', [doBash(destino)], { DATABASE_URL: SEGREDO }).status).toBe(0);
    expect(fs.statSync(destino).mode & 0o077).toBe(0);
  });

  it('atualiza o excluidas.json; se não conseguir, a cópia fica, a lista antiga também, e o comando termina com erro', () => {
    const destino = path.join(pasta, 'com-lista');
    const lista = path.join(destino, 'excluidas.json');
    const r = rodar('backup-banco.sh', [doBash(destino)], { DATABASE_URL: SEGREDO });
    expect(r.status).toBe(0);
    expect(r.saida).toMatch(/Contas excluídas na lista: 2 /);
    const texto = '[\n{"id":1,"criado_em":5,"excluido_em":9},\n{"id":2,"criado_em":6,"excluido_em":10}\n]\n';
    expect(fs.readFileSync(lista, 'utf8')).toBe(texto);
    expect(r.sql).toMatch(/^WITH[\s\S]*SELECT linha FROM saida/); // só lê o banco
    expect(r.sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|CREATE|DROP)\b/);

    const falhou = rodar('backup-banco.sh', [doBash(destino)], { DATABASE_URL: SEGREDO, PSQL_FALHA: '1' });
    expect(falhou.status).toBe(1);
    expect(falhou.saida).toMatch(/Backup pronto[\s\S]*ATENÇÃO: a lista de contas excluídas/);
    expect(falhou.sql).toContain('{"id":1,"criado_em":5,"excluido_em":9}'); // a lista que já existia entra na conta
    expect(fs.readFileSync(lista, 'utf8')).toBe(texto);
  });

  it('se o pg_dump falhar, não deixa arquivo pela metade, e a lista de excluídas sai mesmo assim', () => {
    fs.writeFileSync(path.join(falsos, 'pg_dump'), '#!/usr/bin/env bash\nwhile [ $# -gt 0 ]; do if [ "$1" = "--file" ]; then echo meio > "$2"; fi; shift; done\nexit 1\n', { mode: 0o755 });
    const destino = path.join(pasta, 'falha');
    const r = rodar('backup-banco.sh', [doBash(destino)], { DATABASE_URL: SEGREDO });
    expect(r.status).not.toBe(0);
    expect(fs.readdirSync(destino)).toEqual(['excluidas.json']);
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
    expect(r.ambr.split('\n')[0]).toBe(AMBIENTE);
    expect(r.restore).not.toContain('SENHA-SECRETA');
    expect(r.restore).not.toContain('postgres://');
    expect(r.restore).toContain('--dbname engajadev '); // sem o --dbname o pg_restore de verdade recusa; leva só o nome do banco
    expect(r.restore).not.toContain('banco.exemplo');
  });
});

describe('arquivos de backup', () => {
  it('os scripts estão no git como executáveis (100755): o guia manda rodar scripts/backup-banco.sh direto, e o cron falharia com Permission denied', () => {
    const r = spawnSync('git', ['ls-files', '-s', 'scripts'], { cwd: raiz, encoding: 'utf8' });
    if (r.status !== 0 || !r.stdout) return; // fora de um repositório git (ex.: cópia sem .git)
    const sh = r.stdout.split('\n').filter((l) => l.endsWith('.sh'));
    expect(sh.length).toBeGreaterThanOrEqual(3);
    for (const linha of sh) expect(linha, linha).toMatch(/^100755 /);
  });

  it('a pasta backups/ fica fora do git', () => {
    expect(fs.readFileSync(path.join(raiz, '.gitignore'), 'utf8')).toMatch(/^backups\/$/m);
  });
});
