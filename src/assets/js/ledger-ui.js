// Search and filter for the confidence ledger.
(function () {
  var q = document.getElementById('lg-q');
  if (!q) return;
  var items = [].slice.call(document.querySelectorAll('.ledger-group .ins-item'));
  var groups = [].slice.call(document.querySelectorAll('.ledger-group'));
  var chips = [].slice.call(document.querySelectorAll('.ins-filters .filter-chip'));
  var status = document.getElementById('lg-status');
  var empty = document.getElementById('lg-empty');
  var state = { kind: {}, cat: {} };
  var hays = items.map(function (li) {
    return (li.closest('.ledger-group').getAttribute('data-kind') + ' ' + li.textContent).toLowerCase();
  });
  var any = function (o) { return Object.keys(o).length > 0; };

  function apply() {
    var terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    items.forEach(function (li, n) {
      var kind = li.closest('.ledger-group').getAttribute('data-kind');
      var ok = (!any(state.kind) || state.kind[kind]) && (!any(state.cat) || state.cat[li.getAttribute('data-cat')]);
      if (ok) for (var i = 0; i < terms.length; i++) if (hays[n].indexOf(terms[i]) === -1) { ok = false; break; }
      li.hidden = !ok;
      if (ok) shown++;
    });
    groups.forEach(function (g) { g.hidden = !g.querySelector('.ins-item:not([hidden])'); });
    status.textContent = shown === items.length ? 'Showing all ' + items.length + ' points.' : 'Showing ' + shown + ' of ' + items.length + ' points.';
    empty.hidden = shown !== 0;
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      var g = b.getAttribute('data-g');
      var v = b.getAttribute('data-v');
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) state[g][v] = true;
      else delete state[g][v];
      apply();
    });
  });
  q.addEventListener('input', apply);
  var m = location.search.match(/[?&]q=([^&]+)/);
  if (m) {
    q.value = decodeURIComponent(m[1].replace(/\+/g, ' '));
    apply();
  }
})();
