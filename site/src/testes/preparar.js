// O jsdom não implementa a rolagem da janela; nos testes ela não faz nada.
window.scrollTo = () => {};
