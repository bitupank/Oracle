// Search and filter for the "Top hidden insights" page.
(function () {
  var q = document.getElementById('ins-q');
  if (!q) return;
  var items = [].slice.call(document.querySelectorAll('.ins-item'));
  var groups = [].slice.call(document.querySelectorAll('.ins-group'));
  var chips = [].slice.call(document.querySelectorAll('.ins-filters .filter-chip'));
  var status = document.getElementById('ins-status');
  var empty = document.getElementById('ins-empty');
  var state = { cats: {}, working: false };
  var names = { SG: 'singapore', MY: 'malaysia', TH: 'thailand', VN: 'vietnam', ID: 'indonesia' };
  var hays = items.map(function (li) {
    var g = li.closest('.ins-group');
    var text = li.textContent.replace(/\b(SG|MY|TH|VN|ID)\b/g, function (c) { return c + ' ' + names[c]; });
    return (g.querySelector('h2').textContent + ' ' + text).toLowerCase();
  });

  function apply() {
    var terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    var anyCat = Object.keys(state.cats).length > 0;
    var shown = 0;
    items.forEach(function (li, n) {
      var g = li.closest('.ins-group');
      var ok = (!anyCat || state.cats[g.getAttribute('data-cat')]) && (!state.working || li.getAttribute('data-ev') === 'w');
      if (ok && terms.length) {
        for (var i = 0; i < terms.length; i++) if (hays[n].indexOf(terms[i]) === -1) { ok = false; break; }
      }
      li.hidden = !ok;
      if (ok) shown++;
    });
    groups.forEach(function (g) {
      g.hidden = !g.querySelector('.ins-item:not([hidden])');
    });
    status.textContent = shown === items.length ? 'Showing all ' + items.length + ' insights.' : 'Showing ' + shown + ' of ' + items.length + ' insights.';
    empty.hidden = shown !== 0;
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-v');
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (v === 'w') state.working = on;
      else if (on) state.cats[v] = true;
      else delete state.cats[v];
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
