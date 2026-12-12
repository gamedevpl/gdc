"""Run with python tests/labs.py. Requires Playwright and a Chromium installation."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

DOCS = Path(__file__).resolve().parents[1] / 'docs'
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def run():
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(DOCS)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport={'width':1366,'height':820})
        errors = []
        page.on("console",lambda msg:print(msg.text,flush=True) if msg.type=="error" else None)
        page.on('pageerror', lambda e: (errors.append(str(e)),print(e.stack,flush=True)))
        def load(slug):
            page.goto(f'http://127.0.0.1:{server.server_port}/{slug}/?lang=pl')
            page.wait_for_function('window.__GDC__ && !__GDC__.isLoading() && document.querySelector("#entryTitle").textContent.length',timeout=45000)
            page.evaluate('__GDC__.setPaused(true)')
            assert not errors, errors
            print(slug,flush=True)
        def step(n=1,key=None,action=None,hz=60):
            if key: page.keyboard.press(key)
            if action: page.evaluate('a=>__GDC__.action(a)',action)
            state=page.evaluate('([n,hz])=>{for(let i=0;i<n;i++)__GDC__.step(1/hz);return __GDC__.getState()}',[n,hz])
            assert not errors, errors
            return state
        load('astar')
        results=[step(),step(key='t'),step(key='t')]
        assert [x['algorithm'] for x in results]==['A*','BFS','Dijkstra']
        assert len({x['cost'] for x in results})==1 and results[0]['cost']>0
        load('jump-point-search')
        for _ in range(2):
            s=step(30,'v')
            assert s['jpsCost']==s['astarCost']>0
        load('flow-field')
        s=step()
        assert s['astarOps']>s['lastBfsOps']>0 and s['pathCount']>0
        load('chunk-streaming')
        assert step(60,'v')['queued']
        assert step(60,'t')['queued']
        assert not step(60,action='queue')['hysteresisOn']
        assert step(60)['queuedChunks']==0
        load('object-pooling')
        page.evaluate('__GDC__.setPaused(false)')
        page.wait_for_function('__GDC__.getState().lastFrameMs > 0')
        page.evaluate('__GDC__.setPaused(true)')
        assert step(1,'r')['lastFrameMs']==0
        s=step(160)
        assert s['allocsTotal']==0 and s['recycledTotal']>0
        s=step(160,'t')
        assert s['allocsTotal']>s['activeCount'] and s['recycledTotal']==0
        assert step(100,'t')['allocsTotal']==0
        load('fixed-timestep')
        assert step(102,'t')['tunnelled']
        assert step(102,action='offset')['stopped']
        assert step(102,action='offset')['tunnelled']
        for k in ['c','c','v','v','v']:
            s=step(102,k)
            print(k,s,flush=True)
            assert not (s['swept'] and s['tunnelled'])
        load('behavior-trees')
        for k in ['t','t']:
            step(2,k)
            assert step(5,'v')['activeBranch']=='HEAL'
            assert step(300)['hp']>=98
            assert step(5,'x')['activeBranch']=='ALARM'
            assert step(5,'x')['activeBranch']!='ALARM'
        load('utility-ai')
        s=step(0)
        t=step(0,'t')
        assert t['hunger']==s['hunger'] and s['fatigue']==t['fatigue']
        load('viscous-mud-island')
        s=step(1,action='skip-sandbox')
        assert s['questStep']==3 and s['viscousOn']
        stone=step(210,action='replay-carve')
        mud=step(210,action='replay-carve')
        assert not stone['viscousOn'] and mud['viscousOn']
        assert stone['gridSize']==mud['gridSize'] and stone['backend']==mud['backend']
        repeat=step(105,action='replay-carve',hz=30)
        assert not repeat['replaying'] and not stone['replaying']
        assert repeat['canyonScore']==stone['canyonScore'],(stone,repeat)
        print('Canyon scores (60 Hz stone, mud, 30 Hz stone)',stone['canyonScore'],mud['canyonScore'],repeat['canyonScore'],flush=True)
        load('parallel-god-universes')
        for side in ['left','right']:
            if side=='right':
                step(3,'t')
                step(2,'3')
            s=step(55,'Space')
            print(s,flush=True)
            assert s['leftRuinedPct']==s['rightRuinedPct'] and s['leftSettlements']==s['rightSettlements']
            if side=='left':
                step(55,'Space')
                s=step(124,'Space')
                print(s,flush=True)
                assert s['leftSettlements']==5 and s['rightSettlements']==3 and s['questStep']==2
                step(1000)
                assert step(150,'Space')['questStep']==3
        load('creature-mirror-mind')
        assert step(12,'t')['episodes']==0
        assert step(12,'t')['episodes']==0
        step(12,'r')
        assert step(25,'h')['treeRootAttr'] is None
        step(92,'h')
        step(22,'g')
        s=step(100,'g')
        assert s['treeRootAttr']=='owner' and s['episodes']==4
        step(12,'r')
        step(15,action='skip')
        step(15,action='teach')
        step(15,'h')
        step(15,action='teach')
        assert step(15,'g')['treeRootAttr']=='defence'
        load('god-game-sabotage-lab')
        step(15,action='skip-step2')
        assert step(150,'2')['ruinedPct']==0
        page.mouse.click(1000,400)
        assert step(40)['ruinedPct']>0
        assert not errors,errors
        browser.close()
    server.shutdown()
if __name__=='__main__': run()
