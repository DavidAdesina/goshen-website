"""
Browser tests for the announcements editor: a real Chrome, at the size of a Samsung phone, doing what
the Pastor would do, and the things that go wrong in real life.

    npm run demo                         (in one terminal: the whole system, on this computer)
    node tools/make-test-photos.js       (once: makes the awkward pictures in .demo/test-photos)
    python tools/editor-test.py [names]  (in another; needs: pip install playwright)

Runs every scenario by default; give names to run only some (python tools/editor-test.py photos offline).
Uses Google Chrome if it is installed (CHROME=0 to use Playwright's own Chromium).
Screenshots go to .demo/screens/. Ends with "All N scenarios passed" or a list of problems.

Each scenario starts from a fresh copy of the website (the demo's "reset"), so they don't depend on
each other. Nothing here touches the real website, GitHub or AWS.
"""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright, expect

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')   # Windows consoles

BASE = os.environ.get('BASE', 'http://localhost:8090')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTOS = os.path.join(ROOT, '.demo', 'test-photos')
OUT = os.path.join(ROOT, '.demo', 'screens')
os.makedirs(OUT, exist_ok=True)
SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36'
LIVE_TIMEOUT = 120_000      # build + pretend upload + the editor's checks
expect.set_options(timeout=15_000)

problems = []
current = {'name': ''}
open_pages = []     # every page opened in the scenario that is running, for screenshots when it fails


def fail(msg):
    problems.append(f'{current["name"]}: {msg}')
    print('  ✗', msg)


def ok(msg):
    print('  ✓', msg)


def check(cond, msg):
    (ok if cond else fail)(msg)
    return cond


# ───────────── The demo's control panel ─────────────

def demo(action, **kw):
    req = urllib.request.Request(f'{BASE}/demo/api/action', data=json.dumps({**kw, 'name': action}).encode(), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        out = json.loads(r.read())
    if not out.get('ok'):
        raise RuntimeError(f'demo action {action} failed: {out}')
    return out


def demo_state():
    with urllib.request.urlopen(f'{BASE}/demo/api/state', timeout=30) as r:
        return json.loads(r.read())


def fetch(path):
    with urllib.request.urlopen(f'{BASE}{path}', timeout=30) as r:
        return r.status, r.read()


def live_json():
    return json.loads(fetch(f'/announcements/live.json?t={time.time()}')[1])


def wait_for_site(pred, what, timeout=LIVE_TIMEOUT / 1000):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if pred(live_json()):
                return True
        except Exception:
            pass
        time.sleep(1)
    fail(f'the website never showed: {what}')
    return False


def wait_idle(timeout=90):
    """Until the pretend GitHub Actions has nothing left to build."""
    end = time.time() + timeout
    while time.time() < end:
        s = demo_state()
        if not s['site']['building']:
            return s
        time.sleep(0.5)
    return demo_state()


def repo_file(path):
    import subprocess
    r = subprocess.run(['git', '--git-dir', os.path.join(ROOT, '.demo', 'origin.git'), 'show', f'main:{path}'], capture_output=True)
    return r.stdout if r.returncode == 0 else None


def repo_list(folder):
    import subprocess
    r = subprocess.run(['git', '--git-dir', os.path.join(ROOT, '.demo', 'origin.git'), 'ls-tree', '--name-only', f'main:{folder}'], capture_output=True, text=True)
    return [n for n in r.stdout.split('\n') if n] if r.returncode == 0 else []


def announcements_in_repo():
    return sorted(n for n in repo_list('content/announcements') if n.endswith('.md') and n.lower() != 'readme.md')


# ───────────── Browsers ─────────────

def watch(page, label, allow=()):
    open_pages.append((label, page))
    def console(m):
        if m.type in ('error', 'warning') and not any(a in m.text for a in allow):
            fail(f'{label}: console {m.type}: {m.text[:300]}')
    page.on('console', console)
    page.on('pageerror', lambda e: fail(f'{label}: script error: {e}'))
    page.on('dialog', lambda d: (fail(f'{label}: unexpected browser dialog: {d.message}'), d.dismiss()))


def phone(browser, label='phone', **extra):
    allow = extra.pop('_allow', ())
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, device_scale_factor=3, is_mobile=True, has_touch=True,
                              user_agent=SAMSUNG, locale='en-GB', timezone_id='Africa/Lagos', **extra)
    page = ctx.new_page()
    watch(page, label, allow=allow)
    return ctx, page


def computer(browser, label='computer'):
    ctx = browser.new_context(viewport={'width': 1366, 'height': 820}, locale='en-GB', timezone_id='Africa/Lagos')
    page = ctx.new_page()
    watch(page, label)
    return ctx, page


def shot(page, name, full=True):
    page.screenshot(path=os.path.join(OUT, f'{current["name"]}-{name}.png'), full_page=full)


def ready(page):
    page.wait_for_selector('body[data-ready="1"]', timeout=20_000)


def screen(page, heading, timeout=20_000):
    """Wait for a screen with this heading."""
    expect(page.locator('#app h2.ed-h').first).to_have_text(re.compile(heading), timeout=timeout)


def tap(page, name, exact=False):
    page.get_by_role('button', name=name, exact=exact).first.click()


def answer(page, name):
    """Press a button in the question box."""
    d = page.locator('dialog.ed-dialog[open]')
    expect(d).to_be_visible()
    d.get_by_role('button', name=name).click()
    expect(d).to_have_count(0)


def set_up(browser, name='Pastor', role='poster', label=None, **extra):
    code = demo('invite', person=name, role=role)['code']
    ctx, page = phone(browser, label or name, **extra)
    page.goto(f'{BASE}/editor#setup={code}')
    expect(page.get_by_text(f'All set, {name}.')).to_be_visible(timeout=20_000)
    tap(page, 'Start')
    screen(page, r'^Good (morning|afternoon|evening), ')
    return ctx, page, code


def write(page, title, message='', photos=(), how='2w', pin=False, until=None):
    """Write an announcement up to the check screen."""
    tap(page, 'Write a new announcement')
    page.wait_for_selector('[data-step="title"]')
    page.fill('#f-title', title)
    page.click('.ed-next')
    page.wait_for_selector('[data-step="message"]')
    page.fill('#f-message', message)
    page.click('.ed-next')
    page.wait_for_selector('[data-step="photos"]')
    if photos:
        add_photos(page, photos)
    page.click('.ed-next')
    page.wait_for_selector('[data-step="when"]')
    page.click(f'label[for="how-{how}"]')
    if until:
        page.fill('#f-until', until)
    if pin:
        page.click('label[for="f-pin"]')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="check"]')


