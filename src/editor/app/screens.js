/**
 * The start screen (list of announcements), setting up a phone, help, practice, and the
 * People screen where David adds or removes who can post.
 */
import { core, h, add, clear, icon, btn, linkBtn, note, toast, ask, dayName, whenDone, plural, greeting, randomId, whatsappLink, copyText } from './ui.js';
import { state, CONFIG, api, go, today, refreshList, handleSignedOut, setPractice, signOut, pendingJobs, isLive, withStatus, setServerToday } from './state.js';
import { settings, keepStorage } from './drafts.js';
import { startNew, ensureDraft, hasWork, throwAwayDraft } from './write.js';
import { statusChip } from './manage.js';
import { createApi } from './api.js';

/* ───────────── Start screen ───────────── */

function itemRow(it) {
  const t = today();
  return h('li', {}, h('a', { class: 'ed-row', href: `#/a/${it.id}` },
    h('span', { class: 'ed-row__main' },
      h('strong', { class: 'ed-row__title', text: it.title }),
      statusChip(it),
      h('span', { class: 'ed-row__meta', text: `Posted ${dayName(it.posted, t)}${it.pinned && it.status === 'current' ? ' · Kept at the top' : ''}${it.photos && it.photos.length ? ` · ${plural(it.photos.length, 'photo')}` : ''}` })),
    icon('next', 'ed-row__go')));
}

function listSection(holder) {
  clear(holder);
  const items = (state.items || []).map(withStatus);
  const order = (a, b) => (b.pinned - a.pinned) || String(b.posted).localeCompare(String(a.posted)) || a.id.localeCompare(b.id);
  const now = items.filter((i) => ['current', 'scheduled', 'broken'].includes(i.status)).sort(order);
  const off = items.filter((i) => ['hidden', 'finished'].includes(i.status))
    .sort((a, b) => String(b.updated || b.showUntil || b.posted).localeCompare(String(a.updated || a.showUntil || a.posted)));
  add(holder, [
    h('h3', { class: 'ed-h3', text: 'On the website now' }),
    now.length ? h('ul', { class: 'ed-rows' }, ...now.map(itemRow)) : h('p', { class: 'ed-empty', text: 'There are no announcements on the website at the moment.' }),
  ]);
  if (off.length) {
    add(holder, h('details', { class: 'ed-more' },
      h('summary', {}, h('span', { text: `Taken down and finished (${off.length})` })),
      h('ul', { class: 'ed-rows' }, ...off.slice(0, 30).map(itemRow))));
  }
}

