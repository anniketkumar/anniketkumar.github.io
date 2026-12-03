// Aniket Kumar Pradhan · site scripts (plain JS, no libraries)

var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- AltiSeek: shade the belief-map illustration ----------
(function () {
  var g = document.querySelector('.belief-cells');
  if (!g) return;
  var ns = 'http://www.w3.org/2000/svg';
  for (var y = 0; y < 8; y++) {
    for (var x = 0; x < 12; x++) {
      var d = (x - 8.5) * (x - 8.5) / 9 + (y - 2.5) * (y - 2.5) / 4;
      var v = Math.max(0.03, 0.85 * Math.exp(-d / 2.2));
      var r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', x * 30);
      r.setAttribute('y', y * 30);
      r.setAttribute('width', 29);
      r.setAttribute('height', 29);
      r.setAttribute('fill', 'rgba(61,155,255,' + v.toFixed(2) + ')');
      g.appendChild(r);
    }
  }
})();