def add_photos(page, names, wait=True):
    page.set_input_files('input.ed-file[multiple]', [os.path.join(PHOTOS, n) for n in names])
    if wait:
        photos_settled(page)


def photos_settled(page, sent=True, timeout=60_000):
    try:
        page.wait_for_function("() => !document.querySelector('.ed-photo.is-busy')", timeout=timeout)
        if sent:
            page.wait_for_function("""() => [...document.querySelectorAll('.ed-photo:not(.is-failed) .ed-photo__sent')]
                .every(s => s.classList.contains('is-ok'))""", timeout=timeout)
    except Exception:
        shot(page, 'photos-stuck')
        raise RuntimeError('photos stuck: ' + ' | '.join(page.locator('.ed-photo').all_inner_texts()))


def publish(page, expect_text='It is on the website'):
    page.locator('.ed-btn--publish').click()
    expect(page.locator('#app h2.ed-h').first).to_have_text(re.compile(expect_text), timeout=LIVE_TIMEOUT)


def home(page):
    page.goto(f'{BASE}/editor#/')
    ready(page)
    screen(page, r'^Good ')


def layout_problems(page):
    """Anything wider than the screen, and buttons too small to tap."""
    return page.evaluate("""() => {
      const w = document.documentElement.clientWidth; const out = [];
      if (document.documentElement.scrollWidth > w + 1) out.push('the page scrolls sideways');
      document.querySelectorAll('#app *, dialog *').forEach(el => { const r = el.getBoundingClientRect();
        if (r.width && (r.right > w + 1 || r.left < -1) && !el.closest('.ed-frame--computer .ed-frame__inner')) out.push('too wide: ' + el.tagName + '.' + el.className); });
      document.querySelectorAll('.ed-btn, .ed-iconbtn, .ed-choice, .ed-row, .ed-seg__btn, .ed-tool, .ed-linkbtn').forEach(el => {
        if (!el.offsetParent) return; const r = el.getBoundingClientRect();
        if (r.height < 44 || r.width < 44) out.push('small to tap (' + Math.round(r.width) + 'x' + Math.round(r.height) + '): ' + el.textContent.trim().slice(0, 30)); });
      return [...new Set(out)].slice(0, 8); }""")


def check_layout(page, where):
    bad = layout_problems(page)
    check(not bad, f'{where}: fits the screen and buttons are big enough' + (f' {bad}' if bad else ''))


# ───────────── Scenarios ─────────────

def s_first_post(browser):
    """The Pastor sets up his phone and posts an announcement with three awkward photos."""
    ctx, page = phone(browser, 'Pastor')
    page.goto(f'{BASE}/editor')
    ready(page)
    screen(page, "isn't set up yet")
    check_layout(page, 'not set up screen')
    code = demo('invite', person='Pastor')['code']
    page.goto(f'{BASE}/editor#setup={code}')
    expect(page.get_by_text('All set, Pastor.')).to_be_visible(timeout=20_000)
    check('#setup=' not in page.url, 'the setup code is removed from the address after use')
    shot(page, '01-set-up')
    check_layout(page, 'set-up screen')
    tap(page, 'Start')
    screen(page, r'^Good ')
    shot(page, '02-start')
    check_layout(page, 'start screen')

    tap(page, 'Write a new announcement')
    page.wait_for_selector('[data-step="title"]')
    check_layout(page, 'heading step')
    page.click('.ed-next')
    expect(page.locator('#f-title-error')).to_have_text('Please write a short heading first.')
    page.fill('#f-title', '  Thanksgiving   service this Sunday ')
    shot(page, '03-heading')
    page.keyboard.press('Enter')
    page.wait_for_selector('[data-step="message"]')
    msg = 'Join us for our Thanksgiving service this Sunday at 9:30am.\n\nAll are welcome. Bring a friend!\n\nCall 0803 123 4567 for details.'
    page.fill('#f-message', msg)
    page.evaluate("""() => { const a = document.getElementById('f-message'); const i = a.value.indexOf('All are welcome');
        a.setSelectionRange(i, i + 'All are welcome'.length); }""")
    page.click('.ed-tool--bold')
    check('*All are welcome*' in page.input_value('#f-message'), 'B makes the selected words bold')
    page.evaluate("() => { const a = document.getElementById('f-message'); a.setSelectionRange(3, 3); }")
    page.click('.ed-tool--italic')
    expect(page.locator('[data-toast]')).to_contain_text('select them')
    shot(page, '04-message')
    check_layout(page, 'message step')
    page.click('.ed-next')

    page.wait_for_selector('[data-step="photos"]')
    add_photos(page, ['camera-sideways-gps.jpg', 'huge-50mp.jpg', 'transparent.png'])
    shot(page, '05-photos')
    check_layout(page, 'photos step')
    page.fill('.ed-photo:nth-child(1) input', 'The choir')
    page.click('.ed-next')

    page.wait_for_selector('[data-step="when"]')
    page.click('label[for="how-1w"]')
    shot(page, '06-when')
    check_layout(page, 'how-long step')
    page.click('.ed-next')

    page.wait_for_selector('[data-step="check"]')
    expect(page.locator('.ed-frame .ann__title, .ed-frame h3').first).to_contain_text('Thanksgiving service this Sunday')
    check(page.locator('.ed-frame strong', has_text='All are welcome').count() == 1, 'the preview shows the bold words in bold')
    shot(page, '07-check-phone')
    check_layout(page, 'check step')
    page.get_by_role('button', name='Computer').click()
    page.wait_for_timeout(400)
    shot(page, '08-check-computer')
    page.get_by_role('button', name='Home page').click()
    page.wait_for_timeout(300)
    shot(page, '09-check-home-computer')
    page.get_by_role('button', name='Phone').click()
    shot(page, '10-check-home-phone')
    check_layout(page, 'check step (home page view)')
    started = time.time()
    publish(page)
    ok(f'on the website after {time.time() - started:.0f}s')
    shot(page, '11-done')
    check_layout(page, 'done screen')

    items = announcements_in_repo()
    check(len(items) == 1, f'one announcement file in the repository ({items})')
    text = (repo_file(f'content/announcements/{items[0]}') or b'').decode()
    check('title: "Thanksgiving service this Sunday"' in text, 'the heading was tidied (extra spaces removed)')
    check('alt: "The choir"' in text, 'the photo description was saved')
    check('by: "Pastor"' in text, 'it records who posted it')
    photos = re.findall(r'file: "([^"]+)"', text)
    check(len(photos) == 3, f'three photos saved ({photos})')
    for f in photos:
        data = repo_file(f'content/images/{f}') or b''
        check(data[:2] == b'\xff\xd8' and b'Exif' not in data and b'samsung' not in data and b'Private Person' not in data,
              f'{f}: a clean JPEG with no camera or location details ({len(data)} bytes)')

    live = live_json()
    sizes = {f: (live['photos'][f]['width'], live['photos'][f]['height']) for f in photos}
    w, h = sizes[photos[0]]
    check(h > w, f'the sideways camera photo is upright on the website ({w}x{h})')
    w2, h2 = sizes[photos[1]]
    check(max(w2, h2) <= 2400 and min(w2, h2) <= 1200, f'the 50 megapixel photo was made a sensible size ({w2}x{h2})')

    # The website, as a visitor sees it
    vctx, v = phone(browser, 'visitor')
    v.goto(f'{BASE}/')
    expect(v.locator('.hero').get_by_text('Thanksgiving service this Sunday')).to_be_visible()
    shot(v, '12-site-home')
    v.goto(f'{BASE}/announcements.html')
    expect(v.get_by_role('heading', name='Thanksgiving service this Sunday')).to_be_visible()
    scroll_through(v)
    shot(v, '13-site-announcements')
    up = v.evaluate("""async () => { const img = document.querySelector('.ann img'); await img.decode();
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
        const px = (x, y) => Array.from(g.getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data);
        return { top: px(0.5, 0.22), bottom: px(0.5, 0.8) }; }""")
    yellow = lambda p: p[0] > 200 and p[1] > 150 and p[2] < 120
    check(yellow(up['top']) and not yellow(up['bottom']), f'the arrow in the sideways photo points up ({up})')
    v.goto(f'{BASE}/announcements/{items[0][:-3]}.html')
    expect(v.get_by_role('heading', level=1)).to_have_text('Thanksgiving service this Sunday')
    check(v.locator('a[href^="tel:"]').count() >= 1, 'the phone number became a button')
    shot(v, '14-site-one')
    vctx.close()

    # Back in the editor
    tap(page, 'Back to the start')
    screen(page, r'^Good ')
    expect(page.locator('.ed-row', has_text='Thanksgiving service this Sunday')).to_contain_text('On the website until')
    shot(page, '15-start-after')
    ctx.close()


