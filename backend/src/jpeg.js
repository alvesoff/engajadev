/**
 * Confere e refaz um JPEG, sem biblioteca. O site manda a foto já reduzida, mas quem envia pode ser qualquer programa:
 * aqui o arquivo é lido parte por parte, e só o que desenha a imagem é copiado para um arquivo novo.
 *
 * Tudo o mais fica para trás: EXIF (onde vai o GPS), XMP, IPTC, miniatura, perfil de cor, comentários e o que vier depois do
 * fim da imagem. A parte desconhecida ou fora do lugar recusa o arquivo inteiro.
 */
const DQT = 0xdb;
const DHT = 0xc4;
const DRI = 0xdd;
const SOS = 0xda;
const EOI = 0xd9;
// Os dois formatos que os navegadores leem e escrevem: o comum e o progressivo.
const SOF = new Set([0xc0, 0xc1, 0xc2]);
const metadado = (m) => (m >= 0xe0 && m <= 0xef) || m === 0xfe;

// JFIF 1.1 sem miniatura: diz que as cores são as de sempre.
const INICIO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const FIM = Buffer.from([0xff, EOI]);

/** Onde acabam os pontos da imagem que começam em `i`: no primeiro marcador que não é parte deles. -1 = o arquivo acabou antes. */
function fimDosPontos(b, i) {
  for (; i + 1 < b.length; i += 1) {
    if (b[i] !== 0xff) continue;
    const m = b[i + 1];
    if (m === 0 || (m >= 0xd0 && m <= 0xd7)) i += 1;
    else if (m !== 0xff) return i;
  }
  return -1;
}

/** { dados, largura, altura } com o arquivo refeito, ou null se `b` não é um JPEG inteiro. */
export function refazerJpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const partes = [INICIO];
  let quadro = null;
  let tabelas = false;
  let desenhou = false;
  for (let i = 2; ; ) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i += 1; // enchimento permitido antes de um marcador
    const m = b[i + 1];
    if (m === EOI) return desenhou ? { dados: Buffer.concat([...partes, FIM]), ...quadro } : null;
    if (i + 4 > b.length) return null;
    const tamanho = b.readUInt16BE(i + 2);
    const fim = i + 2 + tamanho;
    if (tamanho < 2 || fim > b.length) return null;
    const parte = b.subarray(i, fim);
    i = fim;
    if (metadado(m)) continue;
    if (SOF.has(m)) {
      const cores = parte[9];
      if (quadro || tamanho !== 8 + 3 * cores || parte[4] !== 8 || (cores !== 1 && cores !== 3)) return null;
      quadro = { largura: parte.readUInt16BE(7), altura: parte.readUInt16BE(5) };
    } else if (m === DHT) tabelas = true;
    else if (m === SOS) {
      if (!quadro || !tabelas) return null;
      const f = fimDosPontos(b, i);
      if (f <= i) return null;
      partes.push(parte, b.subarray(i, f));
      i = f;
      desenhou = true;
      continue;
    } else if (m !== DQT && m !== DRI) return null;
    partes.push(parte);
  }
}

/**
 * Largura e altura de um JPEG, lidas do cabeçalho do próprio arquivo, sem abrir a imagem. null se não é um JPEG inteiro ou se
 * o tamanho não serve para uma capa. É a conferência de que os bytes guardados são mesmo uma imagem, e não o que o servidor de
 * fora disse que eram.
 */
const LADO_MIN = 100;
const LADO_MAX = 4000;
export function tamanhoDoJpeg(b) {
  if (b.length < 100 || b.readUInt16BE(0) !== 0xffd8 || b.readUInt16BE(b.length - 2) !== 0xffd9) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marca = b[i + 1];
    if (marca === 0xff) {
      i += 1; // enchimento
      continue;
    }
    // SOF0 a SOF15: o quadro, com o tamanho. C4, C8 e CC são tabelas.
    if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
      const [altura, largura] = [b.readUInt16BE(i + 5), b.readUInt16BE(i + 7)];
      const serve = [altura, largura].every((l) => l >= LADO_MIN && l <= LADO_MAX);
      return serve ? { largura, altura } : null;
    }
    if (marca === 0xda || marca === 0xd9) return null; // os dados começaram sem o quadro
    const tamanho = b.readUInt16BE(i + 2);
    if (tamanho < 2) return null;
    i += 2 + tamanho;
  }
  return null;
}
