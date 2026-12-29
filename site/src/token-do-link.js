import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Token do link do e-mail. Ele vem no #fragmento (que o navegador não manda ao servidor) ou, em links antigos, em
 * ?token. A tela guarda o token e tira ele do endereço logo ao abrir: não fica no histórico nem em quem vê a tela.
 * Abrir um link novo na mesma aba só troca o #fragmento, sem recarregar a página: o token novo entra no lugar do antigo.
 */
export function useTokenDoLink() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const doEndereco = new URLSearchParams(hash.slice(1)).get('token') || new URLSearchParams(search).get('token') || '';
  const [token, setToken] = useState(doEndereco);
  useEffect(() => {
    if (!search && !hash) return;
    if (doEndereco) setToken(doEndereco);
    navigate(pathname, { replace: true });
  }, [search, hash]);
  return token;
}
