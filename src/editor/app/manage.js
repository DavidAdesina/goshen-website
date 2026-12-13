/**
 * One announcement that is already there: see it, change it, take it down, put it back,
 * share it, look at earlier versions and go back to one ("undo").
 */
import { core, h, add, clear, icon, btn, linkBtn, note, toast, ask, dayName, whenDone, whatsappLink, copyText } from './ui.js';
import { state, api, go, today, findItem, putItem, refreshList, handleSignedOut, isLive, pageUrl, pendingJobs } from './state.js';
import { startEdit, watchChange, previewBlock } from './write.js';
import { thumbFromBlob } from './photos.js';

const ACTION_TEXT = {
  new: 'Put on the website', edit: 'Changed', hide: 'Taken down', show: 'Put back',
  restore: 'Went back to an earlier version', computer: 'Changed on the computer',
};

/** Where an announcement is up to, in words, for the lists. */
export function itemStatus(it) {
  const t = today();
  const liveNow = state.live && state.live.live ? state.live.live[it.id] : undefined;
  const known = !!(state.live && state.live.live);
  if (it.status === 'broken') return { kind: 'bad', icon: 'alert', text: 'Needs David to fix it' };
  if (it.status === 'hidden') return known && liveNow ? { kind: 'wait', icon: 'refresh', text: 'Coming off the website…' } : { kind: 'off', icon: 'hide', text: 'Taken down' };
  if (it.status === 'scheduled') return { kind: 'wait', icon: 'calendar', text: `Will show from ${dayName(it.posted, t)}` };
  if (known && liveNow !== it.version) return { kind: 'wait', icon: 'refresh', text: 'Going on the website…' };
  if (it.status === 'finished') return { kind: 'off', icon: 'clock', text: `Finished on ${dayName(it.showUntil, t)}` };
  return { kind: 'on', icon: 'check', text: it.showUntil ? `On the website until ${dayName(it.showUntil, t)}` : 'On the website until you take it down' };
}

export function statusChip(it) {
  const s = itemStatus(it);
  return h('span', { class: `ed-status ed-status--${s.kind}` }, icon(s.icon), h('span', { text: s.text }));
}

const thumbs = new Map();

/** Photo addresses for showing an announcement: the website's own small copies when it has them. */
async function photosFor(item) {
  return Promise.all((item.photos || []).map(async (p, i, all) => {
    const alt = p.alt || `${item.title}: photo${all.length > 1 ? ` ${i + 1} of ${all.length}` : ''}`;
    const site = state.live && state.live.photos && state.live.photos[p.file];
    if (site && !state.practice) return { src: site.src, width: site.width, height: site.height, full: site.full || site.src, alt };
    if (!p.sha) return null;
    if (!thumbs.has(p.sha)) {
      thumbs.set(p.sha, api().photo(p.sha).then(thumbFromBlob).catch(() => null));
    }
    const t = await thumbs.get(p.sha);
    return t ? { src: t.thumb, width: t.width, height: t.height, full: t.thumb, alt } : null;
  })).then((list) => list.filter(Boolean));
}

async function preview(item, box) {
  clear(box);
  box.append(h('p', { class: 'ed-hint ed-loading' }, h('span', { class: 'ed-spinner', 'aria-hidden': 'true' }), h('span', { text: item.photos && item.photos.length ? 'Loading the photos…' : 'Loading…' })));
  const photos = await photosFor(item);
  clear(box);
  box.append(previewBlock({ ...item, hidden: false, photos }, { where: 'page', device: 'phone' }));
}

function payloadFrom(item, change) {
  return {
    baseSha: item.sha, title: item.title, message: item.message || '', showUntil: item.showUntil || null,
    pinned: !!item.pinned, hidden: !!item.hidden, photos: (item.photos || []).map((p) => ({ sha: p.sha, alt: p.alt || '' })), ...change,
  };
}