export function homeScreen() {
  const root = h('section', { class: 'ed-screen ed-home' });
  const name = (state.person && state.person.name) || 'Pastor';
  const draftBox = h('div', { class: 'ed-draftbox' });
  const listBox = h('div', { class: 'ed-list', 'aria-live': 'polite' });
  const status = h('div', { class: 'ed-liststatus' });
  const write = btn('Write a new announcement', { kind: 'primary', iconName: 'plus', cls: 'ed-btn--hero', onclick: () => startNew() });

  add(root, [
    h('h2', { class: 'ed-h', text: `${greeting()}, ${name}` }),
    state.practice ? note('warn', h('p', {}, h('strong', { text: 'You are practising. ' }), 'Nothing you do here goes on the website.'),
      btn('Stop practising', { kind: 'secondary', iconName: 'close', cls: 'ed-btn--small', onclick: async () => { await throwAwayDraft(); setPractice(false); state.draft = null; go('#/', true); } })) : null,
    navigator.onLine === false ? note('warn', h('p', { text: 'No internet connection. You can still write an announcement: it is saved on this phone, and you can put it on the website when you have signal.' })) : null,
    draftBox,
    write,
    status,
    listBox,
    h('nav', { class: 'ed-footer', 'aria-label': 'More' },
      linkBtn('Help', '#/help', { kind: 'link', iconName: 'help' }),
      state.person && state.person.role === 'admin' && !state.practice ? linkBtn('People who can post', '#/people', { kind: 'link', iconName: 'users' }) : null,
      !state.practice ? btn('Practise', { kind: 'link', iconName: 'star', onclick: async () => { setPractice(true); state.draft = null; go('#/', true); toast('Practice: nothing you do goes on the website.', { keep: true }); } }) : null,
      linkBtn('See the website', state.practice ? 'index.html' : 'announcements.html', { kind: 'link', iconName: 'eye', external: true })),
  ]);

  // Unfinished work
  ensureDraft().then((d) => {
    if (!hasWork(d)) return;
    add(draftBox, note('info',
      h('p', {}, h('strong', { text: d.mode === 'edit' ? 'You were changing an announcement: ' : 'You have an unfinished announcement: ' }), `"${core.cleanTitle(d.title) || (d.editing && d.editing.title) || 'no heading yet'}"`),
      h('div', { class: 'ed-row-buttons' },
        btn('Carry on', { kind: 'primary', iconName: 'edit', cls: 'ed-btn--small', onclick: () => go(`#/write/${d.step || 'title'}`) }),
        btn('Throw it away', { kind: 'secondary', iconName: 'trash', cls: 'ed-btn--small', onclick: async () => {
          const ok = await ask({ title: 'Throw it away?', body: ['The unfinished announcement will be deleted from this phone. This can\'t be undone.'], buttons: [{ label: 'Yes, throw it away', value: true, kind: 'danger' }, { label: 'No, keep it', value: false, kind: 'secondary' }], danger: true });
          if (ok) { await throwAwayDraft(); clear(draftBox); toast('Thrown away.'); }
        } }))));
  });

  // Changes still going on the website
  const pending = pendingJobs();
  if (pending.length) add(status, note('info', h('p', { text: `${plural(pending.length, 'change')} on the way to the website (usually 2 to 4 minutes).` })));

  // The list: show the last known one at once, then fetch the latest.
  if (state.items) listSection(listBox);
  else add(listBox, h('p', { class: 'ed-hint ed-loading' }, h('span', { class: 'ed-spinner', 'aria-hidden': 'true' }), h('span', { text: 'Loading your announcements…' })));
  refreshList().then(() => {
    clear(status);
    const still = pendingJobs().filter((j) => !isLive(j, state.live));
    if (still.length) add(status, note('info', h('p', { text: `${plural(still.length, 'change')} on the way to the website (usually 2 to 4 minutes).` })));
    listSection(listBox);
  }).catch((err) => {
    if (handleSignedOut(err)) return;
    clear(status);
    add(status, note('warn', h('p', { text: state.items ? `This list may be out of date. ${err.message}` : err.message }),
      btn('Try again', { kind: 'secondary', iconName: 'refresh', cls: 'ed-btn--small', onclick: () => go('#/', true) })));
    if (!state.items) clear(listBox);
  });
  return root;
}

/* ───────────── Setting up a phone ───────────── */

function deviceName() {
  const ua = navigator.userAgent;
  const what = /SM-|Samsung/i.test(ua) ? 'Samsung phone' : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Windows/.test(ua) ? 'Windows computer' : /Mac OS X/.test(ua) ? 'Mac' : 'Device';
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /EdgA?\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  return `${what}, ${browser}`;
}

function homeScreenTips() {
  const samsung = /SamsungBrowser/.test(navigator.userAgent);
  const box = h('div', { class: 'ed-install' });
  if (state.installPrompt) {
    add(box, btn('Put the editor on my home screen', { kind: 'primary', iconName: 'plus', cls: 'ed-btn--wide', onclick: async () => {
      const p = state.installPrompt;
      state.installPrompt = null;
      try { p.prompt(); await p.userChoice; } catch { /* not important */ }
    } }));
  }
  add(box, h('details', { class: 'ed-more', open: !state.installPrompt },
    h('summary', {}, h('span', { text: 'How to put it on your home screen' })),
    samsung
      ? h('ol', { class: 'ed-howto' }, h('li', { text: 'Tap the menu button (three lines) at the bottom right.' }), h('li', { text: 'Tap "Add page to", then "Home screen".' }), h('li', { text: 'Tap "Add". The church logo appears on your home screen.' }))
      : h('ol', { class: 'ed-howto' }, h('li', { text: 'Tap the menu button (three dots) at the top right.' }), h('li', { text: 'Tap "Add to Home screen" (or "Install app").' }), h('li', { text: 'Tap "Add". The church logo appears on your home screen.' }))));
  return box;
}

