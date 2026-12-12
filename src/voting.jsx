import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { finalCategories } from './finalBallot.js';
import { BallotSeal, BallotStage, FinalistPortrait, GameArtwork } from './BallotStage.jsx';
import { createFinalVoteCard } from './finalVoteCard.js';
import '../styles.css';

const preview = import.meta.env.DEV &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
  new URLSearchParams(location.search).get('preview') === '1';

async function requestBallot(options) {
  const response = await fetch('/api/votacao', options);
  if (response.status === 401 && !options) return null;
  const data = await response.json();
  if (response.status === 423 && data.closed) return data;
  if (!response.ok) throw new Error(data.error || 'Não foi possível acessar a votação.');
  return data;
}

function BallotSummary({ choices }) {
  return <dl className="review-list">
    {Object.entries(choices).map(([name, choice]) => (
      <div className="review-row" key={name}><dt>{name}</dt><dd>{choice}</dd></div>
    ))}
  </dl>;
}

function VotingSound() {
  const track = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);

  async function toggleSound() {
    const audio = track.current;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setError(false);
    if (audio.error) audio.load();
    audio.volume = 0.38;
    try {
      await audio.play();
    } catch (failure) {
      if (failure.name !== 'AbortError') setError(true);
    }
  }

  return <div className="vote-sound">
    <audio ref={track} src="/assets/votacao/ambiente-resenha.mp3" preload="none" loop
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onError={() => { setPlaying(false); setError(true); }} />
    <button type="button" className="vote-sound-toggle" onClick={toggleSound}
      aria-label="Som ambiente" aria-pressed={playing}>
      Som ambiente <span aria-hidden="true">{playing ? 'Ligado' : 'Desligado'}</span>
    </button>
    {error && <span className="vote-sound-error" role="status">Áudio indisponível. Tente novamente.</span>}
  </div>;
}

