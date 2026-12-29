// Foto de perfil: abre a imagem que a pessoa escolheu, corta no quadrado do meio e reduz no próprio navegador. O original
// nunca sai do aparelho: vão só dois JPEGs pequenos, desenhados de novo, sem a localização nem os outros dados da foto.
// O servidor confere tudo outra vez (backend/src/fotos.js, com os mesmos tamanhos).
import { api } from './api.js';
import { EU } from './dados.js';
import { API, servidor } from './fonte.js';

export const TIPOS_DE_FOTO = 'image/jpeg,image/png,image/webp';
export const ARQUIVO_MAX_MB = 10;
const LADO_MIN = 64;
const PEQUENA = { lado: 192, bytes: 40_000 };
const GRANDE = { lado: 720, ladoMin: 320, bytes: 200_000 };

const falha = (mensagem) => Object.assign(new Error(mensagem), { campo: 'foto' });

// O tipo pelo começo do arquivo: o nome e a extensão podem mentir.
function tipoDaImagem(b) {
  const texto = (de, ate) => String.fromCharCode(...b.slice(de, ate));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (texto(0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return 'webp';
  return null;
}

// Um JPEG quadrado em base64. Se passar do peso, tenta com menos qualidade.
function desenhar(imagem, lado, bytesMax) {
  const corte = Math.min(imagem.width, imagem.height);
  const tela = document.createElement('canvas');
  tela.width = lado;
  tela.height = lado;
  const c = tela.getContext('2d');
  // atrás de um PNG ou WebP transparente: o JPEG não tem transparência
  c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--azul-950').trim();
  c.fillRect(0, 0, lado, lado);
  c.imageSmoothingQuality = 'high';
  c.drawImage(imagem, (imagem.width - corte) / 2, (imagem.height - corte) / 2, corte, corte, 0, 0, lado, lado);
  for (const qualidade of [0.85, 0.7, 0.55, 0.4]) {
    const base64 = tela.toDataURL('image/jpeg', qualidade).split(',')[1];
    if (base64.length * 0.75 <= bytesMax) return base64;
  }
  throw falha('Não deu para reduzir esta imagem. Tente outra foto.');
}

/** { pequena, grande } prontas para enviar. `grande` é null quando a original não tem tamanho para a capa. */
async function prepararFoto(arquivo) {
  if (arquivo.size > ARQUIVO_MAX_MB * 1024 * 1024) throw falha(`A foto pode ter até ${ARQUIVO_MAX_MB} MB. Escolha uma menor.`);
  const comeco = new Uint8Array(await arquivo.slice(0, 12).arrayBuffer());
  if (!tipoDaImagem(comeco)) throw falha('Escolha uma foto em JPEG, PNG ou WebP.');
  let imagem;
  try {
    imagem = await createImageBitmap(arquivo); // já vem em pé: o navegador lê a orientação da câmera
  } catch {
    throw falha('Não deu para abrir esta imagem. O arquivo pode estar com defeito; tente outra foto.');
  }
  try {
    const lado = Math.min(imagem.width, imagem.height);
    if (lado < LADO_MIN) throw falha(`Esta imagem é pequena demais. Ela precisa ter pelo menos ${LADO_MIN} pixels de cada lado.`);
    return {
      pequena: desenhar(imagem, Math.min(lado, PEQUENA.lado), PEQUENA.bytes),
      grande: lado < GRANDE.ladoMin ? null : desenhar(imagem, Math.min(lado, GRANDE.lado), GRANDE.bytes),
    };
  } finally {
    imagem.close();
  }
}

const mudou = ({ foto, fotoGrande }) => {
  Object.assign(EU, { foto, fotoGrande });
  servidor.fotoMudou?.();
};
const url = (base64) => base64 && `data:image/jpeg;base64,${base64}`;

export async function salvarFoto(arquivo) {
  const fotos = await prepararFoto(arquivo);
  mudou(API ? await api('/conta/foto', { metodo: 'PUT', corpo: fotos }) : { foto: url(fotos.pequena), fotoGrande: url(fotos.grande) });
}
export async function removerFoto() {
  mudou(API ? await api('/conta/foto', { metodo: 'DELETE' }) : { foto: null, fotoGrande: null });
}
