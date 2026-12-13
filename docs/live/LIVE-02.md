# LIVE-02 — Auditório multiplayer em tempo real

A LIVE-02 continua a branch `feature/live-auditorium` a partir da iluminação aprovada em `bf023d2` e do auditório de `cd89ac5`. A sala única de `/live/` usa a geometria, os assentos, o palco, as luzes, o telão e os enquadramentos da versão anterior.

## Execução

Em produção, a conexão reutiliza o cookie da sessão Discord. Abra `/live/` e use **Entrar com Discord** quando a página solicitar a sessão. Use `npm run build` e `npm start` para servir o build com o Node.

Para testar localmente sem contas Discord, abra uma sessão PowerShell no worktree da feature e execute estes comandos.

```powershell
npm ci
$env:HOST = '127.0.0.1'
$env:NODE_ENV = 'development'
$env:DATABASE_URL = ''
$env:RESENHA_DEV_API_PORT = '5198'
$env:RESENHA_DATA_DIR = Join-Path $env:TEMP ('resenha-live02-' + [guid]::NewGuid().ToString('N'))
$env:RESENHA_LIVE_LOCAL_GUESTS = 'true'
$env:RESENHA_LIVE_GUEST_DIRECTOR_FIRST = 'true'
npm run dev -- --host 127.0.0.1 --port 5197 --strictPort
```

Abra `http://127.0.0.1:5197/live/` em navegadores ou perfis independentes. Clique em **Entrar como convidado local** em ambos. Com a configuração acima, o primeiro ticket local recebe o papel Director e os demais, Participant. Abas com a mesma sessão compartilham a identidade e a mais recente assume a conexão. Para servir o mesmo build diretamente pelo Node durante o dev, use `npm run build` e abra `http://127.0.0.1:5198/live/`.

| Variável | Padrão e efeito |
| --- | --- |
| `RESENHA_LIVE_CAPACITY` | 32 vagas. Aceita valores de 1 a 128. A capacidade da sala é independente das 32 cadeiras. |
| `RESENHA_LIVE_HZ` | 20 Hz, configurável entre 5 e 40 Hz. |
| `RESENHA_LIVE_GRACE_MS` | 12.000 ms para recuperar a vaga e o assento após queda do transporte. Aceita 500 a 60.000 ms. |
| `RESENHA_LIVE_DIRECTORS` e `RESENHA_LIVE_PRESENTERS` | Listas de IDs Discord separadas por vírgulas. Sem entrada em uma lista, o papel é Participant. |
| `RESENHA_LIVE_PRESENTER_ALIASES` | Pares `idAlternativo=idPrincipal` separados por vírgulas. A conta principal deve constar na lista de apresentadores. As duas contas compartilham a mesma vaga e a entrada mais recente assume a sessão. |
| `RESENHA_LIVE_PRESENTER_CAST` | IDs principais na ordem das marcas A e B. A Central preenche as vagas disponíveis com os apresentadores conectados. |
| `RESENHA_LIVE_LOCAL_GUESTS` | Desligado por padrão. Só funciona com servidor e origem locais, fora de produção e fora do Render. |
| `RESENHA_LIVE_GUEST_DIRECTOR_FIRST` | Opcional e restrito ao modo local. Atribui Director exclusivamente ao primeiro ticket emitido pelo servidor. |
| `RESENHA_DEV_API_PORT` | Porta da API e do proxy Vite durante o dev. Padrão 4175. |

## Arquitetura e decisões

