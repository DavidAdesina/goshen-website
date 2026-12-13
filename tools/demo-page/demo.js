/* The demo control panel (demo only, never part of the website). */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  function el(tag, text, cls) { var e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }
  function show(msg) { $('#message').textContent = msg || ''; clearTimeout(show.t); show.t = setTimeout(function () { $('#message').textContent = ''; }, 6000); }

  function act(name, extra) {
    var body = Object.assign({ name: name }, extra || {});
    return fetch('/demo/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (out) {
        show(out.message || (out.ok ? 'Done.' : 'That did not work.'));
        if (out.link) {
          var o = $('#invite-out'); o.textContent = '';
          var a = el('a', location.origin + out.link); a.href = out.link; a.target = '_blank'; a.rel = 'noopener';
          o.appendChild(a);
        }
        refresh();
      });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-action]');
    if (!b) return;
    var name = b.getAttribute('data-action');
    var extra = {};
    if (name === 'invite') extra = { person: $('#invite-name').value, role: $('#invite-role').value };
    if (b.hasAttribute('data-on')) extra.on = b.getAttribute('data-on') === '1';
    if (b.hasAttribute('data-ms')) extra.ms = Number(b.getAttribute('data-ms'));
    if (b.hasAttribute('data-n')) extra.n = Number(b.getAttribute('data-n'));
    if (b.hasAttribute('data-seconds')) extra.seconds = Number(b.getAttribute('data-seconds'));
    if (name === 'today') extra.date = b.hasAttribute('data-clear') ? '' : $('#today').value;
    if (name === 'reset' && !confirm('Reset everything?')) return;
    act(name, extra);
  });

  function list(title, items) {
    var box = el('div');
    box.appendChild(el('h3', title));
    var ul = el('ul');
    items.forEach(function (i) { if (typeof i === 'string') ul.appendChild(el('li', i)); else ul.appendChild(i); });
    if (!items.length) ul.appendChild(el('li', 'Nothing yet.'));
    box.appendChild(ul);
    return box;
  }

  function refresh() {
    fetch('/demo/api/state').then(function (r) { return r.json(); }).then(function (s) {
      var g = $('#state'); g.textContent = '';
      var siteLine = el('li'); siteLine.appendChild(el('span', s.site.building ? 'Building a new version… ' : 'Up to date. ', s.site.building ? 'busy' : 'ok'));
      siteLine.appendChild(document.createTextNode('Live version: ' + (s.site.commit || 'none yet') + (s.site.builtAt ? ' (built ' + new Date(s.site.builtAt).toLocaleTimeString('en-GB') + ')' : '')));
      var conds = [];
      if (s.faults.githubDown) conds.push('GitHub is DOWN');
      if (s.sim.apiOffline) conds.push('Phone CAN\'T REACH the server');
      if (s.sim.apiDelayMs) conds.push('Slow internet: +' + s.sim.apiDelayMs / 1000 + 's per request');
      if (s.sim.failBuilds) conds.push('Next ' + s.sim.failBuilds + ' build(s) will fail');
      if (s.faults.raceArmed) conds.push('Next save will collide with a push from David');
      if (s.sim.fakeToday) conds.push('Pretending today is ' + s.sim.fakeToday);
      conds.push('Publishing delay after each build: ' + s.sim.deployDelayMs / 1000 + 's');
      g.appendChild(list('Website', [siteLine].concat(conds)));
      g.appendChild(list('Builds (pretend GitHub Actions)', s.builds.map(function (b) {
        var li = el('li'); li.appendChild(el('span', b.result.toUpperCase() + ' ', b.result === 'live' ? 'ok' : b.result === 'failed' ? 'bad' : 'busy'));
        li.appendChild(document.createTextNode(b.commit + ': ' + b.reason + (b.error ? ' (' + b.error.split('\n')[0] + ')' : '')));
        return li;
      })));
      g.appendChild(list('Commits on the pretend GitHub (newest first)', s.log));
      g.appendChild(list('Phones set up', s.people.map(function (p) { return p.name + ' (' + p.role + ') on ' + p.device; })));
      var mails = el('div'); mails.appendChild(el('h3', 'Emails David would get'));
      if (!s.emails.length) mails.appendChild(el('p', 'None yet.'));
      s.emails.forEach(function (m) { mails.appendChild(el('div', m.subject + '\n\n' + m.text, 'mail')); });
      g.appendChild(mails);
    }).catch(function () {});
  }
  refresh();
  setInterval(refresh, 3000);
}());
