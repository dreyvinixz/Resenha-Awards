# Áudios da cerimônia para revisão

Esta pasta contém os arquivos usados pelo motor de ensaio. Abra os WAVs em um player local ou use os controles de mídia da Central de direção.

| Arquivo | Uso no ensaio | Duração |
| --- | --- | ---: |
| `abertura.wav` | Trecho orquestral de *Uprising*, com tensão inicial e impacto aos 5 s | 12 s |
| `finalistas.wav` | Cards de finalistas, com cordas, toms e ritmo próprio | 16 s |
| `suspense.wav` | Suspense antes do anúncio | 8 s |
| `revelacao.wav` | Fanfarra curta em frases sustentadas | 6 s |
| `encerramento.wav` | Encerramento eletrônico a 122 BPM | 20 s |
| `aplausos.wav` | Aplausos de plateia na revelação e no acionamento da direção | 7 s |
| `ambiente.wav` | Piano suave e texturas para recepção, entrada, agradecimento, retorno e intervalo | 24 s |

**Abertura:** “Uprising”, de Scott Buckley, sob CC BY 4.0. Edição do trecho de 2:01,8 a 2:13,8, com fades e ajuste de pico. [Faixa original](https://www.scottbuckley.com.au/library/uprising/) · [Licença](https://creativecommons.org/licenses/by/4.0/).

As demais trilhas foram compostas e sintetizadas para o projeto.  Os aplausos foram editados da gravação de plateia de Kinoton, com recorte de 15,35 a 22,35 s, equalização e fades. [Audience Short Applause 3x — CC0](https://freesound.org/people/Kinoton/sounds/376006/).

Para reproduzir a edição, decodifique a [prévia HQ oficial](https://cdn.freesound.org/previews/376/376006_2247456-hq.mp3) em WAV PCM de 16 bits, estéreo e 32 kHz. Execute `python scripts/live/ceremony-assets.py --applause-source caminho-da-gravacao.wav` com NumPy, SciPy e Pillow. Para a abertura, use o MP3 da página de *Uprising*. Decodifique 12 s a partir de 121,8 s em WAV PCM de 16 bits, estéreo e 32 kHz. Passe o arquivo a `--opening-excerpt`. O áudio embutido na vinheta e nos vídeos dos finalistas fica silenciado durante o ensaio.
