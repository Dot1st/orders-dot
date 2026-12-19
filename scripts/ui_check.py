from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="msedge" if __import__('os').name=='nt' else None)
    for w in [360,420,810]:
        p=browser.new_page(viewport={"width":w,"height":830},color_scheme="dark" if w==420 else "light")
        p.set_default_timeout(2200)
        errors=[]
        p.on("pageerror",lambda e: errors.append(str(e)))
        p.goto(Path("dist/index.html").absolute().as_uri())
        def hit(s):
            if s.startswith(('done:', 'cash:', 'collect:')):
                p.locator('.orderRow:not([open]) > summary').first.click()
            p.locator('[data-act="'+s+'"]').first.click()
        def fill(s,v):
            p.locator('#'+s).fill(v)
        def pic(s):
            assert p.evaluate("document.body.scrollWidth <= window.innerWidth")
            if w!=810:
                p.screenshot(path=str(Path(tempfile.gettempdir())/('od-'+str(w)+s+'.png')))
        pic("home")
        hit("sample")
        pic("split")
        assert "5.21" in p.inner_text("#liveResult") and "31.22" in p.inner_text("#liveResult")
        hit("team")
        for i in ['A','B','C']:
            fill('label',i)
            hit("member")
        hit('orders')
        hit('new')
        pic('edit')
        fill('title','Rob Run · Veteran')
        hit('rob')
        fill('l1price','3.5')
        hit('preview')
        assert '5.25' in p.inner_text('dialog')
        hit('yes')
        hit('cash:o5')
        fill('cash','300K')
        hit('yes')
        assert '5%' in p.text_content('#screen')
        hit('done:o5')
        hit('yes')
        hit('collect:o5')
        hit('previewCollect')
        hit('yes')
        hit('pay:m2:USD')
        fill('value','2')
        hit('previewPay')
        pic('pay')
        hit('yes')
        assert '3.25' in p.inner_text('#screen')
        p.reload()
        hit('home')
        pic('review')
        assert not errors,errors
        print(w,'OK')
    browser.close()
