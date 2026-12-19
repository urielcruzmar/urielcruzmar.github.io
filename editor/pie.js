/* Play-In-Editor demo: a side-view level that visualises what a traversal sensing plugin returns.
   A "scan" runs about 10 times a second from the pawn: horizontal traces, ledge height / depth / landing floor,
   overhang clearance, gaps. Debug drawing shows every measurement. E triggers a vault or mantle with a warp target.
   Units are centimetres. This is a self-contained 2D visualisation, not the plugin itself. */
window.TraversalDemo = (function () {
  'use strict';

  var G = 2200, JUMP = 730, SPEED = 380, SLIDE = 210;
  var STAND = 180, CROUCH = 80, HALF = 22, RANGE = 150, MAX_REACH = 230;

  var SOLIDS = [
    { x0: -800, x1: 3300, y0: -1000, y1: 0, t: 'ground' },
    { x0: 3550, x1: 7200, y0: -1000, y1: 0, t: 'ground' },
    { x0: 450, x1: 650, y0: 0, y1: 40, t: 'plat', label: 'Curb' },
    { x0: 1000, x1: 1260, y0: 0, y1: 95, t: 'plat', label: 'Crate' },
    { x0: 1650, x1: 1770, y0: 0, y1: 140, t: 'plat', label: 'Wall' },
    { x0: 2150, x1: 2450, y0: 0, y1: 210, t: 'plat', label: 'Platform' },
    { x0: 2800, x1: 3000, y0: 0, y1: 320, t: 'plat', label: 'Tower' },
    { x0: 4150, x1: 4550, y0: 85, y1: 125, t: 'beam', label: 'Pipe' },
    { x0: 5100, x1: 5420, y0: 0, y1: 180, t: 'plat', label: 'Ledge' }
  ];
  var SIGNS = [
    { x: 120, t: 'A/D move · Space jump · S slide · E traverse' },
    { x: 550, t: 'Curb · 40 cm' }, { x: 1130, t: 'Crate · 95 cm' }, { x: 1710, t: 'Wall · 140 cm' },
    { x: 2300, t: 'Platform · 210 cm' }, { x: 2900, t: 'Tower · 320 cm (too high)' },
    { x: 3425, t: 'Pit · 250 cm' }, { x: 4350, t: 'Low pipe · slide under' }, { x: 5260, t: 'Last ledge' },
    { x: 5900, t: 'End of level. Thanks for playing! Try "email" in the console.' }
  ];

  function create(opts) {
    var keys = {};
    var p, last, scanT, msg, msgT, time, safeX, exitFlash;
    var inst = { active: false };

    function reset(x) {
      p = { x: x == null ? 200 : x, y: 0, vx: 0, vy: 0, face: 1, onGround: true, crouch: false, warp: null, camX: x == null ? 200 : x };
      last = null; scanT = 0; msg = ''; msgT = 0; safeX = p.x; exitFlash = 0;
    }
    function height() { return p.crouch ? CROUCH : STAND; }
    function say(t) { msg = t; msgT = 1.8; }

    function overlaps(s, x, y, h) {
      return x - HALF < s.x1 && x + HALF > s.x0 && y < s.y1 - 0.01 && y + h > s.y0 + 0.01;
    }
    function canStand() {
      for (var i = 0; i < SOLIDS.length; i++) if (overlaps(SOLIDS[i], p.x, p.y, STAND)) return false;
      return true;
    }
    function surfaceAt(x, below) {
      var best = -Infinity;
      for (var i = 0; i < SOLIDS.length; i++) {
        var s = SOLIDS[i];
        if (x >= s.x0 && x <= s.x1 && s.y1 <= below + 0.5 && s.y1 > best) best = s.y1;
      }
      return best;
    }

    /* ── the sensing query ── */
    function scan() {
      var d = p.face, frontX = p.x + d * HALF, feet = p.y, tr = 0;
      var rays = [], nearest = null;
      [30, 70, 110, 150, 190, 230, 270].forEach(function (h) {
        var z = feet + h, hit = null, hd = 1e9;
        SOLIDS.forEach(function (s) {
          if (s.t === 'ground' || z < s.y0 || z > s.y1) return;
          var dist = d > 0 ? s.x0 - frontX : frontX - s.x1;
          if (dist >= -2 && dist <= RANGE && dist < hd) { hd = dist; hit = s; }
        });
        tr++;
        rays.push({ z: z, hit: hit, dist: hd, x: frontX, d: d });
        if (hit && (!nearest || hd < nearest.dist)) nearest = { s: hit, dist: hd };
      });
      var res = { airborne: !p.onGround, rays: rays, ledge: null, overhang: null, gap: null, traces: 0, face: d };
      if (nearest) {
        var s = nearest.s;
        if (s.t === 'beam') {
          var clearance = s.y0 - feet;
          res.overhang = { s: s, clearance: clearance, start: nearest.dist, length: s.x1 - s.x0, canSlide: clearance >= CROUCH + 5, x: d > 0 ? s.x0 : s.x1 };
          tr += 2;
        } else {
          var top = s.y1, depth = s.x1 - s.x0;
          var landX = d > 0 ? s.x1 + 30 : s.x0 - 30;
          var landY = surfaceAt(landX, top - 1);
          res.ledge = {
            s: s, height: top - feet, depth: depth, top: top, dist: nearest.dist,
            type: top - feet <= MAX_REACH ? 'Reachable' : 'Unreachable',
            frontX: d > 0 ? s.x0 : s.x1, backX: d > 0 ? s.x1 : s.x0,
            landX: landX, landY: landY, drop: isFinite(landY) ? top - landY : null
          };
          tr += 5;
        }
      }
      if (!nearest && p.onGround) {
        var support = surfaceAt(p.x, feet + 1), lip = null, far = null, k;
        for (k = 1; k <= 10; k++) {
          var x = frontX + d * k * 40, sf = surfaceAt(x, feet + 1);
          tr++;
          if (lip == null && !isFinite(sf)) lip = { x: frontX + d * (k - 1) * 40, k: k };
          else if (lip != null && isFinite(sf)) { far = { x: x, y: sf }; break; }
        }
        if (lip) {
          /* refine the sampled edges to the exact geometry */
          var under = null, i2, sd;
          for (i2 = 0; i2 < SOLIDS.length; i2++) { sd = SOLIDS[i2]; if (p.x >= sd.x0 && p.x <= sd.x1 && sd.y1 === support) under = sd; }
          var lipX = under ? (d > 0 ? under.x1 : under.x0) : lip.x, farSolid = null;
          for (i2 = 0; i2 < SOLIDS.length; i2++) {
            sd = SOLIDS[i2];
            if (d > 0 ? sd.x0 >= lipX - 0.5 : sd.x1 <= lipX + 0.5) {
              if (!farSolid || (d > 0 ? sd.x0 < farSolid.x0 : sd.x1 > farSolid.x1)) farSolid = sd;
            }
          }
          if (far && farSolid) {
            var farX = d > 0 ? farSolid.x0 : farSolid.x1;
            res.gap = { lipX: lipX, farX: farX, width: Math.abs(farX - lipX), rise: farSolid.y1 - support, y: support };
          } else res.gap = { lipX: lipX, farX: null, width: null, rise: null, y: support, bottomless: true };
        }
      }
      res.traces = tr;
      return res;
    }

    function startWarp(kind, tx, ty) {
      p.warp = { t: 0, dur: kind === 'Vault' ? 0.5 : 0.42, sx: p.x, sy: p.y, tx: tx, ty: ty, kind: kind };
      p.vx = 0; p.vy = 0;
      if (opts.log) opts.log('LogTraversal', kind + ' started. Warp target (' + Math.round(tx) + ', ' + Math.round(ty) + ') cm');
    }
    function interact() {
      if (p.warp || !last) return;
      var r = last, d = p.face;
      if (r.ledge && r.ledge.dist <= 120) {
        var l = r.ledge;
        if (l.type !== 'Reachable') { say('Unreachable: ' + Math.round(l.height) + ' cm is too high'); return; }
        var kind = l.height <= 110 && l.depth <= 200 ? 'Vault' : 'Mantle';
        if (kind === 'Vault') startWarp('Vault', l.backX + d * 40, isFinite(l.landY) ? l.landY : l.top);
        else startWarp('Mantle', l.frontX + d * 28, l.top);
        say(kind + ' · ' + Math.round(l.height) + ' cm');
      } else if (r.overhang) say(r.overhang.canSlide ? 'Overhang: hold S to slide under' : 'Overhang too low');
      else say('Nothing to traverse here');
    }

    function respawn() {
      var x = Math.max(200, safeX - 120);
      p.x = x; p.y = 0; p.vx = 0; p.vy = 0; p.onGround = true; p.warp = null; p.crouch = false;
      say('Fell into the pit. Respawned.');
    }

    inst.update = function (dt) {
      if (!inst.active) return;
      dt = Math.min(dt, 0.05);
      time = (time || 0) + dt;
      if (msgT > 0) msgT -= dt;
      if (p.warp) {
        var w = p.warp; w.t += dt;
        var u = Math.min(1, w.t / w.dur), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        var arc = Math.sin(Math.PI * u) * (w.kind === 'Vault' ? 70 : 35);
        p.x = w.sx + (w.tx - w.sx) * e;
        p.y = w.sy + (w.ty - w.sy) * e + arc;
        if (u >= 1) { p.x = w.tx; p.y = w.ty; p.vy = 0; p.onGround = true; p.warp = null; }
      } else {
        var dir = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0);
        if (dir) p.face = dir;
        var wantCrouch = !!(keys.s || keys.ArrowDown) && p.onGround;
        if (wantCrouch) p.crouch = true;
        else if (p.crouch && canStand()) p.crouch = false;
        var spd = p.crouch ? SLIDE : SPEED;
        p.vx = dir * spd;
        if ((keys[' '] || keys.ArrowUp || keys.w) && p.onGround && !p.crouch) { p.vy = JUMP; p.onGround = false; }
        p.vy -= G * dt;
        var h = height(), i, s;
        p.x += p.vx * dt;
        for (i = 0; i < SOLIDS.length; i++) {
          s = SOLIDS[i];
          if (overlaps(s, p.x, p.y, h)) p.x = p.vx > 0 ? s.x0 - HALF : s.x1 + HALF;
        }
        p.y += p.vy * dt;
        p.onGround = false;
        for (i = 0; i < SOLIDS.length; i++) {
          s = SOLIDS[i];
          if (overlaps(s, p.x, p.y, h)) {
            if (p.vy <= 0) { p.y = s.y1; p.vy = 0; p.onGround = true; }
            else { p.y = s.y0 - h; p.vy = 0; }
          }
        }
        if (p.onGround && p.x > 150) safeX = p.x;
        if (p.y < -700) respawn();
      }
      p.camX += (p.x + p.face * 140 - p.camX) * Math.min(1, dt * 4);
      scanT -= dt;
      if (scanT <= 0) { scanT = 0.1; last = scan(); }
    };

    inst.key = function (k, down) {
      keys[k] = down;
      if (down && (k === 'e' || k === 'E')) interact();
      if (down && (k === 'r' || k === 'R')) { reset(200); say('Restarted'); }
    };

    inst.draw = function (g, W, H, flags) {
      var k = Math.min(1.5, H / 640), gy = H * 0.74;
      var camX = p.camX;
      function sx(x) { return (x - camX) * k + W / 2; }
      function sy(y) { return gy - y * k; }
      function label(t, x, y, col, align) {
        g.font = '11px "Cascadia Mono",Consolas,monospace';
        var wd = g.measureText(t).width + 8;
        var lx = align === 'center' ? x - wd / 2 : x;
        g.fillStyle = 'rgba(8,10,14,.82)'; g.fillRect(lx, y - 11, wd, 15);
        g.fillStyle = col || '#fff'; g.textAlign = 'left'; g.fillText(t, lx + 4, y);
      }
      var sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#12202f'); sky.addColorStop(1, '#223347');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      /* parallax grid */
      g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 1;
      for (var gx = -((camX * k * 0.5) % 80); gx < W; gx += 80) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, H); g.stroke(); }

      /* level */
      SOLIDS.forEach(function (s) {
        var x0 = sx(s.x0), x1 = sx(s.x1), y1 = sy(s.y1), y0 = s.t === 'ground' ? H + 10 : sy(s.y0);
        if (x1 < -10 || x0 > W + 10) return;
        g.fillStyle = s.t === 'ground' ? '#2d3441' : (s.t === 'beam' ? '#5a4a2e' : '#3b4251');
        g.fillRect(x0, y1, x1 - x0, y0 - y1);
        g.fillStyle = s.t === 'ground' ? '#4a5568' : (s.t === 'beam' ? '#8a7140' : '#59657c');
        g.fillRect(x0, y1, x1 - x0, 4);
        g.strokeStyle = 'rgba(255,255,255,.06)';
        for (var cx = Math.ceil(s.x0 / 100) * 100; cx < s.x1; cx += 100) { g.beginPath(); g.moveTo(sx(cx), y1); g.lineTo(sx(cx), Math.min(y0, H)); g.stroke(); }
        if (s.t !== 'ground') { g.strokeStyle = 'rgba(0,0,0,.5)'; g.strokeRect(x0, y1, x1 - x0, y0 - y1); }
      });
      /* ruler (every 100 cm) */
      g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '10px "Cascadia Mono",Consolas,monospace'; g.textAlign = 'left';
      for (var m = Math.floor((camX - W / 2 / k) / 200) * 200; m < camX + W / 2 / k; m += 200) {
        if (m < 0) continue;
        g.fillRect(sx(m), sy(0) + 3, 1, 6);
        g.fillText(m + '', sx(m) + 3, sy(0) + 16);
      }
      SIGNS.forEach(function (s) { if (sx(s.x) > -300 && sx(s.x) < W + 300) label(s.t, sx(s.x), sy(0) + 44, '#9fb4d0', 'center'); });

      /* player */
      var h = height(), px0 = sx(p.x - HALF), pw = HALF * 2 * k, py1 = sy(p.y + h), ph = h * k;
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(px0, sy(p.y) - 2, pw, 4);
      g.fillStyle = p.warp ? '#e8b64a' : '#5aa9ff';
      var rr = Math.min(pw / 2, 12);
      g.beginPath();
      g.moveTo(px0 + rr, py1); g.lineTo(px0 + pw - rr, py1); g.quadraticCurveTo(px0 + pw, py1, px0 + pw, py1 + rr);
      g.lineTo(px0 + pw, py1 + ph - rr); g.quadraticCurveTo(px0 + pw, py1 + ph, px0 + pw - rr, py1 + ph);
      g.lineTo(px0 + rr, py1 + ph); g.quadraticCurveTo(px0, py1 + ph, px0, py1 + ph - rr);
      g.lineTo(px0, py1 + rr); g.quadraticCurveTo(px0, py1, px0 + rr, py1); g.fill();
      g.fillStyle = '#0e1a2c';
      var ex = px0 + pw / 2 + p.face * pw * 0.22;
      g.fillRect(ex - 2, py1 + ph * 0.14, 5, 5);

      /* debug drawing */
      if (flags.debug && last) {
        var r = last, d = r.face, frontX = p.x + d * HALF;
        r.rays.forEach(function (ray) {
          var endX = ray.hit ? frontX + d * ray.dist : frontX + d * RANGE;
          g.strokeStyle = ray.hit ? 'rgba(255,90,90,.9)' : 'rgba(255,220,90,.55)';
          g.lineWidth = 1;
          g.beginPath(); g.moveTo(sx(frontX), sy(ray.z)); g.lineTo(sx(endX), sy(ray.z)); g.stroke();
          if (ray.hit) { g.fillStyle = '#ff5a5a'; g.fillRect(sx(endX) - 2, sy(ray.z) - 2, 5, 5); }
        });
        if (r.ledge) {
          var l = r.ledge;
          g.strokeStyle = '#46d76b'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(sx(l.frontX), sy(l.top)); g.lineTo(sx(l.backX), sy(l.top)); g.stroke();
          g.fillStyle = '#46d76b';
          [[l.frontX, l.top, 6], [l.backX, l.top, 5]].forEach(function (pt, i) {
            g.save(); g.translate(sx(pt[0]), sy(pt[1])); g.rotate(Math.PI / 4); g.fillStyle = i ? '#2fd0e8' : '#46d76b'; g.fillRect(-pt[2] / 2, -pt[2] / 2, pt[2], pt[2]); g.restore();
          });
          g.strokeStyle = '#46d76b'; g.setLineDash([4, 3]); g.lineWidth = 1;
          g.beginPath(); g.moveTo(sx(l.frontX), sy(p.y)); g.lineTo(sx(l.frontX), sy(l.top)); g.stroke(); g.setLineDash([]);
          label(Math.round(l.height) + ' cm', sx(l.frontX) + (d > 0 ? -58 : 8), sy(p.y + l.height / 2), '#46d76b');
          label('Depth ' + Math.round(l.depth) + ' cm', (sx(l.frontX) + sx(l.backX)) / 2, sy(l.top) - 10, '#2fd0e8', 'center');
          if (isFinite(l.landY)) {
            g.fillStyle = '#e05fbf'; g.fillRect(sx(l.landX) - 3, sy(l.landY) - 3, 6, 6);
            g.strokeStyle = '#e05fbf'; g.setLineDash([4, 3]);
            g.beginPath(); g.moveTo(sx(l.backX), sy(l.top)); g.lineTo(sx(l.backX), sy(l.landY)); g.stroke(); g.setLineDash([]);
            label('Drop ' + Math.round(l.drop) + ' cm', sx(l.backX) + 6, sy((l.top + l.landY) / 2), '#e05fbf');
          }
          label(l.type, sx(p.x) - 30, sy(p.y + h) - 26, l.type === 'Reachable' ? '#46d76b' : '#ff7b7f');
        }
        if (r.overhang) {
          var o = r.overhang;
          g.strokeStyle = '#f0a03c'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(sx(o.x), sy(p.y)); g.lineTo(sx(o.x), sy(o.s.y0)); g.stroke();
          label('Clearance ' + Math.round(o.clearance) + ' cm · ' + (o.canSlide ? 'can slide' : 'too low') + ' · starts ' + Math.round(o.start) + ' cm', sx(o.x) - 10, sy(o.s.y0) + 18, '#f0a03c', 'left');
        }
        if (r.gap) {
          var gp = r.gap;
          g.fillStyle = '#e8c14a'; g.fillRect(sx(gp.lipX) - 3, sy(gp.y) - 3, 6, 6);
          if (gp.farX != null) {
            g.fillRect(sx(gp.farX) - 3, sy(gp.y + gp.rise) - 3, 6, 6);
            g.strokeStyle = '#e8c14a'; g.lineWidth = 2;
            g.beginPath(); g.moveTo(sx(gp.lipX), sy(gp.y) - 12); g.lineTo(sx(gp.farX), sy(gp.y) - 12); g.stroke();
            label('Gap ' + Math.round(gp.width) + ' cm · rise ' + Math.round(gp.rise) + ' cm', (sx(gp.lipX) + sx(gp.farX)) / 2, sy(gp.y) - 22, '#e8c14a', 'center');
          } else label('Gap · bottomless', sx(gp.lipX), sy(gp.y) - 20, '#e8c14a');
        }
        if (p.warp) {
          g.strokeStyle = '#ff9d2e'; g.lineWidth = 2;
          g.beginPath(); g.arc(sx(p.warp.tx), sy(p.warp.ty), 9, 0, Math.PI * 2); g.stroke();
          label('Warp target', sx(p.warp.tx) + 12, sy(p.warp.ty) - 8, '#ff9d2e');
        }
        label('traces: ' + r.traces + (r.airborne ? ' · airborne' : ''), sx(p.x) - 30, sy(p.y + h) - 8, '#9fb4d0');
      }
      if (msgT > 0 && msg) label(msg, sx(p.x), sy(p.y + h) - 46, '#ffffff', 'center');

      /* HUD */
      g.textAlign = 'left';
      label('PIE · Traversal Sense demo', 14, 24, '#7ddf94');
      label('A/D move · Space jump · S slide · E traverse · R restart · Esc exit', 14, 44, '#9fb4d0');
      if (!flags.debug) label('Debug is off: type "showdebug traversal" in the console (~) or press T', 14, 64, '#e8c14a');
      if (flags.debug && last) {
        var L = last, lines = [
          'FScanResult',
          '  bAirborne    ' + L.airborne,
          '  Ledge.Type   ' + (L.ledge ? L.ledge.type : '—'),
          '  Ledge.Height ' + (L.ledge ? L.ledge.height.toFixed(0) + ' cm' : '—'),
          '  Ledge.Depth  ' + (L.ledge ? L.ledge.depth.toFixed(0) + ' cm' : '—'),
          '  Drop         ' + (L.ledge && L.ledge.drop != null ? L.ledge.drop.toFixed(0) + ' cm' : '—'),
          '  Overhang     ' + (L.overhang ? (L.overhang.canSlide ? 'slide ' : 'blocked ') + L.overhang.clearance.toFixed(0) + ' cm' : '—'),
          '  Gap          ' + (L.gap && L.gap.width != null ? L.gap.width.toFixed(0) + ' cm' : (L.gap ? 'bottomless' : '—')),
          '  TracesUsed   ' + L.traces
        ];
        var bx = W - 250, by = 14;
        g.fillStyle = 'rgba(8,10,14,.82)'; g.fillRect(bx, by, 236, lines.length * 16 + 10);
        g.font = '11px "Cascadia Mono",Consolas,monospace';
        lines.forEach(function (ln, i) { g.fillStyle = i ? '#cfd8e6' : '#7fb0e0'; g.fillText(ln, bx + 8, by + 18 + i * 16); });
      }
      if (p.x > 5800) label('Level complete', W / 2, 90, '#7ddf94', 'center');
    };

    inst.teleport = function (x, y) { p.x = x; p.y = y || 0; p.vy = 0; scanT = 0; };
    inst.pos = function () { return { x: Math.round(p.x), y: Math.round(p.y), ground: p.onGround, scan: last }; };
    inst.start = function () { reset(200); keys = {}; time = 0; inst.active = true; };
    inst.stop = function () { inst.active = false; keys = {}; };
    return inst;
  }

  return { create: create };
})();
