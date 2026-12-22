// Feed the koi: a small game where the koi really learns.
// The brain is tabular Q-learning with replay (Dyna-Q). Treats only steer the koi;
// they give no reward, so everything it knows comes from its own swims.
(function () {
  var canvas = document.getElementById('game-top');
  if (!canvas || !window.KoiPond) return;

  // # rock   H heron   S start   F food
  var PONDS = [
    { name: 'Still water', koi: 'kohaku', energy: 34, tip: 'Open water and two rocks. A gentle start.', map: [
      '.........', '......F..', '...#.....', '.....#...', '.........', 'S........'] },
    { name: 'Stepping stones', koi: 'tancho', energy: 38, tip: 'Rocks everywhere. It will bump into a few.', map: [
      '...#....F', '.#...#...', '...#...#.', '.#...#...', '...#...#.', 'S..#.....'] },
    { name: 'The heron', koi: 'ogon', energy: 40, tip: 'A heron is fishing here. Too close and the koi bolts home.', map: [
      '.........', '..#......', '..#..HH..', '.....HH..', '..#..HH..', 'S...#...F'] },
    { name: 'The long bend', koi: 'sanke', energy: 54, tip: 'One way through, and it is a long one.', map: [
      '......#.F', '.####.#.#', '.#....#..', '.#.####..', '.#.......', 'S########'] },
    { name: 'The old garden', koi: 'showa', energy: 52, tip: 'Rocks, dead ends and the heron. The hard one.', map: [
      '..#...#.F', '#...#....', '..#..HH#.', '.##.#HH..', '....#..#.', 'S.#...#..'] },
    { name: 'Your own pond', koi: 'chagoi', energy: 54, own: true, tip: 'Tap the water to place rocks, then let it swim.', map: [
      '........F', '.........', '.........', '.........', '.........', 'S........'] }
  ];
  var LAST = 4, OWN = 5;
  var W = 9, H = 6, DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  var ALPHA = 0.5, GAMMA = 0.95, REPLAY = 250, SMELL = 3, TREATS = 3, STREAK = 3;

  function $(id) { return document.getElementById(id); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---------- progress, kept in this browser ----------
  var saved = { done: {}, rocks: [] };
  try { saved = Object.assign(saved, JSON.parse(localStorage.getItem('feed-the-koi') || '{}')); } catch (e) {}
  function save() { try { localStorage.setItem('feed-the-koi', JSON.stringify(saved)); } catch (e) {} }

  // ---------- the pond being played ----------
  var level, P, rocks, heron, start, food, toFood;
  var q, memory, swims, streak, history, treats, treatsLeft, helped;
  var state = 'rest', cell, moves, legs, pending, wait, quick = false;
  var pond, koi;

  function next(s, a) {
    var x = s % W + DX[a], y = Math.floor(s / W) + DY[a];
    if (x < 0 || y < 0 || x >= W || y >= H) return -1;
    var n = y * W + x;
    return rocks.has(n) ? -1 : n;
  }
  // moves from every cell to `to`, around rocks and the heron
  function distances(to) {
    var d = [], queue = [to];
    for (var i = 0; i < W * H; i++) d.push(Infinity);
    d[to] = 0;
    while (queue.length) {
      var s = queue.shift();
      for (var a = 0; a < 4; a++) {
        var n = next(s, a);
        if (n >= 0 && !heron.has(n) && d[n] === Infinity) { d[n] = d[s] + 1; queue.push(n); }
      }
    }
    return d;
  }
  function towards(d, s) {
    for (var a = 0; a < 4; a++) { var n = next(s, a); if (n >= 0 && d[n] < d[s]) return a; }
    return -1;
  }

  // ---------- the brain ----------
  function best(s) { return Math.max(q[s][0], q[s][1], q[s][2], q[s][3]); }
  function learn(s, a, r, n, done) {
    var target = done ? r : r + GAMMA * best(n);
    q[s][a] += ALPHA * (target - q[s][a]);
  }
  function rest() { // go over the memories once more between swims
    var keys = Object.keys(memory);
    for (var i = 0; i < REPLAY && keys.length; i++) learn.apply(null, memory[keys[Math.floor(Math.random() * keys.length)]]);
  }
  function choose(s) {
    // 1. a treat nearby  2. the food, if close enough to smell  3. what it has learned
    var pick = -1, near = SMELL + 2;
    treats.forEach(function (t) {
      if (t.d[s] > 0 && t.d[s] < near) { near = t.d[s]; pick = towards(t.d, s); }
    });
    if (pick >= 0) return pick;
    if (toFood[s] <= SMELL) return towards(toFood, s);
    if (Math.random() < Math.max(0, 0.15 - swims * 0.02)) return Math.floor(Math.random() * 4);
    var m = best(s), c = [];
    for (var a = 0; a < 4; a++) if (q[s][a] > m - 1e-9) c.push(a);
    return c[Math.floor(Math.random() * c.length)];
  }
  function plan() { // the route it would take right now
    var s = start, path = [s], seen = {};
    for (var i = 0; i < W * H && s !== food; i++) {
      seen[s] = true;
      var a = toFood[s] <= SMELL ? towards(toFood, s) : q[s].indexOf(best(s));
      var n = next(s, a);
      if (n < 0 || seen[n] || heron.has(n)) return null;
      path.push(n); s = n;
    }
    return s === food ? path : null;
  }

  // ---------- geometry ----------
  var EDGE = 0.55; // open water around the grid, in cells
  function size() { return pond.w / (W + 2 * EDGE); }
  function centre(i) { var c = size(); return { x: (i % W + 0.5 + EDGE) * c, y: (Math.floor(i / W) + 0.5 + EDGE) * c }; }

  function newKoi() {
    koi = new KoiPond.Koi(pond, P.koi, size() * 1.12);
    koi.speed = 0.1;
    pond.koi = [koi];
    var c = centre(cell === undefined ? start : cell);
    koi.place(c.x, c.y, -0.5);
  }

  // ---------- one swim ----------
  function swim() {
    if (state !== 'rest') return;
    state = 'swim'; cell = start; moves = 0; helped = false; legs = [];
    koi.speed = 1;
    say('Off it goes.');
    think();
    ui();
  }
  function think() {
    if (moves >= P.energy) { finish('tired'); return; }
    var a = choose(cell), n = next(cell, a), here = centre(cell);
    moves++;
    pending = { a: a, n: n };
    if (n < 0) { // nose into a rock or the bank, then back
      legs = [{ x: here.x + DX[a] * size() * 0.34, y: here.y + DY[a] * size() * 0.34, r: 0.16, bump: true }, { x: here.x, y: here.y, r: 0.3 }];
    } else {
      var c = centre(n);
      legs = [{ x: c.x, y: c.y, r: 0.3 }];
    }
    energy();
  }
  function arrive() {
    var a = pending.a, n = pending.n, s = cell;
    function live(r, to, done) { learn(s, a, r, to, done); memory[s * 4 + a] = [s, a, r, to, done]; }
    if (n < 0) { live(-0.2, s, false); }
    else if (heron.has(n)) { live(-1, n, true); finish('heron'); return; }
    else if (n === food) { live(1, n, true); cell = n; finish('food'); return; }
    else {
      live(-0.04, n, false);
      cell = n;
      treats = treats.filter(function (t) {
        if (t.at !== cell) return true;
        helped = true; pond.drop(koi.pts[0].x, koi.pts[0].y, 0.8, 3);
        return false;
      });
    }
    think();
  }
  function finish(how) {
    swims++;
    var name = cap(P.koi), prev = history.filter(function (h) { return h.ok; }).pop();
    history.push({ moves: moves, ok: how === 'food', helped: helped });
    var c = centre(cell);
    if (how === 'food') {
      pond.drop(c.x, c.y, 1.1, 5);
      if (helped) { streak = 0; say('Found it with your treats. Now see if it can manage alone.'); }
      else {
        streak++;
        if (streak >= STREAK) say(name + ' knows this pond by heart. Taught in ' + swims + ' swims.');
        else if (prev && moves < prev.moves) say('Found it in ' + moves + ' moves. Last time it took ' + prev.moves + '.');
        else say('Found it on its own in ' + moves + ' moves.' + (streak === 2 ? ' Once more.' : ''));
      }
    } else {
      streak = 0;
      if (how === 'heron') { pond.drop(c.x, c.y, 2, 6); say('The heron! It bolted home, and it will remember that spot.'); }
      else say(swims === 1 ? 'Out of energy. It has no idea yet, but it remembers where it has been.' : 'Out of energy. It knows a bit more of the pond now.');
    }
    rest();
    state = 'after'; wait = how === 'food' ? 70 : 45; koi.speed = 0.3;
    ui();
  }
  function home() {
    treats = []; treatsLeft = TREATS; cell = start; moves = 0;
    var c = centre(start);
    koi.place(c.x, c.y, -0.5); koi.speed = 0.1;
    if (streak >= STREAK) {
      state = 'won';
      if (!saved.done[level] || swims < saved.done[level]) saved.done[level] = swims;
      save();
      for (var i = 0; i < 6; i++) pond.drop(Math.random() * pond.w, Math.random() * pond.h, 0.5, 3);
    } else state = 'rest';
    ui();
  }

  // ---------- what the water engine calls ----------
  var game = {
    update: function (k, dt) {
      if (state === 'swim' && legs.length) {
        var px = size() * (quick ? 0.125 : 0.052) * dt, n = Math.max(1, Math.ceil(px / (size() * 0.05)));
        for (var i = 0; i < n && legs.length && state === 'swim'; i++) {
          var leg = legs[0], left = k.swimTo(leg.x, leg.y, px / n, size() * 0.17);
          if (left < size() * leg.r) {
            if (leg.bump) pond.drop(leg.x, leg.y, 0.9, 3);
            legs.shift();
            if (!legs.length) arrive();
          }
        }
        k.alpha = Math.min(1, k.alpha + 0.08 * dt);
      } else if (state === 'after') {
        wait -= dt * (quick ? 1.8 : 1);
        k.alpha = Math.max(0, Math.min(1, wait / 25));
        if (wait <= 0) home();
      } else k.alpha = Math.min(1, k.alpha + 0.05 * dt);
      k.trail(dt);
    },
    tap: function (x, y) {
      var col = Math.floor(x / size() - EDGE), row = Math.floor(y / size() - EDGE);
      var i = Math.max(0, Math.min(H - 1, row)) * W + Math.max(0, Math.min(W - 1, col));
      if (P.own && swims === 0 && state === 'rest') { editRock(i); return; }
      if (state !== 'rest' && state !== 'swim') return;
      if (rocks.has(i) || heron.has(i) || i === food || i === cell) return;
      if (treatsLeft <= 0) { say('No treats left for this swim. You get three more next time.'); return; }
      treatsLeft--;
      treats.push({ at: i, d: distances(i) });
      var c = centre(i);
      pond.drop(c.x, c.y, 0.9, 3);
      say('Treat dropped. The koi follows a treat when it is close by.');
      ui();
    },
    floor: function (c) {
      var s = size();
      // brighter water = where the koi has learned that food is near
      for (var i = 0; i < W * H; i++) {
        if (rocks.has(i)) continue;
        var p = centre(i), v = Math.max(0, best(i));
        if (v > 0.02) {
          var g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 0.85);
          g.addColorStop(0, 'rgba(120,200,245,' + (0.5 * v).toFixed(3) + ')'); g.addColorStop(1, 'rgba(120,200,245,0)');
          c.fillStyle = g; c.fillRect(p.x - s, p.y - s, s * 2, s * 2);
        }
        c.fillStyle = 'rgba(159,211,245,0.22)';
        c.beginPath(); c.arc(p.x, p.y, 1.4, 0, 7); c.fill();
      }
      // the route it has in mind, once it has one
      var path = state === 'rest' || state === 'won' ? plan() : null;
      if (path && swims) {
        c.strokeStyle = 'rgba(240,96,58,0.85)'; c.lineWidth = 2; c.setLineDash([2, 8]); c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath(); path.forEach(function (i, k) { var p = centre(i); if (k) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
        c.stroke(); c.setLineDash([]);
      }
    },
    surface: function (c, w, h, t) {
      var s = size();
      if (heron.size) drawHeron(c, s, t);
      rocks.forEach(function (i) { drawRock(c, centre(i), s, i); });
      treats.forEach(function (tr) {
        var p = centre(tr.at);
        c.fillStyle = '#e9b872';
        [[-4, -2], [4, 1], [-1, 5]].forEach(function (o) { c.beginPath(); c.arc(p.x + o[0], p.y + o[1], 2.4, 0, 7); c.fill(); });
      });
      if (state !== 'after' || !history.length || !history[history.length - 1].ok) drawFood(c, centre(food), s, t);
    }
  };

  function drawRock(c, p, s, seed) {
    function r(k) { var v = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }
    var pts = [], n = 9, R = s * 0.4;
    for (var k = 0; k < n; k++) {
      var a = k / n * 6.2832, d = R * (0.84 + 0.24 * r(k));
      pts.push([Math.cos(a) * d, Math.sin(a) * d * 0.9]);
    }
    function blob(dx, dy, sc) {
      c.beginPath();
      for (var k = 0; k <= n; k++) {
        var A = pts[k % n], B = pts[(k + 1) % n], mx = (A[0] + B[0]) / 2 * sc + dx, my = (A[1] + B[1]) / 2 * sc + dy;
        if (k === 0) c.moveTo(mx, my); else c.quadraticCurveTo(A[0] * sc + dx, A[1] * sc + dy, mx, my);
      }
      c.closePath();
    }
    c.save(); c.translate(p.x, p.y);
    c.fillStyle = 'rgba(0,4,10,0.45)'; blob(s * 0.07, s * 0.1, 1.02); c.fill();
    c.strokeStyle = 'rgba(190,220,240,0.16)'; c.lineWidth = 1.5; blob(0, 0, 1.13); c.stroke();
    var g = c.createRadialGradient(-R * 0.4, -R * 0.45, R * 0.1, 0, 0, R * 1.2);
    g.addColorStop(0, '#8b95a3'); g.addColorStop(0.5, '#566173'); g.addColorStop(1, '#252f3e');
    c.fillStyle = g; blob(0, 0, 1); c.fill();
    c.save(); c.clip();
    c.fillStyle = 'rgba(88,128,76,0.45)';
    c.beginPath(); c.ellipse(R * (r(20) - 0.2), R * 0.5, R * 0.55, R * 0.32, r(21), 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.beginPath(); c.ellipse(-R * 0.25, -R * 0.4, R * 0.45, R * 0.2, -0.4, 0, 7); c.fill();
    c.restore(); c.restore();
  }
  function drawFood(c, p, s, t) {
    var pulse = (t * 0.012) % 1;
    c.strokeStyle = 'rgba(233,184,114,' + (0.6 * (1 - pulse)).toFixed(3) + ')'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(p.x, p.y, s * (0.2 + 0.28 * pulse), 0, 7); c.stroke();
    for (var k = 0; k < 7; k++) {
      var a = k * 0.9 + 0.3, d = k ? s * 0.13 : 0;
      c.fillStyle = 'rgba(0,4,10,0.4)'; c.beginPath(); c.arc(p.x + Math.cos(a) * d + 2, p.y + Math.sin(a) * d + 3, s * 0.058, 0, 7); c.fill();
      c.fillStyle = k % 2 ? '#e9b872' : '#d08c45'; c.beginPath(); c.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, s * 0.058, 0, 7); c.fill();
    }
  }
  function drawHeron(c, s, t) {
    var x0 = 99, y0 = 99, x1 = 0, y1 = 0;
    heron.forEach(function (i) { var x = i % W, y = Math.floor(i / W); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); });
    c.save(); c.translate(EDGE * s, EDGE * s);
    // the part of the pond it can reach
    c.fillStyle = 'rgba(2,6,14,0.42)'; c.strokeStyle = 'rgba(240,96,58,0.55)'; c.lineWidth = 1.5; c.setLineDash([5, 6]);
    c.beginPath(); c.roundRect(x0 * s + 4, y0 * s + 4, (x1 - x0) * s - 8, (y1 - y0) * s - 8, s * 0.3); c.fill(); c.stroke(); c.setLineDash([]);
    // the bird, seen from above
    c.translate((x0 + x1) / 2 * s + s * 0.18, (y0 + y1) / 2 * s); c.rotate(-0.35 + Math.sin(t * 0.006) * 0.05); c.scale(s / 70, s / 70);
    c.fillStyle = 'rgba(0,4,10,0.45)'; c.beginPath(); c.ellipse(14, 12, 36, 17, 0, 0, 7); c.fill();
    c.fillStyle = '#4b5a6c'; c.beginPath(); c.moveTo(24, -9); c.lineTo(56, -3); c.lineTo(56, 4); c.lineTo(24, 9); c.fill();
    c.fillStyle = '#93a3b5'; c.beginPath(); c.ellipse(6, 0, 32, 15.5, 0, 0, 7); c.fill();
    c.fillStyle = '#6c7d91'; c.beginPath(); c.ellipse(14, -7.5, 25, 6.5, 0.1, 0, 7); c.fill(); c.beginPath(); c.ellipse(14, 7.5, 25, 6.5, -0.1, 0, 7); c.fill();
    c.strokeStyle = '#dfe6ed'; c.lineWidth = 8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-22, 0); c.bezierCurveTo(-34, -13, -40, 12, -52, 1); c.stroke();
    c.fillStyle = '#eef2f6'; c.beginPath(); c.ellipse(-56, 0, 8.5, 5.8, 0, 0, 7); c.fill();
    c.strokeStyle = '#1b2430'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-58, -4.5); c.lineTo(-42, -7); c.moveTo(-58, 4.5); c.lineTo(-42, 7); c.stroke();
    c.fillStyle = '#e0a03c'; c.beginPath(); c.moveTo(-63, -2.8); c.lineTo(-86, 0); c.lineTo(-63, 2.8); c.fill();
    c.restore();
  }

  // ---------- your own pond ----------
  function editRock(i) {
    if (i === start || i === food) return;
    if (rocks.has(i)) rocks.delete(i);
    else {
      rocks.add(i);
      if (distances(food)[start] === Infinity) { rocks.delete(i); say('That would seal the food off. Leave it a way through.'); return; }
    }
    toFood = distances(food);
    saved.rocks = Array.from(rocks); save();
    var c = centre(i); pond.drop(c.x, c.y, 1.2, 4);
    say(rocks.size ? 'Looking good. Press Let it swim when the pond is ready.' : P.tip);
  }

  // ---------- the panel next to the pond ----------
  function say(text) { $('g-say').textContent = text; }
  function open(i) { return i === 0 || i === OWN || saved.done[i - 1] !== undefined || saved.done[i] !== undefined; }
  function energy() { $('g-energy').style.width = Math.max(0, 100 * (1 - moves / P.energy)) + '%'; }
  function ui() {
    var won = state === 'won', busy = state === 'swim' || state === 'after', go = $('g-go');
    $('g-name').textContent = P.name;
    $('g-koi').textContent = cap(P.koi);
    go.disabled = busy;
    go.textContent = busy ? 'Swimming…' : !won ? 'Let it swim' : level < LAST ? 'Next pond' : 'Teach it again';
    $('g-treats').textContent = treatsLeft === 1 ? '1 treat left' : treatsLeft + ' treats left';
    $('g-swims').textContent = swims;
    document.querySelectorAll('#g-streak i').forEach(function (d, k) { d.className = k < streak ? 'on' : ''; });
    $('g-streak').setAttribute('aria-label', streak + ' of 3 finds in a row on its own');
    var last = history.slice(-16), html = '';
    last.forEach(function (x) { html += '<i class="' + (x.ok ? (x.helped ? 'helped' : 'ok') : '') + '" style="height:' + Math.max(8, 100 * x.moves / P.energy) + '%"></i>'; });
    $('g-bars').innerHTML = html;
    energy();
    document.querySelectorAll('.g-pond').forEach(function (b, i) {
      b.disabled = !open(i);
      b.setAttribute('aria-pressed', i === level ? 'true' : 'false');
      b.querySelector('small').textContent = saved.done[i] !== undefined ? saved.done[i] + ' swims ✓' : open(i) ? (i === OWN ? 'build it' : 'to teach') : 'locked';
    });
    if (pond && reduceMotion) { pond.paused = !busy; if (!busy) pond.render(); }
  }

  function load(i) {
    level = i; P = PONDS[i]; rocks = new Set(); heron = new Set();
    P.map.join('').split('').forEach(function (ch, k) {
      if (ch === '#') rocks.add(k);
      if (ch === 'H') heron.add(k);
      if (ch === 'S') start = k;
      if (ch === 'F') food = k;
    });
    if (P.own) {
      saved.rocks.forEach(function (k) { if (k > 0 && k < W * H && k !== start && k !== food) rocks.add(k); });
      if (distances(food)[start] === Infinity) rocks.clear();
    }
    toFood = distances(food);
    q = []; for (var k = 0; k < W * H; k++) q.push([0, 0, 0, 0]);
    memory = {}; swims = 0; streak = 0; history = []; treats = []; treatsLeft = TREATS; moves = 0; legs = [];
    state = 'rest'; cell = start;
    if (pond) newKoi();
    say(P.tip);
    ui();
  }

  // pond picker, each with its koi
  PONDS.forEach(function (p, i) {
    var b = document.createElement('button'), cv = document.createElement('canvas');
    b.type = 'button'; b.className = 'g-pond';
    cv.width = 136; cv.height = 64; cv.setAttribute('aria-hidden', 'true');
    var k = new KoiPond.Koi({ w: 10, h: 10 }, p.koi, 78);
    k.phase = 0.6; k.place(108, 32, 0); k.trail(1);
    k.draw(cv.getContext('2d'), 0);
    b.appendChild(cv);
    b.insertAdjacentHTML('beforeend', '<span>' + p.name + '</span><small></small>');
    b.addEventListener('click', function () { load(i); });
    $('g-ponds').appendChild(b);
  });

  $('g-go').addEventListener('click', function () {
    if (state === 'won') load(level < LAST ? level + 1 : level); else swim();
  });
  $('g-reset').addEventListener('click', function () { load(level); });
  $('g-speed').addEventListener('click', function () {
    quick = !quick;
    this.setAttribute('aria-pressed', quick ? 'true' : 'false');
  });

  // start on the first pond not taught yet; build the water when it scrolls near
  var first = 0;
  while (first < LAST && saved.done[first] !== undefined) first++;
  load(first);
  function build() {
    if (pond) return;
    pond = new KoiPond($('game-gl'), canvas, { game: game });
    newKoi();
    pond.start();
    new ResizeObserver(function () {
      if (Math.abs(canvas.getBoundingClientRect().width - pond.w) < 1) return;
      pond.resize(); newKoi();
      if (state === 'swim') think(); // carry on from the same spot
      if (pond.paused) pond.render();
    }).observe(canvas);
    ui();
  }
  new IntersectionObserver(function (e) {
    var on = e[e.length - 1].isIntersecting;
    if (on) build();
    if (pond) pond.paused = !on || (reduceMotion && (state === 'rest' || state === 'won'));
  }, { rootMargin: '150px' }).observe(canvas);
})();
