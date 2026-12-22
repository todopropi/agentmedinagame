"""Prova del mode joc en Chrome amb mida de mòbil. Tota la xarxa externa queda tallada.
Ús: npx vite build && npx vite preview --port 4173 &   després   python3 tests/e2e_micro.py [carpeta_captures]"""
import json, os, re, sys, glob
from datetime import datetime
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:4173/')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/captures'
FONTS = '/tmp/fonts/node_modules/@fontsource'
os.makedirs(OUT, exist_ok=True)
USER = dict(uid='prova', email='prova@example.com', displayName='Prova', xp=120, merits=7, rank={'id': 'x', 'name': 'x', 'minXp': 0, 'category': 'escala_basica', 'categoryName': '', 'badgeIcon': '', 'color': ''},
            equippedShieldId='generic_pvc', unlockedShieldIds=[], failedQuestionIds=['A'], savedQuestionIds=[], streakCount=4, subscriptionStatus='unlimited', isUnlimited=True)
KEY = 'agent_medina_micro_v1_prova'
SRC = open(os.path.join(os.path.dirname(__file__), '../src/micro/bank.ts'), encoding='utf8').read()
res, escriptures = [], []

def ok(nom, cond, det=''):
    res.append(bool(cond)); print(('OK    ' if cond else 'FALLA ') + nom + (f' — {det}' if det else ''))

def ruta(route):
    r = route.request
    if r.url.startswith(URL): return route.continue_()
    if r.method != 'GET' and 'supabase.co/rest' in r.url: escriptures.append((r.method, r.url.split('/rest/v1/')[-1][:40], (r.post_data or '')[:60]))
    if 'fonts.googleapis' in r.url and os.path.isdir(FONTS):
        css = ''
        for fam, d in (('Plus Jakarta Sans', 'plus-jakarta-sans'), ('Space Grotesk', 'space-grotesk')):
            for w in (400, 600, 700): css += f"@font-face{{font-family:'{fam}';font-weight:{w};src:url(https://fonts.gstatic.com/{d}/{w}.woff2)}}"
        return route.fulfill(content_type='text/css', body=css)
    m = re.match(r'https://fonts.gstatic.com/(.+)/(\d+)\.woff2', r.url)
    if m: return route.fulfill(path=f'{FONTS}/{m[1]}/files/{m[1]}-latin-{m[2]}-normal.woff2')
    return route.abort()

def context(b, w=360, h=740, esquema='light', moviment='no-preference', estat=None):
    c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=2, has_touch=True, is_mobile=True, color_scheme=esquema, reduced_motion=moviment, locale='ca-ES', timezone_id='Europe/Madrid')
    c.route('**/*', ruta)
    p = c.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.clock.install(time=datetime(2026, 12, 21, 10, 0))
    p.goto(URL)
    p.evaluate("([u,k,e])=>{localStorage.setItem('agent_medina_last_uid','prova');localStorage.setItem('agent_medina_user_prova',JSON.stringify(u));if(e)localStorage.setItem(k,JSON.stringify(e))}", [USER, KEY, estat])
    p.goto(URL); p.wait_for_selector('.joc'); return c, p, errs

estat = lambda p: p.evaluate("k=>JSON.parse(localStorage.getItem(k))", KEY)
def correcta(p):
    s = estat(p); d = s['dia']; c = d['cua'][d['fetes'] if d['correccio'] is None else d['correccio']]; return c['ordre'].index(0)
def contesta(p, encert=True, ms=5000, seguir=True):
    p.wait_for_selector('button.op'); k = correcta(p); p.clock.run_for(ms)
    p.locator('button.op').nth(k if encert else (k + 1) % 4).tap(); p.wait_for_selector('.trampa'); p.clock.run_for(400)
    if seguir: p.locator('.peu .gran').tap(); p.clock.run_for(100)