export async function setupScreen(code) {
  const root = h('section', { class: 'ed-screen ed-setup' });
  if (state.key && state.person) {
    const again = await ask({
      title: 'This phone is already set up',
      body: [`It is set up for ${state.person.name}. Use this new setup link instead?`],
      buttons: [{ label: 'Yes, use the new link', value: true, kind: 'primary' }, { label: 'No, keep it as it is', value: false, kind: 'secondary' }],
    });
    if (!again) { history.replaceState(null, '', `${location.pathname}#/`); go('#/', true); return null; }
  }
  // The phone makes its own key and keeps it before asking, so a lost answer on a weak signal can be retried.
  let key = settings.get('pendingKey');
  if (!key || settings.get('pendingCode') !== code) {
    key = randomId(32);
    settings.set('pendingKey', key);
    settings.set('pendingCode', code);
  }
  const box = h('div', { class: 'ed-setup__box' }, h('p', { class: 'ed-hint ed-loading' }, h('span', { class: 'ed-spinner', 'aria-hidden': 'true' }), h('span', { text: 'Setting up this phone…' })));
  add(root, [h('h2', { class: 'ed-h', text: 'Welcome' }), box]);
  const attempt = async () => {
    try {
      const res = await createApi(() => null).setup(code, key, deviceName());
      settings.set('key', key);
      settings.set('person', res.person);
      settings.set('help', res.help);
      settings.remove('pendingKey');
      settings.remove('pendingCode');
      Object.assign(state, { key, person: res.person, help: res.help, signedOut: false, items: null });
      setServerToday(res.today);
      setPractice(false);
      keepStorage();
      history.replaceState(null, '', `${location.pathname}#/`);
      clear(box);
      add(box, [
        note('ok', h('p', {}, h('strong', { text: `All set, ${res.person.name}. ` }), `This phone can now post announcements on the ${CONFIG.church} website.`)),
        h('p', { class: 'ed-lead', text: 'One more thing: put the editor on your home screen, so you can open it like an app.' }),
        homeScreenTips(),
        btn('Start', { kind: 'primary', iconAfter: 'next', cls: 'ed-btn--wide', onclick: () => go('#/', true) }),
        btn('Practise first', { kind: 'secondary', iconName: 'star', cls: 'ed-btn--wide', onclick: () => { setPractice(true); go('#/', true); } }),
      ]);
    } catch (err) {
      clear(box);
      if (err.kind === 'invite') {
        settings.remove('pendingKey');
        settings.remove('pendingCode');
        add(box, [note('error', h('p', { text: err.message })), state.key ? btn('Go to the editor', { kind: 'secondary', onclick: () => { history.replaceState(null, '', `${location.pathname}#/`); go('#/', true); } }) : null]);
      } else {
        add(box, [note('error', h('p', { text: err.message.replace('Your announcement is safe on this phone. ', '') })), btn('Try again', { kind: 'primary', iconName: 'refresh', cls: 'ed-btn--wide', onclick: () => { clear(box); add(box, h('p', { class: 'ed-hint', text: 'Trying again…' })); attempt(); } })]);
      }
    }
  };
  attempt();
  return root;
}

export function notSetUpScreen() {
  const helpBtn = state.help && state.help.whatsapp
    ? linkBtn(`WhatsApp ${state.help.name}`, whatsappLink(`Hello ${state.help.name}, please send me a new setup link for the announcements editor.`, state.help.whatsapp), { kind: 'whatsapp', iconName: 'whatsapp', external: true, cls: 'ed-btn--wide' })
    : null;
  return h('section', { class: 'ed-screen ed-notsetup' },
    h('h2', { class: 'ed-h', text: state.signedOut ? 'This phone has been signed out' : 'This phone isn\'t set up yet' }),
    state.signedOut
      ? note('warn', h('p', { text: 'This phone can no longer post announcements. Its setup may have been cancelled, for example if the phone was replaced. Please ask David for a new setup link.' }))
      : h('p', { class: 'ed-lead', text: `To post announcements on the ${CONFIG.church} website from this phone, David sends you a setup link on WhatsApp. Open that link on this phone and it sets itself up.` }),
    helpBtn,
    h('p', { class: 'ed-hint', text: 'Meanwhile, you can practise: it works the same way, but nothing goes on the website.' }),
    btn('Practise', { kind: 'secondary', iconName: 'star', cls: 'ed-btn--wide', onclick: () => { setPractice(true); go('#/', true); } }),
    linkBtn('Go to the website', 'index.html', { kind: 'link', iconName: 'home' }));
}

/* ───────────── Help ───────────── */

