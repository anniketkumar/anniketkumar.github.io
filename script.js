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
    help: 'commands: whoami, projects, research, now, contact, resume, clear',
    whoami: 'cs undergrad · RL + CV · singapore (GMT+8)',
    projects: 'altiseek · othello-zero · image-signal · maxinforl · sentinel · gnn-algorithms · dice',
    research: 'llm safety evaluation (paper in prep) · deep learning for wireless channel models',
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

// ---------- Q-learning playground ----------
// Tabular RL on a 10x6 gridworld. Runs only while the section is on screen.
(function () {
  var gridEl = document.getElementById('qgrid');
  if (!gridEl) return;

  var W = 10, H = 6, START = 50, GOAL = 9;
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], ARROW = ['↑', '→', '↓', '←'];
  var ALPHA = 0.5, GAMMA = 0.95;
  var walls = new Set([3, 13, 23, 33, 26, 36, 46, 56, 18, 17]);
  var cliff = new Set();
  var algo = 'q', nextA = null;
  var Q, pos, len, episodes, lens;
  var running = !reduceMotion, fast = false, visible = false;

  var runBtn = document.getElementById('q-run');
  var speedBtn = document.getElementById('q-speed');
  var resetBtn = document.getElementById('q-reset');
  var epEl = document.getElementById('q-ep');
  var epsEl = document.getElementById('q-eps');
  var lenEl = document.getElementById('q-len');

  function reset() {
    Q = [];
    for (var i = 0; i < W * H; i++) Q.push([0, 0, 0, 0]);
    pos = START; len = 0; episodes = 0; lens = [];
    nextA = null;
  }
  function eps() { return Math.max(0.05, 1 - episodes / 120); }
  function maxQ(q) { return Math.max(q[0], q[1], q[2], q[3]); }
  function best(q) {
    var m = maxQ(q), c = [];
    for (var a = 0; a < 4; a++) if (q[a] === m) c.push(a);
    return c[Math.floor(Math.random() * c.length)];
  }
  function choose(s) { return Math.random() < eps() ? Math.floor(Math.random() * 4) : best(Q[s]); }
  function move(s, a) {
    var x = s % W + DX[a], y = Math.floor(s / W) + DY[a];
    if (x < 0 || y < 0 || x >= W || y >= H) return -1;
    var n = y * W + x;
    return walls.has(n) ? -1 : n;
  }
  function endEpisode(reached) {
    if (reached) { lens.push(len); if (lens.length > 10) lens.shift(); }
    episodes++; pos = START; len = 0;
    nextA = null;
  }
  function step() {
    var s = pos, a = choose(s);
    if (algo === 'sarsa' && nextA !== null) a = nextA;
    var n = move(s, a), r, done = false;
    if (n < 0) { n = s; r = -0.3; }
    else if (n === GOAL) { r = 1; done = true; }
    else { r = -0.04; }
    if (cliff.has(n)) { r = -1; n = START; }
    var target = done ? r : r + GAMMA * maxQ(Q[n]);
    if (algo === 'sarsa' && !done) { nextA = choose(n); target = r + GAMMA * Q[n][nextA]; }
    Q[s][a] += ALPHA * (target - Q[s][a]);
    len++;
    if (done || len > 300) endEpisode(done);
    else pos = n;
  }
  function greedyPath() {
    var p = new Set(), s = START;
    for (var i = 0; i < 40 && s !== GOAL; i++) {
      var q = Q[s];
      if (maxQ(q) === 0 && Math.min(q[0], q[1], q[2], q[3]) === 0) break;
      var n = move(s, q.indexOf(maxQ(q)));
      if (n < 0 || p.has(n)) break;
      p.add(n); s = n;
    }
    return p;
  }

  // build the cells once
  var cells = [];
  for (var i = 0; i < W * H; i++) {
    var b = document.createElement('button');
    b.type = 'button';
    b.dataset.i = i;
    gridEl.appendChild(b);
    cells.push(b);
  }
  // what a click on the grid does: toggle a wall, or move the goal or the start
  var tool = 'wall';
  document.querySelectorAll('[data-tool]').forEach(function (t, _, all) {
    t.addEventListener('click', function () {
      tool = t.dataset.tool;
      all.forEach(function (o) { o.setAttribute('aria-pressed', o === t ? 'true' : 'false'); });
    });
  });
  gridEl.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var i = +b.dataset.i;
    if (i === START || i === GOAL) return;
    if (tool === 'goal' || tool === 'start') {
      walls.delete(i);
      cliff.delete(i);
      if (tool === 'goal') GOAL = i; else START = i;
      reset();
      draw();
      return;
    }
    if (walls.has(i)) walls.delete(i); else walls.add(i);
    draw();
  });

  function draw() {
    var V = Q.map(maxQ);
    var lo = Math.min.apply(null, V), hi = Math.max.apply(null, V), span = hi - lo || 1;
    var path = greedyPath();
    for (var i = 0; i < W * H; i++) {
      var c = cells[i], wall = walls.has(i), t = (V[i] - lo) / span, glyph = '';
      c.className = '';
      c.style.background = '';
      c.style.color = '';
      if (wall) c.classList.add('wall');
      else if (cliff.has(i)) c.classList.add('cliff');
      else c.style.background = 'rgba(61,155,255,' + (0.05 + 0.6 * t * t).toFixed(3) + ')';
      if (path.has(i)) c.classList.add('path');
      if (i === GOAL) { glyph = '★'; c.classList.add('goal'); }
      else if (i === pos) { glyph = '●'; c.classList.add('agent'); }
      else if (i === START) { glyph = 'S'; c.classList.add('start'); }
      else if (!wall && V[i] !== 0) {
        glyph = ARROW[Q[i].indexOf(V[i])];
        c.style.color = 'rgba(230,236,247,' + (0.25 + 0.6 * t).toFixed(2) + ')';
      }
      c.textContent = glyph;
      c.setAttribute('aria-label', i === GOAL ? 'Goal' : i === START ? 'Start' : wall ? 'Wall' : 'Open cell');
    }
    epEl.textContent = episodes;
    epsEl.textContent = eps().toFixed(2);
    lenEl.textContent = lens.length ? Math.round(lens.reduce(function (a, b) { return a + b; }, 0) / lens.length) : '—';
  }

  // ready-made layouts; the cliff one is the classic Sutton & Barto example
  var presets = {
    maze: { start: 50, goal: 9, walls: [3, 13, 23, 33, 26, 36, 46, 56, 18, 17], cliff: [] },
    open: { start: 50, goal: 9, walls: [], cliff: [] },
    cliff: { start: 50, goal: 59, walls: [], cliff: [51, 52, 53, 54, 55, 56, 57, 58] }
  };
  document.querySelectorAll('[data-preset]').forEach(function (p, _, all) {
    p.addEventListener('click', function () {
      var cfg = presets[p.dataset.preset];
      START = cfg.start; GOAL = cfg.goal;
      walls = new Set(cfg.walls); cliff = new Set(cfg.cliff);
      all.forEach(function (o) { o.setAttribute('aria-pressed', o === p ? 'true' : 'false'); });
      reset();
      draw();
    });
  });

  // Q-learning (off-policy) vs SARSA (on-policy); on the cliff they pick different routes
  document.querySelectorAll('[data-algo]').forEach(function (b, _, all) {
    b.addEventListener('click', function () {
      algo = b.dataset.algo;
      all.forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      reset();
      draw();
    });
  });

  // learning rate and discount sliders
  function slider(id, outId, set) {
    var el = document.getElementById(id), out = document.getElementById(outId);
    el.addEventListener('input', function () {
      var v = parseFloat(el.value);
      set(v);
      out.textContent = v.toFixed(2);
    });
  }
  slider('q-alpha', 'q-alpha-v', function (v) { ALPHA = v; });
  slider('q-gamma', 'q-gamma-v', function (v) { GAMMA = v; });

  function tick() {
    if (running && visible && document.documentElement.getAttribute('data-mode') !== 'simple') {
      var k = fast ? 60 : 4;
      for (var i = 0; i < k; i++) step();
      draw();
    }
  }

  runBtn.textContent = running ? 'pause' : 'play';
  runBtn.addEventListener('click', function () {
    running = !running;
    runBtn.textContent = running ? 'pause' : 'play';
  });
  speedBtn.addEventListener('click', function () {
    fast = !fast;
    speedBtn.textContent = fast ? 'speed: 15×' : 'speed: 1×';
  });
  resetBtn.addEventListener('click', function () { reset(); draw(); });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
    }).observe(gridEl);
  } else {
    visible = true;
  }

  reset();
  draw();
  setInterval(tick, 60);
})();

// ---------- simple / full mode ----------
(function () {
  var root = document.documentElement;
  var buttons = document.querySelectorAll('[data-set-mode]');
  function sync() {
    var m = root.getAttribute('data-mode') || 'full';
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.setMode === m ? 'true' : 'false'); });
  }
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      root.setAttribute('data-mode', b.dataset.setMode);
      try { localStorage.setItem('mode', b.dataset.setMode); } catch (e) {}
      sync();
    });
  });
  sync();
})();

// ---------- reveal sections as they scroll into view ----------
(function () {
  if (reduceMotion || !('IntersectionObserver' in window)) return;
  var items = document.querySelectorAll('.section-head, .feature, .cards, .two, .exp, .play, .contact');
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach(function (el) { el.classList.add('reveal'); io.observe(el); });
})();
