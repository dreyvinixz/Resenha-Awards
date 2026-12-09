import { finalistMonogram, finalistPortrait } from './ballotData.js';
import { loadImage, wrapText } from './canvasUtils.js';
import { finalCategories, gameArt, gifPreviews } from './finalBallot.js';
import resenhaMark from '../favicon.svg?url';

const width = 1080;
const height = 1440;
const thumbnailSize = 62;
const choiceFont = size => '800 ' + size + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
const categoryFont = '700 22px "Barlow Condensed", "Arial Narrow", sans-serif';

function polygon(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function drawContained(ctx, image, x, y, w, h) {
  const scale = Math.min(w / image.width, h / image.height);
  const drawnWidth = image.width * scale;
  const drawnHeight = image.height * scale;
  ctx.drawImage(image, x + (w - drawnWidth) / 2, y + (h - drawnHeight) / 2, drawnWidth, drawnHeight);
}

function videoFrame(source) {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const timer = setTimeout(() => finish(null), 4000);
    function finish(frame) {
      clearTimeout(timer);
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(frame);
    }

    function capture() {
      const frame = document.createElement('canvas');
      frame.width = video.videoWidth;
      frame.height = video.videoHeight;
      try {
        frame.getContext('2d').drawImage(video, 0, 0);
        finish(frame);
      } catch {
        finish(null);
      }
    }

    video.muted = true;
    video.preload = 'auto';
    video.onerror = () => finish(null);
    video.onseeked = capture;
    video.onloadeddata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0.4) video.currentTime = Math.min(0.8, video.duration / 3);
      else capture();
    };
    video.src = source;
  });
}

function thumbnailFor(option) {
  const portrait = finalistPortrait(option);
  const game = gameArt[option];
  const source = portrait?.image ?? (game && '/assets/votacao/games/' + game + '.webp') ?? gifPreviews[option];
  if (!source) return Promise.resolve(null);
  return source.endsWith('.mp4') ? videoFrame(source) : loadImage(source).catch(() => null);
}

function drawThumbnail(ctx, entry, x, y) {
  const size = thumbnailSize;
  ctx.fillStyle = '#222c20';
  ctx.fillRect(x, y, size, size);
  if (entry.image) {
    if (finalistPortrait(entry.choice)?.isSheet) {
      const side = entry.image.width * 0.17;
      ctx.drawImage(entry.image, entry.image.width * 0.125, 0, side, side, x, y, size, size);
    } else {
      drawContained(ctx, entry.image, x + 3, y + 3, size - 6, size - 6);
    }
  } else {
    ctx.fillStyle = '#fcee09';
    ctx.font = '800 28px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(finalistMonogram(entry.choice), x + size / 2, y + 40);
    ctx.textAlign = 'start';
  }
  ctx.strokeStyle = '#62754f';
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
}

function drawEntry(ctx, entry, index) {
  const x = 48 + (index % 3) * 330;
  const y = 264 + Math.floor(index / 3) * 209;
  polygon(ctx, '#252f24', [[x, y], [x + 307, y], [x + 324, y + 17], [x + 324, y + 195], [x, y + 195]]);
  polygon(ctx, '#111814', [[x + 1, y + 1], [x + 307, y + 1], [x + 323, y + 17], [x + 323, y + 194], [x + 1, y + 194]]);
  drawThumbnail(ctx, entry, x + 16, y + 14);

  ctx.font = categoryFont;
  ctx.fillStyle = '#a7f294';
  wrapText(ctx, entry.category.toLocaleUpperCase('pt-BR'), 222).forEach((line, row) => {
    ctx.fillText(line, x + 91, y + 38 + row * 22);
  });
  ctx.fillStyle = '#eaf1e6';
  let fontSize = 35;
  ctx.font = choiceFont(fontSize);
  let lines = wrapText(ctx, entry.choice, 292, Infinity);
  while (lines.length > 3 && fontSize > 22) {
    fontSize -= 1;
    ctx.font = choiceFont(fontSize);
    lines = wrapText(ctx, entry.choice, 292, Infinity);
  }
  if (lines.length > 3) lines = wrapText(ctx, entry.choice, 292, 3);
  lines.forEach((line, row) => {
    ctx.fillText(line, x + 16, y + 112 + row * 33, 292);
  });
}

export async function createFinalVoteCard(choices, preview) {
  const entries = finalCategories.flatMap(({ name }) => choices[name] ? [{category:name, choice:choices[name]}] : []);
  const thumbnails = new Set(entries.map(({ choice }) => choice));
  const fonts = [
    document.fonts.load(choiceFont(35)),
    document.fonts.load(categoryFont),
    document.fonts.load('900 94px "Barlow Condensed"'),
  ];
  const [mark, images] = await Promise.all([
    loadImage(resenhaMark),
    Promise.all([...thumbnails].map(async choice => [choice, await thumbnailFor(choice)])),
    Promise.allSettled(fonts),
  ]);
  const imageByChoice = new Map(images);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas indisponível');

  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, '#181c0b');
  background.addColorStop(0.33, '#090e0d');
  background.addColorStop(1, '#101d15');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  polygon(ctx, '#1a2c1a', [[0, 1110], [1080, 812], [1080, 882], [0, 1180]]);
  polygon(ctx, '#293214', [[415, 0], [1080, 0], [1080, 150], [318, 203]]);
  polygon(ctx, '#56f400', [[0, 240], [31, 232], [31, 1323], [0, 1333]]);
  polygon(ctx, '#fcee09', [[48, 226], [876, 226], [903, 234], [48, 234]]);
  polygon(ctx, '#fcee09', [[930, 227], [1032, 227], [1032, 233], [950, 233]]);

  ctx.drawImage(mark, 48, 50, 126, 126);
  ctx.fillStyle = '#a7f294';
  ctx.font = '700 27px "Barlow Condensed", sans-serif';
  ctx.fillText('RESENHA AWARDS 2026', 190, 75);
  ctx.fillStyle = '#fcee09';
  ctx.font = '900 94px "Barlow Condensed", sans-serif';
  ctx.fillText('MINHA VOTAÇÃO', 184, 166, 850);

  entries.forEach((entry, index) => drawEntry(ctx, { ...entry, image:imageByChoice.get(entry.choice) }, index));

  ctx.fillStyle = '#81947b';
  ctx.font = '700 23px "Barlow Condensed", sans-serif';
  ctx.fillText(preview ? 'PRÉVIA LOCAL / SIMULAÇÃO' : 'VOTAÇÃO FINAL', 48, 1375);
  ctx.textAlign = 'end';
  ctx.fillStyle = '#fcee09';
  ctx.fillText(entries.length + ' CATEGORIAS', 1032, 1375);

  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(Error('Não foi possível gerar a imagem'));
  }, 'image/png'));
}
