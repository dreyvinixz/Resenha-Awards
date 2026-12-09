import { useState } from 'react';
import { finalistMonogram, finalistPortrait } from './ballotData.js';
import { gameArt, gifPreviews } from './finalBallot.js';
import resenhaMark from '../favicon.svg?url';

export function FinalistPortrait({ option }) {
  const portrait = finalistPortrait(option);
  if (portrait?.isSheet) return <span className="final-sheet-portrait" aria-hidden="true"><img src={portrait.image} alt=""/></span>;
  if (portrait) return <img className="final-portrait" src={portrait.image} alt=""/>;
  return <span className="final-monogram" aria-hidden="true">{finalistMonogram(option)}</span>;
}

export function GameArtwork({ option }) {
  const art = gameArt[option];
  return <span className={art ? 'final-game-art final-game-art--' + art : 'final-game-art final-game-art--cards'} aria-hidden="true">
    {art && <img src={'/assets/votacao/games/' + art + '.webp'} alt=""/>}
  </span>;
}

function StageMedia({ option, source }) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [playing, setPlaying] = useState(!reducedMotion);
  if (source.endsWith('.mp4')) {
    return <video className="final-stage-media" aria-label={option} controls
      autoPlay={!reducedMotion} muted playsInline loop preload="metadata" src={source}/>;
  }
  return playing
    ? <img className="final-stage-media" src={source} alt={'Prévia de ' + option}/>
    : <button type="button" className="final-stage-play" onClick={() => setPlaying(true)}>REPRODUZIR {option}</button>;
}

export function BallotStage({ category, choice }) {
  const media = gifPreviews[choice];
  const words = choice?.split(' ') ?? [];
  const highlight = category.kind === 'jokes' && words.length >= 6;
  return <div className={'final-stage final-stage--' + category.kind}
    data-selected={Boolean(choice)} data-art={gameArt[choice]}>
    {!choice ? <div className="final-stage-empty">
      <img src={resenhaMark} alt=""/>
      <p>Selecione um finalista para ver no palco.</p>
    </div> : <div className="final-stage-reveal" key={choice}>
      {['people', 'bots'].includes(category.kind) && <div className="final-stage-character"><FinalistPortrait option={choice}/></div>}
      {category.kind === 'games' && <GameArtwork option={choice}/>}
      {media && <StageMedia option={choice} source={media}/>}
      <p className="final-stage-name">
        {highlight ? <>{words.slice(0, -3).join(' ')} <em>{words.slice(-3).join(' ')}</em></> : choice}
      </p>
    </div>}
  </div>;
}

export function BallotSeal() {
  return <div className="final-seal" aria-hidden="true">
    <img src={resenhaMark} alt=""/>
    <img src={resenhaMark} alt=""/>
  </div>;
}