def s_photos(browser):
    """Every kind of picture he might pick: huge, tiny, sideways, see-through, panoramas, screenshots,
    broken files, iPhone HEIC, videos, documents, duplicates, and too many."""
    ctx, page, _ = set_up(browser)
    tap(page, 'Write a new announcement')
    page.fill('#f-title', 'Photos from the harvest')
    page.click('.ed-next')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="photos"]')
    bad = ['empty.jpg', 'iphone.heic', 'video.mp4', 'notes.jpg', 'document.pdf']
    add_photos(page, bad, wait=False)
    photos_settled(page, sent=False)
    fails = page.locator('.ed-photo.is-failed')
    check(fails.count() == len(bad), f'{len(bad)} unusable files are each explained ({fails.count()})')
    for t in fails.locator('.ed-photo__problem').all_inner_texts():
        check(len(t) > 10 and 'error' not in t.lower(), f'friendly message: "{t}"')
    shot(page, '01-unusable')
    check_layout(page, 'photos step with problems')
    # Remove the problems one by one, undoing one removal
    page.locator('.ed-photo.is-failed').first.get_by_role('button', name='Remove it').click()
    page.locator('[data-toast] .ed-toast__action').click()
    check(page.locator('.ed-photo.is-failed').count() == len(bad), 'Undo brings a removed photo back')
    while page.locator('.ed-photo.is-failed').count():
        page.locator('.ed-photo.is-failed').first.get_by_role('button', name='Remove it').click()

    # A picture too small to see is refused kindly
    add_photos(page, ['tiny.png'], wait=False)
    photos_settled(page, sent=False)
    check('too small' in page.locator('.ed-photo.is-failed .ed-photo__problem').first.inner_text(), 'a 40x30 picture is refused as too small to see')
    page.locator('.ed-photo.is-failed').first.get_by_role('button', name='Remove it').click()

    good = ['small.jpg', 'panorama.jpg', 'long-screenshot.png', 'whatsapp.webp', 'picture.gif', 'cmyk.jpg', 'picture.bmp', 'second.jpg']
    add_photos(page, good)
    n = page.locator('.ed-photo:not(.is-failed)').count()
    check(n == 8, f'all 8 odd-shaped pictures were accepted ({n})')
    warns = page.locator('.ed-photo__warn').all_inner_texts()
    check(any('small' in w.lower() for w in warns), f'small pictures get a gentle warning ({warns})')
    check(any('GIF' in w for w in warns), 'GIFs get a note that they show still')
    check(page.locator('.ed-btn', has_text='Choose photos').is_disabled(), 'Choose photos is turned off at 8 photos')
    shot(page, '02-eight')
    # One more: refused politely (through the hidden file box, as a phone's share sheet might)
    page.set_input_files('input.ed-file[multiple]', [os.path.join(PHOTOS, 'third.jpg')])
    expect(page.locator('[data-toast]')).to_contain_text('up to 8 photos')
    check(page.locator('.ed-photo').count() == 8, 'still 8 photos')
    # Same photo twice
    page.get_by_role('button', name='Remove photo 8').click()
    page.set_input_files('input.ed-file[multiple]', [os.path.join(PHOTOS, 'small.jpg')])
    expect(page.locator('[data-toast]')).to_contain_text('already in this announcement')
    # Turn, and move
    first = page.locator('.ed-photo').first.locator('img').get_attribute('width')
    page.get_by_role('button', name='Turn photo 1').click()
    photos_settled(page)
    after = page.locator('.ed-photo').first.locator('img').get_attribute('width')
    check(first != after, f'Turn turns the photo ({first} -> {after} wide)')
    page.get_by_role('button', name='Move photo 2 earlier').click()
    shot(page, '03-turned-moved')
    page.click('.ed-next')
    page.click('label[for="how-forever"]')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="check"]')
    shot(page, '04-check')
    publish(page)
    items = announcements_in_repo()
    text = repo_file(f'content/announcements/{items[0]}').decode()
    files = re.findall(r'file: "([^"]+)"', text)
    check(len(files) == 7, f'7 photos saved ({len(files)})')
    live = live_json()
    for f in files:
        p = live['photos'][f]
        check(p['width'] <= 4800 and p['height'] <= 4800 and p['width'] * p['height'] <= 2_700_000, f'{f}: {p["width"]}x{p["height"]}')
    vctx, v = phone(browser, 'visitor')
    v.goto(f'{BASE}/announcements.html')
    scroll_through(v)
    shot(v, '05-site')
    check_layout_site(v, 'announcements page with 7 odd photos')
    v.locator('.ann [data-zoom]').first.click()
    expect(v.locator('dialog[open]')).to_be_visible()
    v.wait_for_timeout(500)
    hidden_buttons = []
    for i in range(7):
        box = v.locator('dialog[open] [data-viewer-next]').bounding_box()
        if not box or box['y'] + box['height'] > 780 or box['y'] < 0:
            hidden_buttons.append(i + 1)
        if i == 2:
            shot(v, '06-site-viewer-tall', full=False)
        v.locator('dialog[open] [data-viewer-next]').click()
        v.wait_for_timeout(250)
    check(not hidden_buttons, f'the viewer\'s buttons stay on screen for every photo (not for: {hidden_buttons})')
    vctx.close()
    ctx.close()


