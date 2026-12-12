/**
 * Safe HTML templating.
 *
 * Every value placed into an `html` template is escaped automatically, so text
 * from content files can never inject markup or scripts into the page.
 * To insert markup you trust (another template, an icon), wrap it in `raw()`,
 * or pass the result of another `html` call, which is already marked as safe.
 */

const SAFE = Symbol('safe-html');

/** Escape the five characters that matter in HTML text and attributes. */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Mark a string as trusted HTML (use only for markup we generate ourselves). */
function raw(markup) {
  return { [SAFE]: true, value: String(markup) };
}

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(render).join('');
  if (typeof value === 'object' && value[SAFE]) return value.value;
  return escapeHtml(value);
}

/** Tagged template: html`<p>${text}</p>` */
function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, i) => {
    out += render(value) + strings[i + 1];
  });
  return raw(out);
}

/** Turn a template result into the final string for writing to disk. */
function toString(value) {
  return render(value);
}

module.exports = { html, raw, escapeHtml, toString };