function busyCover(text) {
  const cover = h('div', { class: 'ed-cover', role: 'status' }, h('div', { class: 'ed-cover__box' }, h('span', { class: 'ed-spinner', 'aria-hidden': 'true' }), h('p', { text })));
  document.body.append(cover);
  return () => cover.remove();
}

async function failed(err) {
  if (handleSignedOut(err)) return;
  await ask({ title: 'That didn\'t work', body: [err.message || 'Something went wrong. Please try again.'], buttons: [{ label: 'OK', value: true, kind: 'primary' }] });
}

/** Take down / put back, straight away. */
async function quickChange(item, change, busyText) {
  const done = busyCover(busyText);
  try {
    let res;
    try {
      res = await api().update(item.id, payloadFrom(item, change));
    } catch (err) {
      if (err.kind !== 'conflict' || !err.data || !err.data.current) throw err;
      done();
      const cur = err.data.current;
      putItem(cur);
      const again = await ask({
        title: 'It was changed a moment ago',
        body: ['Someone else (probably David) changed this announcement just now.', change.hidden ? 'Take the new version off the website?' : 'Put the new version back on the website?'],
        buttons: [{ label: 'Yes', value: true, kind: 'primary' }, { label: 'No', value: false, kind: 'secondary' }],
      });
      if (!again) { go(`#/a/${item.id}`, true); return; }
      busyCover(busyText);
      res = await api().update(item.id, payloadFrom(cur, change));
    }
    putItem(res.item);
    document.querySelectorAll('.ed-cover').forEach((c) => c.remove());
    watchChange({ id: res.item.id, version: res.item.version, hidden: !!res.item.hidden, title: res.item.title, kind: change.hidden ? 'hide' : 'show', savedAt: Date.now() });
  } catch (err) {
    document.querySelectorAll('.ed-cover').forEach((c) => c.remove());
    await failed(err);
  } finally {
    done();
  }
}

async function takeDown(item) {
  const ok = await ask({
    title: 'Take it off the website?',
    body: [`"${item.title}"`, 'People will no longer see it. It goes within about 2 to 4 minutes.', 'You can put it back later if you change your mind.'],
    buttons: [{ label: 'Yes, take it down', value: true, kind: 'danger', icon: 'hide' }, { label: 'No, leave it', value: false, kind: 'secondary' }],
    danger: true,
  });
  if (ok) await quickChange(item, { hidden: true }, 'Taking it down…');
}

async function putBack(item) {
  if (item.showUntil && item.showUntil < today()) {
    toast('Its date has passed, so please choose how long to show it now.', { ms: 6000, keep: true });
    await startEdit(item, { step: 'when', putBack: true, fresh: true });
    return;
  }
  const ok = await ask({
    title: 'Put it back on the website?',
    body: [`"${item.title}"`, item.showUntil ? `It will show until ${dayName(item.showUntil, today())}.` : 'It will show until you take it down.'],
    buttons: [{ label: 'Yes, put it back', value: true, kind: 'primary', icon: 'eye' }, { label: 'Not now', value: false, kind: 'secondary' }],
  });
  if (ok) await quickChange(item, { hidden: false }, 'Putting it back…');
}

async function restore(item, version, label) {
  const ok = await ask({
    title: label,
    body: [`The website will show "${item.title}" as it was ${whenDone(version.date, today()).toLowerCase()}.`, 'You can always undo this too.'],
    buttons: [{ label: 'Yes, go back to it', value: true, kind: 'primary', icon: 'undo' }, { label: 'No', value: false, kind: 'secondary' }],
  });
  if (!ok) return;
  const done = busyCover('Going back…');
  try {
    const res = await api().restore(item.id, version.commit, item.sha);
    putItem(res.item);
    done();
    watchChange({ id: res.item.id, version: res.item.version, hidden: !!res.item.hidden, title: res.item.title, kind: 'restore', savedAt: Date.now() });
  } catch (err) {
    done();
    if (err.kind === 'conflict' && err.data && err.data.current) {
      putItem(err.data.current);
      await ask({ title: 'It was changed a moment ago', body: ['Someone else changed this announcement just now. Please look at it again, then try once more.'], buttons: [{ label: 'OK', value: true, kind: 'primary' }] });
      go(`#/a/${item.id}`, true);
      return;
    }
    await failed(err);
  }
}

