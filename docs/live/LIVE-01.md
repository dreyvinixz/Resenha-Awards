# LIVE-01 — Auditório virtual do Resenha Awards

A rota `/live/` abre uma sala 3D com palco, telão, duas entradas cênicas para apresentadores e 32 assentos em quatro fileiras. A composição usa a referência arquitetônica da cerimônia para a escala do palco, as curvas laterais e a escadaria. As cores, o logotipo do projeto e o material demonstrativo do telão compõem a identidade da sala.

## Execução local

Use Node.js 22.13 ou superior. Para abrir apenas a experiência 3D com o servidor de desenvolvimento do Vite, execute os comandos abaixo.

```sh
npm ci
npm run dev:web
```

Abra `http://localhost:5173/live/`, usando a porta que o Vite informar. Para conferir o build pelo servidor Node.js usado pelo projeto, execute os comandos abaixo.

```sh
npm run build
npm start
```

Abra `http://127.0.0.1:4175/live/` com a configuração padrão. O comando `npm run dev` inicia o Vite e a API para testar os fluxos do site na mesma sessão. Os testes automatizados do auditório rodam com `npm run test:live`.

## Controles

| Ação | Controle |
| --- | --- |
| Visão geral, primeira pessoa, terceira pessoa, palco e telão | Teclas `1` a `5` ou seletor na parte inferior |
| Caminhar nos modos em primeira e terceira pessoa | `W`, `A`, `S`, `D` |
| Olhar ao redor | Arraste no cenário ou use `Shift` + clique para capturar o mouse. `Esc` libera a captura |
| Sentar ou levantar | `E` ao aparecer a indicação do assento |
| Dirigir a demonstração | Abra **Direção** para trocar a câmera, a iluminação, a mídia, a qualidade e os efeitos |
| Acompanhar desempenho e deslocamento | O mesmo painel mostra FPS, tempo por quadro, chamadas de desenho, triângulos e posição XYZ |

Clicar na cena a partir de um enquadramento fixo passa para a primeira pessoa. Os três presets de iluminação são Cerimônia, Ensaio e Finale. O telão alterna entre logotipo, abertura, categoria fictícia, duas imagens e uma vinheta WebM local em loop.

## Arquitetura

| Módulo em `src/live/` | Responsabilidade |
| --- | --- |
| `main`, `Scene`, `SceneMessage` | Entrada independente do Vite, carregamento sob demanda da cena, Canvas R3F, métricas e recuperação de falhas gráficas |
| `Auditorium`, `Stage` | Sala, passagens, estruturas de teto, portal dos apresentadores, escadaria e palco com geometria procedural |
| `Seating`, `geometry` | Cadeiras com posições estáveis e lotes de `InstancedMesh` por peça, reutilizados também em outros elementos repetitivos |
| `Lighting` | Presets, luzes coloridas, sombras estáticas, feixes aditivos, halos seletivos e partículas |
| `StageScreen`, `media` | Superfície com `CanvasTexture`, transições por dissolução e carregamento da galeria e do vídeo quando selecionados |
| `Avatar`, `PlayerController`, `CameraController` | Personagem procedural provisório, entrada de teclado e mouse, colisões, postura sentada e interpolação de câmera |
| `ShowControls`, `state`, `configuration` | Painel, comandos e snapshots locais com Zustand, dimensões, fileiras e presets |

O Vite gera uma entrada própria para o auditório e o servidor existente resolve `dist/live/index.html`. A cena, seus controladores e seu CSS são carregados pela rota `/live/`. A movimentação usa o tempo do quadro e subdivide deslocamentos longos para respeitar os assentos e os degraus. As câmeras interpolam posição, orientação e campo de visão usando o loop do R3F. O personagem visual pode ser substituído por um GLB animado que consuma posição, orientação e estado de caminhada e de assento.

