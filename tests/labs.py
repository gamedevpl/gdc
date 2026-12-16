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
        load('sword-control')
        def duel_bar_visible():
            return page.evaluate('''() => {
                const ctx = document.querySelector('#ov').getContext('2d');
                const labels = [];
                const paint = ctx.fillText;
                ctx.fillText = (...args) => { labels.push(args[0]); paint.apply(ctx, args); };
                try { __GDC__.renderNow(); } finally { delete ctx.fillText; }
                return labels.includes('TY');
            }''')
        def check_round_menu():
            assert not duel_bar_visible()
            menu=page.locator('.arena-tools').bounding_box()
            card=page.locator('.card').bounding_box()
            fight=page.locator('.arena-tools [data-do=start]').bounding_box()
            assert abs(fight['x']+fight['width']/2-page.viewport_size['width']/2)<1
            assert fight['y']+fight['height']/2 < page.viewport_size['height']*.85
            assert menu['x']>card['x']+card['width']
        state=step(60)
        check_round_menu()
        assert page.locator('.card #entryNote').is_visible()
        assert page.locator('.card .row button:visible').count()==0
        assert state['gear']['weapon']=='long' and state['shield'] and len(state['rivals'])==1
        page.mouse.click(1000,400)
        page.mouse.click(1120,300,button='right')
        for key in ('Space','w','ArrowLeft'):
            assert step(6,key)['ready']
        assert not page.locator('.foes select').count()
        count=page.locator('.foes [data-field=opponents]')
        more=page.locator('.foes [data-step="1"]')
        less=page.locator('.foes [data-step="-1"]')
        for arrow,n in ((more,2),(more,3),(more,1),(less,3),(less,2),(less,1)):
            arrow.click()
            assert count.inner_text()==str(n)
            page.evaluate('__GDC__.renderNow()')
            state=step(2)
            assert len(state['rivals'])==n and len({tuple(b['pos']) for b in state['rivals']})==n
            assert state['ready'] and not state['time']
        more.focus()
        assert len(step(1,'ArrowRight')['rivals'])==2
        assert len(step(1,'ArrowLeft')['rivals'])==1
        assert len(step(1,'Enter')['rivals'])==2
        less.focus()
        assert len(step(1,'Space')['rivals'])==1
        assert step()['ready']
        page.locator('.arena-options').click()
        assert page.locator('.card #guide').is_visible()
        assert page.locator('.card .guide-target').is_visible()
        page.keyboard.press('Escape')
        page.locator('.arena-settings').wait_for(state='detached')
        assert page.locator('.arena-tools button[data-do]:visible').count()==3
        assert state['ready'] and state['duel'] and state['active'] and not state['time']
        assert not state['locked']
        page.locator('.arena-tools [data-do=start]').click()
        assert duel_bar_visible()
        page.keyboard.down('Space')
        low=step(22)
        assert not low['ready'] and low['crouch']>.98 and low['head'][1]<state['head'][1]-.4
        page.keyboard.up('Space')
        flying=step(10)
        assert flying['lift']>.4 and flying['foot'][1]>.4 and not flying['reach']
        page.keyboard.down('Space')
        page.keyboard.down('d')
        inverted=step(18)
        assert .4<inverted['flip']<.6 and inverted['head'][1]<inverted['hip'][1] and inverted['heading']>.6
        page.keyboard.up('d')
        step(27)
        page.keyboard.up('Space')
        assert not step(3)['lift']
        assert state['gear']['enemy']=='hatchet' and not state['enemyShield']
        # Select the shield duel for the block, break and replay checks below.
        step(action='gear')
        assert not duel_bar_visible()
        assert not page.locator('.forge select,.forge input').count()
        page.locator('.forge [data-pick=weapon] [data-step="-1"]').click()
        page.locator('.forge [data-field=shield]').click()
        assert step()['gear']['weapon']=='axe' and not step()['shield']
        page.locator('.forge [data-pick=weapon] [data-step="1"]').click()
        page.locator('.forge [data-field=shield]').click()
        page.locator('.arena-tools [data-field=guard]').click()
        page.locator('.arena-tools [data-pick=enemy] [data-step="1"]').click()
        page.locator('.arena-tools [data-do=apply]').click()
        assert step()['enemyShield']
        page.keyboard.press('Shift+r')
        assert step()['ready']
        assert not step(1,'x')['duel']
        assert step(24,'CapsLock')['crouch']>.99
        up=step(22,'CapsLock')
        assert up['crouch']<.01 and not up['lift']
        page.keyboard.down('c')
        assert step(20)['crouch']>.95
        page.keyboard.up('c')
        assert not step(15)['lift']
        assert step(9,'Space')['lift']>.35
        step(41)
        page.keyboard.down('z')
        assert step(18)['reach']>.9
        page.keyboard.up('z')
        assert step(18)['reach']<.1
        page.keyboard.press('q')
        page.keyboard.press('q')
        assert step(12)['player'][0]<-.5
        assert step(1,'x')['duel']
        def controls():
            page.locator('.arena-options').click()
            assert page.locator('.arena-settings').is_visible()
        def dismiss():
            page.locator('.arena-dismiss').click()
            page.locator('.arena-settings').wait_for(state='detached')
            assert not page.locator('.arena-options:focus').count()
        def choose_layout(value):
            controls()
            page.locator('.arena-layout').select_option(value)
            dismiss()
        def expand_review():
            page.locator('.arena-tools [data-do=analysis][aria-expanded=false]').click()
            assert page.locator('#arena-analysis').is_visible()
        choose_layout('digits')
        page.keyboard.press('Enter')
        assert page.locator('.arena-keymap kbd').count()==9
        for key,aim in zip('789uiojkl',[[-1,1],[0,1],[1,1],[-1,0],[0,-1],[1,0],[-1,-1],[0,-1],[1,-1]]):
            page.keyboard.down(key)
            held=step(2)
            assert held['aim']==aim and not held['review'] and not held['ready']
            assert '/sword-control/' in page.url and page.locator('.arena-keymap .down').count()==1
            page.keyboard.up(key)
            released=step(2)
            assert released['aim']==[.13,.74] and not released['lift']
        page.keyboard.down('n')
        assert step(16)['reach']>.9
        page.keyboard.up('n')
        assert step(1,'/')['stowed']
        assert not step(1,'/')['stowed']
        assert step(2,';')['review'] and not step(1,';')['review']
        choose_layout('left')
        page.keyboard.press('Shift+r')
        page.keyboard.press('Enter')
        page.keyboard.down('w')
        page.keyboard.down('ArrowRight')
        left_keys=step(10)
        assert left_keys['aim']==[0,1] and left_keys['heading']>.28 and left_keys['player'][2]==.99
        page.keyboard.up('ArrowRight')
        page.keyboard.up('w')
        page.keyboard.down('ArrowDown')
        assert step(10)['player'][2]>1.2
        page.keyboard.up('ArrowDown')
        choose_layout('right')
        sfx=page.evaluate('__GDC__.getAudioState().sfxOn')
        page.keyboard.down('m')
        assert step(2)['aim']==[-1,-1] and page.evaluate('__GDC__.getAudioState().sfxOn')==sfx
        page.keyboard.up('m')
        for key,angle in [('[',1.5708),(']',3.14159)]:
            page.keyboard.down(key)
            assert abs(step(18)['roll']-angle)<.001
            page.keyboard.up(key)
            assert step(18)['roll']==0
        choose_layout('auto')
        page.keyboard.down('Space')
        step(18)
        page.keyboard.down('Numpad7')
        auto=step(2)
        assert auto['layoutKey']=='pad' and auto['detected'] and auto['aim']==[-1,1]
        page.keyboard.up('Numpad7')
        page.keyboard.up('Space')
        assert step(9)['lift']>.32
        assert not step()['laptop'] and not page.locator('.arena-keymap').count()
        page.keyboard.press('Shift+r')
        page.keyboard.press('Enter')
        assert step(8,'j')['lift']>.3
        page.keyboard.press('Shift+r')
        page.locator('.arena-tools [data-do=gear]').click()
        page.locator('.arena-tools [data-field=guard]').click()
        page.locator('.arena-tools [data-pick=build] [data-step="-1"]').click()
        assert step()['setup'] and not step()['enemyShield']
        page.keyboard.press('Escape')
        assert step()['enemyShield'] and step()['gear']['build']=='knight'
        page.locator('.arena-tools [data-do=start]').click()
        page.mouse.move(1220,450)
        right=step(30)
        page.mouse.move(485,450)
        left=step(30)
        assert left['control'][0]<-.95 and right['control'][0]>.95
        assert left['player']==right['player'] and left['hits']+left['clashes']>0
        page.keyboard.down('Numpad6')
        assert step(30)['control'][0]>.95 and '/sword-control/' in page.url
        page.keyboard.down('e')
        moving=step(20)
        page.keyboard.up('e')
        page.keyboard.up('Numpad6')
        assert moving['player'][0]>.35 and moving['control'][0]>.95
        assert abs(step(30)['control'][0]-.13)<.01
        page.mouse.down()
        assert step(12)['block']>.9
        page.mouse.up()
        assert step(12)['block']<.1
        assert step(1,'v')['inspect']
        assert step(1,'f')['camera']=='behind'
        assert step(1,'r')['high'] and not step(1,'r')['high']
        assert step(1,'f')['camera']=='arena' and not step()['locked']
        assert not step(1,'x')['duel']
        assert step(1,'x')['duel']
        assert step(action='lock')['locked']
        controls()
        page.locator('[data-action=arcade]').click()
        dismiss()
        page.mouse.click(1000,400)
        assert step(5)['ready']
        page.keyboard.press('Enter')
        page.keyboard.down('s')
        step(3)
        page.keyboard.up('s')
        arcade_jump=step(10,'Space')
        assert arcade_jump['arcade'] and arcade_jump['lift']>.38 and not arcade_jump['clip']
        page.keyboard.press('Shift+r')
        assert step()['ready'] and not step(1,'t')['arcade']
        assert step(1,'t')['arcade']
        page.keyboard.press('Enter')
        for _ in range(16):
            state=step(50,'Enter')
            if state['result']: break
        assert state['result']=='win' and 'shield' in state['debris'] and not state['enemyShield']
        check_round_menu()
        assert state['finishAt'] and page.locator('.arena-tools [data-do=mp4]').is_visible()
        finish=state['finishAt']
        for _ in range(6):
            assert step(26,'Space')['finishAt']==finish
        page.mouse.click(1000,400)
        assert step()['result']=='win'
        more.click()
        after=step()
        assert after['result']=='win' and after['gear']['opponents']==2
        assert len(after['rivals'])==1 and after['finishAt']==finish
        page.locator('.arena-tools [data-do=gear]').click()
        assert step()['setup']
        page.locator('.arena-tools [data-do=cancel]').click()
        assert step()['finishAt']==finish
        page.locator('.arena-tools [data-do=gear]').click()
        more.click()
        page.locator('.arena-tools [data-do=apply]').click()
        assert step()['finishAt']==finish and count.inner_text()=='3'
        page.locator('.arena-tools [data-do=replay]').click()
        review=step()
        assert len(review['rivals'])==1 and review['gear']['opponents']==1
        assert review['review'] and review['frame']==max(0,state['finishAt']-480)+1
        page.evaluate('__GDC__.renderNow()')
        assert not page.locator('.arena-tools [data-do=finish]').is_visible()
        expand_review()
        assert page.locator('.arena-tools [data-do=finish]').is_visible()
        page.locator('.arena-tools [data-do=mp4]').click()
        assert page.locator('dialog.arena-export').is_visible()
        page.keyboard.press('Escape')
        page.locator('dialog.arena-export').wait_for(state='detached')
        assert step()['frame']==review['frame']
        first=step(action='first')
        assert first['last']['shield']
        later=step(action='later')
        assert later['frame']==first['frame']+120, (review['frame'],first['frame'],later['frame'])
        step(action='gear')
        page.locator('.arena-tools [data-field=guard]').click()
        page.locator('.arena-tools [data-do=compare]').click()
        assert step(action='first')['last']['kind']=='hit'
        assert step(action='exit')['result']=='win'
        page.evaluate('__GDC__.renderNow()')
        assert count.inner_text()=='3'
        less.click()
        page.locator('.arena-tools [data-do=start]').click()
        rematch=step()
        assert len(rematch['rivals'])==2 and not rematch['ready'] and not rematch['finishAt']
        page.keyboard.press('Shift+r')
        less.click()
        assert step(action='again')['rivalHealth']==100
        assert not step(1,'t')['arcade']
        step(action='start')
        page.keyboard.down('h')
        page.keyboard.down('ArrowUp')
        assert step(18)['off'][1]>.95
        page.keyboard.up('ArrowUp')
        page.keyboard.up('h')
        assert step(18)['off'][1]<.05
        page.mouse.click(975,441,button='right')
        assert step(2)['stowed']
        assert not step(2,'NumpadDivide')['stowed']
        page.mouse.move(1190,442)
        step(18)
        page.mouse.move(485,400)
        step(18)
        assert step(40,'k')['review']
        expand_review()
        page.locator('.arena-tools [data-do=save]').click()
        saved=step()
        assert 0<saved['saved']<=120 and not saved['review']
        assert step(2,'l')['gesture']>0
        assert step(65)['gesture']==-1
        step(action='gear')
        page.locator('.arena-tools [data-do=advanced]').click()
        page.locator('.arena-tools [data-field=active][data-value="0"]').click()
        page.locator('.arena-tools [data-do=apply]').click()
        assert not step()['active']
        page.locator('.arena-tools [data-do=demo]').click()
        shown=step(100)
        assert shown['active'] and shown['review'] and shown['enemyMotors']['leftArm']['signal']==0
        assert 'leftArm' in step(150)['debris']
        strongest=step(action='peak')
        assert strongest['peak']['power']>60 and abs(strongest['peak']['time']-strongest['time'])<.01
        select=page.locator('.arena-tools select')
        for example in ['steel','shield','shields']:
            select.select_option(example)
            sample=step(160)
            assert sample['first']['material']==example and sample['clashes']==1 and not sample['hits']
        for demo, face, phase in [('edge','edge','step'), ('flat','flat','buckle'), ('blade','edge','step'), ('back','back','buckle')]:
            select.select_option(demo)
            expand_review()
            page.locator('[data-do=balance]').click()
            catch=step()
            assert catch['first']['face']==face and catch['enemyRecovery']['phase']==phase
            assert catch['enemyBalance']<.4
            assert catch['enemyRecoveryCount']==1
            if phase=='buckle':
                assert min(leg['knee'][1] for leg in catch['enemyLegs'].values())<.2
            else:
                assert max(leg['foot'][1] for leg in catch['enemyLegs'].values())>.25
        select.select_option('press')
        held=step(315)
        assert held['contact'] and held['last']['kind']=='slow' and not held['hits']
        select.select_option('jump')
        assert step(69)['crouch']>.99
        flip=step(67)
        assert flip['head'][1]<flip['hip'][1] and not flip['hits'] and not flip['locked']
        assert flip['tip'][1]<flip['hand'][1]<flip['shoulder'][1] and flip['direction'][1]<-.5
        assert not step(65)['lift']
        expand_review()
        page.locator('[data-do=inverted]').click()
        assert step(1)['frame']==136
        select.select_option('spin')
        assert not step(90)['peak']
        page.locator('[data-do=peak]').click()
        spin=step(1)
        assert spin['aim']==[.13,.74] and spin['control']==spin['aim']
        assert 0<spin['flip']<1 and spin['peak']['power']>0
        assert abs(spin['peak']['time']-spin['time'])<.01 and not spin['contact']
        select.select_option('hop')
        assert 'leftLeg' in step(290)['debris']
        heights=[step(8)['enemyFoot'][1] for _ in range(12)]
        assert min(heights)<.13 and max(heights)>.25
        assert not step(action='exit')['active']
        page.evaluate('__GDC__.renderNow()')
        assert page.evaluate("document.querySelector('#c').getContext('webgl2').getError()")==0
        load('wfc-autotiling')
        original=step()
        assert original['bridges']==1 and original['breaks']==0 and original['pruned']>0
        assert page.locator('.town-tools button:visible').count()==5
        assert page.locator('.card #entryNote').is_visible() and page.locator('[data-action=erase]').count()==0
        assert page.locator('.card #entryActions button').evaluate_all('bs=>bs.map(b=>b.dataset.action)')==['blocks','local','wfc','step','seed']
        assert page.locator('.card .guide-target').is_visible()
        page.locator('.card .guide-target').click()
        local=step()
        assert local['breaks']==5 and local['heights']==original['heights']
        assert step(key='t')['breaks']==0
        page.locator('#cardToggle').click()
        assert page.locator('#entryTitle').is_visible() and page.locator('#guide').is_hidden()
        assert page.locator('.town-tools button:visible').count()==5
        page.locator('#cardToggle').click()
        assert page.locator('#guide').is_visible() and page.locator('.guide-text').text_content().startswith('3/3')
        page.locator('.town-picker').click()
        page.keyboard.press('Escape')
        assert page.locator('#town-scenes').is_hidden() and page.locator('#guide').is_visible()
        assert step(action='step')['manual']==0
        assert step(180,key='c')['manual']==1
        assert step(key='x')['mode']=='blocks'
        step(key='r')
        page.evaluate('__GDC__.renderNow()')
        # Right bank at the default 1366x820 orbit. Lower it, then undo.
        page.mouse.click(928,466,button='right')
        lowered=step()
        assert lowered['bridges']==0 and lowered['edit']==313,lowered
        assert step(action='undo')['heights']==original['heights']
        # Span the canal at the selected floor, leaving water directly below.
        step(action='link')
        page.mouse.click(819,401)
        assert step()['anchor']=={'i':311,'level':3}
        page.mouse.click(938,461)
        linked=step(30)
        assert linked['world'][312]==4 and linked['arches']==1 and linked['bridges']==0
        assert step(action='undo')['world']==original['world']
        assert step(action='redo')['world']==linked['world']
        step(action='undo')
        # Remove the middle of the long wall in plan view. Check the continuous
        # opening and that a second click on the same cell can restore it.
        step(action='slice')
        step(action='cut')
        page.evaluate('__GDC__.renderNow()')
        page.mouse.click(774,357)
        carved=step(30)
        assert carved['world'][310]==5 and carved['arches']==1,carved
        step(action='build')
        page.mouse.click(774,357)
        assert step(30)['world']==original['world']
        assert step(action='up')['slice']==3
        assert step(action='down')['slice']==2
        step(action='slice')
        assert step(action='map')['overview']
        page.evaluate('__GDC__.renderNow()')
        page.mouse.click(979,429)
        assert not step()['overview'] and step()['world']==original['world']
        assert not any(step(action='empty')['heights'])
        page.evaluate('__GDC__.renderNow()')
        for height in range(1,18):
            page.mouse.click(904,445)
            s=step(30)
            page.evaluate('__GDC__.renderNow()')
            assert max(s['heights'])==height and sum(s['heights'])==height,s
        page.mouse.click(904,445)
        capped=step()
        assert capped['blocked'] and capped['heights']==s['heights']
        page.locator('[data-action=cut]').click()
        page.locator('[data-action=erase]').click()
        page.mouse.click(904,445)
        assert step()['floors']==15
        page.mouse.move(1041,387)
        page.mouse.down()
        page.mouse.move(1212,331,steps=4)
        page.mouse.up()
        assert step()['floors']==15
        assert step(key='r')['heights']==original['heights']
        page.locator('.town-picker').click()
        page.locator('[data-action=arcades]').click()
        arches=step()
        assert arches['arches']==3 and arches['floors']>original['floors']
        step(action='link')
        page.evaluate('__GDC__.renderNow()')
        page.mouse.click(804,283)
        page.mouse.click(1041,335)
        linked=step(30)
        assert linked['arches']==4 and linked['floors']==arches['floors']+4
        assert step(action='undo')['world']==arches['world']
        lagoon=step(action='scene')
        assert lagoon['scenario']=='lagoon' and len(lagoon['passage'])==7
        assert step(30)['ferry']!=lagoon['ferry']
        assert step(action='night')['night']
        page.evaluate('__GDC__.renderNow()')
        page.mouse.click(851,559)
        assert len(step(30)['passage'])==9
        assert step(action='undo')['passage']==lagoon['passage']
        step(action='garden')
        page.evaluate('__GDC__.renderNow()')
        page.mouse.click(991,459)
        assert sum(step()['gardens'])==sum(lagoon['gardens'])+1
        assert step(action='undo')['gardens']==lagoon['gardens']
        step(action='ferry')
        assert not step(action='stop')['passage']
        page.evaluate('__GDC__.renderNow()')
        page.mouse.click(671,514)
        page.mouse.click(894,566)
        assert len(step()['passage'])==9
        assert not step(action='undo')['passage']
        assert step(action='undo')['passage']==lagoon['passage']
        assert step(action='undo')['world']==arches['world']
        assert step(action='undo')['world']==original['world']
        page.evaluate("async()=>{await __GDC__.loadEntry('astar')}")
        assert not page.locator('.town-controls').count()
        assert page.locator('.card #pauseBtn').is_visible() and page.locator('.card #copyLinkBtn').is_visible()
        page.evaluate("async()=>{await __GDC__.loadEntry('wfc-autotiling')}")
        assert page.locator('.town-tools button').count()==5 and page.locator('.town-controls #pauseBtn').count()==1
        # A phone starts with the Codex heading below the toolbar. Opening
        # the lesson temporarily gives its actions the toolbar's space.
        page.set_viewport_size({'width':390,'height':844})
        load('wfc-autotiling')
        assert page.locator('.card #entryTitle').is_visible() and page.locator('#guide').is_hidden()
        card=page.locator('.card').bounding_box()
        dock=page.locator('.town-dock').bounding_box()
        assert dock['y']+dock['height']<=card['y']
        page.locator('#cardToggle').click()
        assert page.locator('.card .guide-target').is_visible() and page.locator('.town-dock').is_hidden()
        page.locator('.card .guide-target').click()
        page.locator('#cardToggle').click()
        assert step()['mode']=='local' and page.locator('.town-tools button:visible').count()==5
        page.set_viewport_size({'width':1366,'height':820})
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