def desborda(p):
    return p.evaluate("""()=>{const o=[];const W=innerWidth;if(document.documentElement.scrollWidth>W)o.push('pàgina');
      document.querySelectorAll('.joc *').forEach(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(e.closest('svg')||!r.width||c.visibility==='hidden')return;
      if(r.right>W+1||r.left<-1)o.push(e.className||e.tagName);if(e.scrollWidth>e.clientWidth+1&&c.overflowX!=='visible')o.push('retall '+e.className);if(c.textOverflow==='ellipsis')o.push('ellipsis '+e.className)});return o}""")
CONTRAST = """()=>{const px=s=>{const c=document.createElement('canvas').getContext('2d');c.fillStyle=s;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data]};
 const L=a=>{const f=a.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
 let min=99,qui='';document.querySelectorAll('.joc *').forEach(e=>{if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||!e.getClientRects().length||e.closest('select'))return;
 let b=e;while(b&&px(getComputedStyle(b).backgroundColor)[3]===0)b=b.parentElement;const x=L(px(getComputedStyle(e).color)),y=L(px(getComputedStyle(b).backgroundColor));
 const r=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);if(r<min){min=r;qui=e.textContent.trim().slice(0,30)}});return [min,qui]}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c, p, errs = context(b)
    ok('obre amb un sol botó gran', p.locator('.gran').count() == 1 and 'Comença — 15 preguntes' in p.locator('.gran').inner_text(), p.locator('.gran').inner_text())
    p.screenshot(path=f'{OUT}/1-inici.png')
    p.locator('.gran').tap(); p.wait_for_selector('button.op'); p.screenshot(path=f'{OUT}/2-pregunta.png')
    contesta(p, seguir=False); p.screenshot(path=f'{OUT}/3-encert.png'); p.locator('.peu .gran').tap(); p.clock.run_for(100)
    contesta(p); contesta(p, seguir=False)
    t = p.locator('.fita').inner_text(); ok('fita de 3', t == '3 seguides. Una més fins a 5?', t); p.screenshot(path=f'{OUT}/4-fita.png')
    p.locator('.surt').tap(); p.clock.run_for(100)
    a = estat(p)['dia']['actiuMs']; quarta = estat(p)['dia']['cua'][3]['fet']
    ok('1. botó en sortir', 'pregunta 4 de 15' in p.locator('.gran').inner_text(), p.locator('.gran').inner_text())
    p.close(); p = c.new_page(); p.clock.install(time=datetime(2026, 12, 21, 11, 0)); p.goto(URL); p.wait_for_selector('.joc')
    ok('1. tancar i reobrir: segueix a la 4, mateixa cua', 'pregunta 4 de 15' in p.locator('.gran').inner_text() and estat(p)['dia']['cua'][3]['fet'] == quarta)
    ok('2. una hora fora no suma temps', estat(p)['dia']['actiuMs'] == a and 14000 <= a <= 17000, f'{a/1000:.1f} s actius en 3 preguntes')
    p.locator('.gran').tap(); p.wait_for_selector('button.op')
    p.evaluate("()=>{Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
    p.clock.run_for(3600_000)
    p.evaluate("()=>{Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
    x = estat(p)['dia']['actiuMs'] - a; ok('2. mòbil bloquejat una hora amb la pregunta oberta', x < 2000, f'+{x} ms')
    contesta(p, encert=False, seguir=False); p.screenshot(path=f'{OUT}/5-fallada.png')
    p.reload(); p.wait_for_selector('.joc'); p.locator('.gran').tap()
    ok('fallada: en reobrir torna la correcció', p.locator('.op.mal').count() == 1); p.clock.run_for(400); p.locator('.peu .gran').tap(); p.clock.run_for(100)
    s = estat(p); ok('3. fallada: ratxa 0 i dia a 4', s['ratxa'] == 0 and s['dia']['fetes'] == 4, f"ratxa {s['ratxa']}, rècord {s['record']}, dia {s['dia']['fetes']}")
    p.go_back(); p.clock.run_for(100); ok('enrere d’Android torna a l’inici', p.locator('.inici').count() == 1); p.locator('.gran').tap()
    for i in range(11): contesta(p, encert=i % 4 != 0)
    p.wait_for_selector('.segell'); ok('4. 15 amb fallades: dia fet i sense botó d’empenta', p.locator('.gran').count() == 0 and estat(p)['dies']['2026-12-21']['estat'] == 'fet'); p.screenshot(path=f'{OUT}/6-dia-fet.png')
    u = p.evaluate("()=>JSON.parse(localStorage.getItem('agent_medina_user_prova'))")
    ok('el progrés antic no ha canviat', all(u.get(k) == USER[k] for k in ('xp', 'merits', 'failedQuestionIds', 'streakCount')))

    # 9. auditoria
    p.get_by_text('Progrés i opcions').tap(); p.clock.run_for(100); p.screenshot(path=f'{OUT}/7-progres.png', full_page=False)
    ok('progrés sense desbordaments', not desborda(p), str(desborda(p)[:4]))
    abans = p.evaluate("k=>localStorage.getItem(k)", KEY)
    p.get_by_text('Entra en mode auditoria').tap(); p.wait_for_selector('text=res no es desa'); p.wait_for_selector('.joc'); escriptures.clear()
    p.get_by_text('Progrés i opcions').tap(); p.locator('.temaf').first.tap(); p.clock.run_for(100)
    ok('9. auditoria: obrir un tema no el marca', p.get_by_text('no el marca com a llegit').count() == 1 and p.evaluate("k=>localStorage.getItem(k)", KEY) == abans); p.screenshot(path=f'{OUT}/8-auditoria.png')
    p.evaluate("()=>localStorage.setItem('agent_medina_board_prova','{\"x\":1}')"); p.clock.run_for(65_000)
    ok('9. auditoria: cap escriptura de progrés al núvol', not [e for e in escriptures if re.search('progression|profiles|matches|games', e[1])], str(escriptures[:4]))
    p.get_by_role('button', name='Acaba').tap(); p.wait_for_selector('.joc')
    ok('9. en acabar es restaura tot', p.evaluate("k=>localStorage.getItem(k)", KEY) == abans and p.evaluate("()=>localStorage.getItem('agent_medina_board_prova')") is None and p.locator('text=res no es desa').count() == 0)
    p.get_by_text('Progrés i opcions').tap(); p.locator('.temaf').first.tap(); p.clock.run_for(100); ok('fora d’auditoria sí que el marca', estat(p)['llegits'].get('ce') is not None)
    p.get_by_text('Desmarca com a llegit').tap(); p.clock.run_for(100); ok('9. es pot desmarcar', estat(p)['llegits'] == {})
    p.locator('.surt').tap(); p.locator('.tria button', has_text='Fosc').tap(); p.clock.run_for(100); ok('selector fosc propi', p.locator('.joc').get_attribute('data-tema') == 'fosc')
    p.locator('.surt').tap(); p.get_by_text('Altres modes').tap(); p.clock.run_for(500); ok('altres modes i tornada', p.get_by_text("Torna a les 15 preguntes d'avui").count() == 1); p.screenshot(path=f'{OUT}/9-altres.png')
    p.get_by_text('Policia Local', exact=True).first.tap(); p.clock.run_for(3000); p.wait_for_timeout(800); p.clock.run_for(3000)
    n = p.locator('text="Sant Esteve Sesrovires"').first
    try:
        r = n.evaluate("e=>[e.scrollWidth<=e.clientWidth+1, getComputedStyle(e).textOverflow, e.getBoundingClientRect().right<=innerWidth, e.innerText]"); ok('Sant Esteve Sesrovires sencer a Policia Local', r[0] and r[1] != 'ellipsis' and r[2], str(r)); n.scroll_into_view_if_needed(); p.screenshot(path=f'{OUT}/10-policia-local.png')
        t = p.evaluate("()=>[...document.querySelectorAll('button')].filter(e=>/Temari Comú|Cultura General|Municipis Actius|Simulacre Oficial/.test(e.innerText)&&e.getBoundingClientRect().right>innerWidth).map(e=>e.innerText)"); ok('pestanyes de Policia Local senceres', not t, str(t))
    except Exception as e: ok('Sant Esteve Sesrovires sencer a Policia Local', False, str(e)[:120])
    ok('sense errors de JavaScript', not errs, str(errs[:2])); c.close()

    # 10. totes les preguntes del banc en mòbils petits
    ids = re.findall(r"^  f\('(\w+)'", SRC, re.M); mal, scroll, minim, foraP = [], 0, 99, 0
    def cua(ids, v): return [dict(fet=i, variant=v, ordre=[1, 0, 2, 3], tipus='nova', ms=0, vista=False) for i in ids]
    for esq in ('light', 'dark'):
        for (w, h) in ((320, 568), (360, 640), (412, 915)):
            c, p, errs = context(b, w, h, esq, 'reduce'); base = estat(p)
            ok(f'10. automàtic segueix el sistema ({esq} {w})', p.locator('.joc').get_attribute('data-tema') == ('fosc' if esq == 'dark' else 'clar'))
            for v in (0, 1):
                for g in range(0, len(ids), 15):
                    lot = ids[g:g+15]; lot += [i for i in ids if i not in lot][:15-len(lot)]
                    base['dia'].update(cua=cua(lot, v), fetes=0, correccio=None, tancat=False); base['dies'] = {}
                    p.evaluate("([k,e])=>{window.__e=e;}", [KEY, base])
                    # pagehide desaria l'estat vell: se substitueix just abans de carregar
                    p.goto('about:blank'); q = c.new_page(); q.route('**/buit', lambda r: r.fulfill(body='<html></html>', content_type='text/html')); q.goto(URL + 'buit'); q.evaluate("([k,e])=>localStorage.setItem(k,JSON.stringify(e))", [KEY, base]); p.close(); p = q
                    p.clock.install(time=datetime(2026, 12, 21, 10, 0)); p.goto(URL); p.wait_for_selector('.joc'); p.locator('.gran').tap()
                    for k in range(15):
                        p.wait_for_selector('button.op')
                        m = desborda(p)
                        if m: mal.append((w, lot[k], v, m[:2]))
                        if p.evaluate("()=>{const e=document.querySelector('.cos');return e.scrollHeight>e.clientHeight+1}"): scroll += 1
                        contesta(p, encert=k % 2 == 0, ms=4000, seguir=False)
                        if desborda(p): mal.append((w, lot[k], v, 'correcció'))
                        r = p.locator('.peu .gran').bounding_box()
                        if r['y'] + r['height'] > h or r['y'] < h * .5 or r['height'] < 48: foraP += 1
                        if k < 2: minim = min(minim, p.evaluate(CONTRAST)[0])
                        if (w, k, v, g) == (360, 1, 0, 0): p.screenshot(path=f'{OUT}/11-{esq}-correccio.png')
                        p.locator('.peu .gran').tap(); p.clock.run_for(50)
                        if (w, k, v, g) == (360, 1, 0, 0): p.wait_for_selector('button.op'); p.screenshot(path=f'{OUT}/12-{esq}-pregunta.png')
            for sel in ('inici',): minim = min(minim, p.evaluate(CONTRAST)[0]); p.screenshot(path=f'{OUT}/13-{esq}-{w}-fet.png')
            p.get_by_text('Progrés i opcions').tap(); p.clock.run_for(50); x = p.evaluate(CONTRAST); minim = min(minim, x[0]); mal += [(w, 'progrés', 0, d) for d in desborda(p)[:2]]
            c.close()
    ok('10. cap text tallat ni desbordat (96 preguntes × 3 mides × 2 temes, amb correcció)', not mal, str(mal[:5]))
    ok('10. botó de seguir a la meitat baixa, sencer i de 48 px o més', foraP == 0, f'{foraP} fora')
    ok('10. contrast mínim de text ≥ 4,5', minim >= 4.5, f'{minim:.2f}:1')
    print(f'      pantalles de pregunta que demanen desplaçar: {scroll} de {96*6 + 6*2*12}')
    b.close()
print(f'\n{sum(res)} de {len(res)} comprovacions superades'); sys.exit(0 if all(res) else 1)
