/* PropertyGuru Oracle: filtering for the persona lens index and the prototype library. */
(function () {
  'use strict';
  var q = document.getElementById('pl-q');
  var status = document.getElementById('pl-status');
  var empty = document.getElementById('pl-empty');
  if (!q) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.pl-card, .pcard--lib'));
  var chips = Array.prototype.slice.call(document.querySelectorAll('.filter-chip'));
  var on = {};
  function apply() {
    var needle = q.value.trim().toLowerCase();
    var terms = needle ? needle.split(/\s+/) : [];
    var shown = 0;
    items.forEach(function (it) {
      var ok = true;
      var text = it.getAttribute('data-q') || '';
      terms.forEach(function (t) { if (text.indexOf(t) < 0) ok = false; });
      Object.keys(on).forEach(function (g) {
        var vals = on[g];
        if (!vals.length) return;
        var attr = g === 'g' && it.classList.contains('pcard--lib') ? 'data-g' : g === 'g' ? 'data-g' : 'data-' + g;
        var have = (it.getAttribute(attr) || '').split(/\s+/);
        var hit = vals.some(function (v) { return have.indexOf(v) >= 0; });
        if (!hit) ok = false;
      });
      it.hidden = !ok;
      if (ok) shown++;
    });
    if (status) status.textContent = shown === items.length ? 'Showing all ' + items.length + ' items.' : 'Showing ' + shown + ' of ' + items.length + '.';
    if (empty) empty.hidden = shown !== 0;
  }
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var g = c.getAttribute('data-g') && c.hasAttribute('data-v') ? c.getAttribute('data-g') : 'g';
      var v = c.hasAttribute('data-v') ? c.getAttribute('data-v') : c.getAttribute('data-g');
      var pressed = c.getAttribute('aria-pressed') === 'true';
      c.setAttribute('aria-pressed', pressed ? 'false' : 'true');
      on[g] = on[g] || [];
      if (pressed) on[g] = on[g].filter(function (x) { return x !== v; });
      else on[g].push(v);
      apply();
    });
  });
  q.addEventListener('input', apply);
})();
