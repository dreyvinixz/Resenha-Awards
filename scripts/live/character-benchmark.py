"""Use a single Chrome renderer to measure the local graphical fixture. Requires Python Playwright."""
import argparse
import json
from pathlib import Path
import subprocess
import threading

from playwright.sync_api import sync_playwright

RUNTIME = """async () => {
  const url = performance.getEntriesByType('resource').find(r => r.name.includes('/@react-three_fiber.js')).name
  const { _roots, addAfterEffect } = await import(url)
  const canvas = document.querySelector('canvas')
  const { store } = _roots.get(canvas)
  const { scene, gl } = store.getState()
  const all = () => scene.getObjectsByProperty('name', 'LiveAvatar')
  const renderer = gl.getContext()
  const ext = renderer.getExtension('WEBGL_debug_renderer_info')
  window.liveCharacterBench = {
    listo: () => all().filter(obj => obj.visible && obj.userData.avatarLoaded).length,
    snapshot: () => ({
      width: canvas.width, height: canvas.height,
      renderer: ext ? renderer.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
      detail: all().filter(obj => obj.userData.avatarLOD === 'full').length,
      calls: gl.info.render.calls, triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries, textures: gl.info.memory.textures
    }),
    measure: (duration) => new Promise(resolve => {
      const samples = [], totals = { calls: 0, triangles: 0 }
      let start = 0, last = 0
      const remove = addAfterEffect(() => {
        const now = performance.now()
        if (!start) { start = last = now; return }
        samples.push(now - last)
        last = now
        totals.calls += gl.info.render.calls
        totals.triangles += gl.info.render.triangles
        if (now - start < duration) return
        remove()
        samples.sort((a,b) => a - b)
        const slow = samples.slice(-Math.ceil(samples.length / 100))
        resolve({
          frames: samples.length, fps: 1000 * samples.length / (now - start),
          onePctLow: 1000 / (slow.reduce((a,b) => a + b, 0) / slow.length),
          frameP95: samples[Math.ceil(samples.length * .95) - 1],
          frameMs: (now - start) / samples.length, seconds: (now - start) / 1000,
          calls: totals.calls / samples.length, triangles: totals.triangles / samples.length
        })
      })
    })
  }
}"""


def gpu_sample(out, stop):
    """Whole-adapter counters, because WDDM may omit per-process utilization."""
    while not stop.is_set():
        try:
            result = subprocess.check_output(
                ['nvidia-smi', '--query-gpu=utilization.gpu,memory.used', '--format=csv,noheader,nounits'],
                text=True, timeout=2, stderr=subprocess.DEVNULL, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            values = [int(x) for x in result.splitlines()[0].split(',')]
            out.append(values)
        except (OSError, ValueError, IndexError, subprocess.SubprocessError):
            return
        stop.wait(.85)


def benchmark(args):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True,
            args=['--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling'])
        page = browser.new_page(viewport={'width': args.width, 'height': args.height}, device_scale_factor=1)
        cdp = page.context.new_cdp_session(page)
        cdp.send('Performance.enable')
        perf = lambda: {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}
        results = []
        for quality in ['low', 'medium', 'high']:
            for count in [1, 8, 16, 32]:
                page.goto(f'{args.base}/live/?avatars={count}', wait_until='domcontentloaded')
                page.locator(f'canvas[data-avatar-benchmark="{count}"]').wait_for(timeout=25000)
                page.evaluate(RUNTIME)
                page.locator('.live-toggle').click()
                page.get_by_label('Qualidade gráfica').select_option(quality)
                page.locator('.live-toggle').click()
                page.wait_for_function('(n) => window.liveCharacterBench.listo() === n', arg=count)
                loaded = page.evaluate('performance.now()')
                page.wait_for_timeout(args.warmup)
                samples, stop = [], threading.Event()
                sampler = threading.Thread(target=gpu_sample, args=(samples, stop), daemon=True)
                sampler.start()
                before = perf()
                row = page.evaluate('(ms) => window.liveCharacterBench.measure(ms)', args.duration)
                after = perf()
                stop.set()
                sampler.join()
                row.update({**page.evaluate('window.liveCharacterBench.snapshot()'),
                            'quality': quality, 'avatars': count, 'loadedMs': loaded,
                            'heapMiB': after['JSHeapUsedSize'] / 2**20,
                            'mainThreadPct': 100 * (after['TaskDuration'] - before['TaskDuration']) / row['seconds'],
                            'gpuSamples': len(samples)})
                if samples:
                    row.update(gpuPct=sum(g[0] for g in samples) / len(samples), gpuMemMiB=max(g[1] for g in samples))
                row['calls'] = round(row['calls'], 1)
                row['triangles'] = round(row['triangles'])
                print(json.dumps(row), flush=True)
                results.append(row)
        Path(args.output).write_text(json.dumps({'chrome': browser.version, 'durationMs': args.duration,
            'warmupMs': args.warmup, 'results': results}, indent=2) + '\n', encoding='utf-8')
        browser.close()


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output')
    cli.add_argument('--base', default='http://127.0.0.1:5203')
    cli.add_argument('--chrome', default='C:/Program Files/Google/Chrome/Application/chrome.exe')
    cli.add_argument('--width', default=2160, type=int)
    cli.add_argument('--height', default=1350, type=int)
    cli.add_argument('--duration', default=4000, type=int)
    cli.add_argument('--warmup', default=1100, type=int)
    benchmark(cli.parse_args())
