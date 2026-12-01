// Chapter buttons for the overview video page.
(function () {
  var v = document.getElementById('ov-video');
  if (!v) return;
  var buttons = [].slice.call(document.querySelectorAll('.vid-ch'));
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      v.currentTime = parseFloat(b.getAttribute('data-t')) + 0.05;
      v.play();
    });
  });
  v.addEventListener('timeupdate', function () {
    var cur = -1;
    buttons.forEach(function (b, i) {
      if (v.currentTime >= parseFloat(b.getAttribute('data-t'))) cur = i;
    });
    buttons.forEach(function (b, i) {
      if (i === cur) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  });
})();
