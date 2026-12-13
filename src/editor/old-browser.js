/*
 * Shown only by browsers too old to run the editor (they skip the modern code and run this).
 * Plain old JavaScript on purpose.
 */
(function () {
  var app = document.getElementById('app');
  if (!app) return;
  app.innerHTML = '';
  var box = document.createElement('div');
  box.className = 'ed-note ed-note--warn';
  var p = document.createElement('p');
  p.appendChild(document.createTextNode('This phone\'s web browser is too old for the announcements editor. ' +
    'Please update Chrome (or Samsung Internet) from the Play Store, then open this page again. If you need help, ask David.'));
  box.appendChild(p);
  app.appendChild(box);
  document.body.setAttribute('data-ready', '1');
}());