def scroll_through(page):
    """Scroll down the page and back, so pictures that load as they come into view are loaded."""
    page.evaluate("""async () => { document.documentElement.style.scrollBehavior = 'auto';
        for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 80)); }
        window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 600)); }""")
    page.wait_for_load_state('networkidle')


def check_layout_site(page, where):
    bad = page.evaluate("""() => { const w = document.documentElement.clientWidth; const out = [];
      if (document.documentElement.scrollWidth > w + 1) out.push('the page scrolls sideways');
      document.querySelectorAll('main *').forEach(el => { const r = el.getBoundingClientRect();
        if (r.width && (r.right > w + 1 || r.left < -1) && !el.closest('svg, .hero__scene, .glory, .weave, dialog')) out.push(el.tagName + '.' + el.className); });
      return [...new Set(out)].slice(0, 6); }""")
    check(not bad, f'{where}: fits the screen' + (f' {bad}' if bad else ''))


def today_plus(days):
    from datetime import date, timedelta
    t = date.fromisoformat(live_json()['today'])
    return (t + timedelta(days=days)).isoformat()


def open_item(page, title):
    """From the start screen, open an announcement (also one folded away under "Taken down and finished")."""
    with page.expect_response(lambda r: r.request.method == 'GET' and r.url.endswith('/api/editor/announcements'), timeout=30_000):
        page.goto(f'{BASE}/editor#/')
        page.reload()                            # a full reload always fetches a fresh list (even if already at the start)
        ready(page)
        screen(page, r'^Good ')
    expect(page.locator('.ed-list')).not_to_contain_text('Loading', timeout=20_000)
    page.wait_for_timeout(200)
    row = page.locator('.ed-row', has_text=title).first
    if not row.is_visible():
        page.locator('details.ed-more > summary', has_text='Taken down').click()
    row.click()
    screen(page, re.escape(title[:20]))


def next_steps(page, n):
    for _ in range(n):
        page.click('.ed-next')
        page.wait_for_timeout(150)


def repo_text(slug_part):
    names = [n for n in announcements_in_repo() if slug_part in n]
    return (repo_file(f'content/announcements/{names[0]}') or b'').decode() if names else ''


def http_status(path):
    try:
        return fetch(path)[0]
    except urllib.error.HTTPError as e:
        return e.code


def s_drafts(browser):
    """His work is never lost: reloading, closing the page, the back button, and coming back later."""
    ctx, page, _ = set_up(browser)
    tap(page, 'Write a new announcement')
    page.fill('#f-title', 'Choir practice moved to Friday')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="message"]')
    page.fill('#f-message', 'Choir practice is on Friday this week, at 5pm.')
    page.wait_for_timeout(700)
    page.reload()
    ready(page)
    page.wait_for_selector('[data-step="message"]')
    check(page.input_value('#f-message') == 'Choir practice is on Friday this week, at 5pm.', 'the message is still there after a reload')
    page.go_back()
    page.wait_for_selector('[data-step="title"]')
    check(page.input_value('#f-title') == 'Choir practice moved to Friday', "the phone's back button goes back one step, with the words kept")
    page.go_forward()
    page.wait_for_selector('[data-step="message"]')

    # The page is closed completely, and opened again later
    page.close()
    page = ctx.new_page()
    watch(page, 'Pastor (later)')
    page.goto(f'{BASE}/editor')
    ready(page)
    expect(page.locator('.ed-draftbox')).to_contain_text('Choir practice moved to Friday')
    shot(page, '01-unfinished')
    page.locator('.ed-draftbox').get_by_role('button', name='Carry on').click()
    page.wait_for_selector('[data-step="message"]')
    check(page.input_value('#f-message').startswith('Choir practice is on Friday'), 'Carry on goes back to the same step')

    # Starting a new one asks first
    page.locator('.ed-step__top .ed-linkbtn').click()
    screen(page, r'^Good ')
    tap(page, 'Write a new announcement')
    expect(page.locator('dialog.ed-dialog')).to_contain_text('You have an unfinished announcement')
    shot(page, '02-ask', full=False)
    check_layout(page, 'question box')
    answer(page, 'Cancel')
    tap(page, 'Write a new announcement')
    answer(page, 'Carry on with it')
    page.wait_for_selector('[data-step="message"]')

    # A mistyped address lands somewhere sensible
    page.goto(f'{BASE}/editor#/nonsense')
    screen(page, r'^Good ')
    ok('an unknown address goes to the start')

    # A question box closes with the back button
    page.locator('.ed-draftbox').get_by_role('button', name='Throw it away').click()
    expect(page.locator('dialog.ed-dialog[open]')).to_be_visible()
    page.go_back()
    expect(page.locator('dialog.ed-dialog')).to_have_count(0)
    ok("the phone's back button closes a question box")
    home(page)
    page.locator('.ed-draftbox').get_by_role('button', name='Throw it away').click()
    answer(page, 'Yes, throw it away')
    expect(page.locator('[data-toast]')).to_contain_text('Thrown away')
    expect(page.locator('.ed-draftbox')).to_be_empty()

    # The check step can't be reached without a heading
    tap(page, 'Write a new announcement')
    page.goto(f'{BASE}/editor#/write/check')
    page.wait_for_selector('[data-step="title"]')
    ok('the check step sends him back to write a heading first')
    ctx.close()


