export const categories = ['Jack do Ano','Piada do Ano','Goy do Ano','Foid do Ano','Membro do Ano','Revelação do Ano','Ragebait do Ano','Rage do Ano','Game do Ano da gurizada','Resenha do Ano','Resenhudo do Ano','Larp do Ano','Mídias do Ano','GIFs do Ano','Música do Ano'];
export const candidates = [
  {name:'Banana', image:'/assets/CHARACTERS/Banana.png'},
  {name:'Giani', image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_53_00-5.png'},
  {name:'Andrey', image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_53_02-8.png'},
  {name:'Marcelo', image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_52_59-2.png'},
];
export const portraits = [...candidates,
  {name:'Digo',image:'/assets/CHARACTERS/Digo%20-%20Ficha%20de%20personagem.png',isSheet:true,ceremonyCrop:{x:145,y:0,width:340,height:261}},
  {name:'Thigas',image:'/assets/cenario1/Guerreiro%20Cibern%C3%A9tico%20em%20Armadura%20Negra.png'},
  {name:'Valinks',image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_52_59-3.png'},
  {name:'Max',image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_53_00-4.png'},
  {name:'Katsuo',image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_53_01-6.png'},
  {name:'Jota',image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_53_01-7.png'},
  {name:'Fiend',image:'/assets/cenario1/Imagem%20do%20ChatGPT%2024%20de%20nov.%20de%202026,%2002_53_03-9.png'},
];

const finalistPortraits = new Map(portraits.map(portrait => [portrait.name, portrait]));
finalistPortraits.set('Banana.cdr', finalistPortraits.get('Banana'));
finalistPortraits.set('Maxtron', { image:'/assets/votacao/maxtron.png' });
finalistPortraits.set('BotBanana', { image:'/assets/votacao/bot-banana.png' });

export function finalistPortrait(option) {
  return finalistPortraits.get(option);
}

export function finalistMonogram(option) {
  const name = option.match(/\(([^)]+)\)$/)?.[1] ?? option;
  return (name.match(/[\p{L}\p{N}]/gu) ?? []).slice(0, 2).join('').toLocaleUpperCase('pt-BR');
}
