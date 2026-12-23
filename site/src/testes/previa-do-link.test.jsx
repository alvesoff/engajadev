// A prévia do link: o cartão (com e sem imagem) e a busca no Postar, com o /api simulado.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PreviaDoLink, { dominioDe } from '../componentes/PreviaDoLink.jsx';

const ESPERA = { timeout: 3000 };
const POST = { id: '1', plataforma: 'linkedin', titulo: 'Como cortei o build', resumo: 'Cache remoto.', url: 'www.linkedin.com/posts/ana/build', previa: null };
const IMAGEM = { url: '/api/previas/1.webp', largura: 1200, altura: 630 };
const abrirCartao = (extra, props) => render(<PreviaDoLink post={{ ...POST, ...extra }} {...props} />).container;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Cartão da prévia do link', () => {
  it('sem prévia: sigla da rede, domínio e um link só, que abre o original em outra aba e diz qual post é', () => {
    const c = abrirCartao();
    expect(c.querySelector('.previa-link__sigla').textContent).toBe('in');
    expect(c.querySelector('.previa-link__dominio').textContent).toBe('linkedin.com');
    expect(c.querySelector('img')).toBeNull();
    const link = screen.getByRole('link', { name: /abrir no linkedin\s*: como cortei o build \(abre em nova aba\)/i });
    expect(c.querySelectorAll('a')).toHaveLength(1);
    expect(link.getAttribute('href')).toBe('https://www.linkedin.com/posts/ana/build');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noreferrer');
  });

  it('o domínio sai do endereço do post, e não do nome que a página dá a si mesma', () => {
    const c = abrirCartao({ url: 'linkedin.com.golpe.example/x', previa: { titulo: 'Oi', descricao: null, imagem: null, site: 'LinkedIn' } });
    expect(c.querySelector('.previa-link__dominio').textContent).toBe('linkedin.com.golpe.example');
    expect(c.textContent).not.toMatch(/LinkedIn.*LinkedIn/);
  });

  it('dominioDe: com ou sem https e www, e sem quebrar quando o endereço não dá para ler', () => {
    expect(dominioDe('https://www.dev.to/ana/x')).toBe('dev.to');
    expect(dominioDe('blog.exemplo.com.br/a?b=1')).toBe('blog.exemplo.com.br');
    for (const ruim of ['', undefined, 'https://']) expect(typeof dominioDe(ruim)).toBe('string');
  });

  it('não repete o título igual (nem o cortado no limite) nem a descrição que já está na tela; os diferentes aparecem', () => {
    const longo = 'Um título comprido o bastante para ser cortado no limite do campo do post';
    const c = abrirCartao({ titulo: longo.slice(0, 40), previa: { titulo: `${longo} `, descricao: 'CACHE  remoto.', imagem: null } }, { aberto: true });
    expect(c.querySelector('.previa-link__titulo')).toBeNull();
    expect(c.querySelector('.previa-link__descricao')).toBeNull();
    cleanup();
    abrirCartao({ previa: { titulo: 'Outro título', descricao: 'Outra descrição', imagem: null } }, { aberto: true });
    expect(screen.getByText('Outro título')).toBeTruthy();
    expect(screen.getByText('Outra descrição')).toBeTruthy();
  });

  it('com imagem: carrega só perto da tela, com medidas e texto alternativo; se falhar, vira o cartão com a sigla e continua assim', () => {
    const previa = { titulo: 'Como cortei o build', descricao: null, imagem: IMAGEM };
    const c = abrirCartao({ previa });
    const img = screen.getByRole('img', { name: 'Imagem da página “Como cortei o build”' });
    expect([img.getAttribute('loading'), img.getAttribute('width'), img.getAttribute('height')]).toEqual(['lazy', '1200', '630']);
    fireEvent.error(img);
    expect(c.querySelector('img')).toBeNull();
    expect(c.querySelector('.previa-link__sigla')).toBeTruthy();
    cleanup();
    expect(abrirCartao({ previa }).querySelector('img')).toBeNull();
  });
});

