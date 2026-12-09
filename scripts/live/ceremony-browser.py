"""Record one complete category from the audience. Use the local test identities only."""
import argparse
import base64
import hashlib
import hmac
import io
import json
import statistics
from pathlib import Path
import tempfile
import time
from urllib.parse import urlparse

from PIL import Image
from playwright.sync_api import expect, sync_playwright

INSTRUMENT = """async () => {
  const find = s => performance.getEntriesByType('resource').find(x=>x.name.includes(s)).name
  const {actor}=await import(find('/multiplayer/actor.ts'))
  const {showStore}=await import(find('/show/showState.ts'))
  const {_roots,addAfterEffect}=await import(find('/@react-three_fiber.js'))
  const canvas=document.querySelector('canvas')
  const {gl}=_roots.get(canvas).store.getState()
  const arrivals={}
  let phase
  showStore.subscribe(s=>{
    const value=s.program?.ceremony?.phase
    if (value && value!==phase) { arrivals[value]={at:Date.now(),start:s.program.startsAt}; phase=value }
  })
  const ctx=gl.getContext(), ext=ctx.getExtension('WEBGL_debug_renderer_info')
  window.ceremonyProof={actor,arrivals, measure: (time)=>new Promise(resolve=>{
    let start=0,last=0,draws=0,tris=0
    const sample=[]
    const stop=addAfterEffect(()=>{
      const now=performance.now()
      if(!start){start=last=now;return}
      sample.push(now-last);last=now
      draws+=gl.info.render.calls;tris+=gl.info.render.triangles
      if(now-start<time)return
      stop()
      sample.sort((a,b)=>a-b)
      resolve({fps:sample.length*1000/(now-start),p95:sample[Math.ceil(sample.length*.95)-1],
        meanFrame:(now-start)/sample.length,draws:draws/sample.length,triangles:tris/sample.length,
        samples:sample.length,renderer:ext?ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,width:canvas.width,height:canvas.height})
    })
  })}
}"""


def cookie(base, identity, name):
    assert urlparse(base).hostname in ('127.0.0.1', 'localhost')
    value = lambda data: base64.urlsafe_b64encode(data).decode().rstrip('=')
    payload = value(json.dumps(dict(id=identity, name=name, exp=int(time.time()*1000)+300000)).encode())
    key = hashlib.sha256(b'resenha-live02-test-signing-secret').digest()
    return dict(name='resenha_session', url=base, value=payload + '.' + value(hmac.digest(key, payload.encode(), 'sha256')),
                sameSite='Lax', httpOnly=True)


def goto_viewer(context, base):
    page = context.new_page()
    page.goto(base+'/live/', wait_until='domcontentloaded')
    expect(page.locator('canvas[data-shot]')).to_be_visible(timeout=25000)
    expect(page.locator('.live-connection-bar')).to_contain_text('Conectado')
    page.evaluate(INSTRUMENT)
    return page


def travel(page, axis, destination):
    page.locator('canvas').focus()
    current = page.evaluate('(axis)=>ceremonyProof.actor.position[axis]', axis)
    orientation = 1 if destination > current else -1
    if abs(destination-current)<.10:
        return
    key = ('D' if orientation == 1 else 'A') if axis == 0 else ('S' if orientation == 1 else 'W')
    page.keyboard.down(key)
    try:
        page.wait_for_function('([axis,end,dir])=>(ceremonyProof.actor.position[axis]-end)*dir>=-.08',
                               arg=[axis,destination,orientation],timeout=22000)
    finally:
        page.keyboard.up(key)


def turn_toward_audience(page):
    for _ in range(4):
        page.mouse.move(720, 315)
        page.mouse.down()
        page.mouse.move(412, 315, steps=5)
        page.mouse.up()


def snapshot(page, path):
    Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(path, quality=89)


