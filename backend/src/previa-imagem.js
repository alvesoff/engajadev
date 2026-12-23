/**
 * Imagem da prévia: baixa uma vez, confere pelo conteúdo que é JPEG, PNG ou WebP, reduz e recodifica em WebP. O que é
 * servido é sempre o arquivo feito aqui, nunca o que veio de fora (que podia ter outra coisa escondida, ou a localização
 * de quem tirou a foto).
 */
import { randomBytes } from 'node:crypto';
import { Falha } from './busca-segura.js';
import { podeGuardarImagem } from './previa-pagina.js';

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_PIXELS = 12_000_000;
const LADO = 800;
/** Menor que isto é ícone ou imagem de rastreio, não capa. */
const LADO_MINIMO = 120;
const MAX_SAIDA = 150 * 1024;

export function formatoDaImagem(b) {
  if (b.length < 16) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

// Carrega só na primeira imagem: se a biblioteca faltar na hospedagem, a API sobe igual e as prévias saem sem imagem.
let carregando;
const biblioteca = () =>
  (carregando ??= import('sharp').then(({ default: sharp }) => {
    sharp.cache(false);
    sharp.concurrency(1);
    // Mesmo que algo passe pela conferência, a biblioteca só abre estes três formatos (nada de SVG, PDF ou TIFF).
    sharp.block({ operation: ['VipsForeignLoad'] });
    sharp.unblock({ operation: ['VipsForeignLoadJpeg', 'VipsForeignLoadPng', 'VipsForeignLoadWebp'] });
    return sharp;
  }));

/** Reduz e recodifica. Devolve { dados, largura, altura } ou lança Falha. */
export async function reduzirImagem(original) {
  const formato = formatoDaImagem(original);
  if (!formato) throw new Falha('imagem_formato');
  const sharp = await biblioteca();
  try {
    const abrir = () => sharp(original, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
    const m = await abrir().metadata();
    if (m.format !== formato || Math.min(m.width, m.height) < LADO_MINIMO || m.width * m.height > MAX_PIXELS) throw new Falha('imagem_tamanho');
    for (const quality of [72, 45]) {
      const { data, info } = await abrir()
        .rotate()
        .resize({ width: LADO, height: LADO, fit: 'inside', withoutEnlargement: true })
        .webp({ quality })
        .timeout({ seconds: 3 })
        .toBuffer({ resolveWithObject: true });
      if (data.length <= MAX_SAIDA) return { dados: data, largura: info.width, altura: info.height };
    }
  } catch (e) {
    throw e instanceof Falha ? e : new Falha('imagem_quebrada');
  }
  throw new Falha('imagem_grande');
}

/** Baixa e prepara uma imagem por vez no servidor inteiro: é o que segura a memória. */
export function criarImagens({ buscar }) {
  let fila = Promise.resolve();
  return function preparar(endereco, { sinal, conferir }) {
    const vez = fila.then(async () => {
      if (sinal.aborted) throw new Falha('tempo');
      const { corpo } = await buscar(endereco, {
        sinal,
        tipos: /^image\/(jpeg|jpg|png|webp)\b/i,
        aceita: 'image/webp, image/png, image/jpeg',
        maxBytes: MAX_BYTES,
        conferir: async (u) => {
          if (!podeGuardarImagem(u.hostname)) throw new Falha('proibido');
          await conferir(u);
        },
      });
      return { nome: `${randomBytes(16).toString('hex')}.webp`, ...(await reduzirImagem(corpo)) };
    });
    fila = vez.catch(() => {});
    return vez;
  };
}