function VoteAccess({ onEnter, loginError }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function enter(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/votacao/acesso', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({code:code.trim()}),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
      }
      const account = await requestBallot();
      if (!account) throw new Error('Não foi possível abrir sua ficha. Confira o código e tente novamente.');
      onEnter(account);
    } catch (failure) {
      setError(failure.message || 'Não foi possível entrar. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="nomination-form ballot-form">
    <h2>ENTRE PARA VOTAR<span>.</span></h2>
    <p className="form-description">Use sua conta do servidor ou o código individual enviado pela organização.</p>
    <a className="form-submit" href="/api/auth/discord?returnTo=%2Fvotacao%2F">ENTRAR COM DISCORD</a>
    {loginError && <p className="form-feedback" role="alert">{loginError === 'nao-membro'
      ? 'Não foi possível confirmar que você faz parte do servidor.'
      : 'O login não foi concluído. Tente entrar novamente.'}</p>}
    <form className="vote-access-code" onSubmit={enter}>
      <label htmlFor="voting-code">CÓDIGO INDIVIDUAL</label>
      <input id="voting-code" type="password" value={code} onChange={event => setCode(event.target.value)}
        required autoComplete="off" spellCheck={false} maxLength={64} />
      <button className="form-submit" disabled={busy}>{busy ? 'VALIDANDO…' : 'ENTRAR COM CÓDIGO'}</button>
      {error && <p className="form-feedback" role="alert">{error}</p>}
    </form>
  </section>;
}

function VoteCard({ choices }) {
  const [imageUrl, setImageUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let url;
    createFinalVoteCard(choices, preview).then(blob => {
      if (cancelled) return;
      url = URL.createObjectURL(blob);
      setImageUrl(url);
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [choices, attempt]);

  return <div className="final-vote-card">
    {imageUrl ? <>
      <img className="vote-card-preview" src={imageUrl} alt="Meu cartão de votação do Resenha Awards. A lista de escolhas em texto está logo abaixo."/>
      <a className="form-submit" href={imageUrl} download="resenha-awards-minha-votacao.png">BAIXAR CARTÃO EM PNG</a>
    </> : failed ? <>
      <p role="status">Não foi possível gerar a imagem do cartão.</p>
      <button className="form-submit" type="button" onClick={() => {
        setFailed(false);
        setAttempt(previous => previous + 1);
      }}>TENTAR NOVAMENTE</button>
    </> : <p role="status">Gerando seu cartão de votação…</p>}
  </div>;
}

function BallotOption({ category, option, checked, onChange }) {
  return <label className="final-choice">
    <input type="radio" name={category.name} value={option} checked={checked} onChange={onChange}/>
    {['people', 'bots'].includes(category.kind) && <span className="final-choice-portrait"><FinalistPortrait option={option}/></span>}
    {category.kind === 'games' && <GameArtwork option={option}/>}
    <span className="final-choice-name">{option}</span>
  </label>;
}

function Voting() {
  const [account, setAccount] = useState(preview ? { name:'Prévia local', allowEdits:true } : undefined);
  const [choices, setChoices] = useState({});
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [justSubmitted, setJustSubmitted] = useState(false);
  const heading = useRef(null);
  const category = finalCategories[step];
  const selectedCount = finalCategories.filter(({name, options}) => options.includes(choices[name])).length;
  const loginError = new URLSearchParams(location.search).get('login');
  const saved = account?.ballot && !editing;
  const closed = account?.closed === true;
  const orderedChoices = () => Object.fromEntries(finalCategories.map(({name}) => [name, choices[name]]));

  function openAccount(data) {
    setAccount(data);
    setChoices(data?.ballot?.choices ?? {});
    setStep(0);
    setEditing(false);
    setJustSubmitted(false);
  }

  async function load() {
    setError('');
    try {
      openAccount(await requestBallot());
    } catch {
      setError('Não foi possível carregar a votação. Tente novamente.');
    }
  }

  useEffect(() => { if (!preview) load(); }, []);

  async function leaveCodeAccess() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/votacao/acesso', {method:'DELETE'});
      if (!response.ok) throw new Error('Não foi possível sair do acesso por código.');
      openAccount(closed ? {closed:true} : null);
    } catch {
      setError('Não foi possível sair do acesso por código. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  function goTo(nextStep) {
    setStep(nextStep);
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (category) {
      goTo(step + 1);
      return;
    }
    if (busy || selectedCount !== finalCategories.length) return;
    setBusy(true);
    setError('');
    try {
      const result = preview ? { ballot:{ choices:orderedChoices(), updatedAt:new Date().toISOString() } } : await requestBallot({
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({choices:orderedChoices()}),
      });
      if (result.closed) { openAccount({...account, closed:true, allowEdits:false}); return; }
      setAccount({...account, ballot:result.ballot});
      setJustSubmitted(true);
      setEditing(false);
      requestAnimationFrame(() => heading.current?.focus());
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="nomination-page">
    <header className="form-header">
      <a href="/" className="form-brand"><img src="/assets/Logo%20Neon%20RESENHA%20AWARDS.png" alt="Resenha Awards"/></a>
      <a href="/" className="form-back">VOLTAR AO SITE</a>
    </header>
    <main className={account ? 'ballot-layout voting-layout' : 'ballot-layout'}>
      <div className="ballot-intro">
        <div className="vote-intro-toolbar">
          <span className="form-overline">RESENHA AWARDS 2026</span>
          <VotingSound/>
        </div>
        <h1>VOTAÇÃO <br/><em>FINAL.</em></h1>
        <div className="form-intro-rule"/>
        <p>{closed ? 'A votação final foi encerrada.' : 'Escolha um finalista por categoria e confira sua ficha antes de enviar.'}</p>
        {preview && <p className="ballot-note">Prévia local. Suas escolhas valem só nesta simulação.</p>}
        {account && !closed && !saved && <p className="ballot-count" aria-live="polite">{selectedCount} de {finalCategories.length} categorias preenchidas</p>}
        {account?.byCode && <button type="button" className="ballot-secondary vote-code-logout" disabled={busy} onClick={leaveCodeAccess}>SAIR DO ACESSO POR CÓDIGO</button>}
        {saved && error && <p className="form-feedback" role="alert">{error}</p>}
      </div>

      {closed && !saved ? <section className="nomination-form ballot-form">
        <h2>Votação encerrada</h2>
        <a className="form-back" href="/live/">Ir para o auditório</a>
      </section> : account === undefined ? <section className="nomination-form ballot-form">
        <p role="status">{error || 'Carregando a votação…'}</p>
        {error && <button type="button" className="form-submit" onClick={load}>TENTAR NOVAMENTE</button>}
      </section> : !account ? <VoteAccess onEnter={openAccount} loginError={loginError}/>
      : saved ? <section className="nomination-form ballot-form final-ballot">
        <div className={justSubmitted ? 'final-receipt final-receipt--new' : 'final-receipt'}>
          <BallotSeal/>
          <h2 ref={heading} tabIndex={-1}>{preview ? 'SIMULAÇÃO CONCLUÍDA' : 'VOTO REGISTRADO'}<span>.</span></h2>
          <p className="form-description">{account.name} · {new Date(account.ballot.updatedAt).toLocaleString('pt-BR')}</p>
        </div>
        <VoteCard key={account.ballot.updatedAt} choices={account.ballot.choices}/>
        <details className="final-vote-card-details">
          <summary>Ver escolhas em texto</summary>
          <BallotSummary choices={account.ballot.choices}/>
        </details>
        {account.allowEdits && <button type="button" className="form-submit" onClick={() => {
          setJustSubmitted(false);
          setEditing(true);
          goTo(0);
        }}>EDITAR FICHA</button>}
      </section> : <form className="nomination-form ballot-form final-ballot" onSubmit={submit}>
        <div className="form-top"><span>{category ? `CATEGORIA ${step + 1} DE ${finalCategories.length}` : 'REVISÃO'}</span><span>{account.name}</span></div>
        <div className="final-progress" role="progressbar" aria-label="Categorias revisadas"
          aria-valuemin={0} aria-valuemax={finalCategories.length} aria-valuenow={step}>
          {finalCategories.map(({name}, index) => <span key={name} data-state={index < step ? 'done' : index === step ? 'active' : 'pending'}/>)}
        </div>
        <h2 id="ballot-step" ref={heading} tabIndex={-1}>{category?.name || 'CONFIRA SUA FICHA'}<span>.</span></h2>
        {category ? <div className="final-category" key={category.name}>
          <BallotStage category={category} choice={choices[category.name]}/>
          <fieldset className={'final-options final-options--' + category.kind} aria-labelledby="ballot-step">
            {category.options.map(option => <BallotOption
              key={option} category={category} option={option}
              checked={choices[category.name] === option}
              onChange={() => setChoices(previous => ({...previous, [category.name]:option}))}
            />)}
          </fieldset>
        </div> : <BallotSummary choices={orderedChoices()}/>}
        <div className="final-actions">
          {step > 0 && <button type="button" className="ballot-secondary" disabled={busy} onClick={() => goTo(step - 1)}>VOLTAR</button>}
          <button className="form-submit" disabled={busy || (category ? !category.options.includes(choices[category.name]) : selectedCount !== finalCategories.length)}>
            {category ? (step === finalCategories.length - 1 ? 'REVISAR FICHA' : 'PRÓXIMA CATEGORIA') : busy ? 'ENVIANDO…' : 'CONFIRMAR VOTO'} <span aria-hidden="true">↗</span>
          </button>
        </div>
        {error && <p className="form-feedback" role="alert">{error}</p>}
      </form>}
    </main>
  </div>;
}

createRoot(document.getElementById('form-root')).render(<Voting/>);
