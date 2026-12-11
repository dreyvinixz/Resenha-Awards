# LIVE-01.1 — Iluminação dinâmica e reativa

A atualização usa o auditório aprovado em `cd89ac5`. Os seis refletores do teto agora acompanham fisicamente a direção dos feixes. O palco, a plateia e o telão conservam a geometria, a composição e os enquadramentos da LIVE-01.

## Prévia local

```sh
npm ci
npm run dev:web
```

Abra `/live/` no endereço informado pelo Vite. Para conferir o build, execute `npm run build` e `npm run preview`. Use **Direção → Iluminação** para escolher um preset e expanda **Ajustes de iluminação** para acessar intensidade, velocidade, atmosfera e movimento reduzido.

Para ouvir e ver a reação da luz, selecione **Music Reactive**, mantenha **Reatividade no Music Reactive** marcada e clique em **Reproduzir trilha**. Os medidores mostram graves, médios e agudos independentemente do preset. A trilha é silenciosa até o clique e pode ser pausada no mesmo painel.

## Presets

| Preset | Comportamento |
| --- | --- |
| Reception | Azul e violeta com ambiente contínuo e varredura lenta, do palco às primeiras fileiras. |
| Presentation | Branco quente e dourado. Os feixes se concentram no palco e nas entradas de apresentadores, com luz reduzida na plateia. |
| Nominees | Feixes sincronizados junto ao telão e intensidade que cresce ao longo dos primeiros 4,8 s. |
| Suspense | A transição reduz a luz ambiente. Os feixes mais estreitos ganham intensidade ao longo de 9,2 s. |
| Winner Reveal | Feixes dourados se abrem até 4,3 s. A volta a Presentation começa aos 6,3 s e termina aos 10,2 s. |
| Music Reactive | Os níveis da trilha modulam feixes, escadaria, estrutura lateral e atmosfera. A reatividade pode ser desligada com o áudio em reprodução. |
| Blackout | Apaga gradualmente a iluminação cênica. Os corredores e os degraus conservam luz mínima de navegação. O conteúdo do telão é controlado independentemente. |

A transição entre presets usa easing de 1,85 s. O modo de movimento reduzido estabiliza a direção dos refletores e retira a pulsação periódica dos acabamentos. A configuração padrão segue `prefers-reduced-motion`.

## Implementação

- `LightingController` usa referências ao Three.js e buffers reutilizados para aplicar o quadro de iluminação no loop da cena. As superfícies luminosas do palco e do auditório usam os materiais controlados sem trocar sua geometria.
- `LightingPresets` define paletas, níveis, largura de feixe e os alvos das três duplas de refletores. `MovingHead` orienta o corpo, a lente e o cone com os mesmos ângulos de pan e tilt. As duplas espelham o movimento. `LightBeam` fornece o cone aditivo com bordas suaves, halo e a textura usada para simular luz refletida no piso.
- As seis luzes reais da LIVE-01 continuam sendo o orçamento da cena. O único mapa de sombras usa o refletor fixo e o mesmo tamanho por qualidade. Os refletores móveis simulam a projeção com cones e manchas de luz, sem sombras dinâmicas. Low mantém a animação dos refletores e materiais. Medium e High exibem também feixes e partículas com efeitos habilitados.
- `LightingState` armazena o preset, o timestamp de início em milissegundos Unix, o preset anterior e as preferências. A velocidade usa uma âncora de fase para evitar salto ao ajustar o controle. `LightingTimeline` calcula a progressão e a volta de Winner Reveal por tempo absoluto. Numa troca interrompida, a sessão local usa o quadro corrente como origem da próxima transição.
- `AudioAnalyzer` conecta um único elemento de áudio ao `AnalyserNode`. A FFT tem 2048 amostras, com bandas de 35–180 Hz, 180–2400 Hz e 2400–11000 Hz. O RMS da forma de onda estima a energia, e um limiar adaptativo estima as batidas com intervalo mínimo de 480 ms. O analisador amostra até 35 vezes por segundo e atualiza os medidores cerca de 10 vezes por segundo. Os envelopes graduais e os limites de ganho contêm as variações rápidas. [Web Audio API e FFT](https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode/getFloatFrequencyData)
- Graves e batidas acrescentam intensidade às luzes principais e aos degraus. Médios modulam os movimentos e as laterais. Agudos afetam detalhes. A energia global altera a densidade dos feixes. O áudio é sintetizado para esta demonstração e servido localmente a partir de `assets/live/lighting-demo.webm`. A implementação usa a Web Audio API do navegador, sem novas dependências npm.

### Sincronização futura

Os comandos de seleção e ajuste são serializáveis. Uma futura autoridade pode emitir o preset, seu instante de início e a fase de movimento, além de publicar parâmetros e snapshots versionados. A timeline permite reconstruir uma cue ininterrupta a partir do relógio da sessão. Para sincronizar o Music Reactive entre participantes, a próxima etapa precisará alinhar a reprodução local da faixa com um relógio comum ou distribuir os níveis de áudio. A sessão atual é local.

## Validação