- O servidor HTTP do projeto hospeda um Socket.IO em `/socket.io/live/`. O Vite encaminha o WebSocket e o endpoint de ticket ao mesmo servidor. A sala registra presença, posição, rotação, animação, cadeira, papel, conexão e última entrada válida em memória. O heartbeat do Engine.IO usa intervalo de 10 s e timeout de 5 s. [Opções do Socket.IO](https://socket.io/docs/v4/server-options/)
- O handshake verifica o cookie assinado de sessão Discord a cada conexão, inclusive no retorno de uma interrupção. O cliente recebe um identificador público do processo, nome de exibição, papel, personagem e estado público. Os IDs Discord, o cookie, as credenciais da votação e a identidade interna ficam restritos ao servidor.
- A simulação usa efeitos de caminhada normalizados e as mesmas funções de colisão e degraus dos dois lados. O cliente envia os eixos e a orientação, e o servidor calcula a posição e a animação em passos de 1/Hz. Sequências atrasadas, eixos inválidos, valores não finitos e saltos impossíveis de velocidade não são aplicados. Sem entrada recente, a caminhada para após 350 ms. O limite de eventos por conexão encerra uma conexão que exceda o orçamento.
- O jogador local é previsto no loop gráfico e tem sua posição reconciliada com a última pose reconhecida. Os avatares remotos interpolam um histórico curto no relógio comum, mantendo a pose mais recente quando o histórico acaba. As rotações seguem o menor arco. Geometrias e materiais dos avatares são compartilhados. As texturas dos nomes são geradas quando os participantes aparecem e descartadas quando saem.
- A cadeira é reservada no mesmo processamento que verifica proximidade e ocupação. A saída voluntária libera a vaga e o assento. Numa queda do transporte, a reserva permanece dentro da janela de recuperação. Ao reconectar, o servidor autentica de novo e entrega um snapshot completo da mesma identidade quando a reserva ainda existe.
- Somente Director pode trocar os controles compartilhados de preset, intensidade, velocidade e conteúdo do telão. Presenter usa as permissões de presença, movimento e assento nesta etapa. O estado tem versão, timestamp de cue e âncora de fase de iluminação. O navegador estima o deslocamento do relógio pelo ponto médio da ida e volta. Câmera, qualidade, efeitos atmosféricos, movimento reduzido e áudio ficam locais.

### Protocolo de eventos

| Direção | Evento | Entrega e conteúdo |
| --- | --- | --- |
| Servidor → cliente | `room:welcome` | Confiável. ID próprio, papel, Hz, presença, pose inicial e apresentação. |
| Servidor → todos | `room:state` | Confiável. Versão, capacidade, presença e ocupação. |
| Servidor → todos | `room:frame` | Volátil. Tick, instante do servidor e poses compactas. |
| Cliente → servidor | `room:input` | Volátil. Tupla `[seq, frente, lado, yaw]`; a posição nunca é um campo do comando. |
| Cliente → servidor | `room:seat` | Confiável com ack. Ações `sit` e `stand`, com ID da cadeira quando necessário. |
| Servidor → solicitante | `room:pose` | Confiável. Correção imediata após sentar ou levantar. |
| Cliente → servidor e servidor → todos | `room:show` | Comando validado com ack na entrada e snapshot confiável versionado na saída. |
| Cliente → servidor | `room:clock` | Sonda leve com timestamp do servidor no ack. |
| Servidor → cliente | `room:closed` | Motivo da desconexão determinada pelo servidor. |

A pose usa a tupla `[id, xMm, yMm, zMm, yawMil, animação, seqProcessada]`. A posição é quantizada em milímetros e a rotação em milirradianos. O campo de animação indica parado, caminhando ou sentado.

```mermaid
sequenceDiagram
    participant A as Navegador A
    participant S as Node e Socket.IO
    participant B as Navegador B
    A->>S: Handshake com cookie
    S-->>A: Snapshot e papel
    B->>S: Handshake com cookie
    S-->>B: Snapshot, incluindo A
    par Entrada e predição local
        A->>S: Eixos, yaw e sequência
        B->>S: Eixos, yaw e sequência
    end
    Note over S: Passo autoritativo a 20 Hz
    S-->>A: Poses e sequência reconhecida
    S-->>B: Poses e sequência reconhecida
    Note over A,B: Reconciliação local e interpolação remota
    A->>S: Pedido de assento
    S-->>A: Ack e pose encaixada
    S-->>B: Ocupação atualizada
```

## Reprodução dos testes

Execute `npm run test:live` para os testes de regras, estado e transporte. `npm run load:live` sobe instâncias temporárias do servidor do projeto, usa clientes Socket.IO sem renderização e imprime as amostras. Passe um caminho de arquivo após `--` para salvar o relatório JSON.

Para combinar duas sessões gráficas com dois clientes sem renderização, mantenha os navegadores na sala local e execute `node scripts/live/guests.mjs http://127.0.0.1:5198 2 20`. Os dois convidados adicionais permanecem conectados por 20 segundos. Teste a cadeira concorrente aproximando dois participantes do mesmo assento, pressionando **E** nos dois clientes e conferindo no painel que há um único ocupante.

Abra **Direção** no participante Director e alterne iluminação ou conteúdo do telão. O valor deve aparecer também no painel do participante sem permissão. Para testar a recuperação, interrompa temporariamente o transporte de um cliente sentado e restabeleça a conexão dentro da janela configurada.

## Validação executada

- Build, typecheck e checagem de sintaxe passaram.
- Os 18 testes automatizados verificaram o estado anterior, a física compartilhada, a interpolação, a autenticação, a capacidade, pedidos inválidos, permissões, versões, entrada tardia, disputa de cadeira e expiração da reserva. A prova de identidade usou cookies de sessão assinados com uma chave de teste do servidor e o fluxo inicial de redirecionamento OAuth, sem consultar contas Discord reais.
- O Chrome e o Edge abriram processos independentes com WebGL confirmado na GTX 1650 Max-Q. Os dois andaram na mesma sala, viram os avatares remotos com nomes, disputaram D-5, receberam a mesma ocupação e voltaram à sala após uma interrupção do WebSocket. O comando de levantar foi refletido nas duas interfaces.
- Em uma sala com dois navegadores e dois clientes sem renderização, ambos os navegadores exibiram quatro participantes. O telão recebeu a seleção da direção nas duas páginas, e a vinheta voltou a reproduzir quadros em movimento. Câmeras e qualidade individual continuaram locais. Um terceiro contexto gráfico confirmou a conexão pelo proxy Vite.
- O teste de carga executou separadamente 8, 16 e 32 participantes sem renderização. Os testes de 50, 100 e 200 ms usaram quatro clientes sem renderização e atraso aplicado na camada de teste. A perda foi simulada omitindo envios de intenção, sem alterar a rede do Windows.

## Métricas gráficas

Chrome 158.0.8127.108 e Edge 158.0.4370.61 em Windows, com ANGLE/D3D11 na GTX 1650 Max-Q. A coleta foi feita no Chrome em qualidade High, viewport CSS de 1440 × 900 e buffer de 2160 × 1350. A câmera geral, o logotipo e o preset Reception foram mantidos. As amostras de FPS e frame time cobrem oito segundos de `requestAnimationFrame`. A latência é a estimativa mostrada na interface no fim da janela. Zero representa arredondamento em milissegundos na rede local.

| Cenário | Gráficos + carga | FPS médio | Quadro médio | p95 de quadro | Draw calls | Triângulos | RTT no HUD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| LIVE-01.1, referência | 1 + 0 | 119,6 | 8,36 ms | 8,5 ms | 189 | 136.768 | — |
| LIVE-02, individual | 1 + 0 | 120,0 | 8,33 ms | 8,4 ms | 189 | 136.768 | 2 ms |
| LIVE-02, outro avatar fora do enquadramento | 2 + 0 | 119,9 | 8,34 ms | 8,5 ms | 189 | 136.768 | 0 ms |
| LIVE-02, avatar remoto na plateia visível | 2 + 0 | 109,9 | 9,10 ms | 16,7 ms | 206 | 142.134 | 3 ms |
| LIVE-02, sessão mista com avatares fora do enquadramento | 2 + 2 | 112,9 | 8,86 ms | 16,6 ms | 189 | 136.768 | 2 ms |

O cenário individual atingiu a mesma cadência da referência da LIVE-01.1. Os cenários simultâneos foram executados com os dois renderizadores no mesmo computador, compartilhando a GPU. Com um avatar remoto em quadro, foram observadas 17 chamadas de desenho e 5.366 triângulos a mais na amostra. O teste de 32 participantes mede servidor e rede, sem estimar o desempenho gráfico de 32 avatares em tela.

## Servidor e rede

Medições com o servidor Node real, SQLite temporário e clientes Socket.IO sem renderização. Cada tamanho de sala recebeu entradas a 20 Hz e sondas periódicas por cerca de 10 s, após aquecimento. O tráfego soma a carga Engine.IO observada pelos clientes, contando a identificação do pacote e excluindo cabeçalhos WebSocket, TCP e TLS. Mensagens e tráfego são agregados no servidor, em entrada e saída. CPU representa o tempo do processo em relação a um núcleo lógico, e RAM é o RSS no fim da janela.

| Participantes | RTT médio / p95 (ms) | Mensagens/s entrada / saída | Tráfego entrada / saída (KiB/s) | CPU | RAM (MiB) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 0,67 / 1,06 | 168,5 / 168,5 | 4,8 / 44,8 | 3,87% | 74,15 |
| 16 | 0,58 / 0,85 | 336,5 / 336,5 | 9,6 / 162,8 | 2,64% | 80,93 |
| 32 | 0,91 / 1,41 | 673,8 / 673,8 | 19,3 / 622,0 | 3,26% | 82,23 |

Os cenários de atraso injetaram metade do RTT antes do envio da intenção e metade antes de registrar a atualização observada. O tempo de confirmação abaixo inclui também o tick do servidor e a observação pelos outros três clientes. Cinco das 48 intenções foram omitidas em cada cenário, simulando cerca de 10,4% de perda na camada de aplicação.

| RTT simulado | Intenções omitidas | Entregues aos observadores | p95 até observação |
| ---: | ---: | ---: | ---: |
| 50 ms | 5/48 | 43 | 125,87 ms |
| 100 ms | 5/48 | 43 | 216,14 ms |
| 200 ms | 5/48 | 43 | 279,93 ms |

## Capturas simultâneas

A gravação de 11 segundos mostra duas sessões abertas em processos independentes, movimentação, reservas em cadeiras distintas e a atualização quando um participante se levanta. [Ver gravação](multiplayer/demonstracao.webm)

Os pares mostram o Chrome à esquerda e o Edge à direita. São quadros reais da mesma sala com sessões independentes.

![Dois participantes no auditório](multiplayer/dois-navegadores.webp)

![A cadeira D-5 aparece ocupada nas duas sessões](multiplayer/assento-compartilhado.webp)

## Limitações

A sala funciona em um processo. Uma reinicialização do Node perde presença, assentos reservados e estado da apresentação. Os avatares passam uns pelos outros e se limitam à colisão com o cenário existente. A timeline compartilha o relógio da cue, enquanto o início e a posição exata do áudio e dos vídeos continuam locais. O modo local exige perfis independentes para representar pessoas distintas. O transporte exige WebSocket. As medições acima usam o computador e a rede local de teste.
