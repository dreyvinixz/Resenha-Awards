# LIVE-04 — Personagens, animação e reações

O auditório usa o mesmo palco, telão, iluminação, assentos e direção das etapas anteriores. A LIVE-04 acrescenta avatares com esqueleto, reações da plateia e gestos de apresentação na sala existente.

## Operação

- Abra `/live/` e use `3` para ver seu personagem em terceira pessoa. Os comandos de movimento e a tecla `E` continuam disponíveis nas câmeras pessoais.
- Em **Reações**, use **Aplaudir**, **Acenar** ou **Comemorar**. O servidor confirma a reação e a envia à sala. A cadeira continua reservada durante reações sentadas.
- O botão **Roupa**, ao lado das reações, permite escolher entre **Avatar 1**, **Avatar 2** e **Avatar 3**. O servidor atribui um desses figurinos ao entrar e mantém a escolha durante a reconexão. Os vínculos configurados em `RESENHA_LIVE_CHARACTER_BINDINGS`, por exemplo `ID_DISCORD=digo,OUTRO_ID=thigas`, têm prioridade na atribuição. Os figurinos com microfone ficam reservados aos apresentadores. No desenvolvimento em loopback, `RESENHA_LIVE_LOCAL_CHARACTERS=true` também libera o modelo Visitante para testes.
- Os visuais exclusivos **Apresentador 1** e **Apresentador 2** são atribuídos aos dois primeiros Presenters sem vínculo explícito, conforme disponibilidade. O servidor impede que ambos ocupem o mesmo visual e conserva a escolha durante uma reconexão temporária. Use `presenter1` ou `presenter2` nos vínculos por Discord para definir o figurino de cada pessoa. A [captura dos pilotos](characters/apresentadores-piloto.webp) foi feita na prévia local `/live/?demo=presenters`.
- Um Presenter pode parar sobre uma das duas marcas autorizadas do palco e usar **Gestos de apresentação**. O gesto termina ao andar, sair da marca, sentar ou desativá-lo. A câmera da organização continua sob controle da central.

## Catálogo e pipeline

`src/live/characters/catalog.mjs` define o contrato `CharacterDefinition`. Cada entrada contém ID, nome, GLB, retrato, altura, escala, origem, materiais, esqueleto, clipes, ajuste sentado, colisor de referência e política de LOD. As ligações com contas Discord vivem na configuração privada do servidor. A geometria, os retratos e os clipes ficam em `assets/live/characters/`.

| ID | Referência observada | Triângulos do GLB | Triângulos do LOD |
| --- | --- | ---: | ---: |
| visitante (`visitor`) | Traje neutro e viseira azul, desenho original | 5.208 | 864 |
| `digo` | Ficha de Digo, roupa escura com detalhes dourados | 6.552 | 756 |
| `thigas` | Ficha Thigas Mecânico e guerreiro de armadura escura de `cenario1`, detalhes vermelhos | 6.888 | 900 |
| `jota` | Ficha JOTA Cyberpunk, jaqueta e acentos azuis | 6.552 | 756 |
| `presenter1` | Figurino original azul-marinho e dourado, microfone | 7.392 | 864 |
| `presenter2` | Figurino original prata e turquesa, microfone | 7.728 | 900 |

A auditoria encontrou retratos e fichas com vistas do personagem em `assets/CHARACTERS/` e ilustrações de apresentação em `assets/cenario1/`. O gerador local cria os **modelos piloto provisórios**, com contornos, vestuário e cores inspirados nessas fichas. Os retratos dos pilotos são recortes das fichas já presentes no projeto. A malha estilizada é modelada em código e usa materiais originais com cores por vértice. O gerador e as coreografias foram escritos para o projeto. A entrega usa apenas as artes existentes do repositório e os novos recursos originais. As artes preexistentes seguem os direitos aplicáveis ao projeto, sem concessão adicional de licença de terceiros. A aparência dos pilotos foi verificada no navegador e permanece uma interpretação das referências.

O esqueleto compartilhado usa metros, `+Y` para cima e `-Z` para a frente. `Hips` sustenta `Spine` e `Head` e os pares de braços, antebraços, mãos, coxas, canelas e pés. `Grip_R` carrega o microfone nos dois visuais de Presenter. Os microfones fazem parte dos GLBs e a animação Speaking aproxima a mão da boca. A malha tem skin com pesos rígidos por região para manter o acabamento estilizado do piloto. O GLB inclui Idle, Walk, Turn, Sit Down, Seated Idle, Stand Up, Clap, Wave, Speaking e Celebrate, incluindo três variantes sentadas de reação.

