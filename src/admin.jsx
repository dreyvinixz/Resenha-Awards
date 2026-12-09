import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { finalCategories } from './finalBallot.js';
import '../styles.css';

function VotingCodes({ token }) {
  const [discordId, setDiscordId] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function issue(event) {
    event.preventDefault();
    setBusy(true);
    setCode('');
    setMessage('');
    try {
      const response = await fetch('/api/organizacao/codigos', {
        method:'POST',
        headers:{Authorization:`Bearer ${token}`, 'Content-Type':'application/json'},
        body:JSON.stringify({discordId:discordId.trim()}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setCode(data.code);
    } catch (error) {
      setMessage(error.message || 'Não foi possível gerar o código.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="nomination-form admin-voting-codes" onSubmit={issue}>
    <h2>CÓDIGOS DA VOTAÇÃO<span>.</span></h2>
    <p className="form-description">Use o ID de um membro do servidor e envie o código em particular. Gerar outro código para o mesmo ID invalida o anterior e preserva a ficha.</p>
    <label htmlFor="code-discord-id">ID DO USUÁRIO NO DISCORD</label>
    <input id="code-discord-id" inputMode="numeric" required autoComplete="off" maxLength={20}
      pattern="[1-9][0-9]{16,19}" value={discordId} disabled={busy} onChange={event => {
        setDiscordId(event.target.value);
        setCode('');
        setMessage('');
      }}/>
    <button className="form-submit" disabled={busy}>{busy ? 'GERANDO…' : 'GERAR CÓDIGO INDIVIDUAL'}</button>
    {code && <div className="issued-voting-code">
      <label htmlFor="issued-voting-code">CÓDIGO PARA ENVIAR AO MEMBRO</label>
      <input id="issued-voting-code" readOnly value={code} onFocus={event => event.target.select()}/>
      <button type="button" className="ballot-secondary" onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setMessage('Código copiado.');
        } catch {
          setMessage('Selecione o campo acima para copiar o código.');
        }
      }}>COPIAR CÓDIGO</button>
    </div>}
    {message && <p className="form-feedback" role="status">{message}</p>}
  </form>;
}

function FinalTally({ ballots }) {
  return <>
    <h2 className="admin-section-title">APURAÇÃO DA VOTAÇÃO FINAL</h2>
    {finalCategories.map(({name, options}) => {
      const counts = new Map(options.map(option => [option, 0]));
      for (const {choices} of ballots) {
        const choice = choices[name];
        if (counts.has(choice)) counts.set(choice, counts.get(choice) + 1);
      }
      const ranked = [...counts].sort((a, b) => b[1] - a[1]);
      return <details className="admin-ballot" key={name}>
        <summary>{name}</summary>
        <dl className="review-list final-tally">{ranked.map(([option, votes]) =>
          <div className="review-row" key={option}><dt>{option}</dt><dd>{votes} {votes === 1 ? 'voto' : 'votos'}</dd></div>
        )}</dl>
      </details>;
    })}
  </>;
}

function App(){
 const [token,setToken]=useState(''),[sessionToken,setSessionToken]=useState(''),[ballots,setBallots]=useState(null),[nominations,setNominations]=useState([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function load(e){e.preventDefault();setBusy(true);setMessage('');try{const response=await fetch('/api/organizacao/votos',{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error||'Não foi possível carregar.');const nominationsResponse=await fetch('/api/organizacao/indicacoes',{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});const nominationData=await nominationsResponse.json();if(!nominationsResponse.ok)throw new Error(nominationData.error||'Não foi possível carregar as indicações.');setNominations(nominationData.nominations);setBallots(data.ballots);setSessionToken(token);setToken('');}catch(error){setMessage(error.message||'Servidor indisponível.');}finally{setBusy(false);}}
 return <div className="nomination-page"><header className="form-header"><a href="/" className="form-brand"><img src="/assets/Logo%20Neon%20RESENHA%20AWARDS.png" alt="Resenha Awards"/></a><a className="form-back" href="/">VOLTAR AO SITE</a></header><main className="admin-main"><span className="form-overline">RESENHA AWARDS 2026 // ACESSO RESTRITO</span><h1>ORGANIZAÇÃO<span>.</span></h1>{ballots===null?<form className="nomination-form admin-login" onSubmit={load}><h2>ENTRAR<span>.</span></h2><p className="form-description">Use a chave da organização para consultar as fichas.</p><label htmlFor="admin-token">CHAVE DE ACESSO</label><input id="admin-token" type="password" required autoComplete="off" value={token} onChange={e=>setToken(e.target.value)}/><button className="form-submit" disabled={busy}>{busy?'CARREGANDO...':'CONSULTAR FICHAS'}</button><p className="form-feedback" role="status">{message}</p></form>:<><div className="admin-toolbar"><p>{ballots.length} {ballots.length===1?'FICHA RECEBIDA':'FICHAS RECEBIDAS'}</p><button type="button" onClick={()=>{setBallots(null);setNominations([]);setSessionToken('');setMessage('')}}>SAIR</button></div><VotingCodes token={sessionToken}/><h2 className="admin-section-title">INDICAÇÕES POR CATEGORIA</h2>{nominations.length===0?<p>Ainda não há indicações enviadas.</p>:nominations.map((entry,i)=><details className="admin-ballot" key={entry.id}><summary>{entry.category || 'Jack do Ano'} · {entry.discordName || 'Participante'} <span>{new Date(entry.updatedAt).toLocaleString('pt-BR')}</span></summary><ol className="submitted-names">{(entry.entries||entry.names?.map(text=>({text}))||[]).map((item,index)=><li key={index}>{item.text && <span>{item.text} </span>}{item.file&&<a href={`data:${item.file.type};base64,${item.file.data}`} download={item.file.name}>BAIXAR {item.file.name}</a>}</li>)}</ol></details>)}<FinalTally ballots={ballots}/><h2 className="admin-section-title">FICHAS DE VOTAÇÃO</h2>{ballots.length===0?<p>Ainda não há fichas enviadas.</p>:ballots.map((ballot,i)=><details className="admin-ballot" key={ballot.id}><summary>FICHA {String(i+1).padStart(2,'0')} <span>{new Date(ballot.updatedAt).toLocaleString('pt-BR')}</span></summary><div className="review-list">{Object.entries(ballot.choices).map(([category,choice])=><div className="review-row" key={category}><span>{category}</span><strong>{choice}</strong></div>)}</div></details>)}</>}</main></div>
}
createRoot(document.getElementById('admin-root')).render(<App/>);
