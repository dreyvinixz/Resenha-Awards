# LIVE-05 — Motor da cerimônia e entrega de prêmios

O ensaio usa o auditório, o Show Control, os avatares e as câmeras dos checkpoints anteriores. O motor usa as 15 categorias e seus finalistas de `src/finalBallot.js`, incluindo Bot do Ano. A lista de categorias, as fichas dos personagens, os jogos e as mídias locais formam o catálogo do telão. A direção escolhe vencedores fictícios e pode escalar avatares para os representar no ensaio.

## Operação

1. Abra `/live/controle/` como Director. No desenvolvimento em loopback com `RESENHA_LIVE_LOCAL_DIRECTOR=true`, use **Entrar como diretor local**.
2. Clique em **Iniciar ensaio**. Escolha os Presenters que já estão conectados. A entrada pode ser autorizada no painel e o TAKE de **Entrada dos apresentadores** abre o palco aos selecionados. Cada um preserva sua movimentação e suas câmeras pessoais.
3. Use **NEXT** para preparar a próxima fase e **Editar prévia** para ajustar telão, câmera, iluminação, efeitos e mídia antes do **TAKE**. Na **Prévia**, use **2D** para conferir o telão ou **3D** para ver o palco e a câmera em silêncio. **Rever prévia** reinicia o movimento. Na preparação oficial, a lista de fases permite preparar e transmitir outra fase da recepção ao suspense. A revelação e a entrega seguem a sequência. Na revelação oficial, o telão mantém o card da apuração. Durante a introdução, os cards ou o suspense, **Salvar escalação privada** permite escolher o finalista fictício e, em categorias de pessoas, um avatar conectado ou ainda reservado durante uma queda. Defina a posição inicial dos cards, a ordem e os segundos de exibição em **Apresentação dos finalistas**.
4. O TAKE da revelação aciona o preset Winner Reveal e os confetes. O avatar escalado recebe um convite pessoal. Após aceitar, ele pode ir ao palco por uma câmera pessoal. A marca azul indica a posição de recebimento.
5. O apresentador responsável pela categoria vai à marca dourada. Em **Entrega do troféu**, use **Pegar troféu** e, quando os dois estiverem parados nas marcas, **Entregar troféu**. O troféu permanece com o vencedor durante a fotografia, o agradecimento e o retorno, até o intervalo. O diretor pode acionar ou encerrar os gestos corporais.
6. Vencedores desconectados, convidados que recusam e categorias sem avatar seguem pelo agradecimento. Para uma entrega presencial bloqueada por ausência ou indisponibilidade, use **Prosseguir sem entrega**. Para substituir um apresentador desconectado, selecione outro no mesmo slot e, se necessário, retome o troféu do pedestal.
7. **Pausar cerimônia** interrompe mídia e cards. **Retomar cerimônia** recupera a posição. **Repetir cena** funciona nas fases sem entrega; **Confirmar salto** abre a categoria escolhida. Cada TAKE, salto ou confirmação do troféu exige uma ação da direção.

