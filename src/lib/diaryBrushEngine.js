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

  // ---------- 렌더링 ----------

  function drawUnion(ctx, circles, grow) {
    ctx.beginPath();
    for (var i = 0; i < circles.length; i++) {
      var c = circles[i];
      var r = c.r + grow;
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
    pencil: { layers: [[1, 0.55], [2, 0.3], [4, 0.15]], soft: 0.035, seed: 1234,
              // [반지름 비율, 진하기 비율] — 가장자리로 갈수록 성기게
              rings: [[1.0, 0.5], [0.78, 0.8], [0.5, 1.0]], pressMin: 0.25, widthMin: 0.75 },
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
    var body = [];
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < s.length; i++) {
      var p = stroke.usePressure ? Math.max(0, Math.min(1, s[i].p)) : 1;
      var lvl = density * (cfg.pressMin + (1 - cfg.pressMin) * p);
      var r = R * (stroke.usePressure ? cfg.widthMin + (1 - cfg.widthMin) * p : 1);
      body.push({ x: s[i].x, y: s[i].y, r: r });
      for (var k = 0; k < cfg.rings.length; k++) {
        var b = Math.round(lvl * cfg.rings[k][1] * GRAIN_LEVELS) - 1;
        if (b < 0) continue;
        if (b >= GRAIN_LEVELS) b = GRAIN_LEVELS - 1;
        var rr = r * cfg.rings[k][0] * (k === 0 ? 0.9 + 0.2 * hash(seed, i) : 1);
        (buckets[b] || (buckets[b] = [])).push({ x: s[i].x, y: s[i].y, r: rr });
      }
      if (s[i].x - r < minX) minX = s[i].x - r;
      if (s[i].y - r < minY) minY = s[i].y - r;
      if (s[i].x + r > maxX) maxX = s[i].x + r;
      if (s[i].y + r > maxY) maxY = s[i].y + r;
    }
    if (minX === Infinity) return;
    // 먼저 획의 몸통을 끊김 없이 채우고, 미세한 결만 약하게 얹는다.
    // 이전 방식은 결 마스크를 획 전체 알파로 써서 얇은 크레용/연필이 점처럼 끊겨 보였다.
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = kind === 'pencil' ? 0.86 : 0.92;
    ctx.fillStyle = stroke.color || stroke.borderColor || '#000';
    drawUnion(ctx, body, 0);
    ctx.globalAlpha = kind === 'pencil' ? 0.12 : 0.1;
    ctx.globalCompositeOperation = 'source-atop';
    for (var key in buckets) {
      var pat = ctx.createPattern(getTile(kind, +key), 'repeat');
      ctx.fillStyle = pat;
      drawUnion(ctx, buckets[key], 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * 획 하나를 ctx 에 그린다.
   * ctx 는 반드시 "이 획 전용의 빈 레이어"여야 한다 (투명 내부를 지우개로 뚫기 때문).
   */
  function renderStroke(ctx, stroke) {
    if (!stroke.points || !stroke.points.length) return;
    var b = Math.max(0, stroke.borderWidth);
    ctx.save();
    if (stroke.type === 'pencil' || stroke.type === 'crayon') {
      renderTextured(ctx, stroke);
    } else if (stroke.type === 'cloud') {
      var cc = cloudCircles(stroke);
      var soft = Math.min(2, 0.5 + b * 0.12);         // 아주 살짝 부드러운 가장자리
      paint(ctx, cc, b, stroke.borderColor, 1, soft); // 테두리
      fillInner(ctx, stroke, cc, 0, soft);            // 내부
      if (stroke.innerShade) {                        // 안쪽 은은한 음영 (외곽선을 따라 부드럽게)
        innerGlow(ctx, cc, stroke.borderColor, Math.max(2, b * 1.4 + stroke.size * 0.05), 0.6);
      }
    } else {
      var oc = outlineCircles(stroke);
      paint(ctx, oc, b, stroke.borderColor);
      fillInner(ctx, stroke, oc, 0);
    }
    ctx.restore();
  }

  global.Brushes = {
    renderStroke: renderStroke,
    _cloudCircles: cloudCircles,
    _outlineCircles: outlineCircles
  };
})(typeof window !== 'undefined' ? window : globalThis);