Para incluir outro integrante, prepare as duas versões GLB com a mesma hierarquia ou exporte clipes que respeitem os nomes do catálogo. Inclua um retrato autorizado e inspecione a região dos pés, o quadril a aproximadamente 0,51 m durante a animação sentada e a posição `Grip_R`. Registre o ID e os caminhos no catálogo, execute `npm run test:live`, inspecione o modelo local e, quando aplicável, configure a associação Discord no ambiente do servidor. `python scripts/live/generate-characters.py`, com Pillow, reproduz os pilotos e seus LODs. O GLB armazena índices de 16 bits e cores e pesos compactados; o LOD usa a mesma animação em malha reduzida. As dimensões físicas de navegação continuam sob as regras compartilhadas do auditório. O colisor por personagem serve de referência para futuros perfis distintos.

## Sincronização

```mermaid
flowchart LR
  I["Cliente solicita reação, personagem ou gesto"] --> S["Servidor valida identidade, papel e postura"]
  S --> A["Estado com clipe, tempo, velocidade e reação"]
  A --> C["Clientes amostram o clipe no relógio comum"]
  F["Frames de posição e confirmação de assento"] --> C
  C --> M["AnimationMixer por esqueleto"]
```

| Mensagem | Operação |
| --- | --- |
| `room:character` | Solicita um ID autorizado. A lista da sala publica o modelo confirmado. |
| `room:react` | Solicita uma reação com duração de 1,7 a 2,2 s e intervalo mínimo de 2,9 s entre novas reações. |
| `room:speak` | Solicita início ou término do gesto. O servidor exige o papel Presenter e uma marca do palco para iniciar. |
| `room:animation` | Publica ID da pessoa, clipe, timestamp, velocidade e, quando pertinente, fim, reação, assento e fase de transição. |
| `room:welcome` | Envia a lista de personagens disponíveis e o estado visual necessário para entrada tardia e reconexão. |
| `room:frame` / `room:seat` | Reutilizam o protocolo autoritativo de pose e ocupação. |

O servidor deriva Idle, Walk e Turn da entrada validada. A reserva autoritativa aciona Sit Down e Seated Idle. Stand Up libera o assento e usa a saída já validada, com um trecho visual interpolado e a altura da câmera sincronizada ao movimento. Uma saída imediata pode iniciar o clipe de levantar na fase correspondente à pose de sentar. Reações aplicam a variante da postura e retornam ao estado vigente; caminhada pode interromper uma reação de pé. Cada cliente interpola posição e rotação e usa o tempo do servidor para amostrar seus esqueleto e mixer independentes. O cursor avança no relógio da sala mesmo com atualização gráfica reduzida. Somente intenção e estado compacto passam pelo Socket.IO.

As malhas e materiais são compartilhados por arquivo. Cada avatar recebe seu esqueleto clonado, enquanto o nome tem uma textura gerada para aquela pessoa. A qualidade Low usa o LOD para todos. Medium e High escolhem o nível por distância e os avatares mais distantes atualizam a pose em torno de 15 Hz. O modelo do personagem usa iluminação da cena e fica fora do passe de sombras dinâmicas. Uma silhueta local preserva a representação durante o carregamento ou se ambos os GLBs falharem. O cache gráfico e os mixers são encerrados com a cena.

## Validação

- `npm run check`, `npm run typecheck`, `npm run build` e `npm run test:live` passaram. A suíte executou 32 testes após adicionar os figurinos dos apresentadores. Os novos testes leem os GLBs, verificam o catálogo e exercitam seleção autorizada, pose sentada exclusiva, reação, entrada tardia, reconexão e gestos com Socket.IO real.
- O roteiro gráfico exercita caminhada, troca do modelo, sentar, levantar, aplausos sentados e aceno simultâneo em dois clientes Chrome, atualização dos ossos, apresentação no palco, mudança da câmera oficial e fallback por bloqueio dos GLBs. Em um roteiro separado, dois clientes receberam Abertura e Music Reactive, reproduziram vídeo e trilha e receberam a pausa acionada pela central. O papel Presenter do roteiro usa uma sessão Discord assinada com identidade e segredo exclusivamente de teste. O login externo do Discord fica fora desse roteiro.
- [Aplausos](characters/aplausos.webp), [apresentador no palco](characters/apresentador.webp), [avatar de fallback](characters/fallback.webp), [32 avatares](characters/plateia-32.webp) e [gravação da execução](characters/demonstracao.webm).

## Benchmark gráfico

Modo local de desenvolvimento `/live/?avatars=32` com opções 1, 8, 16 e 32. O roteiro preenche as cadeiras e anima os modelos em fases distintas, e fica disponível em Vite no loopback. Esse modo renderiza os esqueletos e a cena em um Chrome e mantém a conexão multiplayer desligada. Os testes Socket.IO medem outra dimensão da aplicação.

