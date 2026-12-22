// Koi pond for anniketkumar.github.io: procedural koi seen from above, under simulated water.
// Each koi is a chain of joints; the head steers, the body follows,
// and the outline, fins and pattern are drawn around that spine.
(function (global) {
  var TAU = Math.PI * 2;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function angleDiff(a, b) { var d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

  // varieties: base colour, then pattern blobs placed along the spine
  // (t = 0 head .. 1 tail base, side = -1..1 across the body, r = radius as a share of body width)
  var VARIETIES = {
    kohaku: { base: '#f4efe6', fin: 'rgba(244,239,230,0.55)', blobs: [
      { t: 0.10, side: 0.0, r: 0.6, c: '#d23a22' }, { t: 0.38, side: -0.3, r: 0.72, c: '#d23a22' },
      { t: 0.46, side: 0.4, r: 0.5, c: '#d23a22' }, { t: 0.70, side: 0.1, r: 0.55, c: '#d23a22' }] },
    tancho: { base: '#f6f2ea', fin: 'rgba(246,242,234,0.55)', blobs: [
      { t: 0.07, side: 0.0, r: 0.5, c: '#d6301f' }] },
    showa: { base: '#18181b', fin: 'rgba(30,30,34,0.6)', blobs: [
      { t: 0.12, side: 0.2, r: 0.8, c: '#cf3a24' }, { t: 0.30, side: -0.4, r: 0.7, c: '#f2ede4' },
      { t: 0.45, side: 0.3, r: 0.85, c: '#cf3a24' }, { t: 0.62, side: -0.2, r: 0.6, c: '#f2ede4' },
      { t: 0.78, side: 0.25, r: 0.55, c: '#cf3a24' }] },
    sanke: { base: '#f4efe6', fin: 'rgba(244,239,230,0.55)', blobs: [
      { t: 0.15, side: -0.1, r: 0.8, c: '#d23a22' }, { t: 0.45, side: 0.2, r: 0.85, c: '#d23a22' },
      { t: 0.30, side: 0.45, r: 0.28, c: '#1a1a1c' }, { t: 0.55, side: -0.45, r: 0.3, c: '#1a1a1c' },
      { t: 0.74, side: 0.3, r: 0.22, c: '#1a1a1c' }] },
    ogon: { base: '#e9a53a', fin: 'rgba(240,180,80,0.5)', metallic: true, blobs: [] },
    chagoi: { base: '#8a6440', fin: 'rgba(150,110,70,0.5)', blobs: [] }
  };

  function Koi(pond, variety, size) {
    this.pond = pond;
    this.variety = VARIETIES[variety];
    this.name = variety;
    this.n = 14;                       // joints in the spine
    this.len = size;                   // body length (head to tail base) in px
    this.seg = size / (this.n - 1);
    this.maxW = size * 0.15;           // half-width at the widest point
    this.speed = rand(0.5, 0.85);
    this.baseSpeed = this.speed;
    this.heading = rand(0, TAU);
    this.turn = 0;
    this.wander = rand(0, 1000);
    this.phase = rand(0, TAU);
    this.conf = rand(0.9, 0.98);
    this.alpha = 1;
    this.home = 0.5;
    var x = rand(pond.w * 0.2, pond.w * 0.8), y = rand(pond.h * 0.2, pond.h * 0.8);
    this.pts = [];
    for (var i = 0; i < this.n; i++) {
      this.pts.push({ x: x - Math.cos(this.heading) * this.seg * i, y: y - Math.sin(this.heading) * this.seg * i });
    }
  }

  // body half-width at joint i: round head, widest just behind it, long taper to the tail
  Koi.prototype.width = function (i) {
    var t = i / (this.n - 1);
    var w = t < 0.22 ? 0.72 + 0.28 * Math.sin((t / 0.22) * Math.PI / 2) : Math.cos(((t - 0.22) / 0.78) * Math.PI / 2) * 0.85 + 0.15;
    return this.maxW * w;
  };

  Koi.prototype.update = function (dt, time) {
    var p = this.pond, head = this.pts[0];
    // gentle wandering
    this.wander += 0.006 * dt;
    var desired = this.heading + Math.sin(this.wander) * 0.02 + Math.sin(this.wander * 0.37 + this.phase) * 0.015;
    // stay inside the pond, away from the edges
    var m = 90, steer = 0;
    // each koi has its own part of the pond to drift back to, so they don't bunch up
    var cx = p.w * this.home, cy = p.avoid ? Math.max(m, p.avoid.y * 0.5) : p.h / 2;
    if (head.x < m || head.x > p.w - m || head.y < m || head.y > p.h - m) {
      steer = angleDiff(this.heading, Math.atan2(cy - head.y, cx - head.x)) * 0.04;
    }
    // keep clear of the text block so the name stays readable
    var av = p.avoid;
    var room = this.len * 1.05;
    if (av && head.x < av.x2 + room && head.y > av.y - room) {
      // leave by whichever is closer: up, or out to the right
      var up = head.y - (av.y - room), right = (av.x2 + room) - head.x;
      steer = angleDiff(this.heading, up < right ? -Math.PI / 2 : 0) * 0.08;
    }
    // go for food if there is any
    var target = null, best = 1e9;
    for (var f = 0; f < p.food.length; f++) {
      var d = Math.hypot(p.food[f].x - head.x, p.food[f].y - head.y);
      if (d < best) { best = d; target = p.food[f]; }
    }
    if (target && best < 520) {
      steer += angleDiff(this.heading, Math.atan2(target.y - head.y, target.x - head.x)) * 0.05;
      this.speed += (this.baseSpeed * 2.1 - this.speed) * 0.04;
      if (best < this.maxW * 1.2) { target.eaten = true; }
    } else {
      this.speed += (this.baseSpeed - this.speed) * 0.02;
    }
    // keep a little space from the other koi
    for (var k = 0; k < p.koi.length; k++) {
      var o = p.koi[k]; if (o === this) continue;
      var oh = o.pts[3], dd = Math.hypot(oh.x - head.x, oh.y - head.y);
      if (dd < this.len * 1.3) steer -= angleDiff(this.heading, Math.atan2(oh.y - head.y, oh.x - head.x)) * 0.03 * (1 - dd / (this.len * 1.3));
    }
    this.turn += (angleDiff(this.heading, desired) * 0.05 + steer - this.turn) * 0.2;
    this.turn = Math.max(-0.045, Math.min(0.045, this.turn));
    this.heading += this.turn * dt;

    // swim: the head moves, the tail wiggles more as it turns or speeds up
    var sp = this.speed * dt;
    head.x += Math.cos(this.heading) * sp;
    head.y += Math.sin(this.heading) * sp;
    this.trail(dt);
  };

  // the body follows wherever the head goes
  Koi.prototype.trail = function (dt) {
    this.phase += (0.05 + this.speed * 0.06) * dt;
    for (var i = 1; i < this.n; i++) {
      var a = this.pts[i - 1], b = this.pts[i];
      var ang = Math.atan2(a.y - b.y, a.x - b.x);
      // a travelling wave down the body
      var wave = Math.sin(this.phase - i * 0.55) * 0.045 * (i / this.n) * (0.6 + this.speed);
      ang += wave;
      b.x = a.x - Math.cos(ang) * this.seg;
      b.y = a.y - Math.sin(ang) * this.seg;
    }
  };

  // put the koi somewhere, stretched out straight
  Koi.prototype.place = function (x, y, heading) {
    this.heading = heading;
    for (var i = 0; i < this.n; i++) {
      this.pts[i].x = x - Math.cos(heading) * this.seg * i;
      this.pts[i].y = y - Math.sin(heading) * this.seg * i;
    }
  };

  // swim towards a point with a limited turning circle; returns the distance left
  Koi.prototype.swimTo = function (x, y, px, radius) {
    var head = this.pts[0], max = px / radius;
    var d = angleDiff(this.heading, Math.atan2(y - head.y, x - head.x));
    this.heading += Math.max(-max, Math.min(max, d));
    head.x += Math.cos(this.heading) * px;
    head.y += Math.sin(this.heading) * px;
    return Math.hypot(x - head.x, y - head.y);
  };

  // left/right outline points around the spine
  Koi.prototype.outline = function () {
    var L = [], R = [];
    for (var i = 0; i < this.n; i++) {
      var a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(this.n - 1, i + 1)];
      var ang = Math.atan2(a.y - b.y, a.x - b.x) + Math.PI / 2;
      var w = this.width(i), p = this.pts[i];
      L.push({ x: p.x + Math.cos(ang) * w, y: p.y + Math.sin(ang) * w });
      R.push({ x: p.x - Math.cos(ang) * w, y: p.y - Math.sin(ang) * w });
    }
    return { L: L, R: R };
  };

  function smoothPath(ctx, pts, closed) {
    ctx.moveTo((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
    for (var i = 1; i < pts.length - (closed ? 0 : 1); i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
  }

  Koi.prototype.bodyPath = function (ctx, o) {
    var head = this.pts[0], nb = this.pts[1];
    var hAng = Math.atan2(head.y - nb.y, head.x - nb.x);
    var ring = [];
    for (var i = this.n - 1; i >= 0; i--) ring.push(o.L[i]);
    // rounded snout
    var w0 = this.width(0);
    for (var s = 1; s < 6; s++) {
      var a = hAng + Math.PI / 2 - (s / 6) * Math.PI;
      ring.push({ x: head.x + Math.cos(a) * w0 + Math.cos(hAng) * w0 * 0.55 * Math.sin((s / 6) * Math.PI), y: head.y + Math.sin(a) * w0 + Math.sin(hAng) * w0 * 0.55 * Math.sin((s / 6) * Math.PI) });
    }
    for (var j = 0; j < this.n; j++) ring.push(o.R[j]);
    ctx.beginPath();
    smoothPath(ctx, ring, true);
    ctx.closePath();
  };

  // a translucent fin, drawn as a soft leaf from (x,y) along angle a
  function fin(ctx, x, y, a, len, wid, fill, rays) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.3, -wid, len * 0.85, -wid * 0.9, len, -wid * 0.15);
    ctx.bezierCurveTo(len * 0.95, wid * 0.35, len * 0.4, wid * 0.45, 0, 0);
    ctx.fillStyle = fill; ctx.fill();
    if (rays) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.6;
      for (var r = 1; r < 5; r++) {
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len * 0.5, -wid * 0.55 + r * wid * 0.12, len * (0.92 - r * 0.04), -wid * 0.45 + r * wid * 0.16);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  Koi.prototype.draw = function (ctx, time) {
    var v = this.variety, o = this.outline(), P = this.pts, n = this.n;
    var dir = function (i) { var a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; return Math.atan2(a.y - b.y, a.x - b.x); };
    var flutter = Math.sin(this.phase * 0.9) * 0.18;

    // pectoral fins (big, see-through, near the head)
    var pi = 3, pa = dir(pi), pw = this.width(pi);
    var px = P[pi].x, py = P[pi].y;
    fin(ctx, px + Math.cos(pa + Math.PI / 2) * pw * 0.7, py + Math.sin(pa + Math.PI / 2) * pw * 0.7, pa + Math.PI * 0.72 + flutter, this.maxW * 2.0, this.maxW * 0.75, v.fin, true);
    fin(ctx, px - Math.cos(pa + Math.PI / 2) * pw * 0.7, py - Math.sin(pa + Math.PI / 2) * pw * 0.7, pa - Math.PI * 0.72 - flutter, this.maxW * 2.0, -this.maxW * 0.75, v.fin, true);
    // pelvic fins (smaller, mid body)
    var vi = 7, va = dir(vi), vw = this.width(vi);
    fin(ctx, P[vi].x + Math.cos(va + Math.PI / 2) * vw * 0.6, P[vi].y + Math.sin(va + Math.PI / 2) * vw * 0.6, va + Math.PI * 0.8 - flutter * 0.6, this.maxW * 1.05, this.maxW * 0.4, v.fin, false);
    fin(ctx, P[vi].x - Math.cos(va + Math.PI / 2) * vw * 0.6, P[vi].y - Math.sin(va + Math.PI / 2) * vw * 0.6, va - Math.PI * 0.8 + flutter * 0.6, this.maxW * 1.05, -this.maxW * 0.4, v.fin, false);

    // tail fin: two flowing lobes that lag behind the tail base
    var tb = P[n - 1], ta = dir(n - 1) + Math.PI + Math.sin(this.phase - 1.2) * 0.35;
    var tl = this.maxW * 2.6;
    ctx.save();
    ctx.translate(tb.x, tb.y); ctx.rotate(ta);
    ctx.beginPath();
    ctx.moveTo(0, -this.maxW * 0.18);
    ctx.bezierCurveTo(tl * 0.35, -this.maxW * 0.5, tl * 0.75, -this.maxW * 1.35, tl, -this.maxW * 1.15);
    ctx.quadraticCurveTo(tl * 0.62, -this.maxW * 0.2, tl * 0.7, 0);
    ctx.quadraticCurveTo(tl * 0.62, this.maxW * 0.2, tl, this.maxW * 1.15);
    ctx.bezierCurveTo(tl * 0.75, this.maxW * 1.35, tl * 0.35, this.maxW * 0.5, 0, this.maxW * 0.18);
    ctx.closePath();
    ctx.fillStyle = v.fin; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 0.6;
    for (var r = -3; r <= 3; r++) {
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(tl * 0.5, r * this.maxW * 0.15, tl * 0.92, r * this.maxW * 0.34); ctx.stroke();
    }
    ctx.restore();

    // body
    ctx.save();
    this.bodyPath(ctx, o);
    ctx.fillStyle = v.base; ctx.fill();
    ctx.clip();
    if (v.metallic) {
      var hx = P[2].x, hy = P[2].y;
      var g = ctx.createRadialGradient(hx, hy, 1, hx, hy, this.len * 0.9);
      g.addColorStop(0, '#ffe7a8'); g.addColorStop(0.5, '#eaa63c'); g.addColorStop(1, '#b8701f');
      ctx.fillStyle = g; ctx.fillRect(hx - this.len, hy - this.len, this.len * 2, this.len * 2);
    }
    // pattern blobs, slightly irregular
    for (var bI = 0; bI < v.blobs.length; bI++) {
      var bl = v.blobs[bI], idx = bl.t * (n - 1), i0 = Math.floor(idx), f = idx - i0;
      var A = P[i0], B = P[Math.min(n - 1, i0 + 1)];
      var bx = A.x + (B.x - A.x) * f, by = A.y + (B.y - A.y) * f;
      var ba = dir(i0) + Math.PI / 2, bw = this.width(i0);
      bx += Math.cos(ba) * bl.side * bw; by += Math.sin(ba) * bl.side * bw;
      ctx.fillStyle = bl.c;
      var rr = bl.r * this.maxW, ring = [], da = dir(i0);
      for (var q = 0; q < 14; q++) {
        var qa = (q / 14) * TAU, wob = 1 + 0.16 * Math.sin(qa * 3 + bI * 1.7) + 0.08 * Math.sin(qa * 5 + bI);
        var lx = Math.cos(qa) * rr * wob * 1.35, ly = Math.sin(qa) * rr * wob * 0.95;
        ring.push({ x: bx + lx * Math.cos(da) - ly * Math.sin(da), y: by + lx * Math.sin(da) + ly * Math.cos(da) });
      }
      ctx.beginPath(); smoothPath(ctx, ring, true); ctx.closePath(); ctx.fill();
    }
    // light from above: a soft highlight down the spine, darker flanks
    var hd = P[0], tl2 = P[n - 1];
    var sg = ctx.createLinearGradient(hd.x, hd.y, tl2.x, tl2.y);
    sg.addColorStop(0, 'rgba(255,255,255,0.10)'); sg.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = sg; ctx.fillRect(Math.min(hd.x, tl2.x) - this.len, Math.min(hd.y, tl2.y) - this.len, this.len * 3, this.len * 3);
    ctx.lineWidth = this.maxW * 0.5; ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(P[1].x, P[1].y); for (var s = 2; s < n - 2; s++) ctx.lineTo(P[s].x, P[s].y); ctx.stroke();
    ctx.restore();
    // body edge
    this.bodyPath(ctx, o);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 0.8; ctx.stroke();

    // dorsal ridge
    ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(P[3].x, P[3].y); for (var d = 4; d < 10; d++) ctx.lineTo(P[d].x, P[d].y); ctx.stroke();

    // eyes
    var ea = dir(0), ew = this.width(0) * 0.62;
    var ex = P[0].x + Math.cos(ea) * this.seg * 0.35, ey = P[0].y + Math.sin(ea) * this.seg * 0.35;
    ctx.fillStyle = '#121212';
    [1, -1].forEach(function (sgn) {
      ctx.beginPath();
      ctx.arc(ex + Math.cos(ea + Math.PI / 2) * ew * sgn, ey + Math.sin(ea + Math.PI / 2) * ew * sgn, Math.max(1.2, this.maxW * 0.1), 0, TAU);
      ctx.fill();
    }, this);
  };

  // shadow on the pond floor
  Koi.prototype.drawShadow = function (ctx, dx, dy) {
    var o = this.outline();
    ctx.save(); ctx.translate(dx, dy);
    this.bodyPath(ctx, o);
    ctx.fillStyle = 'rgba(2,12,28,0.38)'; ctx.fill();
    ctx.restore();
  };

  Koi.prototype.bbox = function () {
    var o = this.outline(), xs = [], ys = [], pts = o.L.concat(o.R);
    var tb = this.pts[this.n - 1], ta = Math.atan2(tb.y - this.pts[this.n - 2].y, tb.x - this.pts[this.n - 2].x);
    // tips of the tail and the front fins, so the box can sit tight around the fish
    var f = this.pts[3], fa = Math.atan2(this.pts[2].y - this.pts[4].y, this.pts[2].x - this.pts[4].x), m = this.maxW;
    [-1, 1].forEach(function (s) {
      pts.push({ x: tb.x + Math.cos(ta + s * 0.42) * m * 2.8, y: tb.y + Math.sin(ta + s * 0.42) * m * 2.8 });
      pts.push({ x: f.x + Math.cos(fa + s * 2.0) * m * 2.3, y: f.y + Math.sin(fa + s * 2.0) * m * 2.3 });
    });
    pts.push({ x: this.pts[0].x + Math.cos(fa) * m * 0.8, y: this.pts[0].y + Math.sin(fa) * m * 0.8 });
    for (var i = 0; i < pts.length; i++) { xs.push(pts[i].x); ys.push(pts[i].y); }
    var pad = 1;
    return { x: Math.min.apply(null, xs) - pad, y: Math.min.apply(null, ys) - pad, x2: Math.max.apply(null, xs) + pad, y2: Math.max.apply(null, ys) + pad };
  };

  // ---------------------------------------------------------------
  // The pond: koi are drawn onto a hidden "floor" canvas, then a WebGL
  // pass bends that picture through a simulated water surface
  // (a 2D wave equation on a coarse grid) and adds glints of light.
  // Lily pads and the detector boxes sit on a canvas above the water.
  // ---------------------------------------------------------------
  var VERT = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2((p.x+1.0)*0.5,(1.0-p.y)*0.5);gl_Position=vec4(p,0.0,1.0);}';
  var FRAG = [
    'precision mediump float;',
    'uniform sampler2D scene;uniform sampler2D height;uniform vec2 texel;varying vec2 uv;',
    'float h(vec2 o){return texture2D(height,uv+o).r*2.0-1.0;}',
    'void main(){',
    '  vec2 g=vec2(h(vec2(texel.x,0.0))-h(vec2(-texel.x,0.0)),h(vec2(0.0,texel.y))-h(vec2(0.0,-texel.y)));',
    '  vec3 n=normalize(vec3(-g*6.0,1.0));',
    '  vec3 col=texture2D(scene,uv+g*0.045).rgb;',
    '  vec3 L=normalize(vec3(-0.45,-0.55,1.0));',
    '  float spec=pow(max(dot(reflect(-L,n),vec3(0.0,0.0,1.0)),0.0),60.0);',
    '  col+=vec3(0.75,0.88,1.0)*spec*0.55;',
    '  col+=vec3(0.06,0.10,0.16)*clamp(length(g)*10.0,0.0,1.0);',
    '  gl_FragColor=vec4(col,1.0);',
    '}'
  ].join('\n');

  function Pond(glCanvas, topCanvas, opts) {
    opts = opts || {};
    this.glCanvas = glCanvas;
    this.top = topCanvas;
    this.tctx = topCanvas.getContext('2d');
    this.floor = document.createElement('canvas');
    this.fctx = this.floor.getContext('2d');
    this.koi = [];
    this.food = [];
    this.pads = [];
    this.game = opts.game || null;       // the "Feed the koi" game plugs in here
    this.boxes = opts.boxes !== false && !this.game;
    this.still = !!opts.still;
    this.time = 0;
    this.frame = 0;
    this.cell = 4;
    this.initGL();
    this.resize();
    var kinds = this.game ? [] : ['kohaku', 'showa', 'ogon', 'tancho', 'sanke'].slice(0, this.w < 700 ? 3 : 5);
    for (var k = 0; k < kinds.length; k++) {
      this.koi.push(new Koi(this, kinds[k], rand(110, 150) * Math.min(this.w < 700 ? 0.7 : 1, this.h / 720)));
      this.koi[k].home = 0.12 + 0.76 * k / Math.max(1, kinds.length - 1);
    }
    var self = this, lastDrop = 0;
    topCanvas.addEventListener('pointermove', function (e) {
      var r = topCanvas.getBoundingClientRect(), now = performance.now();
      if (now - lastDrop < 30) return;
      lastDrop = now;
      self.drop(e.clientX - r.left, e.clientY - r.top, 0.35, 2);
    });
    topCanvas.addEventListener('pointerdown', function (e) {
      var r = topCanvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      if (self.game) self.game.tap(x, y); else self.feed(x, y);
    });
    if (opts.warmup) for (var w = 0; w < opts.warmup; w++) this.step(1, true);
  }

  Pond.prototype.initGL = function () {
    var gl = this.glCanvas.getContext('webgl', { premultipliedAlpha: false, antialias: false });
    if (!gl) { this.gl = null; return; }
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.gl = null; return; }
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    function tex(unit) {
      var t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    this.sceneTex = tex(0);
    this.heightTex = tex(1);
    gl.uniform1i(gl.getUniformLocation(prog, 'scene'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'height'), 1);
    this.uTexel = gl.getUniformLocation(prog, 'texel');
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.gl = gl;
  };

  Pond.prototype.resize = function () {
    var r = this.top.getBoundingClientRect(), dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.w = Math.max(300, r.width); this.h = Math.max(200, r.height);
    var cw = Math.round(this.w * dpr), ch = Math.round(this.h * dpr);
    [this.glCanvas, this.top, this.floor].forEach(function (c) { c.width = cw; c.height = ch; });
    this.tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the water surface grid
    this.gw = Math.ceil(this.w / this.cell) + 2;
    this.gh = Math.ceil(this.h / this.cell) + 2;
    this.h1 = new Float32Array(this.gw * this.gh);
    this.h2 = new Float32Array(this.gw * this.gh);
    this.hb = new Uint8Array(this.gw * this.gh);
    if (this.gl) {
      this.gl.viewport(0, 0, cw, ch);
      this.gl.uniform2f(this.uTexel, 1 / this.gw, 1 / this.gh);
    }
    this.makePads();
  };

  Pond.prototype.makePads = function () {
    var w = this.w, h = this.h;
    if (this.game) { this.pads = []; return; }
    this.pads = [
      { x: w * 0.84, y: h * 0.15, r: 44, a: 0.6, flower: true }, { x: w * 0.93, y: h * 0.30, r: 32, a: 2.2 },
      { x: w * 0.76, y: h * 0.05, r: 26, a: 4.1 }, { x: w * 0.09, y: h * 0.92, r: 48, a: 1.2 },
      { x: w * 0.02, y: h * 0.77, r: 30, a: 3.3 }, { x: w * 0.97, y: h * 0.90, r: 38, a: 5.2 }
    ];
  };

  // push the surface down in a soft circle (a drop, a finger, a fish)
  Pond.prototype.drop = function (x, y, amp, rad) {
    var gx = Math.round(x / this.cell) + 1, gy = Math.round(y / this.cell) + 1, gw = this.gw;
    for (var j = -rad; j <= rad; j++) for (var i = -rad; i <= rad; i++) {
      var d = Math.sqrt(i * i + j * j); if (d > rad) continue;
      var xx = gx + i, yy = gy + j; if (xx < 1 || yy < 1 || xx >= gw - 1 || yy >= this.gh - 1) continue;
      this.h1[yy * gw + xx] -= amp * (0.5 + 0.5 * Math.cos(Math.PI * d / (rad + 0.001)));
    }
  };

  Pond.prototype.feed = function (x, y) {
    for (var i = 0; i < 4; i++) this.food.push({ x: x + rand(-14, 14), y: y + rand(-14, 14), life: 1 });
    this.drop(x, y, 1.6, 5);
  };

  Pond.prototype.waves = function () {
    var a = this.h1, b = this.h2, gw = this.gw, gh = this.gh;
    for (var y = 1; y < gh - 1; y++) {
      var row = y * gw;
      for (var x = 1; x < gw - 1; x++) {
        var i = row + x;
        b[i] = ((a[i - 1] + a[i + 1] + a[i - gw] + a[i + gw]) * 0.5 - b[i]) * 0.984;
      }
    }
    this.h1 = b; this.h2 = a;
  };

  Pond.prototype.step = function (dt, quiet) {
    this.time += dt; this.frame++;
    for (var i = 0; i < this.koi.length; i++) {
      var k = this.koi[i];
      if (this.game) this.game.update(k, dt); else k.update(dt, this.time);
      // a faint wake from each fish swimming near the surface
      if (!quiet && k.speed > 0.2 && this.frame % 5 === i % 5) this.drop(k.pts[1].x, k.pts[1].y, 0.06 + k.speed * 0.06, 2);
    }
    this.food = this.food.filter(function (f) { f.life -= 0.0008 * dt; return !f.eaten && f.life > 0; });
    if (!quiet) {
      if (Math.random() < 0.006 * dt) this.drop(rand(0, this.w), rand(0, this.h), rand(0.3, 0.7), 2);
      this.waves();
    }
  };

  Pond.prototype.drawFloor = function () {
    var c = this.fctx, w = this.w, h = this.h, t = this.time;
    // dark water over a deep navy floor
    var g = c.createRadialGradient(w * 0.6, h * 0.38, 10, w * 0.55, h * 0.5, Math.max(w, h) * 0.8);
    g.addColorStop(0, '#12304d'); g.addColorStop(0.5, '#0b1d33'); g.addColorStop(1, '#040a14');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // soft caustic light moving on the floor
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 7; k++) {
      var cx = (w * (0.1 + 0.13 * k) + Math.sin(t * 0.004 + k) * 60) % w, cy = h * (0.25 + 0.5 * ((k * 0.37) % 1)) + Math.cos(t * 0.003 + k * 2) * 40;
      var cg = c.createRadialGradient(cx, cy, 0, cx, cy, 150);
      cg.addColorStop(0, 'rgba(110,170,220,0.06)'); cg.addColorStop(1, 'rgba(110,170,220,0)');
      c.fillStyle = cg; c.fillRect(cx - 150, cy - 150, 300, 300);
    }
    c.restore();
    if (this.game) this.game.floor(c, w, h, t);
    for (var s = 0; s < this.koi.length; s++) { c.globalAlpha = this.koi[s].alpha; this.koi[s].drawShadow(c, 12, 16); }
    for (var i = 0; i < this.koi.length; i++) { c.globalAlpha = this.koi[i].alpha; this.koi[i].draw(c, t); }
    c.globalAlpha = 1;
    // a faint layer of water between the viewer and the fish
    c.fillStyle = 'rgba(8,24,44,0.14)'; c.fillRect(0, 0, w, h);
  };

  Pond.prototype.drawSurface = function () {
    var gl = this.gl;
    if (!gl) { // no WebGL: show the floor as is
      this.tctx.drawImage(this.floor, 0, 0, this.w, this.h);
      return;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.floor);
    var hb = this.hb, h1 = this.h1;
    for (var i = 0; i < hb.length; i++) {
      var v = h1[i] * 0.5 + 0.5; hb[i] = v < 0 ? 0 : v > 1 ? 255 : (v * 255) | 0;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, this.gw, this.gh, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, hb);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  Pond.prototype.drawTop = function () {
    var c = this.tctx, w = this.w, h = this.h, t = this.time;
    c.clearRect(0, 0, w, h);
    if (!this.gl) this.drawSurface();
    // food floats on the surface
    c.fillStyle = '#c88a4a';
    this.food.forEach(function (f) { c.globalAlpha = Math.min(1, f.life * 2); c.beginPath(); c.arc(f.x, f.y, 2.6, 0, TAU); c.fill(); });
    c.globalAlpha = 1;
    // lily pads
    this.pads.forEach(function (p) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.a + Math.sin(t * 0.002 + p.a) * 0.03);
      c.fillStyle = 'rgba(0,4,10,0.45)'; c.beginPath(); c.arc(8, 10, p.r, 0.25, TAU - 0.25); c.lineTo(8, 10); c.fill();
      var lg = c.createRadialGradient(-p.r * 0.3, -p.r * 0.3, 2, 0, 0, p.r);
      lg.addColorStop(0, '#5f8a48'); lg.addColorStop(1, '#2f5528');
      c.fillStyle = lg; c.beginPath(); c.arc(0, 0, p.r, 0.25, TAU - 0.25); c.lineTo(0, 0); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(20,45,18,0.55)'; c.lineWidth = 0.8;
      for (var v = 0; v < 7; v++) { var va = 0.5 + v * 0.8; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(va) * p.r * 0.9, Math.sin(va) * p.r * 0.9); c.stroke(); }
      if (p.flower) {
        for (var q = 0; q < 8; q++) { c.fillStyle = q % 2 ? '#f0c3cf' : '#f6dbe2'; c.beginPath(); c.ellipse(Math.cos(q * 0.785) * 8, Math.sin(q * 0.785) * 8, 9, 4.5, q * 0.785, 0, TAU); c.fill(); }
        c.fillStyle = '#f1d57a'; c.beginPath(); c.arc(0, 0, 4.5, 0, TAU); c.fill();
      }
      c.restore();
    });
    if (this.game) this.game.surface(c, w, h, t);
    // detector boxes
    if (this.boxes) {
      c.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
      for (var b = 0; b < this.koi.length; b++) {
        var k2 = this.koi[b], bb = k2.bbox();
        if (bb.x2 < 0 || bb.y2 < 0 || bb.x > w || bb.y > h) continue;
        var conf = Math.min(0.99, k2.conf + Math.sin(t * 0.01 + b) * 0.015);
        var label = k2.name + ' ' + conf.toFixed(2);
        c.strokeStyle = 'rgba(159,211,245,0.85)'; c.lineWidth = 1; c.strokeRect(bb.x, bb.y, bb.x2 - bb.x, bb.y2 - bb.y);
        var tw = c.measureText(label).width + 6;
        c.fillStyle = 'rgba(159,211,245,0.9)'; c.fillRect(bb.x - 0.5, bb.y - 12, tw, 12);
        c.fillStyle = '#04101e'; c.fillText(label, bb.x + 2.5, bb.y - 3);
      }
    }
  };

  Pond.prototype.render = function () { this.drawFloor(); this.drawSurface(); this.drawTop(); };

  Pond.prototype.start = function () {
    var self = this, last = performance.now();
    if (this.still) { this.render(); return; }
    function frame(now) {
      var dt = Math.min(3, (now - last) / 16.67); last = now;
      if (!self.paused) { self.step(dt); self.render(); }
      self.raf = requestAnimationFrame(frame);
    }
    this.raf = requestAnimationFrame(frame);
  };
  Pond.prototype.stop = function () { cancelAnimationFrame(this.raf); };

  Pond.Koi = Koi;
  global.KoiPond = Pond;
})(typeof window !== 'undefined' ? window : this);
