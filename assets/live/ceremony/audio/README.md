# Áudios da cerimônia para revisão

Esta pasta contém os arquivos usados pelo motor de ensaio. Abra os WAVs em um player local ou use os controles de mídia da Central de direção.

| Arquivo | Uso no ensaio | Duração |
| --- | --- | ---: |
| `abertura.wav` | Tema de premiação com impacto imediato, assinatura de metais e viradas de percussão | 12 s |
| `finalistas.wav` | Cards de finalistas, com cordas, toms e ritmo próprio | 16 s |
| `suspense.wav` | Suspense antes do anúncio | 8 s |
| `revelacao.wav` | Fanfarra curta em frases sustentadas | 6 s |
| `encerramento.wav` | Encerramento eletrônico a 122 BPM | 20 s |
| `aplausos.wav` | Aplausos de plateia na revelação e no acionamento da direção | 7 s |
| `ambiente.wav` | Piano suave e texturas para recepção, entrada, agradecimento, retorno e intervalo | 24 s |

As seis trilhas musicais são composições originais sintetizadas. Cinco foram rearranjadas em estéreo por `scripts/live/ceremony_score.py`. Aplausos foram editados da gravação de plateia de Kinoton, com recorte de 15,35 a 22,35 s, equalização e fades. [Audience Short Applause 3x — CC0](https://freesound.org/people/Kinoton/sounds/376006/).

Para reproduzir a edição, decodifique a [prévia HQ oficial](https://cdn.freesound.org/previews/376/376006_2247456-hq.mp3) em WAV PCM de 16 bits, estéreo e 32 kHz. Execute `python scripts/live/ceremony-assets.py --applause-source caminho-da-gravacao.wav` com NumPy, SciPy e Pillow. A vinheta de abertura e os vídeos dos finalistas são exibidos com áudio silenciado no ensaio.