def run(args):
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as videos, sync_playwright() as p:
        size = {'width': 1120, 'height': 650}
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=['--enable-gpu', '--use-angle=d3d11',
            '--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling'])
        guest_ctx = browser.new_context(viewport=size)
        guest_ctx.add_cookies([cookie(args.base,'123456789012345672','Vencedor de ensaio')])
        guest = goto_viewer(guest_ctx,args.base)
        host_ctx = browser.new_context(viewport=size)
        host_ctx.add_cookies([cookie(args.base,'123456789012345671','Apresentador de ensaio')])
        host = goto_viewer(host_ctx,args.base)
        cam = browser.new_context(viewport=size,record_video_dir=videos,record_video_size=size)
        observer = goto_viewer(cam,args.base)
        for page in (guest,host):
            page.get_by_role('button',name='1ª pessoa').click()
        observer.get_by_role('button',name='Ativar áudio').click()
        desk = browser.new_page(viewport={'width':1260,'height':900})
        desk.goto(args.base+'/live/controle/')
        desk.get_by_role('button',name='Entrar como diretor local').click()
        expect(desk.locator('[data-state=Conectado]')).to_be_visible()
        desk.get_by_role('button',name='Iniciar ensaio').click()
        monitor = desk.locator('.desk-ceremony')
        expect(monitor).to_have_attribute('data-phase','reception')
        monitor.get_by_label('Apresentador 1').select_option(label='Apresentador de ensaio')
        expect(monitor.get_by_label('Apresentador 1')).not_to_have_value('')
        def take(phase):
            desk.wait_for_timeout(140)
            desk.get_by_role('button',name='NEXT',exact=True).click()
            desk.get_by_role('button',name='TAKE',exact=True).click()
            expect(monitor).to_have_attribute('data-phase',phase,timeout=8500)
            expect(observer.locator('.live-ceremony')).to_have_attribute('data-phase',phase)
        take('opening')
        take('entrance')
        take('category')
        monitor.get_by_label('Vencedor fictício').select_option(label='Digo')
        monitor.get_by_label('Avatar convidado no ensaio').select_option(label='Vencedor de ensaio')
        monitor.get_by_role('button',name='Salvar escalação privada').click()
        take('nominees')
        observer.wait_for_timeout(950)
        snapshot(observer,output/'finalistas.webp')
        take('suspense')
        monitor.get_by_role('button',name='Pausar cerimônia').click()
        expect(observer.locator('.live-ceremony')).to_contain_text('pausado')
        desk.wait_for_timeout(180)
        monitor.get_by_role('button',name='Retomar cerimônia').click()
        expect(observer.locator('.live-ceremony')).not_to_contain_text('pausado')
        take('reveal')
        expect(guest.get_by_role('button',name='Aceitar convite')).to_be_visible()
        expect(observer.get_by_role('button',name='Aceitar convite')).to_have_count(0)
        observer.wait_for_timeout(750)
        snapshot(observer,output/'revelacao.webp')
        guest.get_by_role('button',name='Aceitar convite').click()
        expect(monitor).to_contain_text('Convite aceito')
        take('invitation')
        # Both actors use the regular WASD controls and reach opposite marks without teleportation.
        for page, x in ((host,-.62),(guest,.62)):
            travel(page,0,0)
            travel(page,2,-7.85)
            travel(page,0,x)
            turn_toward_audience(page)
        take('trophy')
        monitor.get_by_role('button',name='Pegar troféu').click()
        expect(observer.locator('.live-ceremony')).to_have_attribute('data-trophy','host')
        monitor.get_by_role('button',name='Entregar troféu').click()
        expect(observer.locator('.live-ceremony')).to_have_attribute('data-trophy','winner')
        observer.wait_for_timeout(780)
        monitor.get_by_role('button',name='Pose para foto').click()
        observer.wait_for_timeout(700)
        snapshot(observer,output/'trofeu.webp')
        snapshot(desk,output/'direcao.webp')
        metrics=observer.evaluate('(ms)=>ceremonyProof.measure(ms)',2500)
        arrival=[page.evaluate('ceremonyProof.arrivals') for page in (guest,host,observer)]
        comparable=sorted(set.intersection(*(set(snapshot) for snapshot in arrival)))
        offsets=[max(t[phase]['at'] for t in arrival)-min(t[phase]['at'] for t in arrival) for phase in comparable]
        metrics.update(phases=comparable,spreadMs=offsets,spreadMedian=statistics.median(offsets),
            maxSpread=max(offsets),revealDelay=[measure['reveal']['at']-measure['reveal']['start'] for measure in arrival],
            chrome=browser.version)
        take('speech')
        monitor.get_by_role('button',name='Discurso do vencedor').click()
        observer.wait_for_timeout(1300)
        take('return')
        take('intermission')
        recording=observer.video
        cam.close()
        recording.save_as(output/'categoria.webm')
        (output/'metricas.json').write_text(json.dumps(metrics,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
        print(json.dumps(metrics,ensure_ascii=False))
        browser.close()


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output')
    cli.add_argument('--base',default='http://127.0.0.1:5213')
    cli.add_argument('--chrome',default='C:/Program Files/Google/Chrome/Application/chrome.exe')
    run(cli.parse_args())
