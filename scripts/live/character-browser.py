"""Exercise the local character system and record a viewer. Requires Playwright and Pillow."""
import argparse
import base64
import hashlib
import hmac
import json
from pathlib import Path
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

RUNTIME = """async () => {
  async function local(suffix) {
    const url = performance.getEntriesByType('resource').find(r=>r.name.includes(suffix))
    return import(url.name)
  }
  const { _roots } = await local('/@react-three_fiber.js')
  const { actor } = await local('/multiplayer/actor.ts')
  const { store } = _roots.get(document.querySelector('canvas'))
  window.liveProof = { actor, avatars: () => store.getState().scene.getObjectsByProperty('name', 'LiveAvatar')
    .filter(node => node.visible).map(node => ({
      ...node.userData,
      position: node.position.toArray(),
      rig: node.getObjectByName('UpperArm_R')?.uuid,
      arm: node.getObjectByName('UpperArm_R')?.quaternion.toArray()
    })) }
}"""


def connect(page, base):
    page.goto(f'{base}/live/', wait_until='domcontentloaded')
    expect(page.locator('.live-connection-bar')).to_contain_text('Conectado')
    expect(page.locator('canvas[data-shot]')).to_be_visible(timeout=25000)
    page.evaluate(RUNTIME)


def fixture_cookie(base):
    from urllib.parse import urlparse
    assert urlparse(base).hostname in ('127.0.0.1', 'localhost'), 'fixture is for loopback only'
    b64 = lambda data: base64.urlsafe_b64encode(data).decode().rstrip('=')
    payload = b64(json.dumps(dict(id='123456789012345671', name='Apresentador de teste',
                                 exp=int(time.time() * 1000) + 180000)).encode())
    secret = hashlib.sha256(b'resenha-live02-test-signing-secret').digest()
    return dict(name='resenha_session', value=payload + '.' + b64(hmac.digest(secret, payload.encode(), 'sha256')),
                url=base, httpOnly=True, sameSite='Lax')


def walk_to(page, axis, target):
    page.locator('canvas').focus()
    current = page.evaluate('(axis) => liveProof.actor.position[axis]', axis)
    direction = 1 if target > current else -1
    if abs(target-current) < .17:
        return
    key = ('D' if direction == 1 else 'A') if axis == 0 else ('S' if direction == 1 else 'W')
    page.keyboard.down(key)
    try:
        page.wait_for_function('([axis, target, dir]) => (liveProof.actor.position[axis] - target) * dir >= -.10',
                               arg=[axis, target, direction], timeout=16000)
    finally:
        page.keyboard.up(key)


def has_avatar(page, avatar, clip):
    page.wait_for_function('([id,c]) => liveProof.avatars().some(a => a.character === id && a.animation === c && a.avatarLoaded)',
                           arg=[avatar, clip], timeout=12000)


def snapshot(page, path):
    from PIL import Image
    import io
    Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(path, quality=88)


