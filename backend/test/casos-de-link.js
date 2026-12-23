// Casos de link conferidos nos dois lados: na API (mesmo-post.test.js) e no site (site/src/testes/postar-mesmo-post.test.jsx).
const N = '7271234567890123456';
const M = '7271234567890123999';

/** [nome, primeiro link, segundo link]: o mesmo post por outro endereço. O segundo é recusado. */
export const MESMO_POST = [
  ['LinkedIn /posts e /feed/update', `https://www.linkedin.com/posts/ana_filas-activity-${N}-AbCd?utm_source=share&rcm=x`, `https://www.linkedin.com/feed/update/urn:li:activity:${N}/`],
  ['LinkedIn /feed/update com : codificado', `https://www.linkedin.com/posts/ana_b-share-${N}-a-_d`, `https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A${N}`],
  ['LinkedIn www e br.', `https://www.linkedin.com/posts/ana_c-ugcPost-${N}-AbCd`, `https://br.linkedin.com/posts/ana_c-ugcPost-${N}-AbCd`],
  ['LinkedIn artigo www e br.', 'https://www.linkedin.com/pulse/filas-no-node-ana-souza', 'https://br.linkedin.com/pulse/filas-no-node-ana-souza/'],
  ['x.com e twitter.com', 'https://x.com/ana/status/1890000000000000001', 'https://mobile.twitter.com/ana/status/1890000000000000001?s=20'],
  ['X com a foto aberta', 'https://x.com/ana/status/1890000000000000002', 'https://x.com/ana/status/1890000000000000002/photo/1'],
  ['YouTube watch e youtu.be', 'https://www.youtube.com/watch?v=aBc-_123xyz', 'https://youtu.be/aBc-_123xyz?si=q'],
  ['YouTube shorts e watch', 'https://youtube.com/shorts/Short123456', 'https://m.youtube.com/watch?v=Short123456&feature=share'],
  ['Instagram /p e /usuario/p', 'https://www.instagram.com/p/DAbC-123_x/', 'https://www.instagram.com/ana.dev/p/DAbC-123_x/?igsh=a'],
  ['Instagram reel e reels', 'https://www.instagram.com/reel/DReel123456/', 'https://www.instagram.com/reels/DReel123456/'],
  ['Medium usuário e subdomínio', 'https://medium.com/@ana/filas-no-node-1a2b3c4d5e6f', 'https://ana.medium.com/filas-no-node-1a2b3c4d5e6f?source=x'],
  ['Instagram incorporado com legenda', 'https://www.instagram.com/p/DEmbed12345/', 'https://www.instagram.com/p/DEmbed12345/embed/captioned/'],
  ['Instagram reel incorporado', 'https://www.instagram.com/reel/DEmbed67890/embed', 'https://www.instagram.com/ana.dev/reel/DEmbed67890/'],
  ['X artigo e status', 'https://x.com/ana/article/1890000000000000003', 'https://twitter.com/ana/status/1890000000000000003?s=20'],
  ['LinkedIn incorporado', `https://www.linkedin.com/embed/feed/update/urn:li:share:${N.slice(0, -1)}9?collapsed=1`, `https://www.linkedin.com/posts/ana_g-share-${N.slice(0, -1)}9-AbCd`],
  ['YouTube: o vídeo e ele aberto numa playlist', 'https://www.youtube.com/watch?v=VideoLista1', 'https://www.youtube.com/watch?v=VideoLista1&list=PLgggggggggg&index=2'],
  ['YouTube: o vídeo em duas playlists', 'https://youtu.be/VideoLista2?list=PLhhhhhhhhhh', 'https://www.youtube.com/watch?list=PLiiiiiiiiii&v=VideoLista2'],
  ['dev.to com ref', 'https://dev.to/ana/filas-no-node-1a2b', 'https://dev.to/ana/filas-no-node-1a2b?ref=dailydev'],
  ['dev.to com a ordem dos comentários', 'https://dev.to/ana/filas-no-node-2b3c?comments_sort=latest#comments', 'https://dev.to/ana/filas-no-node-2b3c?comments_sort=oldest'],
  ['dev.to com maiúscula no usuário', 'https://dev.to/AnaSouza/filas-no-node-3c4d', 'https://dev.to/anasouza/filas-no-node-3c4d/?utm_source=x&ref=y'],
  ['blog com e sem www', 'https://www.blogdaana.com.br/filas', 'https://blogdaana.com.br/filas/'],
  ['blog sem e com www', 'https://blogdabia.com.br/filas', 'http://www.blogdabia.com.br/filas?utm_source=share'],
];