describe('Postar: busca da prévia (modo api)', () => {
  let previas; // link → função que devolve [status, corpo] ou uma promessa dela
  let pedidos;
  const EU = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'a@exemplo.com', bio: '', criadoEm: Date.now(), admin: false };
  const previa = (titulo, descricao = null) => [200, { previa: { titulo, descricao, imagem: null, site: 'Dev.to' } }];

  beforeEach(() => {
    previas = {};
    pedidos = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
      const corpo = init.body && JSON.parse(init.body);
      pedidos.push({ url, corpo, sinal: init.signal });
      let r = [404, { erro: 'sem rota' }];
      if (url === '/api/auth/eu') r = [200, EU];
      if (url === '/api/previa') r = await previas[corpo.url]();
      return new Response(JSON.stringify(r[1]), { status: r[0], headers: { 'content-type': 'application/json' } });
    }));
  });

  const abrirPostar = async () => {
    window.history.replaceState(null, '', '/postar');
    vi.resetModules();
    vi.stubEnv('VITE_FONTE', 'api');
    await (await import('../fonte-api.js')).default();
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(
      <MemoryRouter initialEntries={['/postar']}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    return screen.findByLabelText('Link do post', {}, ESPERA);
  };
  const colar = (campo, value) => fireEvent.change(campo, { target: { value } });
  const conferir = () => fireEvent.click(screen.getByRole('button', { name: 'Conferir o post' }));
  const titulo = () => screen.getByRole('textbox', { name: /^título/i });
  const descricao = () => screen.getByRole('textbox', { name: /^descrição/i });
  const buscas = () => pedidos.filter((p) => p.url === '/api/previa');

  it('preenche o título (cortado no limite, sem partir palavra) e a descrição, e a pessoa edita', async () => {
    previas['https://dev.to/a/b'] = () => previa('palavra '.repeat(25).trim(), 'Uma descrição.');
    colar(await abrirPostar(), 'dev.to/a/b');
    await screen.findByText(/prévia pronta\.$/i, {}, ESPERA);
    conferir();
    expect(titulo().value).toBe('palavra '.repeat(15).trim());
    expect(descricao().value).toBe('Uma descrição.');
    fireEvent.change(titulo(), { target: { value: 'O meu título' } });
    expect(titulo().value).toBe('O meu título');
  });

  it('não troca o que a pessoa já escreveu enquanto a busca corria', async () => {
    let responder;
    previas['https://dev.to/a/b'] = () => new Promise((ok) => { responder = ok; });
    colar(await abrirPostar(), 'dev.to/a/b');
    conferir(); // dá para seguir sem esperar
    fireEvent.change(titulo(), { target: { value: 'Escrevi antes' } });
    await waitFor(() => expect(responder).toBeTruthy(), ESPERA);
    await act(async () => responder(previa('Título da página', 'Descrição da página')));
    await waitFor(() => expect(descricao().value).toBe('Descrição da página'), ESPERA);
    expect(titulo().value).toBe('Escrevi antes');
  });

  it('trocar o link busca de novo: a resposta atrasada do antigo não entra e o que ele preencheu sai', async () => {
    let atrasada;
    previas['https://dev.to/a/um'] = () => new Promise((ok) => { atrasada = ok; });
    previas['https://dev.to/a/dois'] = () => previa('Título do dois');
    previas['https://dev.to/a/tres'] = () => [200, { previa: null }];
    const campo = await abrirPostar();
    colar(campo, 'dev.to/a/um');
    await waitFor(() => expect(atrasada).toBeTruthy(), ESPERA);
    colar(campo, 'dev.to/a/dois');
    expect(buscas()[0].sinal.aborted).toBe(true);
    await screen.findByText(/prévia pronta\.$/i, {}, ESPERA);
    await act(async () => atrasada(previa('Título do um')));
    conferir();
    expect(titulo().value).toBe('Título do dois');
    fireEvent.click(screen.getByRole('button', { name: 'Passo anterior' }));
    colar(screen.getByLabelText('Link do post'), 'dev.to/a/tres');
    await screen.findByText(/no próximo passo, você escreve o título/i, {}, ESPERA);
    conferir();
    expect(titulo().value).toBe('');
  });

  it('falha na busca: nenhum erro na tela, e a publicação manda só link, título e descrição', async () => {
    previas['https://dev.to/a/b'] = () => [500, { erro: 'Quebrou.' }];
    colar(await abrirPostar(), 'dev.to/a/b');
    await screen.findByText(/no próximo passo, você escreve o título/i, {}, ESPERA);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.body.textContent).not.toMatch(/quebrou/i);
    conferir();
    fireEvent.change(titulo(), { target: { value: 'Meu título' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(pedidos.find((p) => p.url === '/api/posts')?.corpo).toEqual({ url: 'https://dev.to/a/b', titulo: 'Meu título', descricao: '' }), ESPERA);
  });

  it('LinkedIn, Instagram e X: não busca nada e diz, nos dois passos, que a pessoa escreve o título; link encurtado sugere o completo sem travar', async () => {
    const campo = await abrirPostar();
    colar(campo, 'https://lnkd.in/abc');
    expect(screen.getByText(/cole o link completo do post; assim também dá para publicar/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Conferir o post' }).disabled).toBe(false);
    colar(campo, 'https://www.instagram.com/p/abc');
    colar(campo, 'https://x.com/ana/status/1');
    expect(screen.getByText(/^x reconhecido · no próximo passo, você escreve o título/i)).toBeTruthy();
    colar(campo, 'https://www.linkedin.com/posts/ana/x');
    expect(screen.getByText(/linkedin reconhecido · no próximo passo, você escreve o título/i)).toBeTruthy();
    conferir();
    expect(screen.getByText('O LinkedIn não entrega o título pelo link: escreva o seu aqui.')).toBeTruthy();
    await new Promise((ok) => setTimeout(ok, 600));
    expect(buscas()).toHaveLength(0);
  });

  it('imagem de fora do nosso servidor não entra na tela', async () => {
    previas['https://dev.to/a/b'] = () => [200, { previa: { titulo: 'Com imagem', descricao: null, imagem: { url: 'https://fora.example/x.png', largura: 10, altura: 10 }, site: 'Dev.to' } }];
    colar(await abrirPostar(), 'dev.to/a/b');
    await screen.findByText(/prévia pronta\.$/i, {}, ESPERA);
    expect(document.querySelector('.previa-link img')).toBeNull();
  });
});