async function loadItem(id) {
  let item = findItem(id);
  if (!item) {
    try { await refreshList(); } catch (err) { if (handleSignedOut(err)) return null; }
    item = findItem(id);
  }
  return item;
}

export async function manageScreen(id) {
  const root = h('section', { class: 'ed-screen ed-manage' });
  const item = await loadItem(id);
  add(root, linkBtn('All announcements', '#/', { kind: 'link', iconName: 'prev', cls: 'ed-back' }));
  if (!item) {
    add(root, [h('h2', { class: 'ed-h', text: 'Not found' }), note('warn', h('p', { text: 'This announcement isn\'t there any more. It may have been removed on the computer.' }))]);
    return root;
  }
  const t = today();
  const broken = item.status === 'broken';
  const pending = pendingJobs().find((j) => j.id === item.id && !isLive(j, state.live));
  const box = h('div', { class: 'ed-preview' });
  const historyBox = h('div', { class: 'ed-undo' });
  add(root, [
    h('h2', { class: 'ed-h', text: item.title }),
    h('p', { class: 'ed-meta' }, statusChip(item)),
    h('p', { class: 'ed-hint', text: `Posted ${dayName(item.posted, t)}${item.by ? ` by ${item.by}` : ''}${item.updated && item.updated > item.posted ? `, last changed ${dayName(item.updated, t)}` : ''}.` }),
    broken ? note('error', h('p', { text: 'This announcement was changed on the computer and has a mistake in it, so it can\'t be changed here. Please ask David.' })) : null,
    pending ? note('info', h('p', { text: 'Your last change is still on its way to the website (it usually takes 2 to 4 minutes).' })) : null,
  ]);
  const actions = h('div', { class: 'ed-actions' });
  if (!broken) {
    if (item.status === 'current' || item.status === 'scheduled') {
      add(actions, [
        btn('Change it', { kind: 'primary', iconName: 'edit', onclick: () => startEdit(item, { fresh: false }) }),
        btn('Show it for longer', { kind: 'secondary', iconName: 'calendar', onclick: () => startEdit(item, { step: 'when' }) }),
        linkBtn('Share it on WhatsApp', whatsappLink(`${item.title}\n${pageUrl(item.id)}`), { kind: 'whatsapp', iconName: 'whatsapp', external: true }),
        btn('Copy the link', { kind: 'secondary', iconName: 'copy', onclick: async () => toast(await copyText(pageUrl(item.id)) ? 'Link copied.' : 'The link could not be copied.') }),
        btn('Take it off the website', { kind: 'danger', iconName: 'hide', onclick: () => takeDown(item) }),
      ]);
    } else if (item.status === 'hidden') {
      add(actions, [
        btn('Put it back on the website', { kind: 'primary', iconName: 'eye', onclick: () => putBack(item) }),
        btn('Change it', { kind: 'secondary', iconName: 'edit', onclick: () => startEdit(item) }),
      ]);
    } else if (item.status === 'finished') {
      add(actions, [
        btn('Show it again', { kind: 'primary', iconName: 'eye', onclick: () => startEdit(item, { step: 'when', putBack: true, fresh: true }) }),
        btn('Take it off the website completely', { kind: 'secondary', iconName: 'hide', onclick: () => takeDown(item) }),
      ]);
    }
  }
  add(root, [actions, historyBox, h('h3', { class: 'ed-h3', text: 'How it looks' }), box,
    linkBtn('Earlier versions', `#/a/${item.id}/history`, { kind: 'secondary', iconName: 'clock', cls: 'ed-btn--wide' })]);
  preview(item, box);

  // "Undo the last change", when there is one.
  if (!broken) {
    api().history(item.id).then((res) => {
      const v = res.versions;
      if (v.length < 2) return;
      add(historyBox, [
        h('p', { class: 'ed-hint', text: `Last change: ${ACTION_TEXT[v[0].action] || 'Changed'}${v[0].by ? ` by ${v[0].by}` : ''}, ${whenDone(v[0].date, t).toLowerCase()}.` }),
        btn('Undo the last change', { kind: 'secondary', iconName: 'undo', onclick: () => restore(item, v[1], 'Undo the last change?') }),
      ]);
    }).catch((err) => { handleSignedOut(err); });
  }
  return root;
}

