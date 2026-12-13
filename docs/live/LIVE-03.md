# LIVE-03 — Central de direção e sincronização de mídia

A LIVE-03 usa o mesmo auditório aprovado em `cd89ac5`, a iluminação de `bf023d2` e o servidor multiplayer de `7d4c375`. A central é uma interface de operação em `/live/controle/`. A conexão da central recebe o estado da sala sem ocupar uma vaga ou criar um avatar.

## Operação

Inicie o servidor com `npm run dev` para usar o proxy do Vite, ou use `npm run build` seguido de `npm start` para servir o build. A plateia entra automaticamente em `/live/`. Use perfis independentes para simular visitantes distintos. Para operar a central em desenvolvimento, inicie o Node ligado a `127.0.0.1` com `RESENHA_LIVE_LOCAL_DIRECTOR=true` e abra `/live/controle/`. Use **Entrar como diretor local** na tela de acesso. O modo local fica indisponível em produção e no Render. Em produção, apresentadores e diretores entram com Discord e recebem seus papéis das listas configuradas no servidor.

1. Escolha uma cena na fila. **NEXT** prepara a próxima cena da fila no Preview. Os botões de seta reordenam a fila no servidor.
2. Ajuste o conteúdo do telão, a luz, a câmera, o efeito, as fontes e a transição da cena. O modo Texto aceita título e subtítulo próprios. Esses ajustes ficam no navegador da direção até **TAKE**.
3. **TAKE** agenda a cena com antecedência de 430 ms. O Program muda quando o servidor confirma a revisão. Marque **Sequencial** para percorrer a ordem nas cenas que têm duração.
4. Use **Câmera e efeitos ao vivo** e **Mídia e áudio ao vivo** para intervenções no Program. Os quatro canais têm seleção de mídia, reprodução, pausa, reinício, busca, volume, mute, fade e repetição. **Pausar mídias e efeitos** interrompe os canais e efeitos no estado compartilhado, cancela uma entrada pendente e encerra o modo sequencial.
5. Na plateia, **Ativar áudio** inicia a escuta local. O controle de volume do participante é independente dos níveis transmitidos pela direção. **Câmera oficial** acompanha os planos autorizados e **Minha cadeira** retorna à primeira pessoa quando o avatar está sentado. O enquadramento pessoal continua disponível no seletor anterior.

A sequência de exemplo tem Recepção, Abertura, Apresentadores, Introdução da categoria, Exibição dos finalistas, Suspense, Revelação demonstrativa, Aplausos, Intervalo e Encerramento. Os nomes de finalistas e do vencedor são fictícios.

## Arquitetura e protocolo

`server/show-control.mjs` guarda Program, fila, revisão operacional, agendamento pendente, solicitações e um registro circular de até 80 ações. Todos os comandos da antiga mesa no auditório passam pela mesma autoridade. `src/live/show/catalog.mjs` e `cues.mjs` definem mídia, efeitos, planos e as cenas de demonstração. O servidor confere identificadores de catálogo e tipo de canal. O cliente busca os arquivos locais por HTTP, enquanto o Socket.IO transporta estados e comandos.

| Evento | Fluxo |
| --- | --- |
| `show:welcome` | Entrega a mesa e o relógio ao socket autorizado do Director. |
| `show:desk` | Publica fila, registro e solicitações na central. |
| `show:command` | Valida papel, identificador de comando e revisão esperada. O retorno informa aceite ou motivo da rejeição. |
| `show:scheduled` | Envia a próxima revisão e o início programado aos participantes para preparar e aplicar no horário. |
| `room:show` | Confirma o Program, com ID do evento, revisão, emissão, início e transições. |
| `show:preload` | Antecipa a mídia da próxima cena sem alterar o volume, a imagem ou o Program. |
| `show:request` | Envia o pedido de avanço do Presenter a partir da marca de apresentação. |

O snapshot do auditório inclui o Program confirmado e um agendamento ainda pendente. Cada canal carrega o catálogo selecionado, a posição-base, o instante correspondente, o estado de reprodução e os ajustes de mixagem. Ao entrar ou reconectar, o navegador calcula a posição esperada no mesmo relógio. O timestamp do vídeo é acompanhado com uma sonda de ida e volta do Socket.IO. Desvios pequenos são absorvidos com ajuste de taxa de até 9%. Um desvio acima de 300 ms dispara busca. Pausa, busca e loop reancoram o transporte. [HTMLMediaElement.currentTime](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/currentTime)

O telão reutiliza sua textura Canvas e o estilo das etapas anteriores. Para a vinheta GIF, o Canvas projeta os quadros pré-decodificados no instante da timeline, inclusive na entrada tardia. A vinheta audiovisual, a trilha e as imagens são recursos locais. A faixa e a vinheta reaproveitam recursos da LIVE-01.1. Aplausos e ambiente são amostras sintetizadas para a demonstração. A iluminação musical reutiliza o analisador FFT no canal de trilha antes do fader local.