def s_publish_problems(browser):
    """Publishing when things go wrong: no signal, server unreachable, GitHub down, a lost reply,
    very slow internet, a double tap, the page closed half way, and a failed website build."""
    ctx, page, _ = set_up(browser, _allow=('ERR_EMPTY_RESPONSE', 'ERR_CONNECTION', 'status of 503'))

    # 1. No signal at all
    write(page, 'No signal test', 'Hello')
    ctx.set_offline(True)
    expect(page.locator('[data-offline]')).to_be_visible()
    page.locator('.ed-btn--publish').click()
    expect(page.locator('dialog.ed-dialog')).to_contain_text('No internet connection')
    shot(page, '01-no-signal', full=False)
    answer(page, 'OK')
    ctx.set_offline(False)
    expect(page.locator('[data-offline]')).to_be_hidden()
    publish(page)
    ok('no signal: told kindly, then it worked once back online')

    # 2. The server can't be reached
    tap(page, 'Back to the start')
    write(page, 'Server unreachable test', 'Hello')
    demo('offline', on=True)
    page.locator('.ed-btn--publish').click()
    screen(page, 'Not sent yet', timeout=60_000)
    shot(page, '02-not-sent')
    check_layout(page, 'not sent screen')
    msg = page.locator('.ed-note--error').inner_text()
    check('safe on this phone' in msg, f'the message says the work is safe ("{msg}")')
    demo('offline', on=False)
    tap(page, 'Try again')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    ok('server unreachable: "Try again" worked')

    # 3. GitHub is down
    tap(page, 'Back to the start')
    write(page, 'GitHub down test', 'Hello')
    demo('githubDown', on=True)
    page.locator('.ed-btn--publish').click()
    screen(page, 'Not sent yet', timeout=60_000)
    shot(page, '03-github-down')
    msg = page.locator('.ed-note--error').inner_text()
    check('safe on this phone' in msg, f'GitHub down: a kind message ("{msg}")')
    demo('githubDown', on=False)
    tap(page, 'Try again')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    ok('GitHub down: "Try again" worked')

    # 4. Saved, but the answer was lost on the way back
    tap(page, 'Back to the start')
    write(page, 'Lost reply test', 'Hello')
    demo('dropReply', n=1)
    publish(page)
    check(sum('lost-reply-test' in n for n in announcements_in_repo()) == 1, 'a lost answer does not post it twice')

    # 5. Very slow internet
    demo('slow', ms=6000)
    tap(page, 'Back to the start')
    write(page, 'Slow internet test', 'Hello', photos=['second.jpg'])
    publish(page)
    demo('slow', ms=0)
    ok('very slow internet: still worked')

    # 6. A double tap on "Put it on the website"
    tap(page, 'Back to the start')
    write(page, 'Double tap test', 'Hello')
    page.locator('.ed-btn--publish').dblclick()
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    check(sum('double-tap-test' in n for n in announcements_in_repo()) == 1, 'a double tap posts it once')

    # 7. The page is closed while it is sending
    tap(page, 'Back to the start')
    write(page, 'Closed half way', 'Hello', photos=['third.jpg'])
    demo('slow', ms=4000)
    page.locator('.ed-btn--publish').click()
    page.wait_for_timeout(1500)
    page.reload()
    ready(page)
    screen(page, 'Not finished sending')
    shot(page, '04-interrupted')
    demo('slow', ms=0)
    tap(page, 'Send it now')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    check(sum('closed-half-way' in n for n in announcements_in_repo()) == 1, 'closing the page half way: sent once, nothing lost')

    # 8. The website build fails
    tap(page, 'Back to the start')
    demo('failBuilds', n=1)
    write(page, 'Build fails test', 'Hello')
    page.locator('.ed-btn--publish').click()
    screen(page, r'Saved\. Putting it on the website', timeout=60_000)
    shot(page, '05-waiting')
    end = time.time() + 60
    while time.time() < end and not any(b['result'] == 'failed' for b in demo_state()['builds']):
        time.sleep(1)
    emails = json.dumps(demo_state()['emails'])
    check('could not be published' in emails, 'David is emailed when a build fails')
    demo('rebuild')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    ok('after the failed build, the next build put it live and the phone noticed')
    ctx.close()


CLASH = ('status of 409',)     # the browser notes each "someone else changed this" answer


def s_clashes(browser):
    """David (or a second phone) changes things at the same moment as the Pastor."""
    ctx, page, _ = set_up(browser, _allow=CLASH)
    write(page, 'Harvest thanksgiving', 'Bring your harvest offerings.')
    publish(page)

    # 1. David changes it while the Pastor is changing it: the Pastor keeps his
    open_item(page, 'Harvest thanksgiving')
    tap(page, 'Change it')
    page.fill('#f-title', 'Harvest thanksgiving: new time')
    next_steps(page, 4)
    page.wait_for_selector('[data-step="check"]')
    demo('davidEditsNewest')
    page.locator('.ed-btn--publish').click()
    expect(page.locator('dialog.ed-dialog')).to_contain_text('Someone else changed this')
    shot(page, '01-clash', full=False)
    answer(page, 'Use my changes')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    check('title: "Harvest thanksgiving: new time"' in repo_text('harvest-thanksgiving'), 'his version was used')

    # 2. Again, but he keeps David's
    open_item(page, 'Harvest thanksgiving')
    tap(page, 'Change it')
    page.fill('#f-title', 'Harvest thanksgiving: second try')
    next_steps(page, 4)
    page.wait_for_selector('[data-step="check"]')
    demo('davidEditsNewest')
    page.locator('.ed-btn--publish').click()
    answer(page, 'Keep their version, throw mine away')
    screen(page, 'changed by David')
    text = repo_text('harvest-thanksgiving')
    check('(changed by David)' in text and 'second try' not in text, "David's version was kept")

    # 3. Taking it down just after David changed it
    demo('davidEditsNewest')
    page.reload()
    ready(page)
    tap(page, 'Take it off the website')
    answer(page, 'Yes, take it down')
    expect(page.locator('dialog.ed-dialog')).to_contain_text('It was changed a moment ago')
    answer(page, 'Yes')
    screen(page, 'It is off the website', timeout=LIVE_TIMEOUT)
    check('hidden: true' in repo_text('harvest-thanksgiving'), 'it was taken down')

    # 4. David pushes at the exact moment of a save: the server tries again by itself
    tap(page, 'Back to the start')
    demo('raceNextSave')
    write(page, 'Race test', 'Hello')
    publish(page)
    readme = (repo_file('content/announcements/README.md') or b'').decode()
    check('demo change' in readme and repo_text('race-test') != '', "both David's change and the Pastor's are kept")

    # 5. Two phones change the same announcement
    ctx2, sec, _ = set_up(browser, 'Secretary', label='Secretary', _allow=CLASH)
    open_item(page, 'Race test')
    open_item(sec, 'Race test')
    tap(page, 'Change it')
    tap(sec, 'Change it')
    page.fill('#f-title', 'Race test: from the Pastor')
    sec.fill('#f-title', 'Race test: from the secretary')
    next_steps(page, 4)
    next_steps(sec, 4)
    page.wait_for_selector('[data-step="check"]')
    sec.wait_for_selector('[data-step="check"]')
    publish(page)
    sec.locator('.ed-btn--publish').click()
    expect(sec.locator('dialog.ed-dialog')).to_contain_text('Someone else changed this')
    answer(sec, 'Use my changes')
    screen(sec, 'It is on the website', timeout=LIVE_TIMEOUT)
    check('from the secretary' in repo_text('race-test'), 'the second phone was warned, and chose its own version')
    ctx2.close()
    ctx.close()


