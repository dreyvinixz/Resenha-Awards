import { audioPreferences } from './showState'

interface Player {
  mute(): void
  unMute(): void
  setVolume(volume: number): void
  destroy(): void
}
interface PlayerApi {
  Player: new (frame: HTMLIFrameElement, options: { events: { onReady: (event: { target: Player }) => void } }) => Player
}
type ApiWindow = Window & { YT?: PlayerApi; onYouTubeIframeAPIReady?: () => void }

let loading: Promise<PlayerApi | undefined> | undefined
function playerApi() {
  const host = window as ApiWindow
  if (host.YT?.Player) return Promise.resolve(host.YT)
  if (!loading) loading = new Promise(resolve => {
    const previous = host.onYouTubeIframeAPIReady
    host.onYouTubeIframeAPIReady = () => {
      resolve(host.YT)
      previous?.()
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      script.remove()
      host.onYouTubeIframeAPIReady = previous
      loading = undefined
      resolve(undefined)
    }
    document.head.appendChild(script)
  })
  return loading
}

export function bindYouTubeAudio(frame: HTMLIFrameElement) {
  let player: Player | undefined
  let ready: Player | undefined
  let disposed = false
  const sync = (prefs: ReturnType<typeof audioPreferences.getState>) => {
    if (!ready) return
    ready.setVolume(Math.round(prefs.volume * 100))
    if (prefs.unlocked && !prefs.muted) ready.unMute()
    else ready.mute()
  }
  const unsubscribe = audioPreferences.subscribe((prefs, previous) => {
    if (prefs.unlocked !== previous.unlocked || prefs.muted !== previous.muted || prefs.volume !== previous.volume) sync(prefs)
  })
  void playerApi().then(api => {
    if (!api || disposed) return
    player = new api.Player(frame, { events: { onReady: ({ target }) => {
      if (!disposed) {
        ready = target
        sync(audioPreferences.getState())
      }
    } } })
  })
  return () => {
    disposed = true
    unsubscribe()
    player?.destroy()
    ready = undefined
  }
}
