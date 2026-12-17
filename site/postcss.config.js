import customMedia from 'postcss-custom-media';

// Os breakpoints vivem só em src/estilos/tokens.css (@custom-media); este plugin os aplica nas @media.
export default { plugins: [customMedia()] };