def s_manage(browser):
    """Taking an announcement down, putting it back, undoing, earlier versions, showing it for longer."""
    ctx, page, _ = set_up(browser)
    write(page, 'Youth rally on Saturday', 'All young people are invited.', photos=['second.jpg'])
    publish(page)
    item_id = [n for n in announcements_in_repo() if 'youth-rally' in n][0][:-3]
    open_item(page, 'Youth rally on Saturday')
    page.wait_for_selector('.ed-preview .ed-frame')
    shot(page, '01-manage')
    check_layout(page, 'manage screen')
    wa = page.get_by_role('link', name='Share it on WhatsApp').get_attribute('href')
    check(wa.startswith('https://wa.me/?text=') and item_id in urllib.parse.unquote(wa), 'the WhatsApp button shares the link')

    # Take it down
    tap(page, 'Take it off the website')
    expect(page.locator('dialog.ed-dialog')).to_contain_text('Take it off the website?')
    shot(page, '02-take-down', full=False)
    answer(page, 'Yes, take it down')
    screen(page, 'It is off the website', timeout=LIVE_TIMEOUT)
    check(item_id not in live_json()['live'], 'it is off the website')
    check(http_status(f'/announcements/{item_id}.html') == 404, 'its own page is gone too')
    open_item(page, 'Youth rally on Saturday')
    expect(page.locator('.ed-meta')).to_contain_text('Taken down')

    # Put it back
    tap(page, 'Put it back on the website')
    answer(page, 'Yes, put it back')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    check(item_id in live_json()['live'], 'it is back')

    # Change it, then undo the change
    open_item(page, 'Youth rally on Saturday')
    tap(page, 'Change it')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="message"]')
    page.fill('#f-message', 'CHANGED BY MISTAKE')
    next_steps(page, 3)
    page.wait_for_selector('[data-step="check"]')
    publish(page)
    check('CHANGED BY MISTAKE' in repo_text('youth-rally'), 'the change was saved')
    open_item(page, 'Youth rally on Saturday')
    expect(page.locator('.ed-undo')).to_contain_text('Last change: Changed by Pastor')
    shot(page, '03-undo')
    tap(page, 'Undo the last change')
    answer(page, 'Yes, go back to it')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)
    check('All young people are invited.' in repo_text('youth-rally'), 'Undo brought the old words back')

    # Earlier versions
    open_item(page, 'Youth rally on Saturday')
    page.get_by_role('link', name='Earlier versions').click()
    screen(page, 'Earlier versions')
    versions = page.locator('.ed-version')
    expect(versions.first).to_be_visible()
    n = versions.count()
    check(n >= 5, f'every change is listed ({n} versions)')
    shot(page, '04-versions')
    check_layout(page, 'earlier versions')
    versions.last.click()
    expect(page.get_by_role('button', name='Go back to this version')).to_be_visible()
    shot(page, '05-version')
    tap(page, 'Go back to this version')
    answer(page, 'Yes, go back to it')
    screen(page, 'It is on the website', timeout=LIVE_TIMEOUT)

    # Show it for longer
    open_item(page, 'Youth rally on Saturday')
    tap(page, 'Show it for longer')
    page.wait_for_selector('[data-step="when"]')
    page.click('label[for="how-4w"]')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="check"]')
    expect(page.locator('.ed-btn--publish')).to_contain_text('Save the changes')
    publish(page)
    check(f'showUntil: "{today_plus(28)}"' in repo_text('youth-rally'), 'it now shows for 4 weeks')
    ctx.close()


def s_practice(browser):
    """Practice: works just the same, but nothing goes on the website."""
    ctx, page = phone(browser, 'Pastor')
    page.goto(f'{BASE}/editor')
    ready(page)
    tap(page, 'Practise')
    screen(page, r'^Good ')
    expect(page.get_by_text('You are practising.')).to_be_visible()
    check(page.locator('body.is-practice').count() == 1, 'the screen looks different while practising')
    shot(page, '01-practice')
    write(page, 'Practice post', 'Just practising', photos=['small.jpg'])
    publish(page, r'Done \(practice\)')
    check(announcements_in_repo() == [], 'nothing reached the website')
    tap(page, 'Back to the start')
    expect(page.locator('.ed-row', has_text='Practice post')).to_be_visible()
    page.locator('.ed-row', has_text='Example').click()
    tap(page, 'Take it off the website')
    answer(page, 'Yes, take it down')
    screen(page, r'Done \(practice\)', timeout=30_000)
    tap(page, 'Back to the start')
    page.locator('.ed-note--warn').get_by_role('button', name='Stop practising').click()
    screen(page, "isn't set up yet")
    check(announcements_in_repo() == [], 'still nothing on the website')
    ctx.close()


