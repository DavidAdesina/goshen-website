"""
Browser tests: opens every page in a real (headless) Chrome at phone, tablet and laptop sizes.

    npm run build
    npm run serve            (in one terminal)
    python3 tools/browser-test.py   (in another; needs: pip install playwright && playwright install chromium)

Checks: no JavaScript errors, no security-policy blocks, no missing files, nothing wider than the screen,
tap targets big enough, and that the menu, picture viewer, copy button, prayer form, countdown and
past-event mover all work. Also checks the site still works with JavaScript off, with reduced motion,
and when the effects file or the clipboard fails.
Screenshots go to tools/screens/.
"""
import os, sys, re
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8080')
sys.stdout.reconfigure(encoding='utf-8')
OUT = os.path.join(os.path.dirname(__file__), 'screens')
os.makedirs(OUT, exist_ok=True)
PAGES = ['index.html', 'about.html', 'ministries.html', 'programmes.html', 'word-and-prayer.html',
         'word/2026-12-no-evil-carryover-into-2027.html', 'word/dont-give-up-before-your-miracle.html',
         'give.html', 'contact.html', 'privacy.html', 'announcements.html', 'missing-page-test.html']
SIZES = {'phone': (360, 740), 'tablet': (768, 1024), 'laptop': (1366, 820)}
problems = []

def fail(msg):
    problems.append(msg)
    print('  ✗', msg)

def watch(page, label):
    page.on('console', lambda m: m.type in ('error', 'warning') and 'missing-page-test' not in label and fail(f'{label}: console {m.type}: {m.text}'))
    page.on('pageerror', lambda e: fail(f'{label}: script error: {e}'))
    page.on('requestfailed', lambda r: 'missing-page-test' not in r.url and fail(f'{label}: failed to load {r.url}'))
    page.on('response', lambda r: r.status >= 400 and 'missing-page-test' not in r.url and fail(f'{label}: {r.status} for {r.url}'))

def scroll_through(page):
    page.evaluate("""async () => { document.documentElement.style.scrollBehavior = 'auto'; for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 90)); } window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 900)); }""")

