// "e-mail" não parte no hífen: a palavra vai num trecho que não quebra (.inteiro, em telas.css); o resto do texto segue livre.
export const semPartir = (texto) =>
  String(texto).split(/(e-mails?)/i).map((parte, i) => (i % 2 ? <span key={i} className="inteiro">{parte}</span> : parte));