export function helpScreen() {
  const how = (title, steps) => h('details', { class: 'ed-more ed-guide' }, h('summary', {}, h('span', { text: title })), h('ol', { class: 'ed-howto' }, ...steps.map((s) => h('li', { text: s }))));
  const person = state.person;
  return h('section', { class: 'ed-screen ed-help' },
    linkBtn('Back', '#/', { kind: 'link', iconName: 'prev', cls: 'ed-back' }),
    h('h2', { class: 'ed-h', text: 'Help' }),
    state.help && state.help.whatsapp
      ? linkBtn(`WhatsApp ${state.help.name} for help`, whatsappLink(`Hello ${state.help.name}, I need help with the announcements editor.`, state.help.whatsapp), { kind: 'whatsapp', iconName: 'whatsapp', external: true, cls: 'ed-btn--wide' })
      : null,
    h('h3', { class: 'ed-h3', text: 'How to…' }),
    how('Post a new announcement', ['On the start screen, tap "Write a new announcement".', 'Write a short heading, then your message.', 'Add photos if you like (or none).', 'Choose how long it should show.', 'Check how it looks, then tap "Put it on the website". It appears within about 2 to 4 minutes.']),
    how('Change an announcement', ['On the start screen, tap the announcement.', 'Tap "Change it", make your changes, then "Save the changes".']),
    how('Take one off the website', ['Tap the announcement, then "Take it off the website". You can put it back later.']),
    how('Undo a change', ['Tap the announcement, then "Undo the last change".', 'Or tap "Earlier versions" and choose the one you want.']),
    how('Share it on WhatsApp', ['Tap the announcement, then "Share it on WhatsApp", and choose the chat or group.']),
    how('If something goes wrong', ['Your work is saved on this phone as you go, even if the phone loses signal or the page closes.', 'If it says it couldn\'t send, wait until you have signal and tap "Try again".', `If it keeps happening, WhatsApp ${(state.help && state.help.name) || 'David'}.`]),
    h('h3', { class: 'ed-h3', text: 'Practise' }),
    h('p', { class: 'ed-hint', text: 'Practice works just like the real thing, but nothing goes on the website.' }),
    state.practice
      ? btn('Stop practising', { kind: 'secondary', iconName: 'close', cls: 'ed-btn--wide', onclick: async () => { await throwAwayDraft(); setPractice(false); state.draft = null; go('#/'); } })
      : btn('Practise', { kind: 'secondary', iconName: 'star', cls: 'ed-btn--wide', onclick: () => { setPractice(true); state.draft = null; go('#/'); } }),
    h('h3', { class: 'ed-h3', text: 'Home screen' }),
    homeScreenTips(),
    person ? h('h3', { class: 'ed-h3', text: 'This phone' }) : null,
    person ? h('p', { class: 'ed-hint', text: `Set up for ${person.name}${person.role === 'admin' ? ' (can also add people)' : ''}.` }) : null,
    person ? btn('Sign this phone out', { kind: 'secondary', iconName: 'close', cls: 'ed-btn--wide', onclick: async () => {
      const ok = await ask({ title: 'Sign this phone out?', body: ['It will no longer be able to post announcements. To use it again you will need a new setup link from David.'], buttons: [{ label: 'Yes, sign it out', value: true, kind: 'danger' }, { label: 'No', value: false, kind: 'secondary' }], danger: true });
      if (ok) { signOut(); state.signedOut = false; go('#/', true); }
    } }) : null,
    h('p', { class: 'ed-version-note', text: `Editor version ${CONFIG.version}` }));
}

/* ───────────── People (David only) ───────────── */

