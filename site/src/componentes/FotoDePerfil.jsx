// A foto de quem está em Minha conta: enviar, trocar e remover (../foto.js). Sem foto, ficam as iniciais.
import { useEffect, useRef, useState } from 'react';
import { EU } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { segundoToque } from '../clique-duplo.js';
import { ARQUIVO_MAX_MB, removerFoto, salvarFoto, TIPOS_DE_FOTO } from '../foto.js';
import { Alerta, Avatar, Botao } from './ui.jsx';
import '../estilos/foto.css';

export default function FotoDePerfil() {
  const { avisar } = useEstado();
  const [fazendo, setFazendo] = useState(null); // 'enviando' | 'removendo'
  const [erro, setErro] = useState('');
  const escolher = useRef(null);
  const botao = useRef(null);
  const ocupada = useRef(false); // trava síncrona: dois toques no mesmo instante saem como um só
  const viva = useRef(true);
  useEffect(() => {
    viva.current = true;
    return () => {
      viva.current = false;
    };
  }, []);

  const fazer = async (oQue, acao, pronto) => {
    if (ocupada.current) return;
    ocupada.current = true;
    setErro('');
    setFazendo(oQue);
    try {
      await acao();
      avisar(pronto());
      if (oQue === 'removendo') botao.current?.querySelector('button')?.focus(); // o botão de remover some
    } catch (e) {
      if (viva.current) setErro(e.message);
    } finally {
      ocupada.current = false;
      if (viva.current) setFazendo(null);
    }
  };
  const aoEscolher = (e) => {
    const [arquivo] = e.target.files;
    e.target.value = ''; // escolher o mesmo arquivo de novo também conta
    if (arquivo) fazer('enviando', () => salvarFoto(arquivo), () => (EU.fotoGrande ? 'Foto salva' : 'Foto salva. Ela é pequena, então não aparece nas capas do Feed.'));
  };

  return (
    <div className="pilha foto-conta">
      <div className="linha">
        {EU.foto ? <img className="foto-perfil" src={EU.foto} alt="Sua foto de perfil" /> : <Avatar pessoa={{ ...EU, eu: true }} tamanho="g" />}
        <span className="pilha pilha--junta cresce">
          <span className="pessoa__nome nome-pessoa">{EU.nome}</span>
          <span className="legenda">@{EU.usuario}</span>
        </span>
      </div>
      <div className="linha" ref={botao}>
        <Botao tipo="secundario" onClick={() => !fazendo && escolher.current.click()} carregando={fazendo === 'enviando'} aria-disabled={Boolean(fazendo) || undefined} aria-describedby="conta-foto-ajuda">
          {fazendo === 'enviando' ? 'Enviando' : EU.foto ? 'Trocar foto' : 'Adicionar foto'}
        </Botao>
        {EU.foto && (
          <Botao tipo="texto" onClick={(e) => !segundoToque(e) && fazer('removendo', removerFoto, () => 'Foto removida')} carregando={fazendo === 'removendo'} aria-disabled={Boolean(fazendo) || undefined}>
            {fazendo === 'removendo' ? 'Removendo' : 'Remover foto'}
          </Botao>
        )}
        <input ref={escolher} type="file" accept={TIPOS_DE_FOTO} onChange={aoEscolher} hidden aria-label="Escolher a foto de perfil" />
      </div>
      <p className="legenda" id="conta-foto-ajuda">
        JPEG, PNG ou WebP, até {ARQUIVO_MAX_MB} MB. Fica o quadrado do meio da imagem.
      </p>
      <div role="alert">{erro && <Alerta tipo="erro" papel={false}>{erro}</Alerta>}</div>
    </div>
  );
}
