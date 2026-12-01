// Search and filters for the "What's new" page.
(function () {
  var q = document.getElementById('wn-q');
  if (!q) return;
  var items = [].slice.call(document.querySelectorAll('.wn-item'));
  var chips = [].slice.call(document.querySelectorAll('.wn-filters .filter-chip'));
  var status = document.getElementById('wn-status');
  var empty = document.getElementById('wn-empty');
  var state = { kind: {}, area: {}, country: {} };
  var names = { SG: 'singapore', MY: 'malaysia', TH: 'thailand', VN: 'vietnam', ID: 'indonesia' };
  var hays = items.map(function (li) {
    return li.textContent.replace(/\b(SG|MY|TH|VN|ID)\b/g, function (c) { return c + ' ' + names[c]; }).toLowerCase();
  });

  function active(set) {
    return Object.keys(set).length > 0;
  }

  function apply() {
    var terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    items.forEach(function (li, n) {
      var ok = true;
      if (active(state.kind)) ok = !!state.kind[li.getAttribute('data-kind')];
      if (ok && active(state.area)) ok = !!state.area[li.getAttribute('data-area')];
      if (ok && active(state.country)) {
        ok = (li.getAttribute('data-countries') || '').split(' ').some(function (c) { return state.country[c]; });
      }
      if (ok) {
        for (var i = 0; i < terms.length; i++) {
          if (hays[n].indexOf(terms[i]) === -1) { ok = false; break; }
        }
      }
      li.hidden = !ok;
      if (ok) shown++;
    });
    status.textContent = shown === items.length ? 'Showing all ' + items.length + ' changes.' : 'Showing ' + shown + ' of ' + items.length + ' changes.';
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