export async function historyScreen(id) {
  const root = h('section', { class: 'ed-screen ed-history' });
  const item = await loadItem(id);
  add(root, linkBtn('Back', `#/a/${id}`, { kind: 'link', iconName: 'prev', cls: 'ed-back' }));
  add(root, [h('h2', { class: 'ed-h', text: 'Earlier versions' }), item ? h('p', { class: 'ed-lead', text: `"${item.title}"` }) : null]);
  const list = h('ol', { class: 'ed-versions' }, h('li', { class: 'ed-hint ed-loading' }, h('span', { class: 'ed-spinner', 'aria-hidden': 'true' }), h('span', { text: 'Loading…' })));
  add(root, [list, h('p', { class: 'ed-hint', text: 'Tap a version to see it, and to go back to it if you want.' })]);
  try {
    const res = await api().history(id);
    clear(list);
    const t = today();
    res.versions.forEach((v) => {
      add(list, h('li', {}, h('a', { href: `#/a/${id}/v/${v.commit}`, class: 'ed-version' },
        h('strong', { text: whenDone(v.date, t) }),
        h('span', { text: `${ACTION_TEXT[v.action] || 'Changed'}${v.by ? ` by ${v.by}` : ''}` }),
        v.current ? h('span', { class: 'ed-chip', text: 'Now' }) : null, icon('next'))));
    });
  } catch (err) {
    if (handleSignedOut(err)) return null;
    clear(list);
    add(list, h('li', {}, note('error', h('p', { text: err.message }))));
  }
  return root;
}

export async function versionScreen(id, commit) {
  const root = h('section', { class: 'ed-screen ed-version-screen' });
  add(root, linkBtn('Back', `#/a/${id}/history`, { kind: 'link', iconName: 'prev', cls: 'ed-back' }));
  const item = await loadItem(id);
  try {
    const [res, hist] = await Promise.all([api().version(id, commit), api().history(id)]);
    const v = hist.versions.find((x) => x.commit === commit);
    const old = res.item;
    const t = today();
    const box = h('div', { class: 'ed-preview' });
    add(root, [
      h('h2', { class: 'ed-h', text: v ? whenDone(v.date, t) : 'An earlier version' }),
      v ? h('p', { class: 'ed-lead', text: `${ACTION_TEXT[v.action] || 'Changed'}${v.by ? ` by ${v.by}` : ''}` }) : null,
      old.hidden ? note('info', h('p', { text: 'At that time it was taken off the website.' })) : null,
      h('p', { class: 'ed-hint', text: old.showUntil ? `Showing until ${dayName(old.showUntil, t)}.` : 'Showing until taken down.' }),
      box,
    ]);
    if (v && v.current) add(root, note('ok', h('p', { text: 'This is how it is now.' })));
    else if (item && item.status !== 'broken') add(root, h('div', { class: 'ed-actions' }, btn('Go back to this version', { kind: 'primary', iconName: 'undo', onclick: () => restore(item, v || { commit, date: new Date().toISOString() }, 'Go back to this version?') })));
    preview({ ...old, id }, box);
  } catch (err) {
    if (handleSignedOut(err)) return null;
    add(root, note('error', h('p', { text: err.message })));
  }
  return root;
}
