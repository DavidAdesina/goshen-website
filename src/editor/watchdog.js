/*
 * A safety net: if the editor hasn't started after 20 seconds (a very weak signal, or a part of it
 * failed to download), say so in plain words and offer to try again, instead of leaving the
 * Pastor looking at "Opening the announcements editor..." for ever.
 * Plain old JavaScript on purpose, so it runs even when the rest can't.
 */
(function () {
  setTimeout(function () {
    if (document.body.getAttribute('data-ready') === '1') return;
    var app = document.getElementById('app');
    if (!app) return;
    app.innerHTML = '';
    var box = document.createElement('div');
    box.className = 'ed-note ed-note--warn';
    var p = document.createElement('p');
    p.appendChild(document.createTextNode('The editor is taking a long time to open. The internet connection may be weak. Anything you wrote before is still saved on this phone.'));
    box.appendChild(p);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ed-btn ed-btn--primary ed-btn--wide';
    b.appendChild(document.createTextNode('Try again'));
    b.addEventListener('click', function () { location.reload(); });
    app.appendChild(box);
    app.appendChild(b);
  }, 20000);
}());