As fases do ensaio e da cerimônia oficial entram sem trilha, ambiente ou efeitos sonoros automáticos. Para colocar áudio no ar, carregue uma faixa em **Mídia e áudio ao vivo**. O próximo TAKE de uma fase encerra as faixas que estiverem tocando. **Aplauso coletivo** pode ser acionado pela direção. Os sete WAVs disponíveis para operação manual estão em [assets/live/ceremony/audio](../../assets/live/ceremony/audio/README.md). O [player de audição](http://127.0.0.1:5203/assets/live/ceremony/audio/index.html) permite abrir os áudios individualmente no servidor de desenvolvimento. A direção pode ajustar volume, mute e transporte no mixer existente. A plateia pode silenciar localmente e pode usar preferências de movimento reduzido.

## Transmissão externa no telão

`RESENHA_LIVE_STARTUP_YOUTUBE_ID` define, opcionalmente, o ID de 11 caracteres do vídeo que já entra em Program na inicialização. O diretor pode retirar a fonte do ar durante a sessão. Remova a configuração antes do próximo deploy para iniciar sem transmissão externa.

## Cerimônia com resultados oficiais

Com `RESENHA_VOTING_CLOSED=true`, o servidor recusa novas fichas e edições. Na inicialização, apura as fichas confirmadas nas 15 categorias da votação final, usando a mesma contagem da área de organização. A central libera **Iniciar cerimônia oficial** para quem entra com Discord e tem o papel Director. **Iniciar ensaio** usa resultados fictícios. Durante o ensaio, a direção pode voltar à recepção com **Sair do ensaio** ou mudar de modo com **Encerrar ensaio e iniciar cerimônia oficial**.

O vencedor único é indicado pela apuração. Em caso de empate em primeiro lugar, a fase **Suspense** oferece votação ao vivo ou escolha manual pela direção. Selecione um finalista no campo **Escolher vencedor do empate** e clique em **Confirmar desempate manual** para liberar o TAKE. Se uma votação estiver em andamento, encerre a rodada primeiro. Se o empate continuar, a escolha manual fica restrita aos líderes da rodada encerrada. A plateia autenticada por Discord escolhe um finalista na tela do auditório. A direção encerra a rodada e o vencedor fica reservado até o TAKE. Se o empate persistir, a próxima rodada reúne os líderes da rodada anterior. Categorias sem votos válidos podem ser puladas. A plateia recebe o resultado individual da categoria somente no TAKE da revelação. O servidor guarda em memória a fase, as rodadas do desempate e os votos ao vivo. **Sair da cerimônia oficial** volta à recepção. **Reabrir cerimônia oficial** devolve a sessão pausada, com a fase e os votos preservados, até a direção clicar em **Retomar cerimônia**. Uma reinicialização recarrega a apuração e volta à recepção.

Abra **YouTube** na Central de Direção, cole o link de um vídeo ou live que permita incorporação e clique em **Preparar na prévia**. O Preview é privado. **TAKE** coloca a fonte no ar, atualiza o telão do palco e libera **Assistir no telão** para a plateia. O player oficial aparece dentro da moldura 3D do palco. **Assistir no telão** enquadra a tela e **Abrir no YouTube** oferece acesso direto à transmissão. Use **Retirar do ar** para voltar à mídia da fase em andamento. Um TAKE de outra cena também encerra a transmissão externa.

O servidor sincroniza a escolha da fonte. O YouTube controla a reprodução, os anúncios e a latência de cada espectador. O player HTML acompanha a perspectiva do telão e ocupa toda a superfície LED. A imagem é alargada para preencher a moldura. A reprodução começa automaticamente sem som quando o telão está inteiro no campo de visão. A mesma reprodução continua enquanto o telão estiver parcialmente visível, inclusive à distância. Se o telão sair por completo do campo de visão, o player se encerra após uma breve tolerância e volta a carregar quando o telão estiver inteiro no quadro. Cada espectador pode ativar ou silenciar o YouTube pelo botão de áudio do auditório. [Documentação do YouTube IFrame Player](https://developers.google.com/youtube/iframe_api_reference).

## Arquitetura

```mermaid
flowchart LR
  P["Preview, TAKE e controles da direção"] --> R["Servidor valida fase, papel e revisão"]
  I["Aceite ou recusa do avatar convidado"] --> R
  F["Poses e assentos autoritativos"] --> R
  R --> S["Program e relógio do Show Control"]
  S --> A["Palco, troféu e iluminação"]
  S --> B["Telão e faixas locais"]
  S --> C["Convite e animações sincronizadas"]
```

- `server/ceremony.mjs` controla as treze fases. O Show Control continua publicando snapshots versionados com timestamps do servidor. A ordem padrão é Recepção → Abertura → Entrada → Introdução → Finalistas → Suspense → Revelação → Convocação → Entrega → Agradecimento → Retorno → Intervalo. Após a última categoria, o TAKE segue para Encerramento.
- `show:command` com `action: 'ceremony'` usa a autenticação, revisão, deduplicação, limites e trilha de auditoria do Show Control. Mesa e plateia recebem a versão confirmada. O agendamento que contém uma revelação ainda futura fica restrito à direção. O Program público recebe o vencedor fictício no início da revelação. `ceremony:answer` só é aceito do avatar convidado.
- O servidor consulta posição, papel e conexão em memória. A cerimônia oficial começa com **Palco aberto ao público** ativo. A direção pode alternar essa opção na Central. A opção libera a circulação e preserva as permissões de apresentação e entrega. No ensaio, a opção começa desativada. A revogação permite que um avatar que já esteja em cima desça normalmente. A troca do troféu é validada pela fase, pelo aceite, pelos avatares conectados e pelas posições nas marcas. Uma única referência de posse passa ao novo titular. Cada navegador posiciona o mesmo objeto visualmente com base no timestamp da troca e nos ossos das mãos.
- Os cards reutilizam a textura Canvas do telão e os monitores da direção. Retratos e capas vêm do catálogo local. Os GIFs são amostrados por tiras de quadros e os vídeos são reproduzidos localmente, silenciados. Indicações sem imagem usam texto em largura total. Os cards do telão usam fundo escuro e texto de alto contraste. O preset de luz e os efeitos visuais da revelação são cues do Program. O aplauso coletivo respeita a postura dos avatares e a preferência local por movimento reduzido.
- O catálogo inclui um trecho de *Uprising* para a abertura, de Scott Buckley, sob CC BY 4.0. As faixas de finalistas, suspense, revelação e encerramento são composições de demonstração sintetizadas pelo gerador local. O ambiente usa uma composição calma de piano e texturas estéreo. Os aplausos são uma gravação de plateia editada de Kinoton sob CC0. O suspense mantém a composição anterior. [Créditos e arquivos](../../assets/live/ceremony/audio/README.md). O troféu procedural usa metal dourado, base com o nome do evento e um único encaixe de exibição de cada vez. Nenhum voto real entra no motor ou no seu catálogo.

## Validação

- `npm run check`, `npm run typecheck` e `npm run build` passaram. `npm run test:live` executou 37 testes, todos aprovados.
- O roteiro automatizado percorreu as 15 categorias até o encerramento com avanço manual e relógio controlado. Verificou offline, recusa, categoria sem avatar, troca de apresentador desconectado, interrupção e retomada, posse única, validação de posições, salto, comandos não autorizados e ordenação dos cards. O teste Socket.IO confirmou entrada tardia, reconexão, persistência após saída do Director e revelação sem aviso antecipado ao público.
- O roteiro gráfico `scripts/live/ceremony-browser.py` usa Chrome, Playwright e Pillow. Requer um servidor isolado com as credenciais fictícias do `scripts/live/harness.mjs`, o ID de teste como Presenter e `RESENHA_LIVE_LOCAL_DIRECTOR=true`. Execute `python scripts/live/ceremony-browser.py docs/live/ceremony --base http://127.0.0.1:5213`. O roteiro usa WASD real e perfis separados para a direção, o apresentador, o vencedor e um espectador.

## Evidências e métricas

A gravação mostra a categoria Jack do Ano, com Digo selecionado como vencedor fictício. O avatar de ensaio aceitou o convite, os dois participantes caminharam pelas escadarias, a direção transferiu o troféu, acionou a fotografia e passou ao agradecimento e ao intervalo.

[Cards dos finalistas](ceremony/finalistas.webp) · [Revelação](ceremony/revelacao.webp) · [Troféu com o vencedor](ceremony/trofeu.webp) · [Central de direção](ceremony/direcao.webp) · [Gravação](ceremony/categoria.webm)

| Medição | Resultado |
| --- | ---: |
| FPS médio durante a cena de entrega | 43,5 |
| Tempo médio / p95 de quadro | 23,0 / 40,7 ms |
| Draw calls / triângulos | 83 / 96.896 |
| Diferença mediana / máxima da aplicação de uma fase entre os três clientes | 2 / 5 ms |
| Aplicação da revelação após o horário do servidor, nos três clientes | 11, 10 e 10 ms |

Chrome 158 em Windows com GTX 1650 Max-Q via Direct3D11, qualidade Medium a 1120 × 650. A janela da cena de entrega registrou 109 quadros em cerca de 2,5 s, com três clientes gráficos, a central e a gravação simultâneas na mesma máquina. A comparação de sincronização registra nove transições de Program pela mesma referência de relógio local. Ela mede a aplicação do estado no navegador. A gravação do Playwright captura imagem, e os arquivos de som estão disponíveis separadamente para audição. Os [dados brutos](ceremony/metricas.json) registram a janela, a resolução e o renderer.

## Limitações

As identidades de ensaio são escaladas pela direção e os vencedores são fictícios. Alguns finalistas usam um monograma porque o acervo local tem lacunas. As marcas e os encaixes controlam a distância durante a entrega; a navegação conserva as colisões da sala e o personagem não é teleportado. O estado permanece em memória e sobrevive a desconexões temporárias dentro da mesma execução do Node. Uma reinicialização começa um novo ensaio. Os microfones dos avatares são acessórios 3D.