export async function peopleScreen() {
  const root = h('section', { class: 'ed-screen ed-people' });
  add(root, [linkBtn('Back', '#/', { kind: 'link', iconName: 'prev', cls: 'ed-back' }), h('h2', { class: 'ed-h', text: 'People who can post' })]);
  const listBox = h('div', {});
  const result = h('div', { class: 'ed-invite-result', 'aria-live': 'polite' });
  const t = today();
  const draw = async () => {
    clear(listBox);
    add(listBox, h('p', { class: 'ed-hint ed-loading' }, h('span', { class: 'ed-spinner', 'aria-hidden': 'true' }), h('span', { text: 'Loading…' })));
    try {
      const res = await api().people();
      clear(listBox);
      add(listBox, h('ul', { class: 'ed-rows' }, ...res.people.map((p) => h('li', { class: 'ed-person' },
        h('div', { class: 'ed-person__main' },
          h('strong', { text: `${p.name}${p.you ? ' (this phone)' : ''}` }),
          h('span', { text: `${p.role === 'admin' ? 'Can post and add people' : 'Can post'} · ${p.device || 'Phone'}` }),
          h('span', { text: p.lastUsed ? `Last used ${whenDone(p.lastUsed, t).toLowerCase()}` : 'Not used yet' })),
        btn('Remove', { kind: 'secondary', iconName: 'trash', cls: 'ed-btn--small', onclick: async () => {
          const ok = await ask({ title: `Remove ${p.name}?`, body: [p.you ? 'This is the phone you are using now. It will stop working straight away.' : 'That phone will no longer be able to post announcements. Their announcements stay on the website.'], buttons: [{ label: 'Yes, remove', value: true, kind: 'danger' }, { label: 'No', value: false, kind: 'secondary' }], danger: true });
          if (!ok) return;
          try {
            const r = await api().removePerson(p.id);
            if (r.you) { signOut(); go('#/', true); return; }
            toast(`${p.name} removed.`);
            draw();
          } catch (err) { if (!handleSignedOut(err)) toast(err.message, { kind: 'error', ms: 7000 }); }
        } })))));
      if (res.invites.length) {
        add(listBox, [h('h3', { class: 'ed-h3', text: 'Setup links not used yet' }), h('ul', { class: 'ed-rows' }, ...res.invites.map((inv) => h('li', { class: 'ed-person' },
          h('div', { class: 'ed-person__main' }, h('strong', { text: inv.name }), h('span', { text: `Works until ${whenDone(inv.expires, t).toLowerCase()}` })),
          btn('Cancel it', { kind: 'secondary', iconName: 'close', cls: 'ed-btn--small', onclick: async () => {
            try { await api().removePerson(inv.id); toast('Setup link cancelled.'); draw(); } catch (err) { toast(err.message, { kind: 'error' }); }
          } }))))]);
      }
    } catch (err) {
      if (handleSignedOut(err)) return;
      clear(listBox);
      add(listBox, note('error', h('p', { text: err.message })));
    }
  };
  const name = h('input', { id: 'f-person', class: 'ed-input', type: 'text', maxlength: '40', autocomplete: 'off', placeholder: 'For example: Church secretary' });
  const role = (value, label, sub, checked) => {
    const id = `role-${value}`;
    return h('label', { class: 'ed-choice', for: id }, h('input', { type: 'radio', name: 'role', id, value, checked }), h('span', { class: 'ed-choice__text' }, h('strong', { text: label }), h('span', { text: sub })));
  };
  const make = btn('Make a setup link', { kind: 'primary', iconName: 'link', cls: 'ed-btn--wide', onclick: async () => {
    const who = core.cleanTitle(name.value);
    if (!who) { toast('Please write who the link is for.', { kind: 'warn' }); name.focus(); return; }
    make.disabled = true;
    try {
      const r = (root.querySelector('input[name="role"]:checked') || {}).value === 'admin' ? 'admin' : 'poster';
      const res = await api().invite(who, r);
      const link = `${location.origin}${location.pathname}#setup=${res.invite.code}`;
      const message = `Hello, this link lets your phone post announcements on the ${CONFIG.church} website. Open it on your phone (it works once, for 7 days):\n${link}`;
      clear(result);
      add(result, note('ok',
        h('p', {}, h('strong', { text: `Setup link for ${who}` })),
        h('p', { class: 'ed-linktext', text: link }),
        h('p', { class: 'ed-hint', text: 'It works once, on one phone, for 7 days. Only send it to the person it is for.' }),
        linkBtn('Send it on WhatsApp', whatsappLink(message), { kind: 'whatsapp', iconName: 'whatsapp', external: true, cls: 'ed-btn--wide' }),
        btn('Copy the link', { kind: 'secondary', iconName: 'copy', cls: 'ed-btn--wide', onclick: async () => toast(await copyText(link) ? 'Link copied.' : 'Could not copy. Press and hold the link to copy it.') })));
      name.value = '';
      draw();
    } catch (err) {
      if (!handleSignedOut(err)) toast(err.message, { kind: 'error', ms: 7000 });
    } finally {
      make.disabled = false;
    }
  } });
  add(root, [listBox,
    h('h3', { class: 'ed-h3', text: 'Add someone' }),
    h('label', { class: 'ed-label', for: 'f-person', text: 'Who is it for?' }), name,
    h('div', { class: 'ed-choices', role: 'radiogroup', 'aria-label': 'What they can do' },
      role('poster', 'Can post announcements', 'Write, change and take down announcements.', true),
      role('admin', 'Can post and add people', 'Also add and remove people, like you.', false)),
    make, result]);
  draw();
  return root;
}