- `npm run typecheck`, `npm run build`, `npm run check` e `npm run test:live` passaram. O conjunto de 11 testes cobre estado, lotação, colisões básicas, comandos da apresentação, presets, andamento da timeline, limites dos ajustes, distribuição espectral, energia e estimação de batidas.
- No Chrome e na GTX 1650 Max-Q, o build exibiu os sete presets, a volta automática de Winner Reveal e a sinalização dos corredores durante Blackout. A comparação de quadros confirmou a varredura em Reception e a estabilização com movimento reduzido. A trilha produziu valores variáveis nos três medidores, e o painel executou os ajustes de intensidade, velocidade, atmosfera, sensibilidade, reatividade, reprodução e pausa.
- O teste de regressão percorreu o caminho a partir do fundo da sala, sentou e levantou no assento D-5, subiu a escadaria e verificou a visão geral, primeira pessoa, terceira pessoa, palco e telão. No telão, a abertura substituiu o logotipo e o vídeo local voltou a reproduzir quadros em movimento.
- Na sessão instrumentada, três ciclos de Low/High e de ativação dos efeitos terminaram com os mesmos contadores WebGL. Foram registrados 9 texturas, 606 buffers, 12 programas, 4 framebuffers e 0 renderbuffers ao voltar ao High. As repetições de reprodução e pausa mantiveram um único contexto e um único analisador. Ao simular a perda de WebGL, a interface mostrou a alternativa de recuperação e o Chrome registrou o encerramento do contexto de áudio.
- A análise de recursos cobre o roteiro testado no Chrome para Windows. Os feixes e reflexos são simulações visuais, e a análise de batidas é aproximada.
## Desempenho comparado

Os dois builds foram executados no mesmo Chrome 158.0.8127.108 em Windows, com NVIDIA GeForce GTX 1650 Max-Q selecionada e confirmada pelo WebGL via ANGLE/D3D11. A câmera geral, o viewport CSS de 1440 × 900, o DPR físico de 1,5, o logotipo no telão e a opção de efeitos foram mantidos em todas as coletas. Cada janela mediu 8 s de `requestAnimationFrame`, depois de 2,2 s de estabilização. Chamadas e triângulos são amostras de `renderer.info.render`. O cenário reativo foi medido separadamente, com a trilha tocando e os medidores visíveis.

| Qualidade · Renderização | Build e preset | FPS médio | Quadro médio (ms) | p95 (ms) | Draw calls | Triângulos |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Low · 1080 × 675 | LIVE-01 · Cerimônia | 120 | 8,33 | 8,4 | 164 | 136.240 |
| Low · 1080 × 675 | LIVE-01.1 · Reception | 119,9 | 8,34 | 8,4 | 170 | 136.480 |
| Low · 1080 × 675 | LIVE-01.1 · Music Reactive | 119,4 | 8,38 | 8,4 | 170 | 136.480 |
| Medium · 1440 × 900 | LIVE-01 · Cerimônia | 120 | 8,33 | 8,4 | 177 | 136.540 |
| Medium · 1440 × 900 | LIVE-01.1 · Reception | 119,8 | 8,35 | 8,4 | 189 | 136.768 |
| Medium · 1440 × 900 | LIVE-01.1 · Music Reactive | 120 | 8,33 | 8,4 | 189 | 136.768 |
| High · 2160 × 1350 | LIVE-01 · Cerimônia | 120 | 8,33 | 8,4 | 177 | 136.540 |
| High · 2160 × 1350 | LIVE-01.1 · Reception | 119,6 | 8,36 | 8,5 | 189 | 136.768 |
| High · 2160 × 1350 | LIVE-01.1 · Music Reactive | 120 | 8,33 | 8,4 | 189 | 136.768 |

Na câmera geral, a cadência permaneceu em torno de 120 FPS nesta sessão. O Low acrescentou seis chamadas para as bases físicas dos refletores. Em Medium e High, as seis manchas projetadas no piso elevaram o acréscimo total a 12 chamadas. A medição acompanha a cadência do navegador e da tela, sem determinar a taxa máxima da GPU. O Vite mantém o aviso de tamanho para o chunk 3D sob demanda, com aproximadamente 956 kB minificado e 256 kB em gzip.

## Capturas da execução

A gravação de 20,6 s mostra a entrada em Winner Reveal, a volta a Presentation e o começo de Music Reactive. Os quadros vieram do Chrome e a trilha local foi sincronizada usando o instante observado de início da reprodução. [Ver gravação](lighting/demonstracao.webm)

**Reception com varredura azul e violeta**

![Reception no auditório real](lighting/reception.webp)

**Winner Reveal durante a expansão dos feixes**

![Winner Reveal no auditório real](lighting/winner-reveal.webp)

**Music Reactive com a trilha e os medidores em operação**

![Music Reactive no auditório real](lighting/music-reactive.webp)

Outros presets capturados no navegador. [Presentation](lighting/presentation.webp) · [Nominees](lighting/nominees.webp) · [Suspense](lighting/suspense.webp) · [Blackout](lighting/blackout.webp)
