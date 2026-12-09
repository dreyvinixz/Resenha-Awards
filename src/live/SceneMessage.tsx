export function SceneMessage({ kind }: { kind: 'loading' | 'unavailable' | 'lost' }) {
  return <div className="live-scene-message" role="status">
    {kind === 'loading' ? <p>Preparando o auditório 3D…</p> : <>
      <strong>{kind === 'lost' ? 'Conexão gráfica interrompida' : 'Auditório 3D indisponível'}</strong>
      <p>{kind === 'lost' ? 'Recarregue a sala para restaurar a renderização.'
        : 'O auditório precisa de WebGL 2. Verifique a aceleração gráfica do navegador.'}</p>
      <button onClick={() => location.reload()}>Recarregar sala</button>
      <a href="/">Voltar ao Resenha Awards</a>
    </>}
  </div>
}
