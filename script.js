// Aniket Kumar Pradhan · site scripts (plain JS, no libraries)

var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- the koi pond at the top (pond.js) ----------
(function () {
  var gl = document.getElementById('koi-gl'), top = document.getElementById('koi-top');
  if (!gl || !top || !window.KoiPond) return;
  var pond = new KoiPond(gl, top, { still: reduceMotion });

  // the koi steer around the name and buttons
  function setAvoid() {
    var r = top.getBoundingClientRect(), box = null, range = document.createRange();
    document.querySelectorAll('.pond-text > *').forEach(function (el) {
      range.selectNodeContents(el);
      var b = range.getBoundingClientRect(); if (!b.width) return;
      var x = b.left - r.left, y = b.top - r.top, x2 = x + b.width, y2 = y + b.height;
      box = box ? { x: Math.min(box.x, x), y: Math.min(box.y, y), x2: Math.max(box.x2, x2), y2: Math.max(box.y2, y2) } : { x: x, y: y, x2: x2, y2: y2 };
    });
    pond.avoid = box;
  }
  setAvoid();
  for (var i = 0; i < 300; i++) pond.step(1, true);
  pond.start();

  if (window.ResizeObserver) new ResizeObserver(function () { pond.resize(); setAvoid(); if (reduceMotion) pond.render(); }).observe(top);
  if (document.fonts) document.fonts.ready.then(setAvoid);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { pond.paused = !e[0].isIntersecting; }).observe(top);
})();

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
      r.setAttribute('fill', 'rgba(159,211,245,' + (0.8 * v).toFixed(2) + ')');
      g.appendChild(r);
    }
  }
})();

// ---------- Othello Zero: board drawing and the search-budget picker ----------
(function () {
  var board = document.querySelector('.board');
  if (board) {
    var ns = 'http://www.w3.org/2000/svg', html = '<rect width="216" height="216" fill="#0b3b4f"/>';
    for (var i = 1; i < 6; i++) {
      html += '<path d="M' + i * 36 + ' 0V216M0 ' + i * 36 + 'H216" stroke="rgba(147,197,253,0.25)"/>';
    }
    var black = [[1, 1], [2, 2], [2, 3], [3, 2], [3, 3], [4, 2], [1, 3], [2, 4]];
    var white = [[3, 4], [4, 3], [4, 4], [2, 1], [1, 2], [5, 3]];
    function discs(list, fill) {
      list.forEach(function (p) {
        html += '<circle cx="' + (p[1] * 36 + 18) + '" cy="' + (p[0] * 36 + 18) + '" r="13" fill="' + fill + '" stroke="rgba(147,197,253,0.5)"/>';
      });
    }
    discs(black, '#0b1020');
    discs(white, '#e6ecf7');
    board.innerHTML = html;
  }

  var buttons = document.querySelectorAll('[data-sims]');
  var wins = document.getElementById('sim-wins');
  var bar = document.getElementById('sim-bar');
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      buttons.forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      wins.textContent = b.dataset.wins;
      bar.style.width = b.dataset.wins + '%';
    });
  });
})();

// ---------- Image Signal: the file-format leak demo ----------
(function () {
  var buttons = document.querySelectorAll('[data-fmt]');
  var verdict = document.getElementById('verdict');
  if (!verdict) return;
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      buttons.forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      var png = b.dataset.fmt === 'png';
      verdict.textContent = png ? 'AI-generated' : 'real photo';
      verdict.classList.toggle('real', !png);
    });
  });
})();

// ---------- the little terminal in the contact section ----------
(function () {
  var form = document.getElementById('term-form');
  var input = document.getElementById('term-cmd');
  var out = document.getElementById('term-out');
  if (!form) return;

  var commands = {
    help: 'commands: whoami, projects, research, now, koi, contact, resume, clear',
    whoami: 'cs undergrad · RL + CV · singapore (GMT+8)',
    projects: 'shelfsense · gnn-algorithms · altiseek · othello-zero · image-signal · maxinforl · sentinel · dice',
    koi: 'they are procedural: a spine of 14 joints each, drawn under a 2D wave equation. click the water to feed them.',
    research: 'limits of jailbreak guardrails (arxiv.org/abs/2607.18295) · deep learning for wireless channel models',
    now: 'open to Summer 2027 research & internships',
    contact: 'ANIKETKU001@e.ntu.edu.sg',
    resume: 'opening resume.pdf ...',
    sudo: 'nice try.'
  };

  function line(text, cls) {
    var p = document.createElement('p');
    if (cls) p.className = cls;
    p.textContent = text;
    out.appendChild(p);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var cmd = input.value.trim().toLowerCase();
    input.value = '';
    if (!cmd) return;
    if (cmd === 'clear') { out.innerHTML = ''; return; }
    var prompt = document.createElement('p');
    prompt.innerHTML = '<b>$</b> ';
    prompt.appendChild(document.createTextNode(cmd));
    out.appendChild(prompt);
    if (commands[cmd]) {
      line(commands[cmd], 'out');
      if (cmd === 'resume') window.open('resume.pdf', '_blank', 'noopener');
    } else {
      line('command not found: ' + cmd + ' (try help)', 'out dim');
    }
    out.scrollTop = out.scrollHeight;
  });
})();

// ---------- ShelfSense: play the recording while it is on screen ----------
(function () {
  var v = document.querySelector('.shot');
  if (!v || reduceMotion || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (e) {
    if (e[0].isIntersecting) { var p = v.play(); if (p) p.catch(function () {}); } else v.pause();
  }, { threshold: 0.5 }).observe(v);
})();

// ---------- reveal sections as they scroll into view ----------
(function () {
  if (reduceMotion || !('IntersectionObserver' in window)) return;
  var items = document.querySelectorAll('.section-head, .about, .feature, .cards, .two, .exp, .g-ponds, .play, .contact');
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach(function (el) { el.classList.add('reveal'); io.observe(el); });
})();