A plateia começa na câmera oficial e pode alternar entre Oficial (`1`), 1ª pessoa (`2`) e 3ª pessoa (`3`). A câmera oficial inclui os planos fixos, o Travelling lateral e o **Travelling frontal**. Este último começa no fundo do auditório, percorre o corredor central em oito segundos e mantém o enquadramento frontal do palco. Está disponível em **Plano oficial** e no Preview. A posição física do avatar continua sob controle do servidor multiplayer. Em Direção, desmarque **Transições da câmera oficial** para fazer cortes entre planos. O Travelling continua em movimento. **Movimento reduzido** usa planos fixos e evita as transições animadas. O Travelling frontal mostra diretamente o enquadramento final. Confetes e fumaça respeitam efeitos locais, movimento reduzido e qualidade. Blackout, revelação dourada e destaque usam envelopes temporais nos mesmos refletores do palco.

## Permissões

- Visitantes e contas autenticadas podem salvar um apelido no menu do auditório. O navegador guarda o apelido e o servidor valida e atualiza o nome na lista de participantes. A identidade e as permissões da conta autenticada continuam vinculadas ao Discord.
- A entrada pública cria uma sessão anônima assinada e restrita ao papel Participant. Tanto a plateia anônima quanto a equipe continuam sujeitas à capacidade e às regras de assentos da sala. O ticket local de direção tem assinatura própria e requer ativação explícita em um servidor de desenvolvimento ligado ao loopback.
- Director é identificado pelo servidor pelo cookie assinado do Discord ou pelo ticket de desenvolvimento local. A autorização é aplicada à página no Node, à rota correspondente no Vite e ao handshake do socket de controle.
- Presenter pode ocupar as marcas laterais no palco e solicitar avanço. Director decide se aceita ou dispensa o pedido. O restante do palco continua navegável como na LIVE-02.
- Participant conserva câmera, qualidade e áudio locais. O servidor rejeita comandos de direção sem a autorização correspondente.
- O servidor rejeita comandos duplicados, obsoletos, com campos inválidos ou acima da frequência permitida. O log guarda ação, autoria, horário e resultado. A desconexão da direção preserva o Program e o modo sequencial já confirmados.

## Vídeos sincronizados

Na central, selecione **Vídeo sincronizado** e escolha o arquivo no canal **Áudio do vídeo** antes do TAKE. As quatro mídias com exibição autorizada ficam em `assets/live/ceremony/clips/`. O servidor distribui o instante de início, e cada navegador baixa o MP4 por HTTP.

## Validação executada

- Build, typecheck, checagem de sintaxe e **25 testes** passaram. A suíte preserva os testes de assentos, movimentação, conexão e permissões, e adiciona agendamento, fila, retomada de mídia, interrupção, execução sequencial, catálogo, rejeições, fades por canal e solicitação de avanço do Presenter. A validação de identidade usa sessões Discord assinadas com chave de teste e convidados locais, sem contas Discord reais.
- Após abrir a plateia sem login, a suíte passou a ter 27 testes. No Chrome, um visitante entrou sem Discord, a central pediu autorização e o diretor local fez TAKE no mesmo perfil de navegador. A plateia recebeu o preset de Abertura, com os controles globais bloqueados no auditório.
- Em Chrome e Edge, o Preview da cena de finalistas deixou o Program em Recepção. O TAKE de Abertura chegou aos dois auditórios. Foram exercitados áudio com desbloqueio local, troca de iluminação, vídeo, loop, pausa, busca, correção de divergência, entrada tardia, reconexão e controle de volume local.
- O teste alternou a câmera oficial de Travelling para Apresentadores, mantendo a câmera do outro navegador na visão pessoal e a posição do primeiro avatar estável. A saída da aba do diretor conservou a revisão e a reprodução. Ao reabrir a central, ela recebeu o Program ainda em andamento.
- A central executou Revelação, Aplausos e passagem automática a Intervalo. O servidor autorizou a central somente para Director, inclusive pelo proxy do Vite. O teste de Presenter percorreu a sala até a marca do palco e confirmou que o pedido só avançou a fila depois do aceite da direção.
- Para reproduzir, execute `npm run test:live` e `npm run load:show -- caminho-do-relatorio.json`. Para o roteiro gráfico, abra uma central e dois perfis de plateia, prepare uma cena diferente da que está no ar, faça TAKE de Abertura e observe a retomada em um perfil aberto depois do TAKE.

## Métricas medidas