def s_people(browser):
    """David adds and removes people; setup links that are reused, wrong, cancelled or out of date."""
    ctx, david, _ = set_up(browser, 'David', role='admin', _allow=('status of 409',))
    david.get_by_role('link', name='People who can post').click()
    screen(david, 'People who can post')
    david.fill('#f-person', 'Church secretary')
    tap(david, 'Make a setup link')
    expect(david.locator('.ed-linktext')).to_contain_text('#setup=')
    link = david.locator('.ed-linktext').inner_text().strip()
    shot(david, '01-people')
    check_layout(david, 'people screen')
    wa = david.get_by_role('link', name='Send it on WhatsApp').get_attribute('href')
    check(wa.startswith('https://wa.me/?text=') and 'setup' in urllib.parse.unquote(wa), 'the link can be sent on WhatsApp')

    sctx, sec = phone(browser, 'Secretary', _allow=('status of 401',))
    sec.goto(link)
    expect(sec.get_by_text('All set, Church secretary.')).to_be_visible(timeout=20_000)
    tap(sec, 'Start')
    screen(sec, r'^Good ')

    octx, other = phone(browser, 'someone else', _allow=('the server responded with a status of 4',))
    other.goto(link)
    expect(other.locator('.ed-note--error')).to_be_visible(timeout=20_000)
    used = other.locator('.ed-note--error').inner_text()
    check('used' in used.lower(), f'a used link is refused kindly ("{used}")')
    shot(other, '02-used-link')
    other.goto(f'{BASE}/editor#setup=not-a-real-code')
    other.reload()
    expect(other.locator('.ed-note--error')).to_be_visible(timeout=20_000)
    ok(f'a mistyped link is refused kindly ("{other.locator(".ed-note--error").inner_text()}")')

    code = demo('invite', person='Pastor')['code']
    sec.goto(f'{BASE}/editor#setup={code}')
    expect(sec.locator('dialog.ed-dialog')).to_contain_text('This phone is already set up')
    answer(sec, 'No, keep it as it is')
    screen(sec, r'^Good ')
    ok('a setup link opened on a phone that is already set up asks first')

    # David removes the secretary: that phone stops at once
    david.goto(f'{BASE}/editor#/people')
    david.reload()
    screen(david, 'People who can post')
    david.locator('.ed-person', has_text='Church secretary').get_by_role('button', name='Remove').click()
    answer(david, 'Yes, remove')
    expect(david.locator('[data-toast]')).to_contain_text('removed')
    sec.reload()
    screen(sec, 'This phone has been signed out')
    shot(sec, '03-signed-out')
    check_layout(sec, 'signed out screen')

    # Cancelling a link before it is used
    david.fill('#f-person', 'Not needed')
    tap(david, 'Make a setup link')
    expect(david.locator('.ed-linktext')).to_contain_text('#setup=')
    unused = david.locator('.ed-linktext').inner_text().strip()
    david.locator('.ed-person', has_text='Not needed').get_by_role('button', name='Cancel it').click()
    expect(david.locator('[data-toast]')).to_contain_text('cancelled')
    other.goto(unused)
    other.reload()
    expect(other.locator('.ed-note--error')).to_be_visible(timeout=20_000)
    ok('a cancelled link no longer works')

    # A link more than 7 days old
    late = demo('invite', person='Late')['code']
    demo('today', date=today_plus(8))
    other.goto(f'{BASE}/editor#setup={late}')
    other.reload()
    expect(other.locator('.ed-note--error')).to_be_visible(timeout=20_000)
    old = other.locator('.ed-note--error').inner_text()
    check(any(w in old.lower() for w in ('7 days', 'expired', 'out of date', 'too old')), f'an old link is refused kindly ("{old}")')
    demo('today', date='')

    # The only person who can add people can't remove themselves by mistake
    david.goto(f'{BASE}/editor#/people')
    david.reload()
    screen(david, 'People who can post')
    david.locator('.ed-person', has_text='(this phone)').get_by_role('button', name='Remove').click()
    answer(david, 'Yes, remove')
    expect(david.locator('[data-toast]')).to_be_visible()
    msg = david.locator('[data-toast]').inner_text()
    check(david.locator('.ed-person', has_text='(this phone)').count() == 1, f'the last admin stays ("{msg}")')
    for c in (sctx, octx, ctx):
        c.close()


def s_text(browser):
    """Odd and risky text: HTML and scripts, very long words, emoji, Yoruba letters, too much text."""
    ctx, page, _ = set_up(browser)
    title = '<b>Bold?</b> & "quotes" <script>alert(1)</script>'
    message = ('Ẹ ku odun, ẹ ku iyedun! 🙏🏾🎉\n\n<img src=x onerror=alert(1)> javascript:alert(1)\n\n'
               'Visit https://example.com/' + 'a' * 250 + '\n\n_slanted_ and *bold* and ~struck~\n\nمرحبا')
    write(page, title, message)
    frame = page.locator('.ed-frame')
    check(frame.locator('script, img[src="x"]').count() == 0, 'the preview shows typed HTML as plain text')
    expect(frame).to_contain_text('<script>alert(1)</script>')
    check_layout(page, 'check step with long words')
    publish(page)
    name = announcements_in_repo()[0]
    text = repo_file(f'content/announcements/{name}').decode('utf-8')
    check('Ẹ ku odun' in text and '🙏🏾' in text, 'Yoruba letters and emoji are kept exactly')
    vctx, v = phone(browser, 'visitor')
    v.goto(f'{BASE}/announcements/{name[:-3]}.html')
    expect(v.get_by_role('heading', level=1)).to_contain_text('<script>alert(1)</script>')
    check(v.locator('main script, main img[src="x"]').count() == 0, 'no HTML from the message gets onto the page')
    check(v.locator('a[href^="javascript"]').count() == 0, 'no javascript: links')
    check(v.locator('main em', has_text='slanted').count() == 1 and v.locator('main strong', has_text='bold').count() == 1, 'WhatsApp-style _slanted_ and *bold* work')
    check_layout_site(v, 'announcement with a very long link')
    shot(v, '01-site')
    vctx.close()

    # Too much text
    tap(page, 'Back to the start')
    tap(page, 'Write a new announcement')
    page.fill('#f-title', 'x' * 130)
    check(len(page.input_value('#f-title')) <= 120, 'the heading box stops at 120 letters')
    page.click('.ed-next')
    expect(page.locator('#f-title-error')).to_contain_text('shorter')
    page.fill('#f-title', 'A normal heading')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="message"]')
    page.fill('#f-message', 'word ' * 1100)
    expect(page.locator('.ed-count')).to_contain_text('of 5000')
    page.click('.ed-next')
    expect(page.locator('#f-message-error')).to_contain_text('too long')
    shot(page, '02-too-long')
    # An account number that isn't the church's
    page.fill('#f-message', 'Please pay to 0123456789 First Bank.')
    page.click('.ed-next')
    expect(page.locator('dialog.ed-dialog')).to_contain_text('Please check this number')
    shot(page, '03-account-number', full=False)
    answer(page, 'Let me change it')
    page.wait_for_selector('[data-step="message"]')
    ctx.close()


