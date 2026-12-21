"""Route, guide and localization regressions. Run python tests/catalog.py."""
from labs import DOCS, Handler, sync_playwright, ThreadingHTTPServer, partial, shutil, threading
import os

server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(DOCS)))
threading.Thread(target=server.serve_forever,daemon=True).start()
site=f'http://127.0.0.1:{server.server_port}/'
failures=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1366,'height':820})
    page.on('pageerror',lambda e: failures.append(str(e.stack)))
    page.on('console',lambda msg:print(msg.text,flush=True) if msg.type=='error' else None)
    page.goto(site+'?lang=pl')
    page.wait_for_function('window.__GDC__ && !__GDC__.isLoading()')
    catalog=page.evaluate("async()=> (await import('./src/catalog.js')).CODEX_ENTRIES")
    assert len(catalog)==55 and [m['number'] for m in catalog]==list(range(55,0,-1))
    assert page.locator('#pickerCount').text_content()=='#48'
    page.locator('#catalogBtn').click()
    for query in ['#1', '#01', '#4', '#50', '#51', '#52', '#53', '#54', '#55']:
        page.locator('#catalogSearch').fill(query)
        cards=page.locator('.gdc-card')
        assert cards.count()==1,query
        expected=next(m for m in catalog if m['number']==int(query[1:]))
        assert cards.locator('h3').text_content()==expected['title']['pl'],query
    page.locator('#catalogSearch').fill('#56')
    assert page.locator('.gdc-card').count()==0
    page.locator('#catalogSearch').fill('#1')
    page.locator('.gdc-card').click()
    page.wait_for_function('!__GDC__.isLoading() && location.pathname.endsWith("/astar/")')
    assert page.locator('link[rel="icon"]').evaluate('icon=>icon.href')==site+'favicon.svg'
    # Hold the stylesheet back on a cold catalogue visit. The arena must
    # stay behind the loader until its menu can be shown at the right size.
    pending=[]
    page.route('**/sword-control/arena.css*',lambda route: pending.append(route),times=1)
    page.locator('#catalogBtn').click()
    page.locator('#catalogSearch').fill('#53')
    with page.expect_request('**/sword-control/arena.css*'):
        page.locator('.gdc-card').click()
    assert page.evaluate('__GDC__.isLoading()') and not page.locator('.arena-tools').count()
    pending[0].continue_()
    page.wait_for_function('!__GDC__.isLoading() && location.pathname.endsWith("/sword-control/")')
    assert page.locator('.gdc-pill:visible').count()==1
    assert page.locator('.card .row').is_hidden()
    page.evaluate("__GDC__.loadEntry('astar', true)")
    assert page.locator('.gdc-pill:visible').count()==len(catalog)
    page.evaluate("__GDC__.loadEntry('sword-control', true)")
    assert page.locator('.gdc-pill:visible').count()==1
    assert page.locator('link[href*="/arena.css"]').count()==1
    for meta in catalog:
        n=meta['number']
        if os.getenv('ONLY') and str(n) not in os.getenv('ONLY').split(','): continue
        try:
            page.goto(site+meta['id']+'/?lang=pl&engine=cpu',wait_until='domcontentloaded')
            page.wait_for_function('window.__GDC__ && !__GDC__.isLoading() && document.querySelector("#guide")',timeout=30000)
            if meta['id']=='winter-command':
                assert page.locator('.card').is_hidden()
                page.locator('#winter [data-cmd="help"]').click()
                page.locator('.card #guide').wait_for(state='visible')
            if meta['id']=='sword-control':
                assert page.locator('head link#arenaStyle').count()==1
                assert page.locator('.card .row').is_hidden()
                assert page.locator('.card #entryNote').is_visible()
                page.locator('.arena-options').click()
            assert page.locator('.card #guide').is_visible()
            result=page.evaluate('''() => {
              const g=__GDC__, text=()=>document.querySelector('.guide-text').textContent;
              g.setPaused(true);
              for(let i=0;i<60;i++)g.step(1/60);
              g.renderNow();
              const trace=[];
              if(document.querySelector('.guide-target')) {
                for (let i=0;i<2;i++) {
                  const target=document.querySelector('.guide-target');
                  trace.push([text(),target?.dataset.action]);
                  target?.click();
                  for(let j=0;j<20;j++)g.step(1/60);
                  g.renderNow();
                }
                if (!text().startsWith('3/3')) return {trace,problem:text()};
                document.querySelector('#guide button').click();
                if(!text().startsWith('1/3')) return {problem:'replay'};
                for (let i=0;i<2;i++) {
                  document.querySelector('.guide-target')?.click();
                  for(let j=0;j<20;j++)g.step(1/60);
                  g.renderNow();
                }
                if (!text().startsWith('3/3')) return {trace,problem:'replay - '+text()};
                document.querySelector('#guide button').click();
                document.querySelector('#guide button').click();
                if(text()!=='') return {problem:'skip'};
              } else {
                if(g.getState().questStep!==1 || !text()) return {problem:'intro'};
                for (let i=0;i<2 && g.getState().questStep<3;i++) {
                  const skip=document.querySelector('[data-action^="skip"]');
                  if(!skip) return {problem:'missing skip'};
                  skip.click();
                  g.renderNow();
                }
                if(g.getState().questStep!==3 || !text().startsWith('3/3')) return {problem:'native sandbox',text:text()};
              }
              document.querySelector('#lang').click();
              return {title:document.querySelector('#entryTitle').textContent, metric:document.querySelector('.guide-metric').textContent, steps:trace.length};
            }''')
            assert result.get('title')==meta['title']['en'] and result.get('metric') and result['steps']==(0 if 48<=n<=51 else 2),result
            print(n,meta['id'],'OK',flush=True)
        except Exception as exc:
            failures.append((n,str(exc)[:350]))
            print(n,'FAIL',str(exc)[:350],flush=True)
    browser.close()
server.shutdown()
assert not failures,failures