Chrome 158.0.8127.108 em Windows, GTX 1650 Max-Q confirmada pelo renderer WebGL Direct3D11. Viewport 2.160 × 1.350. A resolução efetiva é 1.620 × 1.012 em Low e 2.160 × 1.350 em Medium e High. Cada linha usa cerca de 4 s após 1,1 s de aquecimento, câmera geral e cena no estado inicial. `1% low` é a taxa equivalente da média do 1% de frames mais lentos. CPU é a ocupação da thread principal medida pelo Chrome DevTools. GPU e VRAM pertencem à placa inteira e incluem outros processos. Heap é a memória JavaScript do Chrome. Carga vai da navegação até a conclusão dos modelos e inclui o custo do Vite. O primeiro caso inclui a partida a frio; os seguintes reaproveitam cache HTTP.

| Qualidade | Avatares | FPS | 1% low | Quadro p95 (ms) | Draw calls | Triângulos | Heap (MiB) | Carga (ms) | CPU (%) | GPU (%) | VRAM (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 1 | 120,0 | 97,3 | 9,3 | 171 | 137.344 | 31,7 | 3.570 | 29,6 | 41,0 | 935 |
| Low | 8 | 120,0 | 83,3 | 9,3 | 178 | 143.032 | 30,4 | 1.173 | 28,6 | 40,2 | 935 |
| Low | 16 | 120,0 | 90,6 | 9,3 | 186 | 149.584 | 38,0 | 1.086 | 30,6 | 40,6 | 932 |
| Low | 32 | 120,0 | 78,0 | 9,8 | 202 | 162.688 | 48,4 | 1.156 | 44,6 | 45,2 | 935 |
| Medium | 1 | 120,0 | 100,4 | 9,1 | 190 | 137.632 | 40,0 | 1.052 | 26,1 | 53,6 | 996 |
| Medium | 8 | 119,2 | 56,2 | 9,1 | 197 | 143.320 | 54,2 | 1.028 | 31,1 | 57,8 | 972 |
| Medium | 16 | 120,0 | 98,2 | 9,1 | 205 | 149.872 | 42,1 | 1.053 | 32,7 | 60,0 | 1.033 |
| Medium | 32 | 120,0 | 79,2 | 9,1 | 221 | 240.340 | 45,9 | 1.053 | 40,8 | 63,0 | 1.004 |
| High | 1 | 120,0 | 102,7 | 9,0 | 190 | 141.976 | 22,9 | 1.030 | 23,1 | 56,6 | 935 |
| High | 8 | 120,0 | 94,7 | 9,3 | 197 | 187.168 | 35,8 | 1.087 | 34,5 | 56,8 | 1.047 |
| High | 16 | 120,0 | 90,3 | 9,2 | 205 | 237.568 | 35,9 | 1.109 | 35,4 | 63,6 | 1.028 |
| High | 32 | 120,0 | 90,1 | 9,6 | 221 | 338.368 | 29,9 | 1.117 | 46,3 | 65,4 | 1.004 |

Em High, os 32 avatares usaram o modelo completo pelo enquadramento escolhido. A média superou a meta de 60 FPS nos três testes com a plateia completa. A medição vale para essa janela, máquina e enquadramento. Os [dados brutos](characters/benchmark.json) incluem frames, tempo médio e contagem de recursos gráficos. O relatório evita inferir desempenho de 32 navegadores ou um limite global de latência.

Para repetir, inicie `npm run dev` e execute `python scripts/live/character-benchmark.py benchmark.json --base http://127.0.0.1:5173` com Playwright Python e Chrome. O roteiro gráfico é `scripts/live/character-browser.py`, com Pillow, Playwright e o FFmpeg instalado pelo Playwright. Use um servidor de testes dedicado em loopback com o segredo de fixture definido em `scripts/live/harness.mjs`, `RESENHA_LIVE_LOCAL_CHARACTERS=true`, `RESENHA_LIVE_LOCAL_DIRECTOR=true`, o ID de teste como Presenter e o vínculo desse ID com `thigas`. Execute `python scripts/live/character-browser.py pasta-de-evidencias --base URL_LOCAL`.

## Limitações

Os pilotos usam pesos rígidos e gestos corporais autorados; detalhes faciais, ajuste por contato de pés e modelos finais dependem de trabalho de arte posterior. As reações conservam o estado da cadeira. A navegação usa o mesmo volume físico dos participantes atuais e tolerâncias do cenário; novos tamanhos de personagem exigirão validação de colisão e encaixe. O benchmark usa uma janela local curta e inicia o estado visual em Reception.
