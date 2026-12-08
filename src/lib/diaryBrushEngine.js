/*
 * Brush engine — 두 가지 브러시
 *   1) cloud   : 몽글몽글한 구름(Fluff) 브러시 — 가장자리가 동글동글한 뭉게구름 라인
 *   2) outline : 외곽선 마커 브러시 — 두꺼운 둥근 선 + 테두리
 *
 * 각 브러시는 "원(circle)의 합집합" 형태로 모양을 만든 뒤
 *   - 테두리: 반지름 + borderWidth 로 한 번 칠하고
 *   - 내부  : 원래 반지름으로 내부색을 칠하거나(fill), 투명이면 지워서(destination-out) 구멍을 뚫는다.
 * 획(stroke) 하나는 항상 별도의 레이어에 그려진 뒤 합성되므로,
 * 획끼리 겹칠 때는 새 획의 테두리가 이전 획 위에 깔끔하게 올라간다.
 *
 * stroke = {
 *   type: 'cloud' | 'outline',
 *   points: [{x, y, p}],      // CSS px 좌표, p = 필압(0..1)
 *   size: number,             // 선 굵기(지름)
 *   borderWidth: number,      // 테두리 두께
 *   borderColor: '#rrggbb',
 *   fillColor: '#rrggbb' | null,  // null = 투명
 *   usePressure: boolean,
 *   innerShade: boolean,      // (cloud) 안쪽 은은한 음영 라인
 *   seed: number
 * }
 */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;

  // ---------- 유틸 ----------
  function hash(seed, key) {
    // 결정적 의사난수 (0..1) — 획을 다시 그려도 모양이 바뀌지 않도록
    var h = (seed ^ Math.imul(key + 0x9e3779b9, 0x85ebca6b)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
  }

  // 폴리라인을 일정 간격으로 재샘플링 (필압 보간 포함)
  function resample(points, spacing) {
    if (!points.length) return [];
    var out = [{ x: points[0].x, y: points[0].y, p: points[0].p, d: 0 }];
    var dist = 0;          // 누적 거리
    var nextAt = spacing;  // 다음 샘플 위치
    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1], b = points[i];
      var dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len === 0) continue;
      while (dist + len >= nextAt) {
        var t = (nextAt - dist) / len;
        out.push({ x: a.x + dx * t, y: a.y + dy * t, p: a.p + (b.p - a.p) * t, d: nextAt });
        nextAt += spacing;
      }
      dist += len;
    }
    var last = points[points.length - 1];
    var tail = out[out.length - 1];
    if (dist - tail.d > spacing * 0.3) {
      out.push({ x: last.x, y: last.y, p: last.p, d: dist });
    }
    return out;
  }

  function tangentAt(s, i) {
    var a = s[Math.max(0, i - 3)], b = s[Math.min(s.length - 1, i + 3)];
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) return { x: 1, y: 0 };
    return { x: dx / len, y: dy / len };
  }

  function pressureScale(stroke, p, min) {
    if (!stroke.usePressure) return 1;
    return min + (1 - min) * Math.max(0, Math.min(1, p));
  }

  // ---------- 모양 생성 ----------

  // 외곽선 마커: 촘촘한 원들의 합집합 = 둥근 끝의 굵은 선
  function outlineCircles(stroke) {
    var base = stroke.size / 2;
    var spacing = Math.max(0.6, base * 0.22);
    var s = resample(stroke.points, spacing);
    var circles = new Array(s.length);
    for (var i = 0; i < s.length; i++) {
      circles[i] = { x: s[i].x, y: s[i].y, r: Math.max(0.5, base * pressureScale(stroke, s[i].p, 0.35)) };
    }
    return circles;
  }

  // 구름: 몸통(core) 원들 + 가장자리를 따라 촘촘히 붙은 작은 몽글이(puff).
  // 몽글이 사이 깊은 홈이 뭉게구름 같은 테두리를 만든다.
  function cloudCircles(stroke) {
    var R = stroke.size / 2;
    var seed = stroke.seed | 0;
    var s = resample(stroke.points, Math.max(0.5, R * 0.1));
    var circles = [];
    if (!s.length) return circles;

    var coreR = R * 0.7;      // 몸통 반지름
    var puffR = R * 0.68;     // 몽글이 반지름 (크고 듬성듬성 = 사진 느낌)
    var puffOff = R * 0.32;   // 중심에서 몽글이까지 거리 (바깥 끝 ≈ R)
    var gap = R * 1.0;        // 몽글이 간격 — 클수록 홈이 깊어짐

    var scales = new Array(s.length);
    for (var i = 0; i < s.length; i++) {
      scales[i] = pressureScale(stroke, s[i].p, 0.45);
      circles.push({ x: s[i].x, y: s[i].y, r: coreR * scales[i] });
    }

    function puff(cx, cy, nx, ny, key, sc) {
      var r = puffR * sc * (0.82 + 0.3 * hash(seed, key));
      var off = puffOff * sc * (0.92 + 0.16 * hash(seed, key + 7777));
      circles.push({ x: cx + nx * off, y: cy + ny * off, r: r });
    }

    var total = s[s.length - 1].d;
    if (s.length === 1 || total < gap * 0.5) {        // 탭: 동그란 구름 한 덩이
      var c = s[0];
      var n = Math.max(6, Math.round(Math.PI * 2 * puffOff / gap));
      var rot = hash(seed, 777) * Math.PI;
      for (var k = 0; k < n; k++) {
        var a = rot + (k / n) * Math.PI * 2;
        puff(c.x, c.y, Math.cos(a), Math.sin(a), 50000 + k, scales[0]);
      }
      return circles;
    }

    // 양 옆 (누적 거리 기준 → 획이 길어져도 앞부분 모양 유지)
    for (var side = -1; side <= 1; side += 2) {
      var j = 0;
      var next = side > 0 ? 0 : gap * 0.5;
      for (var m = 0; m < s.length; m++) {
        if (s[m].d + 1e-6 >= next) {
          var t = tangentAt(s, m);
          var key = (j * 2 + (side > 0 ? 0 : 1)) * 13 + 1;
          puff(s[m].x, s[m].y, -t.y * side, t.x * side, key, scales[m]);
          j++;
          next += gap * scales[m] * (0.88 + 0.24 * hash(seed, 90000 + j * 2 + side));
        }
      }
    }

    // 시작/끝 둥근 캡
    var capN = Math.max(2, Math.round(Math.PI * puffOff / gap));
    var t0 = tangentAt(s, 0), t1 = tangentAt(s, s.length - 1);
    var a0 = Math.atan2(t0.y, t0.x), a1 = Math.atan2(t1.y, t1.x);
    var first = s[0], lastS = s[s.length - 1];
    for (var q = 1; q < capN; q++) {
      var f = q / capN;
      var as = a0 + Math.PI / 2 + f * Math.PI;
      puff(first.x, first.y, Math.cos(as), Math.sin(as), 30000 + q, scales[0]);
      var ae = a1 - Math.PI / 2 + f * Math.PI;
      puff(lastS.x, lastS.y, Math.cos(ae), Math.sin(ae), 40000 + q, scales[s.length - 1]);
    }
    return circles;
  }

  // ---------- 울퉁불퉁 몸통 (fluffy / puffy 공용) ----------
  // 몸통 원 + 양쪽 가장자리를 따라 아주 작은 혹(bump)을 촘촘히 붙여 가장자리를 거칠게 만든다.
  // o: { core, lump, lumpLen, bumpR, bumpGap, bumpOff, bumpJitter }  (모두 R 비율)
  function bumpyCircles(stroke, o) {
    var R = stroke.size / 2, seed = stroke.seed | 0;
    var s = resample(stroke.points, Math.max(0.5, R * 0.1));
    var circles = [];
    if (!s.length) return circles;
    var sc = new Array(s.length);
    // 큰 굴곡: 누적 거리를 따라 부드럽게 변하는 반지름
    function lump(d) {
      var t = d / (R * o.lumpLen), i = Math.floor(t), f = t - i;
      f = f * f * (3 - 2 * f);
      var a = hash(seed, 70000 + i), b = hash(seed, 70001 + i);
      return 1 + o.lump * ((a + (b - a) * f) - 0.5) * 2;
    }
    for (var i = 0; i < s.length; i++) {
      sc[i] = pressureScale(stroke, s[i].p, 0.5) * lump(s[i].d);
      circles.push({ x: s[i].x, y: s[i].y, r: R * o.core * sc[i] });
    }
    // 양쪽 가장자리가 따로 출렁이도록 하는 중간 크기 굴곡 (손으로 그린 듯한 윤곽)
    function sideWave(side, d) {
      if (!o.sideLump) return 0;
      var t = d / (R * o.sideLen), i = Math.floor(t), f = t - i;
      f = f * f * (3 - 2 * f);
      var base = side > 0 ? 71000 : 72000;
      var a = hash(seed, base + i), b = hash(seed, base + i + 1);
      return o.sideLump * ((a + (b - a) * f) - 0.5) * 2;
    }
    function bump(cx, cy, nx, ny, key, k, extra) {
      var r = R * o.bumpR * k * (0.7 + 0.6 * hash(seed, key));
      var off = R * k * (o.bumpOff + (extra || 0) + o.bumpJitter * (hash(seed, key + 5555) - 0.5) * 2);
      circles.push({ x: cx + nx * off, y: cy + ny * off, r: r });
    }
    var gap = R * o.bumpGap;
    for (var side = -1; side <= 1; side += 2) {
      var j = 0, next = side > 0 ? 0 : gap * 0.5;
      for (var m = 0; m < s.length; m++) {
        if (s[m].d + 1e-6 >= next) {
          var t = tangentAt(s, m);
          bump(s[m].x, s[m].y, -t.y * side, t.x * side, (j * 2 + (side > 0 ? 0 : 1)) * 7 + 3, sc[m], sideWave(side, s[m].d));
          j++;
          next += gap * sc[m] * (0.8 + 0.4 * hash(seed, 80000 + j * 2 + side));
        }
      }
    }
    // 아주 잔 자글거림: 작은 원을 바깥 윤곽선 근처에 불규칙하게 붙인다
    if (o.fineR) {
      var fg = R * o.fineGap, edge = o.bumpOff + o.bumpR - o.fineR * 1.05;   // 몸통에 붙어 있게 살짝 안쪽
      for (var fs = -1; fs <= 1; fs += 2) {
        var fj = 0, fnext = fs > 0 ? 0 : fg * 0.5;
        for (var fm = 0; fm < s.length; fm++) {
          if (s[fm].d + 1e-6 >= fnext) {
            var ft = tangentAt(s, fm), fk = sc[fm], key = 120000 + fj * 2 + (fs > 0 ? 0 : 1);
            var fr = R * o.fineR * fk * (0.6 + 0.8 * hash(seed, key));
            var foff = R * fk * (edge + sideWave(fs, s[fm].d) + o.fineJitter * (hash(seed, key + 333) - 0.5) * 2);
            circles.push({ x: s[fm].x - ft.y * fs * foff, y: s[fm].y + ft.x * fs * foff, r: fr });
            fj++;
            fnext += fg * fk * (0.6 + 0.8 * hash(seed, key + 777));
          }
        }
      }
    }
    // 끝 둥글게 (탭이면 한 바퀴)
    var last = s.length - 1, single = s[last].d < R * 0.3;
    var arcLen = Math.PI * R * o.bumpOff;
    var n = Math.max(3, Math.round((single ? 2 : 1) * arcLen / gap));
    var t0 = tangentAt(s, 0), t1 = tangentAt(s, last);
    var a0 = Math.atan2(t0.y, t0.x), a1 = Math.atan2(t1.y, t1.x);
    for (var q = 1; q < n; q++) {
      var f = q / n;
      if (single) {
        var aa = f * Math.PI * 2;
        bump(s[0].x, s[0].y, Math.cos(aa), Math.sin(aa), 60000 + q, sc[0], sideWave(1, f * arcLen * 2));
        continue;
      }
      var as = a0 + Math.PI / 2 + f * Math.PI;
      bump(s[0].x, s[0].y, Math.cos(as), Math.sin(as), 30000 + q, sc[0], sideWave(-1, -f * arcLen));
      var ae = a1 - Math.PI / 2 + f * Math.PI;
      bump(s[last].x, s[last].y, Math.cos(ae), Math.sin(ae), 40000 + q, sc[last], sideWave(1, s[last].d + f * arcLen));
    }
    return circles;
  }

  // fluffy: 두꺼운 검은 테두리 + 잔털처럼 자글자글한 가장자리
  var FLUFFY = { core: 0.74, lump: 0.05, lumpLen: 1.6, bumpR: 0.45, bumpGap: 0.3, bumpOff: 0.48, bumpJitter: 0.03, sideLump: 0.14, sideLen: 0.8,
                 fineR: 0.1, fineGap: 0.12, fineJitter: 0.03 };
  // puffy: 그림자 있는 몽글한 줄 — 가장자리 혹이 조금 더 크고 둥글다
  var PUFFY = { core: 0.86, lump: 0.04, lumpLen: 2.2, bumpR: 0.34, bumpGap: 0.42, bumpOff: 0.57, bumpJitter: 0.04 };
  var PUFFY_SHADOW = '#b9937a';

  // 굵기가 커져도 테두리는 완만하게 커진다
  function fluffyBorder(stroke) { return 1.2 + stroke.size * 0.045; }

  // ---------- 렌더링 ----------

  function drawUnion(ctx, circles, grow) {
    ctx.beginPath();
    for (var i = 0; i < circles.length; i++) {
      var c = circles[i];
      var r = c.r + (grow === 'own' ? c.b : grow);   // 'own' = 원마다 자기 테두리 두께
      if (r <= 0.2) continue;
      ctx.moveTo(c.x + r, c.y);
      ctx.arc(c.x, c.y, r, 0, TAU);
    }
    ctx.fill('nonzero');
  }

  // soft > 0 이면 같은 색 그림자를 살짝 번지게 해서 가장자리를 부드럽게 만든다 (CSS px 단위)
  function setSoft(ctx, color, soft) {
    if (!soft) { ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)'; return; }
    var m = ctx.getTransform();
    ctx.shadowColor = color;
    ctx.shadowBlur = soft * (Math.sqrt(m.a * m.a + m.b * m.b) || 1);
    ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
  }

  function paint(ctx, circles, grow, color, alpha, soft) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = color;
    setSoft(ctx, color, soft);
    drawUnion(ctx, circles, grow);
    setSoft(ctx, null, 0);
    ctx.globalAlpha = 1;
  }

  function erase(ctx, circles, grow, soft) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    setSoft(ctx, '#000', soft);
    drawUnion(ctx, circles, grow);
    setSoft(ctx, null, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  function fillInner(ctx, stroke, circles, grow, soft) {
    if (stroke.fillColor) paint(ctx, circles, grow, stroke.fillColor, 1, soft);
    else erase(ctx, circles, grow, soft);
  }

  function hexToRgba(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  var maskCanvas = null;
  // 모양의 실제 외곽선에서 안쪽으로 번지는 부드러운 음영.
  // (원 합집합을 축소하는 방식은 원 사이 이음매에 줄무늬가 생겨서, 그림자 블러로 처리)
  function innerGlow(ctx, circles, color, blur, alpha) {
    if (!circles.length || typeof document === 'undefined') return;
    var m = ctx.getTransform();
    var sc = Math.sqrt(m.a * m.a + m.b * m.b) || 1;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < circles.length; i++) {
      var c = circles[i];
      if (c.x - c.r < minX) minX = c.x - c.r;
      if (c.y - c.r < minY) minY = c.y - c.r;
      if (c.x + c.r > maxX) maxX = c.x + c.r;
      if (c.y + c.r > maxY) maxY = c.y + c.r;
    }
    var pad = blur * 2 + 4;
    var x0 = Math.floor((minX - pad) * m.a + m.e), y0 = Math.floor((minY - pad) * m.d + m.f);
    var w = Math.ceil((maxX - minX + pad * 2) * m.a) + 2, h = Math.ceil((maxY - minY + pad * 2) * m.d) + 2;
    if (w <= 0 || h <= 0) return;
    if (!maskCanvas) maskCanvas = document.createElement('canvas');
    if (maskCanvas.width < w) maskCanvas.width = w;
    if (maskCanvas.height < h) maskCanvas.height = h;
    var mc = maskCanvas.getContext('2d');
    // 반전 마스크: 사각형을 채우고 모양을 뚫는다
    mc.setTransform(1, 0, 0, 1, 0, 0);
    mc.globalCompositeOperation = 'source-over';
    mc.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    mc.fillStyle = '#000';
    mc.fillRect(0, 0, w, h);
    mc.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
    mc.globalCompositeOperation = 'destination-out';
    drawUnion(mc, circles, 0);
    mc.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.beginPath();
    for (var k = 0; k < circles.length; k++) {
      var cc = circles[k];
      ctx.moveTo(cc.x + cc.r, cc.y);
      ctx.arc(cc.x, cc.y, cc.r, 0, TAU);
    }
    ctx.clip('nonzero');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    var OFF = w + h + 4000;  // 마스크 자체는 화면 밖에, 그림자만 제자리에
    ctx.shadowColor = hexToRgba(color, alpha);
    ctx.shadowBlur = blur * sc;
    ctx.shadowOffsetX = OFF;
    ctx.shadowOffsetY = 0;
    ctx.drawImage(maskCanvas, 0, 0, w, h, x0 - OFF, y0, w, h);
    ctx.restore();
  }

  // ---------- 질감 브러시 (크런치 연필 / 크레용) ----------
  // 종이에 고정된 결(grain) 노이즈를 쓰고, 픽셀은 "칠해짐/안 칠해짐"으로만 나뉘어 색은 항상 불투명하다.
  // 진하기(density)와 필압이 높을수록 결의 빈 곳이 메워진다. 같은 획 안에서 겹쳐도 더 진해지지 않는다.
  var GRAIN_SIZE = 512;
  var GRAIN_LEVELS = 24;
  var GRAIN = {
    // [격자 크기(px), 가중치] — 작은 격자 = 고운 입자, 큰 격자 = 덩어리
    pencil: { layers: [[1, 0.72], [2, 0.2], [4, 0.08]], soft: 0.07, seed: 1234,
              // [반지름 비율, 진하기 비율] — 가장자리로 갈수록 성기게
              // band: 성긴 가장자리 띠 두께 = min(반지름*a, b + 반지름*c) — 굵어져도 띠는 얇게 유지
              rings: [[0, 0.42], [0.33, 0.66], [0.66, 0.86], [1, 1.0]], band: [0.5, 1.5, 0.1],
              pressMin: 0.45, widthMin: 0.8, taper: 3 },
    crayon: { layers: [[1, 0.3], [2, 0.3], [4, 0.25], [16, 0.15]], soft: 0.04, seed: 987,
              rings: [[1.0, 0.6], [0.9, 0.86], [0.72, 1.0]], pressMin: 0.78, widthMin: 0.85 }
  };
  var grainField = {};   // kind -> Float32Array (0..1 균등분포)
  var grainTiles = {};   // kind:level -> canvas

  function valueNoise(out, size, cell, weight, seed) {
    var g = size / cell, grid = new Float32Array(g * g);
    for (var i = 0; i < grid.length; i++) grid[i] = hash(seed, i);
    for (var y = 0; y < size; y++) {
      var gy = y / cell, y0 = Math.floor(gy), fy = gy - y0;
      fy = fy * fy * (3 - 2 * fy);
      var r0 = (y0 % g) * g, r1 = ((y0 + 1) % g) * g;
      for (var x = 0; x < size; x++) {
        var gx = x / cell, x0 = Math.floor(gx), fx = gx - x0;
        fx = fx * fx * (3 - 2 * fx);
        var c0 = x0 % g, c1 = (x0 + 1) % g;
        var a = grid[r0 + c0] + (grid[r0 + c1] - grid[r0 + c0]) * fx;
        var b = grid[r1 + c0] + (grid[r1 + c1] - grid[r1 + c0]) * fx;
        out[y * size + x] += (a + (b - a) * fy) * weight;
      }
    }
  }

  function getField(kind) {
    if (grainField[kind]) return grainField[kind];
    var cfg = GRAIN[kind], N = GRAIN_SIZE * GRAIN_SIZE;
    var raw = new Float32Array(N);
    for (var l = 0; l < cfg.layers.length; l++) {
      valueNoise(raw, GRAIN_SIZE, cfg.layers[l][0], cfg.layers[l][1], cfg.seed + l * 101);
    }
    // 순위로 평탄화 → 값 t 이하인 픽셀 비율이 정확히 t
    var idx = new Uint32Array(N);
    for (var i = 0; i < N; i++) idx[i] = i;
    var sorted = Array.prototype.slice.call(idx).sort(function (a, b) { return raw[a] - raw[b]; });
    var f = new Float32Array(N);
    for (var k = 0; k < N; k++) f[sorted[k]] = (k + 0.5) / N;
    grainField[kind] = f;
    return f;
  }

  function getTile(kind, level) {
    var key = kind + ':' + level;
    if (grainTiles[key]) return grainTiles[key];
    var f = getField(kind), soft = GRAIN[kind].soft;
    var t = (level + 1) / GRAIN_LEVELS;
    var c = document.createElement('canvas');
    c.width = c.height = GRAIN_SIZE;
    var cx = c.getContext('2d');
    var img = cx.createImageData(GRAIN_SIZE, GRAIN_SIZE), d = img.data;
    for (var i = 0, j = 3; i < f.length; i++, j += 4) {
      var a = (t - f[i]) / soft + 0.5;
      d[j] = a <= 0 ? 0 : a >= 1 ? 255 : (a * 255) | 0;
    }
    cx.putImageData(img, 0, 0);
    grainTiles[key] = c;
    return c;
  }

  function renderTextured(ctx, stroke) {
    var kind = stroke.type, cfg = GRAIN[kind];
    var R = stroke.size / 2, seed = stroke.seed | 0;
    var density = stroke.density == null ? 0.8 : stroke.density;
    var s = resample(stroke.points, Math.max(0.5, R * 0.22));
    var buckets = {};
    var total = s.length ? s[s.length - 1].d : 0;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < s.length; i++) {
      var p = stroke.usePressure ? Math.max(0, Math.min(1, s[i].p)) : 1;
      // 시작·끝은 살짝 가늘고 연하게 (연필 획의 꼬리)
      var tp = 1;
      if (cfg.taper) {
        var e = Math.min(s[i].d, total - s[i].d) / Math.min(R * cfg.taper, 18);
        if (e < 1) tp = 0.55 + 0.45 * Math.sin(e * Math.PI / 2);
      }
      var lvl = density * (cfg.pressMin + (1 - cfg.pressMin) * p) * tp;
      var r = R * (stroke.usePressure ? cfg.widthMin + (1 - cfg.widthMin) * p : 1) * (0.7 + 0.3 * tp);
      for (var k = 0; k < cfg.rings.length; k++) {
        var b = Math.round(lvl * cfg.rings[k][1] * GRAIN_LEVELS) - 1;
        if (b < 0) continue;
        if (b >= GRAIN_LEVELS) b = GRAIN_LEVELS - 1;
        var rr = cfg.band
          ? r - Math.min(r * cfg.band[0], cfg.band[1] + r * cfg.band[2]) * cfg.rings[k][0]
          : r * cfg.rings[k][0];
        if (k === 0) rr += (hash(seed, i) - 0.5) * Math.min(r * 0.2, 3);
        (buckets[b] || (buckets[b] = [])).push({ x: s[i].x, y: s[i].y, r: rr });
      }
      if (s[i].x - r < minX) minX = s[i].x - r;
      if (s[i].y - r < minY) minY = s[i].y - r;
      if (s[i].x + r > maxX) maxX = s[i].x + r;
      if (s[i].y + r > maxY) maxY = s[i].y + r;
    }
    if (minX === Infinity) return;
    // 1) 결 마스크(검정 알파)
    ctx.globalCompositeOperation = 'source-over';
    for (var key in buckets) {
      var pat = ctx.createPattern(getTile(kind, +key), 'repeat');
      ctx.fillStyle = pat;
      drawUnion(ctx, buckets[key], 0);
    }
    // 2) 색 입히기 (이 레이어엔 이 획만 있으므로 source-in 으로 칠하면 됨)
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = stroke.color || stroke.borderColor || '#000';
    ctx.fillRect(minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4);
    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * 획 하나를 ctx 에 그린다.
   * ctx 는 반드시 "이 획 전용의 빈 레이어"여야 한다 (투명 내부를 지우개로 뚫기 때문).
   */
  // 같은 브러시·같은 색으로 이어 그린 획들은 하나의 모양으로 합쳐 그린다 (겹친 곳의 테두리가 사라짐)
  var MERGEABLE = { cloud: 1, fluffy: 1, puffy: 1, outline: 1 };
  function canMerge(a, b) {
    return !!(a && b && MERGEABLE[a.type] && a.type === b.type &&
      a.borderColor === b.borderColor && (a.fillColor || null) === (b.fillColor || null) &&
      (a.type === 'fluffy' || a.type === 'puffy' || a.borderWidth === b.borderWidth) &&
      !!a.innerShade === !!b.innerShade);
  }

  function shapeOf(stroke) {
    if (stroke.type === 'cloud') return cloudCircles(stroke);
    if (stroke.type === 'fluffy') {
      var fc = bumpyCircles(stroke, FLUFFY), fb = fluffyBorder(stroke);
      for (var i = 0; i < fc.length; i++) fc[i].b = fb;
      return fc;
    }
    if (stroke.type === 'puffy') {
      var pc = bumpyCircles(stroke, PUFFY), R = stroke.size / 2;
      for (var j = 0; j < pc.length; j++) { pc[j].sx = R * 0.42; pc[j].sy = R * 0.72; }
      return pc;
    }
    return outlineCircles(stroke);
  }

  function renderGroup(ctx, group) {
    var list = [];
    for (var g = 0; g < group.length; g++) if (group[g] && group[g].points && group[g].points.length) list.push(group[g]);
    if (!list.length) return;
    var stroke = list[0];
    if (stroke.type === 'pencil' || stroke.type === 'crayon' || stroke.type === 'eraser' || stroke.type === 'watercolor') {
      for (var t = 0; t < list.length; t++) renderOne(ctx, list[t]);
      return;
    }
    var circles = [];
    var maxSize = 0;
    for (var k = 0; k < list.length; k++) {
      circles = circles.concat(shapeOf(list[k]));
      if (list[k].size > maxSize) maxSize = list[k].size;
    }
    var b = Math.max(0, stroke.borderWidth || 0);
    ctx.save();
    if (stroke.type === 'cloud') {
      var soft = Math.min(2, 0.5 + b * 0.12);         // 아주 살짝 부드러운 가장자리
      paint(ctx, circles, b, stroke.borderColor, 1, soft); // 테두리
      fillInner(ctx, stroke, circles, 0, soft);            // 내부
      if (stroke.innerShade) {                        // 안쪽 은은한 음영 (외곽선을 따라 부드럽게)
        innerGlow(ctx, circles, stroke.borderColor, Math.max(2, b * 1.4 + maxSize * 0.05), 0.6);
      }
    } else if (stroke.type === 'fluffy') {
      paint(ctx, circles, 'own', stroke.borderColor); // 테두리 두께는 굵기에 맞춰 자동
      fillInner(ctx, stroke, circles, 0);
    } else if (stroke.type === 'puffy') {
      var sh = new Array(circles.length);             // 오른쪽 아래로 떨어지는 그림자
      for (var m = 0; m < circles.length; m++) {
        var c = circles[m];
        sh[m] = { x: c.x + c.sx, y: c.y + c.sy, r: c.r };
      }
      paint(ctx, sh, 0, PUFFY_SHADOW);
      paint(ctx, circles, 0, stroke.borderColor);
    } else {
      paint(ctx, circles, b, stroke.borderColor);
      fillInner(ctx, stroke, circles, 0);
    }
    ctx.restore();
  }


  // ---------- 수채화 ----------
  // 반투명 물감 + 번진 듯 울퉁불퉁한 가장자리 + 마르면서 진해진 테두리 + 종이 결 얼룩.
  // 획끼리 겹치면 곱하기(multiply)로 합성되어 물감이 덧칠된 것처럼 진해진다 (app.js).
  GRAIN.wcPaper = { layers: [[2, 0.3], [4, 0.35], [8, 0.25], [16, 0.1]], seed: 4321 };
  GRAIN.wcBlot  = { layers: [[32, 0.45], [64, 0.35], [128, 0.2]], seed: 777 };
  var wcTiles = {};
  // 결 값을 그대로 알파로 쓰는 타일 (지울 때 쓴다). lo 이하는 0, 그 위로 서서히.
  function getAlphaTile(kind, lo, gamma) {
    var key = kind + ':' + lo + ':' + gamma;
    if (wcTiles[key]) return wcTiles[key];
    var f = getField(kind);
    var c = document.createElement('canvas');
    c.width = c.height = GRAIN_SIZE;
    var cx = c.getContext('2d');
    var img = cx.createImageData(GRAIN_SIZE, GRAIN_SIZE), d = img.data;
    for (var i = 0, j = 3; i < f.length; i++, j += 4) {
      var a = (f[i] - lo) / (1 - lo);
      d[j] = a <= 0 ? 0 : (Math.pow(a, gamma) * 255) | 0;
    }
    cx.putImageData(img, 0, 0);
    wcTiles[key] = c;
    return c;
  }

  // 1차원 부드러운 노이즈 (0..1)
  function smooth1(seed, x) {
    var i = Math.floor(x), f = x - i;
    f = f * f * (3 - 2 * f);
    var a = hash(seed, i), b = hash(seed, i + 1);
    return a + (b - a) * f;
  }

  function watercolorCircles(stroke) {
    var R = stroke.size / 2, seed = stroke.seed | 0;
    var s = resample(stroke.points, Math.max(0.6, R * 0.2));
    var body = [], bleed = [];
    var total = s[s.length - 1].d;
    if (total < R * 0.5) {
      // 콕 찍은 점: 둥근 방울 모양으로
      var cx = s[0].x, cy = s[0].y, pr = stroke.usePressure ? 0.65 + 0.35 * Math.max(0, Math.min(1, s[0].p)) : 1;
      body.push({ x: cx, y: cy, r: R * pr * 0.78 });
      for (var a = 0; a < 14; a++) {
        var ang = a / 14 * TAU, h = hash(seed + 29, a);
        var o = R * pr * (0.42 + 0.12 * h);
        body.push({ x: cx + Math.cos(ang) * o, y: cy + Math.sin(ang) * o, r: R * pr * (0.4 + 0.1 * hash(seed + 31, a)) });
        for (var q = 0; q < 3; q++) {
          var aq = ang + (hash(seed + 43, a * 3 + q) - 0.5) * 0.45, g = hash(seed + 47, a * 3 + q);
          var oq = R * pr * (0.88 + 0.12 * g);
          bleed.push({ x: cx + Math.cos(aq) * oq, y: cy + Math.sin(aq) * oq, r: Math.max(0.5, Math.min(2.5, R * (0.02 + 0.05 * g))) });
        }
      }
      return { body: body, bleed: bleed, R: R };
    }
    for (var i = 0; i < s.length; i++) {
      var p = stroke.usePressure ? 0.65 + 0.35 * Math.max(0, Math.min(1, s[i].p)) : 1;
      // 폭이 천천히 넓어졌다 좁아졌다 + 양옆이 따로 출렁
      var w = R * p * (0.86 + 0.22 * smooth1(seed, s[i].d / (R * 1.4)));
      body.push({ x: s[i].x, y: s[i].y, r: w * 0.82 });
      var t = tangentAt(s, i), nx = -t.y, ny = t.x;
      for (var side = -1; side <= 1; side += 2) {
        var wav = smooth1(seed + (side > 0 ? 11 : 23), s[i].d / (R * 0.6));
        var off = w * (0.45 + 0.25 * wav);
        var br = w * (0.34 + 0.16 * smooth1(seed + (side > 0 ? 37 : 41), s[i].d / (R * 0.35)));
        body.push({ x: s[i].x + nx * off * side, y: s[i].y + ny * off * side, r: br });
        // 잔 번짐: 가장자리 바깥으로 작은 방울
        if (hash(seed + 3, i * 2 + (side > 0 ? 1 : 0)) < 0.55) {
          var h1 = hash(seed + 5, i * 2 + side), h2 = hash(seed + 7, i * 2 - side);
          var o2 = off + br * (0.55 + 0.4 * h1);
          var jx = (h2 - 0.5) * R * 0.3;
          bleed.push({ x: s[i].x + nx * o2 * side + t.x * jx, y: s[i].y + ny * o2 * side + t.y * jx,
                       r: Math.max(0.6, R * (0.05 + 0.12 * h2)) });
        }
        // 더 잔 번짐 (가장자리를 자글자글하게)
        for (var q = 0; q < 2; q++) {
          var k3 = i * 8 + q * 2 + (side > 0 ? 1 : 0);
          var g1 = hash(seed + 13, k3), g2 = hash(seed + 17, k3), g3 = hash(seed + 19, k3);
          var o3 = off + br * (0.75 + 0.35 * g1);
          var j3 = (g2 - 0.5) * R * 0.25;
          bleed.push({ x: s[i].x + nx * o3 * side + t.x * j3, y: s[i].y + ny * o3 * side + t.y * j3,
                       r: Math.max(0.5, Math.min(2.5, R * (0.02 + 0.05 * g3))) });
        }
      }
    }
    return { body: body, bleed: bleed, R: R };
  }

  // 그림자를 이용한 블러 (Safari 에서도 동작). 원 모양을 흐리게 칠하거나 지운다.
  function blurUnion(ctx, circles, grow, blur, scale) {
    var OFF = 20000;
    ctx.save();
    ctx.shadowColor = '#000';
    ctx.shadowBlur = blur * scale;
    ctx.shadowOffsetX = OFF * scale; ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#000';
    var moved = new Array(circles.length);
    for (var i = 0; i < circles.length; i++) {
      var c = circles[i];
      moved[i] = { x: c.x - OFF, y: c.y, r: c.r };
    }
    drawUnion(ctx, moved, grow);
    ctx.restore();
  }

  function renderWatercolor(ctx, stroke) {
    if (typeof document === 'undefined') return;
    var sh = watercolorCircles(stroke), R = sh.R;
    var all = sh.body.concat(sh.bleed);
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c.x - c.r < minX) minX = c.x - c.r;
      if (c.y - c.r < minY) minY = c.y - c.r;
      if (c.x + c.r > maxX) maxX = c.x + c.r;
      if (c.y + c.r > maxY) maxY = c.y + c.r;
    }
    if (minX === Infinity) return;
    minX -= 4; minY -= 4; maxX += 4; maxY += 4;
    var m = ctx.getTransform();
    var scale = Math.sqrt(m.a * m.a + m.b * m.b) || 1;
    var bw = maxX - minX, bh = maxY - minY;
    var pw = Math.ceil(bw * scale), ph = Math.ceil(bh * scale);
    if (pw < 1 || ph < 1) return;

    var color = stroke.color || stroke.borderColor || '#000';
    var dens = stroke.density == null ? 0.6 : stroke.density;
    function layer() {
      var c = document.createElement('canvas');
      c.width = pw; c.height = ph;
      var x = c.getContext('2d');
      x.setTransform(scale, 0, 0, scale, -minX * scale, -minY * scale);
      return x;
    }

    // 1) 모양 마스크
    var mask = layer();
    mask.fillStyle = '#000';
    drawUnion(mask, all, 0);
    // 가장자리를 종이 결로 살짝 갉아 먹기
    mask.globalCompositeOperation = 'destination-out';
    mask.save();
    var inner = sh.body.map(function (c) { return { x: c.x, y: c.y, r: c.r }; });
    // 테두리 띠만 대상으로: 띠 = 전체 - (안쪽으로 줄인 모양)
    var band = layer();
    band.drawImage(mask.canvas, 0, 0, pw, ph, minX, minY, bw, bh);
    band.globalCompositeOperation = 'destination-out';
    drawUnion(band, inner, -Math.min(R * 0.25, 5));
    band.globalCompositeOperation = 'source-in';
    band.fillStyle = band.createPattern(getAlphaTile('wcPaper', 0.8, 1.5), 'repeat');
    band.fillRect(minX, minY, bw, bh);
    mask.setTransform(1, 0, 0, 1, 0, 0);
    mask.drawImage(band.canvas, 0, 0);
    mask.restore();
    mask.globalCompositeOperation = 'source-over';

    // 2) 색칠: 바탕(반투명) + 진한 테두리
    var out = layer();
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.globalAlpha = 0.55 * dens + 0.2;
    out.drawImage(mask.canvas, 0, 0);
    // 마르면서 생긴 테두리: 마스크에서 흐리게 줄인 모양을 빼면 가장자리만 남는다
    var rim = layer();
    rim.setTransform(1, 0, 0, 1, 0, 0);
    rim.drawImage(mask.canvas, 0, 0);
    rim.setTransform(scale, 0, 0, scale, -minX * scale, -minY * scale);
    rim.globalCompositeOperation = 'destination-out';
    var rw = Math.max(1.2, Math.min(R * 0.12, 4));
    blurUnion(rim, sh.body, -rw, rw * 0.7, scale);
    out.globalAlpha = 0.4 * dens + 0.12;
    out.drawImage(rim.canvas, 0, 0);
    out.globalAlpha = 1;
    out.setTransform(scale, 0, 0, scale, -minX * scale, -minY * scale);

    // 3) 물감 얼룩(큰 무늬) + 종이 결(잔 무늬): 군데군데 연하게
    out.globalCompositeOperation = 'destination-out';
    out.globalAlpha = 0.38;
    out.fillStyle = out.createPattern(getAlphaTile('wcBlot', 0.25, 1.3), 'repeat');
    out.fillRect(minX, minY, bw, bh);
    out.globalAlpha = 0.3;
    out.fillStyle = out.createPattern(getAlphaTile('wcPaper', 0.35, 2.0), 'repeat');
    out.fillRect(minX, minY, bw, bh);

    // 4) 색 입히기
    out.globalCompositeOperation = 'source-in';
    out.globalAlpha = 1;
    out.fillStyle = color;
    out.fillRect(minX, minY, bw, bh);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(out.canvas, 0, 0, pw, ph, minX, minY, bw, bh);
    ctx.restore();
  }

  function renderOne(ctx, stroke) {
    ctx.save();
    if (stroke.type === 'eraser') {
      // 지우개: 모양만 칠한다. 합성할 때 destination-out 으로 지운다
      paint(ctx, outlineCircles(stroke), 0, stroke.color || '#000');
    } else if (stroke.type === 'watercolor') {
      renderWatercolor(ctx, stroke);
    } else {
      renderTextured(ctx, stroke);
    }
    ctx.restore();
  }

  function renderStroke(ctx, stroke) {
    if (!stroke || !stroke.points || !stroke.points.length) return;
    renderGroup(ctx, [stroke]);
  }

  global.Brushes = {
    renderStroke: renderStroke,
    renderGroup: renderGroup,
    canMerge: canMerge,
    _cloudCircles: cloudCircles,
    _outlineCircles: outlineCircles
  };
})(typeof window !== 'undefined' ? window : globalThis);