/** [nome, primeiro link, segundo link]: parecidos, mas não são o mesmo post. Os dois entram. */
export const POSTS_DIFERENTES = [
  ['YouTube: duas playlists', 'https://www.youtube.com/playlist?list=PLaaaaaaaaaaa', 'https://www.youtube.com/playlist?list=PLbbbbbbbbbbb'],
  ['YouTube: duas playlists em youtu.be/playlist', 'https://youtu.be/playlist?list=PLcccccccccc', 'https://youtu.be/playlist?list=PLdddddddddd'],
  ['YouTube: playlist incorporada', 'https://www.youtube.com/embed/videoseries?list=PLeeeeeeeeee', 'https://www.youtube.com/embed/videoseries?list=PLffffffffff'],
  ['YouTube: transmissão de dois canais', 'https://www.youtube.com/embed/live_stream?channel=UCaaaaaaaaaa', 'https://www.youtube.com/embed/live_stream?channel=UCbbbbbbbbbb'],
  ['YouTube: o vídeo e a playlist sozinha', 'https://www.youtube.com/watch?v=VideoLista3&list=PLjjjjjjjjjj', 'https://www.youtube.com/playlist?list=PLjjjjjjjjjj'],
  ['YouTube: dois vídeos da mesma playlist', 'https://www.youtube.com/watch?v=VideoLista4&list=PLkkkkkkkkkk', 'https://www.youtube.com/watch?v=VideoLista5&list=PLkkkkkkkkkk'],
  ['YouTube: duas playlists sem vídeo em /watch', 'https://www.youtube.com/watch?list=PLllllllllll', 'https://www.youtube.com/watch?list=PLmmmmmmmmmm'],
  ['YouTube: só muda uma maiúscula', 'https://youtu.be/ABCdef12345', 'https://www.youtube.com/watch?v=abcdef12345'],
  ['Instagram: dois áudios', 'https://www.instagram.com/reels/audio/1234567890123456/', 'https://www.instagram.com/reels/audio/6543210987654321/'],
  ['Instagram: link de compartilhar e post', 'https://www.instagram.com/share/p/BAbCdEfGhI', 'https://www.instagram.com/p/BAbCdEfGhI/'],
  ['LinkedIn: share-número no título', `https://www.linkedin.com/posts/ana_market-share-2024000000-activity-${N.slice(0, -1)}1-AbCd`, `https://www.linkedin.com/posts/bia_market-share-2024000000-activity-${N.slice(0, -1)}2-AbCd`],
  ['LinkedIn: share-número de 19 dígitos no título', `https://www.linkedin.com/posts/ana_a-share-${M}-activity-${N.slice(0, -1)}3-AbCd`, `https://www.linkedin.com/posts/bia_a-share-${M}-activity-${N.slice(0, -1)}4-AbCd`],
  ['LinkedIn: share-número no artigo', 'https://www.linkedin.com/pulse/market-share-20240000001-ana-souza', 'https://www.linkedin.com/pulse/market-share-20240000001-bia-lima'],
  ['LinkedIn: link curto e longo', 'https://lnkd.in/dAbC123', `https://www.linkedin.com/posts/ana_f-activity-${N.slice(0, -1)}5-AbCd`],
  ['LinkedIn: dois posts incorporados', `https://www.linkedin.com/embed/feed/update/urn:li:share:${N.slice(0, -1)}7`, `https://www.linkedin.com/embed/feed/update/urn:li:share:${N.slice(0, -1)}8`],
  ['X: /i/article tem outro número, que não é o do post', 'https://x.com/i/article/1890000000000000004', 'https://x.com/ana/status/1890000000000000004'],
  ['Instagram: dois posts incorporados', 'https://www.instagram.com/p/DOutro12345/embed/captioned/', 'https://www.instagram.com/p/DOutro67890/embed/captioned/'],
  ['dev.to: mesmo título de duas pessoas', 'https://dev.to/ana/ola-mundo-4d5e', 'https://dev.to/bia/ola-mundo-4d5e'],
  ['dev.to: o post e um comentário dele', 'https://dev.to/ana/ola-mundo-5e6f', 'https://dev.to/ana/ola-mundo-5e6f/comments/1ab2'],
  ['dev.to: parâmetro que o site não conhece', 'https://dev.to/ana/ola-mundo-6f7g', 'https://dev.to/ana/ola-mundo-6f7g?preview=abc123'],
  ['dev.to: página de assunto', 'https://dev.to/t/node', 'https://dev.to/t/Node'],
  ['ref em outro site pode ser parte do endereço', 'https://docs.dev/api?ref=v1', 'https://docs.dev/api?ref=v2'],
  ['Medium: sem o código no fim', 'https://medium.com/@ana/filas-no-node', 'https://ana.medium.com/filas-no-node'],
  ['site em outra porta', 'https://site.dev:8443/x', 'https://site.dev:9443/x'],
  ['site com a rota depois do #', 'https://app.dev/#/post/1', 'https://app.dev/#/post/2'],
];

/** [nome, link colado, link salvo]: o que abre em "link original". */
export const SALVOS = [
  ['blog com www', 'https://www.blogsocomwww.com.br/filas/?utm_source=share', 'https://www.blogsocomwww.com.br/filas'],
  ['blog com www, http e maiúsculas', 'HTTP://WWW.OutroBlog.com.br/Filas', 'https://www.outroblog.com.br/Filas'],
  ['porta', 'https://porta.dev:8443/x', 'https://porta.dev:8443/x'],
  ['porta padrão sai', 'https://padrao.dev:443/x', 'https://padrao.dev/x'],
  ['porta no meio de um texto', 'Veja https://texto.dev:8443/x agora', 'https://texto.dev:8443/x'],
  ['rota depois do #', 'https://rota.dev/#/post/1', 'https://rota.dev/#/post/1'],
  ['rota depois do #!', 'https://rota.dev/#!/post/1', 'https://rota.dev/#!/post/1'],
  ['âncora do texto sai', 'https://ancora.dev/post#comentarios', 'https://ancora.dev/post'],
  ['dev.to sai sem ref e sem a ordem dos comentários, com o usuário como veio', 'https://dev.to/AnaSouza/salvo-7g8h?ref=x&comments_sort=top', 'https://dev.to/AnaSouza/salvo-7g8h'],
  ['YouTube continua na playlist de onde veio', 'https://www.youtube.com/watch?v=VideoLista6&list=PLnnnnnnnnnn', 'https://youtube.com/watch?list=PLnnnnnnnnnn&v=VideoLista6'],
  ['rede conhecida continua sem www', 'https://www.tabnews.com.br/ana/salvo', 'https://tabnews.com.br/ana/salvo'],
];