def scenario(args):
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as video, sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True,
            args=['--enable-gpu','--use-angle=d3d11','--enable-unsafe-swiftshader','--disable-renderer-backgrounding',
                  '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows'])
        size = dict(width=960, height=540)
        observers = browser.new_context(viewport=size, record_video_dir=video, record_video_size=size)
        viewer = observers.new_page()
        connect(viewer, args.base)
        viewer.get_by_role('button', name='3ª pessoa').click()
        viewer.get_by_role('button', name='Reações').click()
        viewer.locator('#live-character-panel select').select_option('jota')
        viewer.get_by_role('button', name='Reações').click()
        has_avatar(viewer, 'jota', 'Idle')
        crew = browser.new_context(viewport=size)
        crew.add_cookies([fixture_cookie(args.base)])
        presenter = crew.new_page()
        connect(presenter, args.base)
        presenter.get_by_role('button', name='3ª pessoa').click()
        has_avatar(presenter, 'thigas', 'Idle')
        walk_to(viewer, 0, 0)
        viewer.locator('canvas').focus()
        viewer.keyboard.down('W')
        try:
            has_avatar(presenter, 'jota', 'Walk')
        finally:
            viewer.keyboard.up('W')
        walk_to(viewer, 2, 6.63)
        walk_to(viewer, 0, 1.95)
        viewer.keyboard.press('E')
        expect(viewer.locator('.live-seat')).to_contain_text('D-5')
        has_avatar(viewer, 'jota', 'SeatedIdle')
        viewer.get_by_role('button', name='Reações').click()
        presenter.get_by_role('button', name='Reações').click()
        presenter.get_by_role('button', name='Acenar').click()
        viewer.get_by_role('button', name='Aplaudir').click()
        has_avatar(presenter, 'jota', 'SeatedClap')
        has_avatar(viewer, 'thigas', 'Wave')
        present_arm = presenter.evaluate("liveProof.avatars().find(x => x.character === 'jota').arm")
        presenter.wait_for_function("(arm) => {const now=liveProof.avatars().find(x => x.character==='jota'); return now.arm.some((q,i)=>Math.abs(q-arm[i])>.07) && now.animation==='SeatedClap'}", arg=present_arm)
        presenter.get_by_role('button', name='Reações').click()
        has_avatar(viewer, 'jota', 'SeatedClap')
        viewer.get_by_role('button', name='Reações').click()
        snapshot(viewer, output / 'aplausos.webp')
        viewer.locator('canvas').focus()
        viewer.keyboard.press('E')
        has_avatar(viewer, 'jota', 'StandUp')
        has_avatar(viewer, 'jota', 'Idle')
        walk_to(presenter, 0, 0)
        walk_to(presenter, 2, -10.37)
        walk_to(presenter, 0, 6.15)
        canvas = presenter.locator('canvas')
        canvas.focus()
        for _ in range(4):
            presenter.mouse.move(710, 310)
            presenter.mouse.down()
            presenter.mouse.move(403, 310, steps=4)
            presenter.mouse.up()
        has_avatar(presenter, 'thigas', 'Idle')
        presenter.get_by_role('button', name='Reações').click()
        presenter.get_by_role('button', name='Gestos de apresentação').click()
        has_avatar(presenter, 'thigas', 'Speaking')
        desk_ctx = browser.new_context(viewport=size)
        desk = desk_ctx.new_page()
        desk.goto(f'{args.base}/live/controle/')
        desk.get_by_role('button', name='Entrar como diretor local').click()
        expect(desk.locator('[data-state=Conectado]')).to_be_visible()
        desk.get_by_role('button', name='Apresentadores', exact=True).click()
        desk.get_by_role('button', name='TAKE', exact=True).click()
        viewer.get_by_role('button', name='Câmera oficial').click()
        expect(viewer.locator('canvas')).to_have_attribute('data-shot','official:presenters')
        has_avatar(viewer, 'thigas', 'Speaking')
        viewer.wait_for_timeout(900)
        speaker = viewer.evaluate("liveProof.avatars().find(x => x.character === 'thigas').arm")
        viewer.wait_for_function("(arm) => {const now=liveProof.avatars().find(x => x.character==='thigas'); return now.arm.some((q,i)=>Math.abs(q-arm[i])>.10)}", arg=speaker)
        snapshot(viewer, output / 'apresentador.webp')
        viewer.wait_for_timeout(1200)
        recording = viewer.video
        observers.close()
        recording.save_as(output / 'demonstracao.webm')
        desk_ctx.close()
        crew.close()

        failed = browser.new_context()
        failed.route('**/characters/*.glb', lambda route: route.abort())
        fallback = failed.new_page()
        connect(fallback, args.base)
        fallback.get_by_role('button', name='3ª pessoa').click()
        fallback.wait_for_function("() => liveProof.avatars().some(a => a.character === 'visitor' && a.avatarLOD === 'fallback')")
        fallback.wait_for_timeout(900)
        snapshot(fallback, output / 'fallback.webp')
        bench = browser.new_page(viewport={'width': 1440, 'height': 900})
        bench.goto(f'{args.base}/live/?avatars=32')
        bench.wait_for_function("() => document.querySelector('canvas')?.dataset.avatarBenchmark === '32'")
        bench.evaluate(RUNTIME)
        bench.wait_for_function("() => liveProof.avatars().filter(a => a.avatarLoaded).length === 32")
        snapshot(bench, output / 'plateia-32.webp')
        print('Chrome: caminhada, troca de GLB, sentar, aplaudir em dois clientes, levantar, Presenter no palco, TAKE e fallback.')
        browser.close()


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output')
    cli.add_argument('--base', default='http://127.0.0.1:5213')
    cli.add_argument('--chrome', default='C:/Program Files/Google/Chrome/Application/chrome.exe')
    scenario(cli.parse_args())
