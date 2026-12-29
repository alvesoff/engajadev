// O nome que a pessoa escolhe: aparece para todo mundo no site e abre os e-mails que o EngajaDev manda.

// Espaço de qualquer tipo, quebra de linha e o "braile vazio", que parece espaço.
const ESPACOS = /[\s\u0085\u2800]+/gu;
// O que não aparece: controles, metade solta de um caractere, sinais que invertem o texto e letras vazias. Ficam o que muda
// o desenho da letra de antes (seletores de variação) e os dois sinais de junção, tratados abaixo.
const INVISIVEIS = /(?![\u200c\u200d\ufe00-\ufe0f\u180b-\u180d\u180f\u{e0100}-\u{e01ef}])[\p{Cc}\p{Cs}\p{Default_Ignorable_Code_Point}\ufff9-\ufffb]/gu;
// Os sinais de junção fazem parte de nomes em persa, híndi e cingalês, e de emojis. Numa ponta, repetidos ou depois de letra
// latina, grega ou cirílica, de número ou de pontuação, eles só escondem alguma coisa.
const JUNCAO_REPETIDA = /([\u200c\u200d])[\u200c\u200d]+/g;
const JUNCAO_SOBRANDO = /(?<=^|[\s\p{N}\p{P}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}])[\u200c\u200d]|[\u200c\u200d](?=\s|$)/gu;

/** O nome como ele aparece: numa linha só e sem o que não se vê. Vazio se não sobrar nada para ver. */
export function limparNome(bruto) {
  const nome = String(bruto).replace(ESPACOS, ' ').replace(INVISIVEIS, '').replace(JUNCAO_REPETIDA, '$1').replace(JUNCAO_SOBRANDO, '').replace(/ +/g, ' ').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(nome) ? nome : '';
}

/** O nome leva um link? "ana.dev" e "J.R. Silva" são nomes; "www.site.com", "site.com/x" e "https://..." não. */
export const temLink = (nome) => /:\/\/|\bwww\.\S|[\p{L}\p{N}]\.\p{L}{2,}\//iu.test(nome);

/**
 * O primeiro nome, para abrir um e-mail, ou vazio se ele puder virar link: o programa de e-mail transforma "site.com"
 * sozinho num link.
 */
export function primeiroNome(bruto) {
  const primeiro = limparNome(bruto).split(' ')[0];
  return /[/:@]|[.\u3002\uff0e\uff61]\p{L}{2,}/u.test(primeiro) ? '' : primeiro;
}