with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.environ.get('CHANNEL') or None)   # CHANNEL=chrome uses the installed Chrome

    # 1. Every page at every size
    for name, (w, h) in SIZES.items():
        ctx = browser.new_context(viewport={'width': w, 'height': h}, is_mobile=name == 'phone', has_touch=name == 'phone', device_scale_factor=2 if name == 'phone' else 1)
        for path in PAGES:
            page = ctx.new_page(); label = f'{name} {path}'
            watch(page, label)
            page.goto(f'{BASE}/{path}', wait_until='networkidle')
            scroll_through(page)
            page.wait_for_timeout(300)
            over = page.evaluate("""() => { const w = document.documentElement.clientWidth; const bad = [];
                document.querySelectorAll('body *').forEach(el => { const r = el.getBoundingClientRect();
                  if (r.width && (r.right > w + 1 || r.left < -1) && !el.closest('.hero__scene, .glory, .photo-hero__media, .jump, .nav, svg, .weave, dialog')) bad.push(el.tagName + '.' + el.className); });
                return { scroll: document.documentElement.scrollWidth > w, bad: bad.slice(0, 5) }; }""")
            if over['scroll'] or over['bad']:
                fail(f'{label}: wider than the screen {over}')
            if name == 'phone':
                small = page.evaluate("""() => [...document.querySelectorAll('.btn, .actionbar a, .jump a, .menu-btn, .footer__contact a, .tile, .choice')]
                  .filter(el => el.offsetParent && el.getBoundingClientRect().height < 40).map(el => el.textContent.trim().slice(0, 30))""")
                if small: fail(f'{label}: tap targets under 40px tall: {small}')
            if path in ('index.html', 'programmes.html', 'word/2026-12-no-evil-carryover-into-2027.html', 'give.html', 'about.html', 'contact.html', 'ministries.html', 'word-and-prayer.html'):
                page.screenshot(path=f'{OUT}/{name}-{path.replace("/", "_")}.png', full_page=True)
            page.close()
        ctx.close()
    print('Pages and sizes checked.')

    # 1b. The menu bar: at every common laptop width the links must not run into each other or the name
    for w in (1024, 1180, 1240, 1241, 1280, 1366, 1440, 1920):
        page = browser.new_page(viewport={'width': w, 'height': 800}); label = f'menu at {w}px'
        watch(page, label)
        page.goto(f'{BASE}/index.html', wait_until='networkidle')
        clash = page.evaluate("""() => { const items = [document.querySelector('.brand__name'), ...document.querySelectorAll('#site-nav a')]
            .filter(el => el && el.offsetParent && getComputedStyle(document.querySelector('#site-nav')).visibility !== 'hidden');
          const r = items.map(el => el.getBoundingClientRect()); const bad = [];
          for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++)
            if (r[i].right > r[j].left + 1 && r[j].right > r[i].left + 1 && r[i].bottom > r[j].top + 1 && r[j].bottom > r[i].top + 1) bad.push(items[i].textContent.trim() + ' / ' + items[j].textContent.trim());
          return bad; }""")
        if clash: fail(f'{label}: menu items overlap: {clash}')
        page.close()
    print('Menu checked at laptop widths.')

    # 2. Interactions on a phone
    ctx = browser.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE)
    page = ctx.new_page(); watch(page, 'interactions')
    page.goto(f'{BASE}/index.html', wait_until='networkidle')
    page.click('[data-menu-btn]'); page.wait_for_timeout(400)
    if not page.is_visible('#site-nav a[href="about.html"]'): fail('menu did not open')
    page.screenshot(path=f'{OUT}/phone-menu-open.png')
    page.keyboard.press('Escape'); page.wait_for_timeout(400)
    if page.get_attribute('[data-menu-btn]', 'aria-expanded') != 'false': fail('menu did not close with Escape')
    for w in (320, 360, 390):
        page.set_viewport_size({'width': w, 'height': 800})
        tops = page.evaluate("[document.querySelector('.brand').getBoundingClientRect().top, document.querySelector('[data-menu-btn]').getBoundingClientRect().top]")
        if abs(tops[0] - tops[1]) > 12: fail(f'header wraps onto two lines at {w}px')
    page.set_viewport_size({'width': 390, 'height': 800})
    nxt = page.text_content('[data-next-service]') or ''
    if not re.search(r'(Next|On now):', nxt): fail(f'next-service countdown missing: "{nxt}"')
    print('  countdown says:', nxt)

    page.goto(f'{BASE}/programmes.html', wait_until='networkidle')
    page.locator('[data-zoom]').first.click(); page.wait_for_timeout(400)
    if not page.is_visible('[data-viewer] img'): fail('picture viewer did not open')
    page.screenshot(path=f'{OUT}/phone-viewer.png')
    page.click('[data-viewer-close]'); page.wait_for_timeout(300)
    if page.is_visible('[data-viewer] img'): fail('picture viewer did not close')

    page.goto(f'{BASE}/give.html', wait_until='networkidle')
    page.click('[data-copy]'); page.wait_for_timeout(300)
    if 'Copied' not in (page.text_content('[data-copy]') or ''): fail('copy button did not confirm')
    if page.evaluate('navigator.clipboard.readText()') != '2048207618': fail('account number not copied')

    page.goto(f'{BASE}/word-and-prayer.html', wait_until='networkidle')
    page.click('[data-prayer-send]')
    if not page.is_visible('#pr-error'): fail('empty prayer request was not stopped')
    page.fill('#pr-name', 'Ade <script>alert(1)</script>')
    page.fill('#pr-request', 'Please pray for my mother & family.')
    href = page.get_attribute('[data-prayer-send]', 'href')
    if not href.startswith('https://wa.me/2347059005980?text=') or '<script' in href or 'mother%20%26%20family' not in href:
        fail(f'prayer WhatsApp link wrong: {href}')
    if page.is_visible('#pr-error'): fail('error message did not clear after typing')
    page.goto(f'{BASE}/word/2026-12-no-evil-carryover-into-2027.html', wait_until='networkidle')
    share = page.get_attribute('[data-share-wa]', 'href')
    if 'localhost' not in share: fail(f'share link does not use the page address: {share}')
    ctx.close()

    # 3. Pretend it is 20 December 2026: the Christmas programme must move to "Past" by itself
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
    ctx.add_init_script("""(() => { const fixed = new Date('2026-12-20T10:00:00+01:00').getTime(); const D = Date;
        class Fake extends D { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } }
        window.Date = Fake; })();""")
    page = ctx.new_page(); watch(page, 'future-date')
    page.goto(f'{BASE}/programmes.html', wait_until='networkidle')
    up = page.locator('[data-upcoming] .event').count()
    first_past = page.locator('[data-past] .event').first.get_attribute('id')
    if up != 0 or first_past != '2026-12-12-christmas-carol-thanksgiving' or not page.is_visible('[data-empty]'):
        fail(f'past-event mover: upcoming={up}, first past={first_past}')
    ctx.close()

    # 4. JavaScript switched off: content and navigation still there
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, java_script_enabled=False)
    page = ctx.new_page()
    page.goto(f'{BASE}/index.html')
    if not page.is_visible('#site-nav a[href="contact.html"]'): fail('no-JS: navigation hidden')
    if not page.is_visible('.welcome h2'): fail('no-JS: content hidden')
    page.screenshot(path=f'{OUT}/phone-no-js.png')
    page.goto(f'{BASE}/word-and-prayer.html')
    if 'wa.me/2347059005980' not in (page.get_attribute('[data-prayer-send]', 'href') or ''): fail('no-JS: prayer link broken')
    ctx.close()

    # 5. Reduced motion, missing effects file, clipboard refused
    ctx = browser.new_context(viewport={'width': 390, 'height': 800}, reduced_motion='reduce')
    page = ctx.new_page(); watch(page, 'reduced-motion')
    page.goto(f'{BASE}/index.html', wait_until='networkidle')
    if page.evaluate("document.querySelectorAll('script[src$=\"effects.js\"]').length") != 0: fail('effects loaded despite reduced motion')
    ctx.close()

    ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
    ctx.route('**/effects.js', lambda r: r.abort())
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{BASE}/word-and-prayer.html')
    page.wait_for_timeout(800)
    if errors: fail(f'missing effects.js caused errors: {errors}')
    if not page.is_visible('.hero__title'): fail('missing effects.js broke the page')
    ctx.close()

    ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
    ctx.add_init_script("Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });")
    page = ctx.new_page(); watch(page, 'clipboard-denied')
    page.goto(f'{BASE}/give.html', wait_until='networkidle')
    page.click('[data-copy]'); page.wait_for_timeout(300)
    label = page.text_content('[data-copy]') or ''
    if 'Copied' not in label and 'Press and hold' not in label: fail(f'clipboard refused: no message ({label})')
    ctx.close()

    browser.close()

if problems:
    print(f'\n{len(problems)} problem(s).'); sys.exit(1)
print('\nAll browser checks passed.')