Chrome 158.0.8127.108 e Edge 158.0.4370.61 em Windows, com a GeForce GTX 1650 Max-Q confirmada via WebGL. Os tempos de mídia são diferenças absolutas de `currentTime` entre navegadores no mesmo computador, compensadas pelo intervalo entre observações e pelo wrap do loop quando aplicável. A janela foi coletada após a mídia informar que havia quadros disponíveis. Estas medidas representam o relógio do elemento HTML; não medem a saída do monitor ou do alto-falante.

| Roteiro de sincronização | Amostras | Média | p95 | Máximo |
| --- | ---: | ---: | ---: | ---: |
| Vídeo pré-carregado | 86 | 1,19 ms | 1,99 ms | 2,55 ms |
| Trilha | 85 | 10,60 ms | 25,48 ms | 28,45 ms |
| Vídeo após correção forçada | 50 | 2,88 ms | 3,54 ms | 4,19 ms |
| Entrada tardia de um terceiro contexto | 52 | 100,82 ms | 142,72 ms | 145,58 ms |
| Reconexão do segundo navegador | 50 | 0,37 ms | 0,84 ms | 1,03 ms |

Após deslocar deliberadamente o vídeo em 1,75 s, o navegador retornou à faixa de 150 ms em **788,7 ms**. A entrada tardia atingiu 142,72 ms no p95 nesta sessão, com a menor margem em relação à meta. A medição foi local e não estabelece limite para internet, outras máquinas ou outros codecs.

### Desempenho gráfico

A coleta usou Chrome em High, com framebuffer de 2160 × 1350. O ensaio simultâneo inclui a central e dois espectadores no mesmo computador, com vídeo e trilha em reprodução. O enquadramento do ensaio simultâneo é o plano oficial em movimento, com uma contagem de chamadas diferente da visão geral. Uma coleta feita com a janela em segundo plano foi descartada da comparação gráfica por limitação do navegador.

| Chrome na GTX 1650 Max-Q | FPS médio | Quadro médio | p95 de quadro | Draw calls | Triângulos |
| --- | ---: | ---: | ---: | ---: | ---: |
| LIVE-02, visão geral individual | 120,0 | 8,33 ms | 8,4 ms | 189 | 136.768 |
| LIVE-03, visão geral individual em primeiro plano, perfil Director | 119,9 | 8,34 ms | 8,4 ms | 191 | 136.888 |
| LIVE-03, abertura simultânea, câmera oficial e duas sessões de plateia | 57,1 | 17,50 ms | 25,0 ms | 162 | 133.762 |

A medição individual usou uma janela de 8 s. As duas marcas de palco visíveis ao perfil Director acrescentaram as duas chamadas de desenho e 120 triângulos. A janela simultânea de 4 s mede o conjunto de reprodução e captura em um único computador, sem isolar o custo de cada mídia ou o desempenho em computadores diferentes.

### Carga do servidor

O ensaio executou 32 clientes Socket.IO **sem renderização** e um socket de direção no mesmo servidor Node, com SQLite temporário. Foram feitas cinco mudanças de Program em 10,26 s enquanto os clientes enviavam movimento. A CPU é percentual de um núcleo lógico e a RAM é o RSS ao fim da janela. A contagem de bytes é a carga Engine.IO observada pelos clientes, sem cabeçalhos de transporte.

| Métrica | Medida |
| --- | ---: |
| Comandos confirmados pelos 32 clientes | 5 de 5 |
| RTT médio / p95 | 1,41 / 1,97 ms |
| Atraso de chegada do Program em relação ao início emitido, média / p95 | 4,80 / 16,00 ms |
| Diferença de chegada entre clientes, p95 | 1,00 ms |
| Mensagens por segundo, entrada / saída | 658,22 / 708,13 |
| Tráfego agregado, entrada / saída | 20,93 / 667,64 KiB/s |
| CPU de um núcleo | 5,63% |
| RAM residente | 88,62 MiB |

## Evidências

- [Gravação de 11,11 s](show/demonstracao.webm) com a central e os dois participantes durante as cenas, incluindo Revelação e Aplausos. A montagem usa quadros reais dos três navegadores e é visual, sem captura de áudio.
- [Preview isolado enquanto Recepção está em Program](show/preview-isolado.webp).
- [Program durante a Abertura](show/central-program.webp).
- [Dois participantes com a mesma mídia e câmeras independentes](show/cameras-independentes.webp).


## Limitações

Os monitores mostram o conteúdo do telão e a ficha de luz e câmera, sem abrir uma segunda renderização 3D. O catálogo usa arquivos locais e não oferece envio de arquivos pela central. O estado e o registro vivem em memória do processo. A posição da mídia após entrada tardia depende do carregamento local e das políticas do navegador. Os testes gráficos usam Chrome e Edge em Windows.