Para ajustar a lotação, edite `seating.rows` e `seating.perSide` em `configuration.ts`. A quantidade é `rows × perSide × 2`. Ao ampliar a lotação, confira o espaço de circulação com os espaçamentos e dimensões da sala. Cada assento tem ID, fileira, número, posição, orientação, encaixe, ponto de saída e ocupante. O contador começa em A-1.

Troque o manifesto em `media.ts` para mudar textos ou caminhos das mídias. As duas imagens e o vídeo em `assets/live/` foram produzidos para esta demonstração. O modo Logotipo usa o arquivo do Resenha Awards que já integra o repositório. O vídeo é pausado e liberado ao trocar de conteúdo, e os recursos gráficos criados pelo módulo são descartados na desmontagem.

### Dependências

| Pacote | Versão instalada | Uso |
| --- | --- | --- |
| `three` | 0.187.0 | Renderer WebGL, geometria, materiais e matemática |
| `@react-three/fiber` | 9.8.2 | Integração com React e loop de renderização |
| `@react-three/drei` | 10.7.9 | Geometria arredondada do cenário e do avatar |
| `zustand` | 5.1.0 | Estado local e acesso aos comandos pela interface e pela cena |
| `@types/three` | 0.187.0 | Tipos TypeScript |

A instalação resolveu React e React DOM 19.3.1 com R3F 9 e Drei 10, sem alteração nas versões de React, Vite, TypeScript, PixiJS ou GSAP. A interpolação usa a matemática do Three.js no loop da cena, que também é usado para ajustar as câmeras ao movimento e ao assento. [Documentação de compatibilidade do R3F](https://r3f.docs.pmnd.rs/getting-started/installation)

## Verificação

- `npm run build`, `npm run typecheck`, `npm run check` e `npm run test:live` passaram. Os cinco testes de estado cobrem IDs e lotação, proximidade e saída, validade e propriedade das ocupações, degraus e limites, e comandos válidos e inválidos da apresentação.
- No Chrome e no Edge, a partir do build servido pelo Node.js, foram exercitados os cinco enquadramentos, a movimentação, as colisões com assento e limite diante do telão, a subida dos degraus, o sentar e levantar no assento D-5, o arraste do mouse e a captura com desbloqueio na troca de câmera.
- O painel alterou a iluminação, o conteúdo, os efeitos e a resolução dos três níveis. A verificação visual comparou quadros da abertura, categoria, troca das imagens da galeria e reprodução em movimento da vinheta. O servidor respondeu HTTP 206 a uma solicitação de intervalo do WebM.
- O navegador exibiu a alternativa para WebGL desabilitado e a mensagem de recuperação após simular perda do contexto gráfico.
- A página inicial, as duas entradas existentes de indicações, a votação e a organização abriram pelo build local. Em SQLite temporário, o smoke test percorreu o redirecionamento e o callback Discord com respostas simuladas, salvou e consultou uma indicação e uma ficha de teste, verificou a área de organização, o acesso por código e a saída da sessão. A verificação não usou contas Discord nem dados reais. O comportamento com o PostgreSQL de produção não foi exercitado.

## Desempenho medido

As medições foram feitas no mesmo Windows com Intel Core i5-11400H. O Chrome 158.0.8127.108 usou a Intel UHD Graphics na seleção automática. O Edge 158.0.4370.61, já configurado para alto desempenho no Windows, usou a NVIDIA GeForce GTX 1650 Max-Q. Os dois renderizadores foram confirmados como ANGLE/D3D11 pelo próprio contexto WebGL. As preferências gráficas do Windows foram consultadas durante o teste.

Cada navegador executou o build local com viewport CSS de 1440 × 900 e DPR do navegador em 1,5. O cenário usou a câmera geral, iluminação Cerimônia, logotipo e efeitos ligados. Foram coletados intervalos de `requestAnimationFrame` por 8 segundos por nível, após cerca de 2 segundos para estabilização. As chamadas e os triângulos são a amostra de `renderer.info.render` durante o regime estável.

| Qualidade | DPR máximo | Resolução renderizada | Sombras | Chamadas | Triângulos |
| --- | ---: | ---: | --- | ---: | ---: |
| Low | 0,75 | 1080 × 675 | Desligadas | 164 | 136.240 |
| Medium, padrão | 1,0 | 1440 × 900 | 1024² | 177 | 136.540 |
| High | 1,65 | 2160 × 1350 | 2048² | 177 | 136.540 |

| Qualidade | Chrome / Intel UHD FPS médio | p95 do quadro | Edge / GTX 1650 FPS médio | p95 do quadro |
| --- | ---: | ---: | ---: | ---: |
| Low | 106,8 | 16,7 ms | 117,5 | 8,5 ms |
| Medium | 60,9 | 16,8 ms | 120,0 | 8,4 ms |
| High | 30,4 | 33,5 ms | 120,0 | 8,4 ms |

As medições descrevem duas configurações de navegador e GPU no mesmo computador. Na GTX, os tempos observados de aproximadamente 8,4 ms acompanharam a cadência de cerca de 120 quadros por segundo da sessão. O teste não mede a taxa máxima que a GPU poderia entregar sem esse limite.

Low desativa os efeitos atmosféricos. Medium e High usam resolução e mapas de sombra distintos, além de 70 e 150 partículas, respectivamente. A resolução para no DPR físico do navegador. As sombras são calculadas para a arquitetura e as cadeiras fixas. Os números são uma medição local da câmera geral e variam por máquina, navegador e enquadramento.

O Vite sinaliza o chunk 3D sob demanda com aproximadamente 950 kB minificado e 253 kB em gzip. No Chrome, a dependência R3F emitiu um aviso de depreciação de `THREE.Clock` durante a inicialização. A execução e a captura prosseguiram normalmente.

## Capturas reais

Capturadas no Edge executando o build local na GTX 1650 Max-Q.

**Visão geral, com palco, corredores e plateia**

![Visão geral do auditório](screenshots/auditorio.webp)

**Exploração do corredor central em terceira pessoa**

![Avatar caminhando pelo corredor central](screenshots/exploracao.webp)

**Terceira pessoa, com o avatar usando o assento D-5**

![Avatar sentado na plateia](screenshots/assento.webp)

**Palco no preset Finale, com categoria de demonstração e painel Direção**

![Palco com painel Direção e categoria de demonstração](screenshots/direcao.webp)

**Câmera dedicada ao telão durante a vinheta local**

![Vinheta em reprodução no telão](screenshots/telao-video.webp)

## Limitações e preparação multiplayer

- A exploração usa teclado e mouse. A tela pode ser aberta em uma janela estreita, mas o deslocamento por toque não faz parte desta versão. A validação gráfica foi realizada no Chrome e no Edge para Windows.
- As colisões cobrem paredes, contorno navegável do palco, degraus e cadeiras com volumes simplificados. As entradas dos apresentadores fazem parte do cenário da sala, e a vinheta de demonstração é silenciosa.
- A sessão e as escolhas do painel vivem em memória e reiniciam ao recarregar a rota. WebGL 2 é necessário para iniciar a cena. A mensagem de perda de contexto oferece recarregar ou voltar ao site.
- `SeatCommand` leva uma intenção de sentar ou levantar e identifica o assento e o participante. `applySeatCommand` valida distância, altura, ocupação, duplicidade por participante e propriedade da liberação. `ShowCommand` e `applyShowCommand` definem as mudanças permitidas no estado da apresentação.
- Uma futura camada WebSocket pode transportar essas intenções e distribuir snapshots versionados, usando posição e identidade verificadas pelo servidor para autorizar assentos e permissões de direção. A reconexão poderá hidratar a cena com o snapshot atual. Nesta etapa, o estado é local e não estabelece conexões nem consulta dados da votação.
