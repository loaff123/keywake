"""Black box subpath tests. Use --live after deployment, with the same staged files."""
import argparse
import re
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import subprocess
import threading
from urllib.parse import urljoin
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
from release import ROOT, WEB


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def serve(path, live):
    if live:
        yield 'https://loaff123.github.io/keywake/'
        return
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=path)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/keywake/'
        finally:
            server.shutdown()


def run(browser, base, width, height, folder, axe):
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=width<=390)
    page.set_default_timeout(8000)
    errors, hits, scans = [], set(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type in ('warning','error') else None)
    page.on('requestfailed', lambda r: errors.append((r.url,r.failure)))
    page.on('response',lambda r:hits.add(r.url) if r.ok or r.status==304 else errors.append(r.status))
    loc=page.locator

    def layout():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def audit(stage):
        if not axe:
            return
        if not page.evaluate("typeof axe === 'object'"):
            page.add_script_tag(path=axe)
        result=page.evaluate("""async () => {
          const a=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})
          return {pass:a.passes.length, review:a.incomplete.flatMap(v=>v.nodes.map(n=>[v.id,n.target[0],n.failureSummary])),
            violations:a.violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])])}
        }""")
        review=result.pop('review')
        for rule,target,reason in review:
            assert (stage,rule,target)==('editor','color-contrast','#data'),review
            # Verify the textarea's opaque colours and hit-test across its surface.
            assert loc(target).evaluate("""e=>{
              e.scrollIntoView({block:'center'})
              const s=getComputedStyle(e),r=e.getBoundingClientRect()
              return s.color==='rgb(25, 35, 60)' && s.backgroundColor==='rgb(255, 255, 255)'
               && [.05,.5,.95].every(i=>[.05,.5,.95].every(j=>
                 document.elementFromPoint(r.left+i*r.width,r.top+j*r.height)===e))
            }""")
            result['checkedSeparately']=[rule,target]
        assert not result['violations'],(width,stage,result)
        scans.append([stage,result])

    def save(sel):
        with page.expect_download() as info:
            loc(sel).click()
        return info.value.path().read_bytes()

    def load(data):
        loc('#file').set_input_files(dict(name='input.json',mimeType='application/json',buffer=data))

    page.goto(base,wait_until='networkidle')
    assert loc('html').get_attribute('lang')=='en'
    assert '26.91' in loc('#metrics').inner_text()
    assert {base,*[base+f for f in WEB if f.endswith(('.mjs','.css'))]}<=hits,hits
    layout()
    page.mouse.move(0,0)
    page.screenshot(animations="disabled",path=folder/f'{width}.png',full_page=True)
    audit('default')
    assert save('#csv')==subprocess.check_output(['node','cli.mjs','demo','--csv'],cwd=ROOT)
    exported=save('#waapi')
    assert exported==subprocess.check_output(['node','cli.mjs','demo','--waapi'],cwd=ROOT)
    assert len(save('#costCsv').splitlines())==30
    raw=save('#save')
    assert json.loads(raw)==json.loads((ROOT/'examples/storm.json').read_bytes())
    # Replay exported keys through Chromium, independently sample the source in Python.
    actual=page.evaluate("""async keys=>{
        const target=document.createElement('div')
        document.body.append(target)
        const animation=target.animate(keys,{duration:15000,fill:'both',easing:'linear'})
        animation.pause()
        await animation.ready
        const points=Array.from({length:361},(_,i)=>{
          animation.currentTime=1000*i/24
          const m=new DOMMatrix(getComputedStyle(target).transform)
          return [m.e,m.f]
        })
        animation.cancel()
        target.remove()
        return points
    }""",json.loads(exported))
    points=json.loads(raw)['points']
    from math import dist
    distances=[]
    for f,xy in enumerate(actual):
        j=next(j for j in range(1,len(points)) if points[j][0]>=f)
        a,b=points[j-1:j+1]
        q=(f-a[0])/(b[0]-a[0])
        distances.append(dist(xy,[a[i]+q*(b[i]-a[i]) for i in (1,2)]))
    assert abs(max(distances)-26.90724809414742)<.01 and distances.index(max(distances))==48
    assert all(distances[i]<.01 for i in [0,105,240,360])
    loc('#next').press('Enter')
    assert loc('#plans').inner_text()=='Plan 2 / 108'
    loc('#prev').press('Enter')
    loc('#cursor').press('Home')
    assert loc('#pin').is_disabled()
    loc('#play').click()
    page.wait_for_function("Number(document.querySelector('#cursor').value)>1")
    loc('#play').click()
    loc('#peak').click()
    assert loc('#cursor').input_value()=='48'
    loc('#pin').click()
    assert 4 in json.loads(save('#save'))['locks']
    loc('#pin').click()
    loc('#lang').click()
    assert loc('html').get_attribute('lang')=='zh-CN'
    page.evaluate('window.scrollTo(0,0)')
    layout()
    page.mouse.move(0,0)
    page.screenshot(animations="disabled",path=folder/f'{width}-zh.png',full_page=True)
    audit('zh')
    loc('#fit').click()
    assert loc('#budget').input_value()=='15'
    loc('#budget').press('ArrowLeft')
    assert '15.62' in loc('#metrics').inner_text()
    loc('#hold').click()
    assert '4 / 11' in loc('#metrics').inner_text() and '0.00' in loc('#metrics').inner_text()
    loc('#edit').click()
    layout()
    audit('editor')
    loc('#data').fill('0,1,2\n0,2,3')
    loc('#apply').click()
    assert 'frame' in loc('#invalid').inner_text()
    loc('#data').fill('0,0,0\n1,1,0\n2,-1,0\n3,0,0')
    loc('#apply').click()
    loc('#budget').press('ArrowLeft')
    assert '2 / 4' in loc('#metrics').inner_text()
    loc('#limit').fill('0')
    loc('#fit').click()
    assert loc('#budget').input_value()=='4'
    loc('#limit').fill('1.00000001')
    loc('#limit').press('Enter')
    assert not loc('#limit').evaluate('el=>el.checkValidity()')
    loc('#limit').fill('0')
    loc('#limit').press('Enter')
    load(b'{"points":[[0,0,0],[2,10,0],[4,-10,0],[6,0,0]],"locks":[],"budget":2,"tolerance":0}')
    page.wait_for_function("document.querySelector('#profile polyline').points.length===7")
    assert loc('#profile polyline').evaluate("el=>el.points[3].y") == 90
    load(b'{"points":[[0,0,0],[1,0,0],[2000,1,0]],"locks":[],"budget":2,"tolerance":0}')
    page.wait_for_function("document.querySelector('#metrics').textContent.includes('<0.005')")
    load(b'{')
    page.wait_for_function("document.querySelector('#alert').textContent.length>0")
    assert '2 / 3' in loc('#metrics').inner_text()
    load(raw)
    page.wait_for_function("document.querySelectorAll('#samples button').length===32")
    assert save('#save')==raw
    loc('#file').set_input_files(dict(name='keys.csv',mimeType='text/csv',buffer=save('#csv')))
    page.wait_for_function("document.querySelectorAll('#samples button').length===10")
    page.reload(wait_until='networkidle')
    assert '26.91' in loc('#metrics').inner_text() and loc('html').get_attribute('lang')=='en'
    assert not errors and all(s.startswith(base) for s in hits),(errors,hits)
    print(json.dumps(dict(width=width, height=height, playbackFrames=len(actual), peak=round(max(distances),4), scans=scans, errors=errors,
                          resources=sorted(s[len(base):] for s in hits))),flush=True)
    page.close()
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--live',action='store_true')
    parser.add_argument('--axe',type=Path)
    args=parser.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    target=args.output/'stage'/'keywake'
    target.mkdir(exist_ok=True,parents=True)
    for f in WEB:
        shutil.copyfile(ROOT/f,target/f)
    assert sorted(p.name for p in target.iterdir())==sorted(WEB)
    with serve(target.parent,args.live) as base,sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=shutil.which('chromium'))
        print('Chromium',b.version,'live' if args.live else 'staged')
        for f in WEB:
            if f=='.nojekyll':
                continue
            with urlopen(urljoin(base, '' if f=='index.html' else f),timeout=20) as r:
                assert r.status==200 and r.read()==(ROOT/f).read_bytes(),(f,r.status)
        for w,h in [(1366,900),(390,844),(320,740),(768,1024)]:
            run(b,base,w,h,args.output,args.axe)
        b.close()
