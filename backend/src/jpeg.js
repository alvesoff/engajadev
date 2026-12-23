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