def s_dates(browser):
    """Show-until dates: choosing one, refusing past or far-off dates, and announcements finishing by
    themselves (in visitors' browsers straight away, and on the next nightly rebuild)."""
    from datetime import datetime
    ctx, page, _ = set_up(browser)
    tap(page, 'Write a new announcement')
    page.fill('#f-title', 'Prayer week')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="message"]')
    page.fill('#f-message', 'Join us every evening this week at 6pm.')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="photos"]')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="when"]')
    shot(page, '01-when')
    page.click('label[for="how-date"]')
    page.fill('#f-until', today_plus(-1))
    page.click('.ed-next')
    expect(page.locator('#f-when-error')).to_contain_text('already passed')
    page.fill('#f-until', today_plus(800))
    page.click('.ed-next')
    expect(page.locator('#f-when-error')).to_contain_text('too far ahead')
    page.fill('#f-until', today_plus(3))
    page.click('.ed-next')
    page.wait_for_selector('[data-step="check"]')
    publish(page)
    item_id = announcements_in_repo()[0][:-3]

    # A visitor whose phone says it is 4 days later sees it as finished, before any rebuild
    later = datetime.fromisoformat(today_plus(4) + 'T10:00:00+01:00')
    vctx, v = phone(browser, 'visitor')
    v.clock.install(time=later)
    v.goto(f'{BASE}/announcements.html')
    expect(v.locator('[data-ann-current] .ann')).to_have_count(0)
    expect(v.locator('[data-ann-empty]')).to_be_visible()
    expect(v.locator('[data-ann-earlier-band]')).to_contain_text('Prayer week')
    shot(v, '02-finished-in-browser')
    v.goto(f'{BASE}/')
    v.wait_for_timeout(500)
    check(not v.locator('.hero').get_by_text('Prayer week').is_visible(), 'the home page banner hides it')
    vctx.close()

    # The nightly rebuild on that day moves it to "Earlier"
    demo('today', date=today_plus(4))
    wait_idle()
    vctx, v = phone(browser, 'visitor')
    v.goto(f'{BASE}/announcements.html')
    check(v.locator('[data-ann-current]').get_by_text('Prayer week').count() == 0 and v.locator('[data-ann-earlier-band]').get_by_text('Prayer week').count() == 1,
          'after the rebuild it is under "Earlier announcements"')
    vctx.close()
    open_item(page, 'Prayer week')
    expect(page.locator('.ed-meta')).to_contain_text('Finished on')
    tap(page, 'Show it again')
    page.wait_for_selector('[data-step="when"]')
    page.click('label[for="how-1w"]')
    page.click('.ed-next')
    page.wait_for_selector('[data-step="check"]')
    publish(page)
    check(item_id in live_json()['live'], '"Show it again" put it back for another week')
    demo('today', date='')
    wait_idle()
    ctx.close()


def s_screens(browser):
    """Every screen on a small phone (320 wide) and a computer: nothing too wide or too small to tap."""
    demo('examples')
    wait_idle()
    for label, (w, hgt) in [('small', (320, 640)), ('computer', (1366, 820))]:
        opts = {'viewport': {'width': w, 'height': hgt}, 'locale': 'en-GB', 'timezone_id': 'Africa/Lagos'}
        if label != 'computer':
            opts.update(device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=SAMSUNG)
        ctx = browser.new_context(**opts)
        page = ctx.new_page()
        watch(page, label)
        code = demo('invite', person='David', role='admin')['code']
        page.goto(f'{BASE}/editor#setup={code}')
        expect(page.get_by_text('All set, David.')).to_be_visible(timeout=20_000)
        check_layout(page, f'{label}: set up')
        tap(page, 'Start')
        screen(page, r'^Good ')
        expect(page.locator('.ed-row').first).to_be_visible()
        shot(page, f'{label}-01-start')
        check_layout(page, f'{label}: start')
        page.locator('.ed-row', has_text='six photos').click()
        screen(page, 'EXAMPLE')
        page.wait_for_selector('.ed-preview .ed-frame img')
        shot(page, f'{label}-02-manage')
        check_layout(page, f'{label}: manage')
        tap(page, 'Change it')
        page.wait_for_selector('[data-step="title"]')
        check_layout(page, f'{label}: heading step')
        next_steps(page, 2)
        page.wait_for_selector('[data-step="photos"]')
        page.wait_for_selector('.ed-photo img')
        shot(page, f'{label}-03-photos')
        check_layout(page, f'{label}: photos step')
        next_steps(page, 1)
        page.wait_for_selector('[data-step="when"]')
        check_layout(page, f'{label}: how-long step')
        next_steps(page, 1)
        page.wait_for_selector('[data-step="check"]')
        page.wait_for_timeout(500)
        shot(page, f'{label}-04-check')
        check_layout(page, f'{label}: check step')
        page.get_by_role('button', name='Computer').click()
        page.wait_for_timeout(500)
        shot(page, f'{label}-05-check-computer')
        page.goto(f'{BASE}/editor#/help')
        screen(page, 'Help')
        check_layout(page, f'{label}: help')
        page.goto(f'{BASE}/editor#/people')
        screen(page, 'People who can post')
        expect(page.locator('.ed-person').first).to_be_visible()
        check_layout(page, f'{label}: people')
        ctx.close()


SCENARIOS = {
    'first': s_first_post,
    'photos': s_photos,
    'drafts': s_drafts,
    'problems': s_publish_problems,
    'clashes': s_clashes,
    'manage': s_manage,
    'practice': s_practice,
    'people': s_people,
    'text': s_text,
    'dates': s_dates,
    'screens': s_screens,
}


def main():
    names = [a for a in sys.argv[1:] if not a.startswith('-')] or list(SCENARIOS)
    unknown = [n for n in names if n not in SCENARIOS]
    if unknown:
        sys.exit(f'Unknown scenario(s): {unknown}. Choose from: {", ".join(SCENARIOS)}')
    if not os.path.isdir(PHOTOS):
        sys.exit('Run "node tools/make-test-photos.js" first.')
    try:
        demo_state()
    except Exception:
        sys.exit(f'The demo is not running at {BASE}. Start it with "npm run demo".')
    with sync_playwright() as p:
        use_chrome = os.environ.get('CHROME', '1') != '0'
        browser = p.chromium.launch(channel='chrome' if use_chrome else None)
        for name in names:
            current['name'] = name
            print(f'\n{name}: {SCENARIOS[name].__doc__.strip().splitlines()[0]}')
            demo('reset')
            wait_idle()
            before = len(problems)
            open_pages.clear()
            try:
                SCENARIOS[name](browser)
            except Exception as err:
                fail(f'stopped: {type(err).__name__}: {str(err)[:600]}')
                for label, pg in open_pages:
                    try:
                        if not pg.is_closed():
                            pg.screenshot(path=os.path.join(OUT, f'{name}-FAILED-{re.sub(r"[^a-z0-9]+", "-", label.lower())}.png'), full_page=True)
                    except Exception:
                        pass
                for label, pg in open_pages:
                    try:
                        if not pg.is_closed():
                            pg.context.close()
                    except Exception:
                        pass
            if len(problems) == before:
                ok('passed')
        browser.close()
    print()
    if problems:
        print(f'{len(problems)} problem(s):')
        for pr in problems:
            print('  -', pr)
        sys.exit(1)
    print(f'All {len(names)} scenarios passed.')


if __name__ == '__main__':
    main()
