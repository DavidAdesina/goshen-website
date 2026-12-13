/**
 * The Pastor's announcements editor: starting up, and choosing the screen from the address
 * (#/write/photos and so on), so the phone's back button always goes back one screen.
 */
import { core, h, add, clear, note, btn, toast, hideOldToast, focusHeading } from './ui.js';
import { state, api, go, setPractice, handleSignedOut, setServerToday } from './state.js';
import { settings, keepStorage } from './drafts.js';
import { writeScreen, publishingScreen, setRenderer, sendPhotosSoon, isPublishing } from './write.js';
import { manageScreen, historyScreen, versionScreen } from './manage.js';
import { homeScreen, setupScreen, notSetUpScreen, helpScreen, peopleScreen } from './screens.js';

const app = document.getElementById('app');

const ROUTES = [
  [/^#?\/?$/, () => homeScreen()],
  [/^#\/write\/(title|message|photos|when|check)$/, (m) => (isPublishing() ? (go('#/publishing', true), null) : writeScreen(m[1]))],
  [/^#\/publishing$/, () => publishingScreen()],
  [/^#\/a\/([a-z0-9-]{1,90})$/, (m) => manageScreen(m[1])],
  [/^#\/a\/([a-z0-9-]{1,90})\/history$/, (m) => historyScreen(m[1])],
  [/^#\/a\/([a-z0-9-]{1,90})\/v\/([0-9a-f]{40})$/, (m) => versionScreen(m[1], m[2])],
  [/^#\/people$/, () => peopleScreen()],
  [/^#\/help$/, () => helpScreen()],
];

function crashScreen(err) {
  console.error(err);
  return h('section', { class: 'ed-screen' },
    h('h2', { class: 'ed-h', text: 'Something went wrong' }),
    note('error', h('p', { text: 'The editor had a problem showing this screen. Your work is saved on this phone.' })),
    btn('Go to the start', { kind: 'primary', iconName: 'home', onclick: () => { go('#/', true); render(); } }),
    btn('Reload the editor', { kind: 'secondary', iconName: 'refresh', onclick: () => location.reload() }));
}

let token = 0;
async function render() {
  const mine = ++token;
  const hash = location.hash || '#/';
  let screen = null;
  try {
    if (hash.startsWith('#setup=')) {
      screen = await setupScreen(decodeURIComponent(hash.slice(7)).trim());
    } else if (!state.key && !state.practice) {
      screen = notSetUpScreen();
    } else {
      const route = ROUTES.find(([re]) => re.test(hash));
      if (!route) { go('#/', true); return; }
      screen = await route[1](route[0].exec(hash));
    }
  } catch (err) {
    screen = crashScreen(err);
  }
  if (mine !== token || !screen) return;
  hideOldToast();
  clear(app);
  app.append(screen);
  document.body.dataset.ready = '1';
  focusHeading(screen);
}

function connectionBanner() {
  let bar = document.querySelector('[data-offline]');
  if (!bar) {
    bar = h('div', { class: 'ed-offline', 'data-offline': '', role: 'status', hidden: true }, 'No internet connection. Your work is saved on this phone.');
    document.body.prepend(bar);
  }
  bar.hidden = navigator.onLine !== false;
}

function start() {
  if (!core) {
    clear(app);
    add(app, note('error', h('p', { text: 'The editor could not start. Please check your internet connection and reload the page.' })));
    return;
  }
  setPractice(state.practice);
  setRenderer(render);
  window.addEventListener('hashchange', render);
  window.addEventListener('online', () => { state.online = true; connectionBanner(); sendPhotosSoon(); toast('Back online.', { kind: 'ok' }); });
  window.addEventListener('offline', () => { state.online = false; connectionBanner(); });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.installPrompt = e; });
  connectionBanner();
  if (state.key) keepStorage();

  // Keeps a copy of the editor on the phone so it opens without signal (only on the real, secure website).
  if ('serviceWorker' in navigator && window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    navigator.serviceWorker.register('editor-sw.js', { scope: './editor' }).catch(() => {});
  }

  render();

  // Check this phone is still allowed, and get today's date from the server (the phone's clock may be wrong).
  if (state.key && !state.practice) {
    api().me().then((me) => {
      setServerToday(me.today);
      state.person = me.person;
      state.help = me.help || state.help;
      settings.set('person', me.person);
      settings.set('help', state.help);
    }).catch((err) => { if (handleSignedOut(err)) render(); });
  }
}

start();
