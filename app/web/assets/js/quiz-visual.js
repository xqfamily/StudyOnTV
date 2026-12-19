/* ==========================================================================
 * 学一会 · 刷题 SVG 情景图与动态动画讲解渲染器（严格 ES5，兼容 Android 5+ WebView）
 * 支持同一 visual 对象按 mode='question'（不剧透情景图）与 mode='explain'（动态讲解）双态渲染：
 *   - math_add     : 合起来 / 一共（滑入汇合动画 + 直观算式）
 *   - math_sub     : 拿走 / 飞走 / 还剩（飘淡划除动画 + 高亮剩余）
 *   - math_compare : 比谁多 / 比谁少（上下两排一一对应 + 闪烁标出差值）
 *   - math_queue   : 排队问题（小皇冠主角高亮 + 前/自己/后大括号防漏加自己）
 *   - math_reverse : 求原来有多少（借走/送出部分收回合并动画）
 *   - math_order   : 左右方位顺序（可爱小动物排队 + 序号高亮）
 *   - story_scene  : 语文微阅读（动态微场景 SVG + 答题后原句关键线索高亮）
 * ========================================================================== */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 绘制单个可爱小图标（以 (cx, cy) 为中心，半径 r）
  function drawIcon(kind, cx, cy, r, fill, stroke) {
    var f = fill || '#38bdf8';
    var st = stroke || 'none';
    if (kind === 'apple') {
      return '<g>' +
        '<circle cx="' + cx + '" cy="' + (cy + 2) + '" r="' + r + '" fill="' + f + '" stroke="' + st + '" stroke-width="2"/>' +
        '<path d="M' + cx + ' ' + (cy - r + 2) + ' Q' + (cx + 4) + ' ' + (cy - r - 6) + ' ' + (cx + 8) + ' ' + (cy - r - 3) + '" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="' + (cx - r * 0.34) + '" cy="' + (cy - r * 0.15) + '" r="' + (r * 0.22) + '" fill="#fff" opacity="0.35"/>' +
        '</g>';
    }
    if (kind === 'bird') {
      return '<g>' +
        '<ellipse cx="' + cx + '" cy="' + (cy + 1) + '" rx="' + (r * 1.05) + '" ry="' + (r * 0.78) + '" fill="' + f + '" stroke="' + st + '" stroke-width="2"/>' +
        '<polygon points="' + (cx + r * 0.95) + ',' + (cy - 1) + ' ' + (cx + r * 1.45) + ',' + (cy + 1) + ' ' + (cx + r * 0.95) + ',' + (cy + 4) + '" fill="#fbbf24"/>' +
        '<circle cx="' + (cx + r * 0.38) + '" cy="' + (cy - r * 0.18) + '" r="2.2" fill="#0f172a"/>' +
        '<path d="M' + (cx - r * 0.5) + ' ' + (cy + 1) + ' Q' + cx + ' ' + (cy - r * 0.6) + ' ' + (cx + r * 0.25) + ' ' + (cy + 2) + '" fill="#fff" opacity="0.28"/>' +
        '</g>';
    }
    if (kind === 'candy') {
      return '<g>' +
        '<polygon points="' + (cx - r * 1.35) + ',' + (cy - 5) + ' ' + (cx - r * 0.75) + ',' + cy + ' ' + (cx - r * 1.35) + ',' + (cy + 5) + '" fill="' + f + '" opacity="0.85"/>' +
        '<polygon points="' + (cx + r * 1.35) + ',' + (cy - 5) + ' ' + (cx + r * 0.75) + ',' + cy + ' ' + (cx + r * 1.35) + ',' + (cy + 5) + '" fill="' + f + '" opacity="0.85"/>' +
        '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (r * 0.9) + '" ry="' + (r * 0.72) + '" fill="' + f + '" stroke="' + st + '" stroke-width="2"/>' +
        '<line x1="' + (cx - r * 0.35) + '" y1="' + (cy - r * 0.5) + '" x2="' + (cx + r * 0.35) + '" y2="' + (cy + r * 0.5) + '" stroke="#fff" stroke-width="2" opacity="0.45"/>' +
        '</g>';
    }
    if (kind === 'book') {
      return '<g>' +
        '<rect x="' + (cx - r * 0.85) + '" y="' + (cy - r * 0.95) + '" width="' + (r * 1.7) + '" height="' + (r * 1.9) + '" rx="3" fill="' + f + '" stroke="' + st + '" stroke-width="2"/>' +
        '<line x1="' + (cx - r * 0.42) + '" y1="' + (cy - r * 0.9) + '" x2="' + (cx - r * 0.42) + '" y2="' + (cy + r * 0.9) + '" stroke="#fff" stroke-width="2" opacity="0.45"/>' +
        '</g>';
    }
    if (kind === 'fish') {
      return '<g>' +
        '<polygon points="' + (cx - r * 0.85) + ',' + cy + ' ' + (cx - r * 1.45) + ',' + (cy - r * 0.55) + ' ' + (cx - r * 1.45) + ',' + (cy + r * 0.55) + '" fill="' + f + '" opacity="0.88"/>' +
        '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (r * 0.98) + '" ry="' + (r * 0.68) + '" fill="' + f + '" stroke="' + st + '" stroke-width="2"/>' +
        '<circle cx="' + (cx + r * 0.42) + '" cy="' + (cy - r * 0.14) + '" r="2.1" fill="#0f172a"/>' +
        '</g>';
    }
    if (kind === 'star') {
      var pts = [];
      for (var i = 0; i < 10; i++) {
        var ang = (Math.PI / 5) * i - Math.PI / 2;
        var rad = i % 2 === 0 ? r * 1.08 : r * 0.48;
        pts.push((cx + Math.cos(ang) * rad).toFixed(1) + ',' + (cy + Math.sin(ang) * rad).toFixed(1));
      }
      return '<polygon points="' + pts.join(' ') + '" fill="' + f + '" stroke="' + st + '" stroke-width="1.6"/>';
    }
    if (kind === 'flower') {
      return '<g>' +
        '<circle cx="' + cx + '" cy="' + (cy - r * 0.52) + '" r="' + (r * 0.48) + '" fill="' + f + '"/>' +
        '<circle cx="' + (cx + r * 0.52) + '" cy="' + cy + '" r="' + (r * 0.48) + '" fill="' + f + '"/>' +
        '<circle cx="' + cx + '" cy="' + (cy + r * 0.52) + '" r="' + (r * 0.48) + '" fill="' + f + '"/>' +
        '<circle cx="' + (cx - r * 0.52) + '" cy="' + cy + '" r="' + (r * 0.48) + '" fill="' + f + '"/>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.42) + '" fill="#fde047"/>' +
        '</g>';
    }
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + f + '" stroke="' + st + '" stroke-width="2"/>';
  }

  function drawKidAvatar(cx, cy, color, isHero, label) {
    var html = '<g>';
    if (isHero) {
      html += '<polygon class="svg-pop-in" points="' + (cx - 10) + ',' + (cy - 26) + ' ' + (cx - 6) + ',' + (cy - 34) + ' ' + cx + ',' + (cy - 28) + ' ' + (cx + 6) + ',' + (cy - 34) + ' ' + (cx + 10) + ',' + (cy - 26) + '" fill="#fbbf24" stroke="#f59e0b" stroke-width="1.2"/>';
    }
    html += '<circle cx="' + cx + '" cy="' + (cy - 12) + '" r="10.5" fill="' + (isHero ? '#fde047' : '#fef3c7') + '" stroke="' + color + '" stroke-width="2.5"/>';
    html += '<circle cx="' + (cx - 3.5) + '" cy="' + (cy - 13) + '" r="1.5" fill="#0f172a"/><circle cx="' + (cx + 3.5) + '" cy="' + (cy - 13) + '" r="1.5" fill="#0f172a"/>';
    html += '<path d="M' + (cx - 3.5) + ' ' + (cy - 8.5) + ' Q' + cx + ' ' + (cy - 5.5) + ' ' + (cx + 3.5) + ' ' + (cy - 8.5) + '" fill="none" stroke="#0f172a" stroke-width="1.5" stroke-linecap="round"/>';
    html += '<rect x="' + (cx - 9) + '" y="' + (cy + 1) + '" width="18" height="19" rx="7" fill="' + color + '"/>';
    if (label) {
      html += '<text x="' + cx + '" y="' + (cy + 34) + '" text-anchor="middle" fill="' + (isHero ? '#fde047' : '#cbd5e1') + '" font-size="12" font-weight="800">' + esc(label) + '</text>';
    }
    html += '</g>';
    return html;
  }

  // 在矩形区域内整齐排布 n 个图标（最多显示 15 个，超过时用大数胶囊+示意组，避免挤成一团）
  function drawIconCluster(kind, n, x0, y0, boxW, boxH, fill, opts) {
    opts = opts || {};
    var count = Math.max(0, Math.min(30, parseInt(n, 10) || 0));
    if (count <= 0) return '';
    if (count > 16) {
      // 十格棒 + 散点：10 个一整捆 + 其余散落，更契合一年级数感
      var tens = Math.floor(count / 10);
      var ones = count % 10;
      var out = '';
      var curX = x0 + 18;
      for (var t = 0; t < tens; t++) {
        out += '<rect x="' + curX + '" y="' + (y0 + 10) + '" width="44" height="' + (boxH - 20) + '" rx="9" fill="' + fill + '" opacity="0.28" stroke="' + fill + '" stroke-width="2"/>';
        out += '<text x="' + (curX + 22) + '" y="' + (y0 + boxH / 2 + 6) + '" text-anchor="middle" fill="#fff" font-size="18" font-weight="900">10</text>';
        curX += 54;
      }
      if (ones > 0) {
        out += drawIconCluster(kind, ones, curX, y0, Math.max(60, x0 + boxW - curX), boxH, fill, opts);
      }
      return out;
    }
    var cols = count <= 5 ? count : (count <= 10 ? 5 : 6);
    var rows = Math.ceil(count / cols);
    var cellW = boxW / Math.max(cols, 1);
    var cellH = boxH / Math.max(rows, 1);
    var r = Math.min(11, Math.min(cellW, cellH) * 0.34);
    var html = '';
    for (var i = 0; i < count; i++) {
      var col = i % cols;
      var row = Math.floor(i / cols);
      var rowCount = (row === rows - 1 && count % cols !== 0) ? (count % cols) : cols;
      var rowOffset = ((cols - rowCount) * cellW) / 2;
      var cx = x0 + rowOffset + col * cellW + cellW / 2;
      var cy = y0 + row * cellH + cellH / 2;
      var itemFill = (opts.splitIndex != null && i >= opts.splitIndex && opts.fill2) ? opts.fill2 : fill;
      var cls = (opts.splitIndex != null && i >= opts.splitIndex && opts.cls2) ? (' class="' + opts.cls2 + '"') : '';
      html += '<g' + cls + '>' + drawIcon(kind, cx, cy, r, itemFill) +
        (opts.crossFrom != null && i >= opts.crossFrom
          ? '<line x1="' + (cx - r - 2) + '" y1="' + (cy - r - 2) + '" x2="' + (cx + r + 2) + '" y2="' + (cy + r + 2) + '" stroke="#f87171" stroke-width="2.6" stroke-linecap="round"/>'
          : '') +
        '</g>';
    }
    return html;
  }

  function renderMathAdd(v, isExplain) {
    var a = parseInt(v.a, 10) || 0;
    var b = parseInt(v.b, 10) || 0;
    var sum = a + b;
    var icon = v.icon || 'apple';
    var unit = v.unit || '个';
    var labelA = v.labelA || ('原来 ' + a + unit);
    var labelB = v.labelB || ('又来 ' + b + unit);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 左侧分组
    svg += '<rect x="14" y="14" width="246" height="78" rx="12" fill="rgba(56,189,248,0.10)" stroke="rgba(56,189,248,0.42)" stroke-width="1.8"/>';
    svg += '<text x="137" y="30" text-anchor="middle" fill="#7dd3fc" font-size="13" font-weight="800">' + esc(labelA) + '</text>';
    svg += drawIconCluster(icon, a, 20, 34, 234, 54, '#38bdf8');
    // 中间加号
    svg += '<circle cx="300" cy="53" r="17" fill="' + (isExplain ? 'rgba(52,211,153,0.22)' : 'rgba(251,191,36,0.16)') + '" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-width="2"/>';
    svg += '<text x="300" y="60" text-anchor="middle" fill="' + (isExplain ? '#6ee7b7' : '#fde047') + '" font-size="22" font-weight="900">+</text>';
    // 右侧分组（explain 模式滑入动画）
    svg += '<g class="' + (isExplain ? 'svg-join-in' : '') + '">';
    svg += '<rect x="340" y="14" width="246" height="78" rx="12" fill="rgba(251,146,60,0.12)" stroke="rgba(251,146,60,0.48)" stroke-width="1.8"/>';
    svg += '<text x="463" y="30" text-anchor="middle" fill="#fdba74" font-size="13" font-weight="800">' + esc(labelB) + '</text>';
    svg += drawIconCluster(icon, b, 346, 34, 234, 54, '#fb923c');
    svg += '</g>';
    // 底部汇总大括号与结论
    svg += '<path d="M24 98 Q24 106 36 106 L282 106 L300 114 L318 106 L564 106 Q576 106 576 98" fill="none" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-width="2.2"/>';
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="195" y="99" width="210" height="26" rx="13" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#ecfdf5" font-size="15" font-weight="900">合起来：' + a + ' + ' + b + ' = ' + sum + esc(unit) + '</text>';
    } else {
      svg += '<rect x="225" y="99" width="150" height="26" rx="13" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#fde047" font-size="15" font-weight="900">一共有 ？' + esc(unit) + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderMathSub(v, isExplain) {
    var total = parseInt(v.total, 10) || 0;
    var sub = parseInt(v.sub, 10) || 0;
    var left = Math.max(0, total - sub);
    var icon = v.icon || 'bird';
    var unit = v.unit || '个';
    var actionLabel = v.actionLabel || ('拿走 ' + sub + unit);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    svg += '<text x="300" y="24" text-anchor="middle" fill="#cbd5e1" font-size="13" font-weight="800">原来一共 ' + total + esc(unit) + ' · ' + esc(actionLabel) + '</text>';
    // 剩下部分高亮底框
    svg += '<rect x="18" y="32" width="324" height="62" rx="12" fill="' + (isExplain ? 'rgba(52,211,153,0.14)' : 'rgba(56,189,248,0.10)') + '" stroke="' + (isExplain ? '#34d399' : 'rgba(56,189,248,0.42)') + '" stroke-width="2"/>';
    svg += drawIconCluster(icon, left, 24, 36, 312, 54, isExplain ? '#34d399' : '#38bdf8');
    // 飞走/拿走部分（explain 态飘淡划除动画）
    svg += '<rect x="354" y="32" width="228" height="62" rx="12" fill="rgba(248,113,113,0.10)" stroke="rgba(248,113,113,0.55)" stroke-dasharray="6,4" stroke-width="2"/>';
    svg += drawIconCluster(icon, sub, 360, 36, 216, 54, '#f87171', {
      splitIndex: 0,
      cls2: isExplain ? 'svg-fly-away' : '',
      crossFrom: isExplain ? 0 : null
    });
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="188" y="100" width="224" height="25" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#ecfdf5" font-size="15" font-weight="900">还剩：' + total + ' - ' + sub + ' = ' + left + esc(unit) + '</text>';
    } else {
      svg += '<rect x="95" y="100" width="170" height="25" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="180" y="117" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">还剩 ？' + esc(unit) + '</text>';
      svg += '<text x="468" y="117" text-anchor="middle" fill="#fca5a5" font-size="13" font-weight="800">去掉 ' + sub + esc(unit) + ' →</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderMathCompare(v, isExplain) {
    var base = parseInt(v.base, 10) || 0;
    var diff = parseInt(v.diff, 10) || 0;
    var isMore = v.dir !== 'less';
    var ans = isMore ? (base + diff) : Math.max(0, base - diff);
    var nameA = v.nameA || '小红';
    var nameB = v.nameB || '小明';
    var icon = v.icon || 'candy';
    var unit = v.unit || '个';
    var maxN = Math.max(base, ans, 1);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 上排：已知项
    svg += '<text x="18" y="42" fill="#7dd3fc" font-size="15" font-weight="900">' + esc(nameA) + ' (' + base + ')</text>';
    svg += '<text x="18" y="84" fill="#fde047" font-size="15" font-weight="900">' + esc(nameB) + ' (' + (isExplain ? ans : '？') + ')</text>';

    if (maxN <= 16) {
      var startX = 122;
      var step = Math.min(28, Math.floor(456 / maxN));
      var r = Math.min(9.5, step * 0.36);
      for (var i = 0; i < base; i++) {
        svg += drawIcon(icon, startX + i * step + step / 2, 36, r, '#38bdf8');
      }
      if (isExplain) {
        var common = Math.min(base, ans);
        for (var j = 0; j < common; j++) {
          var cx = startX + j * step + step / 2;
          svg += '<line x1="' + cx + '" y1="48" x2="' + cx + '" y2="66" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3,3" stroke-width="1.5"/>';
          svg += drawIcon(icon, cx, 78, r, '#fbbf24');
        }
        if (isMore) {
          var boxX = startX + common * step - 2;
          var boxW = diff * step + 4;
          svg += '<rect class="svg-diff-blink" x="' + boxX + '" y="62" width="' + boxW + '" height="32" rx="8" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-dasharray="4,3" stroke-width="2"/>';
          for (var m = 0; m < diff; m++) {
            svg += '<g class="svg-join-in">' + drawIcon(icon, startX + (common + m) * step + step / 2, 78, r, '#34d399') + '</g>';
          }
        } else {
          var missX = startX + common * step - 2;
          var missW = diff * step + 4;
          svg += '<rect class="svg-diff-blink" x="' + missX + '" y="62" width="' + missW + '" height="32" rx="8" fill="rgba(248,113,113,0.12)" stroke="#f87171" stroke-dasharray="5,3" stroke-width="2"/>';
          svg += '<text x="' + (missX + missW / 2) + '" y="83" text-anchor="middle" fill="#fca5a5" font-size="13" font-weight="900">少 ' + diff + '</text>';
        }
      } else {
        // 答题前仅画提示条，不画答案具体个数
        svg += '<rect x="122" y="64" width="380" height="28" rx="10" fill="rgba(251,191,36,0.12)" stroke="#fbbf24" stroke-dasharray="6,4" stroke-width="1.8"/>';
        svg += '<text x="312" y="83" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">比' + esc(nameA) + (isMore ? '多 ' : '少 ') + diff + esc(unit) + ' → 一共 ？' + esc(unit) + '</text>';
      }
    } else {
      // 大于16用直观比例条形图
      var barMax = 420;
      var wA = Math.round((base / maxN) * barMax);
      svg += '<rect x="126" y="24" width="' + wA + '" height="24" rx="8" fill="#38bdf8"/>';
      svg += '<text x="' + (126 + wA / 2) + '" y="41" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="900">' + base + esc(unit) + '</text>';
      if (isExplain) {
        var wB = Math.round((ans / maxN) * barMax);
        svg += '<rect x="126" y="66" width="' + wB + '" height="24" rx="8" fill="' + (isMore ? '#34d399' : '#fbbf24') + '"/>';
        svg += '<text x="' + (126 + wB / 2) + '" y="83" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="900">' + ans + esc(unit) + '</text>';
      } else {
        svg += '<rect x="126" y="66" width="260" height="24" rx="8" fill="rgba(251,191,36,0.14)" stroke="#fbbf24" stroke-dasharray="6,4" stroke-width="2"/>';
        svg += '<text x="256" y="83" text-anchor="middle" fill="#fde047" font-size="13" font-weight="900">比' + esc(nameA) + (isMore ? '多 ' : '少 ') + diff + esc(unit) + '（？）</text>';
      }
    }
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="172" y="100" width="256" height="25" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#ecfdf5" font-size="14" font-weight="900">' + esc(nameB) + '：' + base + (isMore ? ' + ' : ' - ') + diff + ' = ' + ans + esc(unit) + '</text>';
    } else {
      svg += '<text x="300" y="117" text-anchor="middle" fill="#94a3b8" font-size="13" font-weight="700">提示：“比谁多”用加法，“比谁少”用减法</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderMathQueue(v, isExplain) {
    if (v.mode === 'between') {
      // 排队求中间几人：A 在第 a 位，B 在第 b 位（1-based）
      var posA = Math.max(1, parseInt(v.posA, 10) || 3);
      var posB = Math.max(posA + 2, parseInt(v.posB, 10) || 8);
      var nameA = v.nameA || '小明';
      var nameB = v.nameB || '小红';
      var mid = posB - posA - 1;
      var showN = Math.min(12, Math.max(posB + 1, 9));
      var svgB = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
      svgB += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
      var stepB = Math.min(46, Math.floor(540 / showN));
      var startXB = 300 - ((showN - 1) * stepB) / 2;
      if (isExplain) {
        var boxX1 = startXB + posA * stepB - stepB * 0.44;
        var boxW1 = mid * stepB - stepB * 0.12;
        svgB += '<rect class="svg-diff-blink" x="' + boxX1.toFixed(1) + '" y="18" width="' + Math.max(28, boxW1).toFixed(1) + '" height="74" rx="12" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-dasharray="5,3" stroke-width="2.2"/>';
      }
      for (var bi = 1; bi <= showN; bi++) {
        var bcx = startXB + (bi - 1) * stepB;
        var isA = bi === posA, isB = bi === posB;
        var isMid = bi > posA && bi < posB;
        var colB = isA ? '#38bdf8' : (isB ? '#f59e0b' : (isMid && isExplain ? '#34d399' : '#64748b'));
        var lblB = isA ? ('第' + posA) : (isB ? ('第' + posB) : (isExplain && isMid ? String(bi) : ''));
        svgB += drawKidAvatar(bcx, 58, colB, isA || isB, lblB);
      }
      if (isExplain) {
        svgB += '<rect class="svg-pop-in" x="125" y="100" width="350" height="25" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
        svgB += '<text x="300" y="118" text-anchor="middle" fill="#ecfdf5" font-size="16" font-weight="900">' + posB + ' - ' + posA + ' - 1 = ' + mid + '</text>';
      } else {
        svgB += '<rect x="155" y="100" width="290" height="25" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
        svgB += '<text x="300" y="118" text-anchor="middle" fill="#fde047" font-size="15" font-weight="900">' + esc(nameA) + '(' + posA + ')  ···  ？  ···  ' + esc(nameB) + '(' + posB + ')</text>';
      }
      svgB += '</svg>';
      return svgB;
    }
    if (v.mode === 'both_pos') {
      // 从前数第 a，从后数第 b，主角只算一次：a + b - 1
      var aPos = Math.max(2, parseInt(v.fromFront, 10) || 4);
      var bPos = Math.max(2, parseInt(v.fromBack, 10) || 5);
      var hero2 = v.hero || '小明';
      var tot2 = aPos + bPos - 1;
      var svg2 = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
      svg2 += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
      var step2 = Math.min(44, Math.floor(540 / Math.min(tot2, 13)));
      var startX2 = 300 - ((Math.min(tot2, 13) - 1) * step2) / 2;
      for (var k2 = 0; k2 < Math.min(tot2, 13); k2++) {
        var cx2 = startX2 + k2 * step2;
        var isH = k2 === (aPos - 1);
        var col2 = isH ? '#f59e0b' : (k2 < aPos - 1 ? '#38bdf8' : '#a78bfa');
        svg2 += drawKidAvatar(cx2, 58, col2, isH, isH ? hero2 : (isExplain ? String(k2 + 1) : ''));
      }
      if (isExplain) {
        svg2 += '<rect class="svg-pop-in" x="125" y="100" width="350" height="25" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
        svg2 += '<text x="300" y="118" text-anchor="middle" fill="#ecfdf5" font-size="16" font-weight="900">' + aPos + ' + ' + bPos + ' - 1 = ' + tot2 + '</text>';
      } else {
        svg2 += '<rect x="155" y="100" width="290" height="25" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
        svg2 += '<text x="300" y="118" text-anchor="middle" fill="#fde047" font-size="15" font-weight="900">← ' + aPos + ' · ' + esc(hero2) + ' · ' + bPos + ' →   ？</text>';
      }
      svg2 += '</svg>';
      return svg2;
    }
    var front = parseInt(v.front, 10) || 0;
    var back = parseInt(v.back, 10) || 0;
    var hero = v.hero || '小明';
    var total = front + 1 + back;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    svg += '<text x="34" y="24" fill="#94a3b8" font-size="12" font-weight="800">← 前面</text>';
    svg += '<text x="566" y="24" text-anchor="end" fill="#94a3b8" font-size="12" font-weight="800">后面 →</text>';

    if (total <= 13) {
      var step = Math.min(42, Math.floor(540 / total));
      var startX = 300 - ((total - 1) * step) / 2;
      for (var i = 0; i < total; i++) {
        var cx = startX + i * step;
        var isHero = i === front;
        var color = isHero ? '#f59e0b' : (i < front ? '#38bdf8' : '#a78bfa');
        var lbl = isHero ? hero : (isExplain ? String(i + 1) : '');
        svg += drawKidAvatar(cx, 62, color, isHero, lbl);
      }
    } else {
      // 人数多时采用分段示意卡片
      svg += '<rect x="28" y="34" width="180" height="54" rx="12" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="1.8"/>';
      svg += drawKidAvatar(68, 60, '#38bdf8', false, '');
      svg += '<text x="142" y="66" text-anchor="middle" fill="#7dd3fc" font-size="17" font-weight="900">前面 ' + front + ' 人</text>';
      svg += drawKidAvatar(300, 60, '#f59e0b', true, hero);
      svg += '<rect x="392" y="34" width="180" height="54" rx="12" fill="rgba(167,139,250,0.14)" stroke="#a78bfa" stroke-width="1.8"/>';
      svg += drawKidAvatar(432, 60, '#a78bfa', false, '');
      svg += '<text x="506" y="66" text-anchor="middle" fill="#ddd6fe" font-size="17" font-weight="900">后面 ' + back + ' 人</text>';
    }

    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="115" y="100" width="370" height="25" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#ecfdf5" font-size="14" font-weight="900">别忘了加自己：' + front + ' + 1(' + esc(hero) + ') + ' + back + ' = ' + total + ' 人</text>';
    } else {
      svg += '<rect x="180" y="100" width="240" height="25" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">前面 ' + front + ' 人 · ' + esc(hero) + ' · 后面 ' + back + ' 人</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderMathReverse(v, isExplain) {
    var gone = parseInt(v.gone, 10) || 0;
    var left = parseInt(v.left, 10) || 0;
    var orig = gone + left;
    var icon = v.icon || 'book';
    var unit = v.unit || '本';
    var goneLabel = v.goneLabel || ('借走 ' + gone + unit);
    var leftLabel = v.leftLabel || ('还剩 ' + left + unit);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    svg += '<g class="' + (isExplain ? 'svg-join-in' : '') + '">';
    svg += '<rect x="18" y="14" width="246" height="76" rx="12" fill="rgba(251,146,60,0.12)" stroke="#fb923c" stroke-dasharray="5,3" stroke-width="1.8"/>';
    svg += '<text x="141" y="30" text-anchor="middle" fill="#fdba74" font-size="13" font-weight="800">' + esc(goneLabel) + '</text>';
    svg += drawIconCluster(icon, gone, 24, 34, 234, 52, '#fb923c');
    svg += '</g>';
    svg += '<text x="300" y="59" text-anchor="middle" fill="' + (isExplain ? '#34d399' : '#94a3b8') + '" font-size="22" font-weight="900">' + (isExplain ? '+' : '→') + '</text>';
    svg += '<rect x="336" y="14" width="246" height="76" rx="12" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="1.8"/>';
    svg += '<text x="459" y="30" text-anchor="middle" fill="#7dd3fc" font-size="13" font-weight="800">' + esc(leftLabel) + '</text>';
    svg += drawIconCluster(icon, left, 342, 34, 234, 52, '#38bdf8');
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="150" y="99" width="300" height="26" rx="13" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#ecfdf5" font-size="14" font-weight="900">把拿走的合回来：' + gone + ' + ' + left + ' = 原来 ' + orig + esc(unit) + '</text>';
    } else {
      svg += '<rect x="210" y="99" width="180" height="26" rx="13" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">原来一共有 ？' + esc(unit) + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderMathOrder(v, isExplain) {
    var items = v.items || [];
    var fromRight = v.from === 'right';
    var targetIdx = parseInt(v.index, 10) || 1; // 1-based from chosen side
    var n = items.length || 5;
    var targetPos = fromRight ? (n - targetIdx) : (targetIdx - 1);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    svg += '<text x="300" y="22" text-anchor="middle" fill="#fde047" font-size="13" font-weight="800">' +
      (fromRight ? '← 从右边开始数' : '从左边开始数 →') + '</text>';
    var step = Math.floor(540 / Math.max(n, 1));
    var startX = 300 - ((n - 1) * step) / 2;
    var colors = ['#38bdf8', '#fb923c', '#34d399', '#f472b6', '#a78bfa', '#fbbf24'];
    for (var i = 0; i < n; i++) {
      var it = items[i] || { icon: 'star', name: '图形' };
      var cx = startX + i * step;
      var isTarget = isExplain && i === targetPos;
      var num = fromRight ? (n - i) : (i + 1);
      if (isTarget) {
        svg += '<rect class="svg-diff-blink" x="' + (cx - 38) + '" y="30" width="76" height="72" rx="14" fill="rgba(52,211,153,0.18)" stroke="#34d399" stroke-width="2.5"/>';
      } else {
        svg += '<rect x="' + (cx - 36) + '" y="32" width="72" height="68" rx="12" fill="rgba(255,255,255,0.04)" stroke="rgba(148,163,184,0.22)" stroke-width="1.5"/>';
      }
      svg += drawIcon(it.icon || 'star', cx, 58, 15, colors[i % colors.length]);
      svg += '<text x="' + cx + '" y="91" text-anchor="middle" fill="' + (isTarget ? '#6ee7b7' : '#e2e8f0') + '" font-size="13" font-weight="800">' + esc(it.name || '') + '</text>';
      if (isExplain) {
        svg += '<circle cx="' + cx + '" cy="114" r="10" fill="' + (isTarget ? '#34d399' : '#334155') + '"/>';
        svg += '<text x="' + cx + '" y="119" text-anchor="middle" fill="' + (isTarget ? '#052e16' : '#cbd5e1') + '" font-size="12" font-weight="900">' + num + '</text>';
      }
    }
    if (!isExplain) {
      svg += '<text x="300" y="119" text-anchor="middle" fill="#94a3b8" font-size="13" font-weight="700">' + (fromRight ? '从右往左数第 ' : '从左往右数第 ') + targetIdx + ' 个是哪一个？</text>';
    }
    svg += '</svg>';
    return svg;
  }

  // 凑十法（去长文字，纯十格圆点搬家 + 极简大算式）
  function renderMathCarry10(v, isExplain) {
    var big = parseInt(v.big, 10) || Math.max(parseInt(v.a, 10) || 8, parseInt(v.b, 10) || 5);
    var small = parseInt(v.small, 10) || Math.min(parseInt(v.a, 10) || 8, parseInt(v.b, 10) || 5);
    var need = parseInt(v.need, 10) || (10 - big);
    var rem = parseInt(v.rem, 10) || Math.max(0, small - need);
    var sum = big + small;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 左侧 2x5 十格阵（大数字标 10）
    svg += '<rect x="20" y="12" width="256" height="76" rx="12" fill="rgba(56,189,248,0.08)" stroke="' + (isExplain ? '#34d399' : '#38bdf8') + '" stroke-width="2"/>';
    for (var i = 0; i < 10; i++) {
      var col = i % 5, row = Math.floor(i / 5);
      var gx = 30 + col * 48, gy = 18 + row * 33;
      svg += '<rect x="' + gx + '" y="' + gy + '" width="44" height="29" rx="7" fill="rgba(255,255,255,0.04)" stroke="rgba(148,163,184,0.38)" stroke-width="1.5"/>';
      if (i < big) {
        svg += '<circle cx="' + (gx + 22) + '" cy="' + (gy + 14.5) + '" r="10.5" fill="#38bdf8"/>';
      } else if (isExplain) {
        svg += '<circle class="svg-pop-in" cx="' + (gx + 22) + '" cy="' + (gy + 14.5) + '" r="10.5" fill="#fb923c" stroke="#fde047" stroke-width="2"/>';
      } else {
        svg += '<circle class="svg-diff-blink" cx="' + (gx + 22) + '" cy="' + (gy + 14.5) + '" r="9.5" fill="none" stroke="#fbbf24" stroke-dasharray="3,2" stroke-width="2.2"/>';
      }
    }
    // 中间纯箭头 + 数字
    svg += '<path d="M326 48 Q302 32 280 48" fill="none" stroke="#fbbf24" stroke-width="2.8" stroke-dasharray="4,3"/>';
    svg += '<polygon points="278,49 288,43 286,54" fill="#fbbf24"/>';
    svg += '<circle cx="303" cy="68" r="14" fill="rgba(251,191,36,0.22)" stroke="#fbbf24" stroke-width="1.8"/>';
    svg += '<text x="303" y="74" text-anchor="middle" fill="#fde047" font-size="16" font-weight="900">+' + need + '</text>';
    // 右侧圆点分组
    svg += '<rect x="332" y="12" width="248" height="76" rx="12" fill="rgba(251,146,60,0.08)" stroke="rgba(251,146,60,0.48)" stroke-width="2"/>';
    for (var j = 0; j < small; j++) {
      var rcol = j % 5, rrow = Math.floor(j / 5);
      var rx = 358 + rcol * 46, ry = 33 + rrow * 34;
      var moved = j < need;
      if (moved && isExplain) {
        svg += '<circle cx="' + rx + '" cy="' + ry + '" r="9.5" fill="none" stroke="#fb923c" stroke-dasharray="3,2" stroke-width="1.8" opacity="0.45"/>';
      } else {
        svg += '<circle class="' + (moved ? 'svg-diff-blink' : '') + '" cx="' + rx + '" cy="' + ry + '" r="10.5" fill="' + (moved ? '#fbbf24' : '#fb923c') + '"/>';
      }
    }
    // 底部超大极简算式（无难字）
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="90" y="96" width="420" height="28" rx="14" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="18" font-weight="900">' + big + ' + ' + need + ' = 10   →   10 + ' + rem + ' = ' + sum + '</text>';
    } else {
      svg += '<rect x="95" y="96" width="410" height="28" rx="14" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="18" font-weight="900">' + big + ' + ' + need + ' = 10   →   10 + ' + rem + ' = ？</text>';
    }
    svg += '</svg>';
    return svg;
  }

  // 破十法（去长文字，10 颗划掉 b 颗 + 剩下合起来 + 超大算式）
  function renderMathBorrow10(v, isExplain) {
    var a = parseInt(v.a, 10) || 15;
    var b = parseInt(v.b, 10) || 8;
    var ones = parseInt(v.ones, 10);
    if (isNaN(ones)) ones = a - 10;
    var tenLeft = Math.max(0, 10 - b);
    var ans = a - b;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 左侧 10 格阵：绿色保留 tenLeft 颗，红色打叉划掉 b 颗
    svg += '<rect x="20" y="12" width="256" height="76" rx="12" fill="rgba(52,211,153,0.06)" stroke="rgba(148,163,184,0.45)" stroke-width="1.8"/>';
    for (var i = 0; i < 10; i++) {
      var col = i % 5, row = Math.floor(i / 5);
      var gx = 30 + col * 48, gy = 18 + row * 33;
      svg += '<rect x="' + gx + '" y="' + gy + '" width="44" height="29" rx="7" fill="rgba(255,255,255,0.04)" stroke="rgba(148,163,184,0.32)" stroke-width="1.5"/>';
      var cx = gx + 22, cy = gy + 14.5;
      if (i < tenLeft) {
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="10.5" fill="#34d399"/>';
      } else {
        svg += '<g class="' + (isExplain ? 'svg-fly-away' : '') + '">';
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="10" fill="#f87171" opacity="0.65"/>';
        svg += '<line x1="' + (cx - 11) + '" y1="' + (cy - 10) + '" x2="' + (cx + 11) + '" y2="' + (cy + 10) + '" stroke="#fee2e2" stroke-width="2.8" stroke-linecap="round"/>';
        svg += '</g>';
      }
    }
    svg += '<circle cx="304" cy="50" r="15" fill="rgba(251,191,36,0.2)" stroke="#fbbf24" stroke-width="2"/>';
    svg += '<text x="304" y="57" text-anchor="middle" fill="#fde047" font-size="22" font-weight="900">+</text>';
    // 右侧原来的 ones 颗蓝球
    svg += '<rect x="332" y="12" width="248" height="76" rx="12" fill="rgba(56,189,248,0.10)" stroke="rgba(56,189,248,0.48)" stroke-width="2"/>';
    for (var j = 0; j < ones; j++) {
      var rcol = j % 5, rrow = Math.floor(j / 5);
      var rx = 358 + rcol * 46, ry = 33 + rrow * 34;
      svg += '<circle cx="' + rx + '" cy="' + ry + '" r="10.5" fill="#38bdf8"/>';
    }
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="90" y="96" width="420" height="28" rx="14" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="18" font-weight="900">10 - ' + b + ' = ' + tenLeft + '   →   ' + tenLeft + ' + ' + ones + ' = ' + ans + '</text>';
    } else {
      svg += '<rect x="95" y="96" width="410" height="28" rx="14" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="18" font-weight="900">10 - ' + b + ' = ' + tenLeft + '   →   ' + tenLeft + ' + ' + ones + ' = ？</text>';
    }
    svg += '</svg>';
    return svg;
  }

  // 两位数进退位（彻底去掉大段难字！直观画：整十小棒 + 拆开 10 颗圆点划掉/凑十 + 超大纯算式）
  function renderMathTwoDigit(v, isExplain) {
    var a = parseInt(v.a, 10) || 24;
    var b = parseInt(v.b, 10) || 9;
    var isAdd = v.op === '+';
    var tens = Math.floor(a / 10);
    var ones = a % 10;
    var ans = isAdd ? (a + b) : (a - b);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';

    if (isAdd) {
      // 进位加（例 27 + 6）：左=2捆10，右=7蓝点 + 6橙点（凑十进 1）
      var tenShownA = Math.min(tens, 5);
      svg += '<rect x="16" y="12" width="194" height="76" rx="12" fill="rgba(56,189,248,0.09)" stroke="#38bdf8" stroke-width="1.8"/>';
      for (var ta = 0; ta < tenShownA; ta++) {
        var bxa = 26 + ta * 36;
        svg += '<rect x="' + bxa + '" y="22" width="30" height="56" rx="8" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" stroke-width="2"/>';
        svg += '<text x="' + (bxa + 15) + '" y="56" text-anchor="middle" fill="#e0f2fe" font-size="15" font-weight="900">10</text>';
      }
      svg += '<circle cx="228" cy="50" r="13" fill="rgba(251,191,36,0.2)" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="228" y="56" text-anchor="middle" fill="#fde047" font-size="19" font-weight="900">+</text>';
      svg += '<rect x="246" y="12" width="338" height="76" rx="12" fill="rgba(251,146,60,0.09)" stroke="#fb923c" stroke-width="1.8"/>';
      svg += drawIconCluster('circle', ones, 254, 18, 146, 64, '#38bdf8');
      svg += '<text x="412" y="57" text-anchor="middle" fill="#fde047" font-size="22" font-weight="900">+</text>';
      svg += drawIconCluster('circle', b, 426, 18, 150, 64, '#fb923c');
      var onesSum = ones + b;
      if (isExplain) {
        svg += '<rect class="svg-pop-in" x="75" y="96" width="450" height="28" rx="14" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="18" font-weight="900">' + ones + ' + ' + b + ' = ' + onesSum + '   →   ' + (tens * 10) + ' + ' + onesSum + ' = ' + ans + '</text>';
      } else {
        svg += '<rect x="85" y="96" width="430" height="28" rx="14" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="18" font-weight="900">' + ones + ' + ' + b + ' = ' + onesSum + '   →   ' + (tens * 10) + ' + ' + onesSum + ' = ？</text>';
      }
    } else {
      // 退位减（例 24 - 9）：左=留下的(tens-1)捆10；中=拆开的 1 捆(10颗圆点里划掉 b 颗，留 10-b 颗亮绿)；右=原来的 ones 颗蓝点
      var keepTens = Math.max(0, tens - 1);
      var tenLeft2 = Math.max(0, 10 - b);
      var remTens2 = keepTens * 10;
      var onesAfter = tenLeft2 + ones;
      // 1) 左区：留下的整十捆（如 1 捆 10）
      svg += '<rect x="14" y="12" width="128" height="76" rx="12" fill="rgba(56,189,248,0.10)" stroke="#38bdf8" stroke-width="1.8"/>';
      var showKeep = Math.min(keepTens, 3);
      var kStartX = 14 + (128 - showKeep * 36) / 2 + 3;
      for (var tk = 0; tk < showKeep; tk++) {
        var kx = kStartX + tk * 36;
        svg += '<rect x="' + kx + '" y="22" width="30" height="56" rx="8" fill="rgba(56,189,248,0.32)" stroke="#38bdf8" stroke-width="2"/>';
        svg += '<text x="' + (kx + 15) + '" y="56" text-anchor="middle" fill="#e0f2fe" font-size="15" font-weight="900">10</text>';
      }
      if (keepTens > 3) {
        svg += '<text x="78" y="84" text-anchor="middle" fill="#7dd3fc" font-size="12" font-weight="900">' + remTens2 + '</text>';
      }
      // 2) 中区：拆开的 1 捆 10 颗圆点，划掉 b 颗红叉，留下 tenLeft2 颗亮绿！
      svg += '<rect x="154" y="12" width="234" height="76" rx="12" fill="rgba(251,191,36,0.07)" stroke="#fbbf24" stroke-dasharray="5,3" stroke-width="2"/>';
      for (var di = 0; di < 10; di++) {
        var dcol = di % 5, drow = Math.floor(di / 5);
        var dcx = 180 + dcol * 44, dcy = 33 + drow * 34;
        if (di < tenLeft2) {
          svg += '<circle cx="' + dcx + '" cy="' + dcy + '" r="10.5" fill="#34d399"/>';
        } else {
          svg += '<g class="' + (isExplain ? 'svg-fly-away' : '') + '">';
          svg += '<circle cx="' + dcx + '" cy="' + dcy + '" r="10" fill="#f87171" opacity="0.68"/>';
          svg += '<line x1="' + (dcx - 10) + '" y1="' + (dcy - 9) + '" x2="' + (dcx + 10) + '" y2="' + (dcy + 9) + '" stroke="#fee2e2" stroke-width="2.6" stroke-linecap="round"/>';
          svg += '</g>';
        }
      }
      // 3) 右区：原来的 ones 颗橙点
      svg += '<text x="404" y="56" text-anchor="middle" fill="#fde047" font-size="22" font-weight="900">+</text>';
      svg += '<rect x="420" y="12" width="166" height="76" rx="12" fill="rgba(251,146,60,0.10)" stroke="#fb923c" stroke-width="1.8"/>';
      svg += drawIconCluster('circle', ones, 428, 18, 150, 64, '#fb923c');
      // 底部超大极简纯算式（一年级零障碍！）
      if (isExplain) {
        svg += '<rect class="svg-pop-in" x="48" y="96" width="504" height="28" rx="14" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="17" font-weight="900">10 - ' + b + ' = ' + tenLeft2 + '   →   ' + tenLeft2 + ' + ' + ones + ' = ' + onesAfter + '   →   ' + remTens2 + ' + ' + onesAfter + ' = ' + ans + '</text>';
      } else {
        svg += '<rect x="60" y="96" width="480" height="28" rx="14" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="17" font-weight="900">10 - ' + b + ' = ' + tenLeft2 + '   →   ' + remTens2 + ' + ' + tenLeft2 + ' + ' + ones + ' = ？</text>';
      }
    }
    svg += '</svg>';
    return svg;
  }

  // 一年级必考：看图列式大括号（求和 / 虚线圈走求部分 / 连加 / 连减）
  function renderMathBracket(v, isExplain) {
    var mode = v.mode || 'add';
    var icon = v.icon || 'apple';
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    if (mode === 'add') {
      var a = parseInt(v.a, 10) || 6, b = parseInt(v.b, 10) || 5;
      svg += '<rect x="24" y="14" width="250" height="72" rx="12" fill="rgba(56,189,248,0.10)" stroke="#38bdf8" stroke-width="2"/>';
      svg += drawIconCluster(icon, a, 32, 18, 234, 64, '#38bdf8');
      svg += '<rect x="326" y="14" width="250" height="72" rx="12" fill="rgba(251,146,60,0.10)" stroke="#fb923c" stroke-width="2"/>';
      svg += drawIconCluster(icon, b, 334, 18, 234, 64, '#fb923c');
      // 经典试卷大括号在底部带 ?
      svg += '<path d="M28 92 Q28 102 42 102 L282 102 L300 112 L318 102 L558 102 Q572 102 572 92" fill="none" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-width="2.6"/>';
      svg += '<rect x="215" y="102" width="170" height="25" rx="12" fill="' + (isExplain ? '#065f46' : '#1e293b') + '" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-width="2"/>';
      svg += '<text x="300" y="120" text-anchor="middle" fill="' + (isExplain ? '#ecfdf5' : '#fde047') + '" font-size="16" font-weight="900">' + (isExplain ? (a + ' + ' + b + ' = ' + (a + b)) : '？') + '</text>';
    } else if (mode === 'sub') {
      var total = parseInt(v.total, 10) || 12, sub = parseInt(v.sub, 10) || 4, left = Math.max(0, total - sub);
      // 左侧剩 ?（答后显示），右侧虚线圈走并斜线划掉 sub 个
      svg += '<rect x="24" y="14" width="290" height="70" rx="12" fill="rgba(52,211,153,0.09)" stroke="' + (isExplain ? '#34d399' : '#38bdf8') + '" stroke-width="2"/>';
      svg += drawIconCluster(icon, left, 32, 18, 274, 62, isExplain ? '#34d399' : '#38bdf8');
      svg += '<rect x="330" y="14" width="246" height="70" rx="12" fill="rgba(248,113,113,0.10)" stroke="#f87171" stroke-dasharray="7,4" stroke-width="2.4"/>';
      svg += drawIconCluster(icon, sub, 338, 18, 230, 62, '#f87171', { splitIndex: 0, crossFrom: 0, cls2: isExplain ? 'svg-fly-away' : '' });
      // 底部大括号标总数 total
      svg += '<path d="M28 90 Q28 100 42 100 L282 100 L300 109 L318 100 L558 100 Q572 100 572 90" fill="none" stroke="#fbbf24" stroke-width="2.4"/>';
      svg += '<rect x="196" y="102" width="208" height="25" rx="12" fill="' + (isExplain ? '#065f46' : '#1e293b') + '" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-width="2"/>';
      svg += '<text x="300" y="120" text-anchor="middle" fill="' + (isExplain ? '#ecfdf5' : '#fde047') + '" font-size="16" font-weight="900">' + (isExplain ? (total + ' - ' + sub + ' = ' + left) : ('一共 ' + total + ' ' + esc(v.unit || '个'))) + '</text>';
    } else if (mode === 'chain_sub') {
      var t3 = parseInt(v.total, 10) || 10, s1 = parseInt(v.s1, 10) || 3, s2 = parseInt(v.s2, 10) || 2, rem3 = Math.max(0, t3 - s1 - s2);
      svg += '<rect x="20" y="14" width="206" height="70" rx="12" fill="rgba(52,211,153,0.09)" stroke="#34d399" stroke-width="2"/>';
      svg += drawIconCluster(icon, rem3, 28, 18, 190, 62, '#34d399');
      svg += '<rect x="238" y="14" width="166" height="70" rx="12" fill="rgba(251,146,60,0.10)" stroke="#fb923c" stroke-dasharray="6,4" stroke-width="2"/>';
      svg += drawIconCluster(icon, s1, 246, 18, 150, 62, '#fb923c', { splitIndex: 0, crossFrom: 0 });
      svg += '<rect x="416" y="14" width="164" height="70" rx="12" fill="rgba(248,113,113,0.10)" stroke="#f87171" stroke-dasharray="6,4" stroke-width="2"/>';
      svg += drawIconCluster(icon, s2, 424, 18, 148, 62, '#f87171', { splitIndex: 0, crossFrom: 0 });
      svg += '<rect x="165" y="96" width="270" height="27" rx="13" fill="' + (isExplain ? '#065f46' : '#1e293b') + '" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-width="2"/>';
      svg += '<text x="300" y="115" text-anchor="middle" fill="' + (isExplain ? '#ecfdf5' : '#fde047') + '" font-size="16" font-weight="900">' + (isExplain ? (t3 + ' - ' + s1 + ' - ' + s2 + ' = ' + rem3) : ('一共 ' + t3 + ' ' + esc(v.unit || '个') + ' · 划掉 ' + s1 + ' 又划掉 ' + s2)) + '</text>';
    } else {
      // chain_add 连加三组
      var c1 = parseInt(v.a, 10) || 3, c2 = parseInt(v.b, 10) || 4, c3 = parseInt(v.c, 10) || 2;
      svg += '<rect x="18" y="14" width="176" height="70" rx="12" fill="rgba(56,189,248,0.10)" stroke="#38bdf8" stroke-width="2"/>';
      svg += drawIconCluster(icon, c1, 24, 18, 164, 62, '#38bdf8');
      svg += '<rect x="212" y="14" width="176" height="70" rx="12" fill="rgba(251,146,60,0.10)" stroke="#fb923c" stroke-width="2"/>';
      svg += drawIconCluster(icon, c2, 218, 18, 164, 62, '#fb923c');
      svg += '<rect x="406" y="14" width="176" height="70" rx="12" fill="rgba(52,211,153,0.10)" stroke="#34d399" stroke-width="2"/>';
      svg += drawIconCluster(icon, c3, 412, 18, 164, 62, '#34d399');
      svg += '<path d="M24 90 Q24 100 38 100 L282 100 L300 109 L318 100 L562 100 Q576 100 576 90" fill="none" stroke="#fbbf24" stroke-width="2.4"/>';
      svg += '<rect x="175" y="102" width="250" height="25" rx="12" fill="' + (isExplain ? '#065f46' : '#1e293b') + '" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-width="2"/>';
      svg += '<text x="300" y="120" text-anchor="middle" fill="' + (isExplain ? '#ecfdf5' : '#fde047') + '" font-size="16" font-weight="900">' + (isExplain ? (c1 + ' + ' + c2 + ' + ' + c3 + ' = ' + (c1 + c2 + c3)) : '？') + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  // 一年级必考：大表盘钟表认读（整时 / 半时 / 刚过 / 快到）
  function renderMathClock(v, isExplain) {
    var hour = parseInt(v.hour, 10) || 3;
    var minute = parseInt(v.minute, 10) || 0;
    var cx = 300, cy = 66, r = 56;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 表盘外圈
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#fefce8" stroke="#f59e0b" stroke-width="4.5"/>';
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r - 4) + '" fill="none" stroke="#fde68a" stroke-width="1.5"/>';
    // 12 个数字与刻度
    for (var n = 1; n <= 12; n++) {
      var ang = (n * 30 - 90) * Math.PI / 180;
      var tx = cx + Math.cos(ang) * (r - 14);
      var ty = cy + Math.sin(ang) * (r - 14) + 4.5;
      var k1x = cx + Math.cos(ang) * (r - 5), k1y = cy + Math.sin(ang) * (r - 5);
      var k2x = cx + Math.cos(ang) * (r - 1), k2y = cy + Math.sin(ang) * (r - 1);
      svg += '<line x1="' + k1x.toFixed(1) + '" y1="' + k1y.toFixed(1) + '" x2="' + k2x.toFixed(1) + '" y2="' + k2y.toFixed(1) + '" stroke="#92400e" stroke-width="' + (n % 3 === 0 ? '2.4' : '1.4') + '"/>';
      svg += '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="middle" fill="#1e293b" font-size="' + (n % 3 === 0 ? '13' : '11') + '" font-weight="900">' + n + '</text>';
    }
    // 分针（蓝长针）
    var mAng = (minute * 6 - 90) * Math.PI / 180;
    var mx = cx + Math.cos(mAng) * 39, my = cy + Math.sin(mAng) * 39;
    svg += '<line x1="' + cx + '" y1="' + cy + '" x2="' + mx.toFixed(1) + '" y2="' + my.toFixed(1) + '" stroke="#2563eb" stroke-width="3.6" stroke-linecap="round"/>';
    // 时针（红短粗针）
    var hVal = (hour % 12) + (minute / 60);
    var hAng = (hVal * 30 - 90) * Math.PI / 180;
    var hx = cx + Math.cos(hAng) * 26, hy = cy + Math.sin(hAng) * 26;
    svg += '<line x1="' + cx + '" y1="' + cy + '" x2="' + hx.toFixed(1) + '" y2="' + hy.toFixed(1) + '" stroke="#dc2626" stroke-width="5.2" stroke-linecap="round"/>';
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="4.5" fill="#0f172a" stroke="#fbbf24" stroke-width="1.8"/>';
    // 两侧图例：红短=时，蓝长=分
    svg += '<rect x="34" y="42" width="142" height="48" rx="12" fill="rgba(255,255,255,0.05)" stroke="rgba(148,163,184,0.28)" stroke-width="1.5"/>';
    svg += '<line x1="48" y1="57" x2="72" y2="57" stroke="#ef4444" stroke-width="4.5" stroke-linecap="round"/>';
    svg += '<text x="82" y="62" fill="#fca5a5" font-size="13" font-weight="900">短针 = 时</text>';
    svg += '<line x1="48" y1="77" x2="76" y2="77" stroke="#3b82f6" stroke-width="3.2" stroke-linecap="round"/>';
    svg += '<text x="82" y="81" fill="#93c5fd" font-size="13" font-weight="900">长针 = 分</text>';
    if (isExplain && v.answerLabel) {
      svg += '<rect class="svg-pop-in" x="420" y="46" width="150" height="40" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="495" y="72" text-anchor="middle" fill="#ecfdf5" font-size="18" font-weight="900">' + esc(v.answerLabel) + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  // 一年级必考：认识平面/立体图形 & 数图形
  function renderMathShape(v, isExplain) {
    var mode = v.mode || 'single';
    var shape = v.shape || 'triangle';
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';

    function drawOneShape(sh, cx, cy, col) {
      if (sh === 'square') {
        return '<rect x="' + (cx - 34) + '" y="' + (cy - 34) + '" width="68" height="68" rx="3" fill="' + col + '" fill-opacity="0.28" stroke="' + col + '" stroke-width="3.5"/>';
      }
      if (sh === 'rect') {
        return '<rect x="' + (cx - 56) + '" y="' + (cy - 30) + '" width="112" height="60" rx="3" fill="' + col + '" fill-opacity="0.28" stroke="' + col + '" stroke-width="3.5"/>';
      }
      if (sh === 'triangle') {
        return '<polygon points="' + cx + ',' + (cy - 38) + ' ' + (cx - 46) + ',' + (cy + 34) + ' ' + (cx + 46) + ',' + (cy + 34) + '" fill="' + col + '" fill-opacity="0.28" stroke="' + col + '" stroke-width="3.5" stroke-linejoin="round"/>';
      }
      if (sh === 'circle') {
        return '<circle cx="' + cx + '" cy="' + cy + '" r="36" fill="' + col + '" fill-opacity="0.28" stroke="' + col + '" stroke-width="3.5"/>';
      }
      if (sh === 'parallelogram') {
        return '<polygon points="' + (cx - 32) + ',' + (cy - 28) + ' ' + (cx + 56) + ',' + (cy - 28) + ' ' + (cx + 32) + ',' + (cy + 28) + ' ' + (cx - 56) + ',' + (cy + 28) + '" fill="' + col + '" fill-opacity="0.28" stroke="' + col + '" stroke-width="3.5" stroke-linejoin="round"/>';
      }
      if (sh === 'cube') {
        return '<g>' +
          '<rect x="' + (cx - 30) + '" y="' + (cy - 18) + '" width="50" height="50" fill="' + col + '" fill-opacity="0.34" stroke="' + col + '" stroke-width="3"/>' +
          '<polygon points="' + (cx - 30) + ',' + (cy - 18) + ' ' + (cx - 12) + ',' + (cy - 36) + ' ' + (cx + 38) + ',' + (cy - 36) + ' ' + (cx + 20) + ',' + (cy - 18) + '" fill="' + col + '" fill-opacity="0.52" stroke="' + col + '" stroke-width="2.6"/>' +
          '<polygon points="' + (cx + 20) + ',' + (cy - 18) + ' ' + (cx + 38) + ',' + (cy - 36) + ' ' + (cx + 38) + ',' + (cy + 14) + ' ' + (cx + 20) + ',' + (cy + 32) + '" fill="' + col + '" fill-opacity="0.20" stroke="' + col + '" stroke-width="2.6"/>' +
          '</g>';
      }
      if (sh === 'cuboid') {
        return '<g>' +
          '<rect x="' + (cx - 52) + '" y="' + (cy - 14) + '" width="86" height="44" fill="' + col + '" fill-opacity="0.34" stroke="' + col + '" stroke-width="3"/>' +
          '<polygon points="' + (cx - 52) + ',' + (cy - 14) + ' ' + (cx - 34) + ',' + (cy - 32) + ' ' + (cx + 52) + ',' + (cy - 32) + ' ' + (cx + 34) + ',' + (cy - 14) + '" fill="' + col + '" fill-opacity="0.52" stroke="' + col + '" stroke-width="2.6"/>' +
          '<polygon points="' + (cx + 34) + ',' + (cy - 14) + ' ' + (cx + 52) + ',' + (cy - 32) + ' ' + (cx + 52) + ',' + (cy + 12) + ' ' + (cx + 34) + ',' + (cy + 30) + '" fill="' + col + '" fill-opacity="0.20" stroke="' + col + '" stroke-width="2.6"/>' +
          '</g>';
      }
      if (sh === 'cylinder') {
        return '<g>' +
          '<path d="M' + (cx - 28) + ' ' + (cy - 24) + ' L' + (cx - 28) + ' ' + (cy + 24) + ' A28 11 0 0 0 ' + (cx + 28) + ' ' + (cy + 24) + ' L' + (cx + 28) + ' ' + (cy - 24) + ' Z" fill="' + col + '" fill-opacity="0.30" stroke="' + col + '" stroke-width="3"/>' +
          '<ellipse cx="' + cx + '" cy="' + (cy - 24) + '" rx="28" ry="11" fill="' + col + '" fill-opacity="0.55" stroke="' + col + '" stroke-width="3"/>' +
          '</g>';
      }
      // sphere 球
      return '<g>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="35" fill="' + col + '" fill-opacity="0.32" stroke="' + col + '" stroke-width="3.2"/>' +
        '<ellipse cx="' + cx + '" cy="' + cy + '" rx="35" ry="11" fill="none" stroke="' + col + '" stroke-dasharray="4,3" stroke-width="1.8" opacity="0.75"/>' +
        '<circle cx="' + (cx - 12) + '" cy="' + (cy - 12) + '" r="8" fill="#fff" opacity="0.35"/>' +
        '</g>';
    }

    if (mode === 'count_tri') {
      // 经典数三角形（2拼=3个，或3拼=6个）
      var parts = parseInt(v.parts, 10) || 2;
      svg += '<polygon points="300,16 170,114 430,114" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="3.2" stroke-linejoin="round"/>';
      if (parts === 2) {
        svg += '<line x1="300" y1="16" x2="300" y2="114" stroke="#fbbf24" stroke-width="3"/>';
        if (isExplain) {
          svg += '<text x="255" y="92" text-anchor="middle" fill="#fde047" font-size="16" font-weight="900">①</text>';
          svg += '<text x="345" y="92" text-anchor="middle" fill="#fde047" font-size="16" font-weight="900">②</text>';
          svg += '<text x="510" y="72" text-anchor="middle" fill="#6ee7b7" font-size="16" font-weight="900">2小 + 1大 = 3</text>';
        }
      } else {
        svg += '<line x1="300" y1="16" x2="256" y2="114" stroke="#fbbf24" stroke-width="2.8"/>';
        svg += '<line x1="300" y1="16" x2="344" y2="114" stroke="#fbbf24" stroke-width="2.8"/>';
        if (isExplain) {
          svg += '<text x="515" y="72" text-anchor="middle" fill="#6ee7b7" font-size="16" font-weight="900">3 + 2 + 1 = 6</text>';
        }
      }
    } else if (mode === 'count_rect') {
      // 田字格或并排数长方形/正方形
      var colsR = parseInt(v.cols, 10) || 2;
      if (colsR === 2) {
        svg += '<rect x="180" y="24" width="240" height="84" fill="rgba(52,211,153,0.15)" stroke="#34d399" stroke-width="3.2"/>';
        svg += '<line x1="300" y1="24" x2="300" y2="108" stroke="#fbbf24" stroke-width="3"/>';
        if (isExplain) {
          svg += '<text x="240" y="72" text-anchor="middle" fill="#fde047" font-size="18" font-weight="900">①</text>';
          svg += '<text x="360" y="72" text-anchor="middle" fill="#fde047" font-size="18" font-weight="900">②</text>';
          svg += '<text x="515" y="72" text-anchor="middle" fill="#6ee7b7" font-size="16" font-weight="900">2小 + 1大 = 3</text>';
        }
      } else {
        svg += '<rect x="230" y="18" width="140" height="96" fill="rgba(167,139,250,0.15)" stroke="#a78bfa" stroke-width="3.2"/>';
        svg += '<line x1="300" y1="18" x2="300" y2="114" stroke="#fbbf24" stroke-width="2.6"/>';
        svg += '<line x1="230" y1="66" x2="370" y2="66" stroke="#fbbf24" stroke-width="2.6"/>';
        if (isExplain) {
          svg += '<text x="485" y="72" text-anchor="middle" fill="#6ee7b7" font-size="16" font-weight="900">4小 + 1大 = 5</text>';
        }
      }
    } else {
      var colMap = { square: '#38bdf8', rect: '#34d399', triangle: '#fbbf24', circle: '#f472b6', parallelogram: '#a78bfa', cube: '#38bdf8', cuboid: '#34d399', cylinder: '#fb923c', sphere: '#f472b6' };
      svg += drawOneShape(shape, 300, 66, colMap[shape] || '#38bdf8');
      if (isExplain && v.answerLabel) {
        svg += '<rect class="svg-pop-in" x="424" y="46" width="148" height="40" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
        svg += '<text x="498" y="72" text-anchor="middle" fill="#ecfdf5" font-size="17" font-weight="900">' + esc(v.answerLabel) + '</text>';
      }
    }
    svg += '</svg>';
    return svg;
  }

  function renderStoryScene(v, isExplain) {
    if (isExplain) {
      if (!v.clue) return '';
      var clueHtml = window.SOTV_KID ? window.SOTV_KID.renderRichHtml(v.clue) : esc(v.clue);
      return '<div class="sotv-clue-box"><span class="sotv-clue-tag">原句线索</span><span class="sotv-clue-text">' + clueHtml + '</span></div>';
    }
    if (!window.SOTV_STORY_SCENES) return '';
    var svg = window.SOTV_STORY_SCENES.render(v.scene || 'spring', v.customSvg);
    var badge = v.badge ? '<div class="sotv-scene-badge">' + esc(v.badge) + '</div>' : '';
    return '<div class="sotv-visual-scene">' + svg + badge + '</div>';
  }

  // 数轴区间（两个数之间有几个 / 从第 A 页读到第 B 页共几页）
  function renderMathBetween(v, isExplain) {
    var start = parseInt(v.start, 10); if (isNaN(start)) start = 12;
    var end = parseInt(v.end, 10); if (isNaN(end)) end = 16;
    var inclusive = v.mode === 'inclusive';
    var lo = start - 1, hi = end + 1;
    var totalTicks = Math.max(2, hi - lo);
    var xLeft = 48, xRight = 552, span = xRight - xLeft;
    var step = span / totalTicks;
    var ans = inclusive ? (end - start + 1) : Math.max(0, end - start - 1);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    svg += '<line x1="28" y1="68" x2="572" y2="68" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>';
    svg += '<polygon points="572,62 584,68 572,74" fill="#64748b"/>';
    for (var n = lo; n <= hi; n++) {
      var x = xLeft + (n - lo) * step;
      var isEnd = (n === start || n === end);
      var isMid = (n > start && n < end);
      var isLit = isExplain && (isMid || (inclusive && isEnd));
      svg += '<line x1="' + x.toFixed(1) + '" y1="60" x2="' + x.toFixed(1) + '" y2="76" stroke="' + (isEnd ? '#fb923c' : '#94a3b8') + '" stroke-width="2.4"/>';
      if (isEnd) {
        svg += '<circle cx="' + x.toFixed(1) + '" cy="46" r="14" fill="' + (isLit ? '#34d399' : '#fb923c') + '" stroke="#fff" stroke-width="2"/>';
        svg += '<text x="' + x.toFixed(1) + '" y="51" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="900">' + n + '</text>';
      } else if (isLit) {
        svg += '<circle class="svg-pop-in" cx="' + x.toFixed(1) + '" cy="46" r="13" fill="#34d399"/>';
        svg += '<text x="' + x.toFixed(1) + '" y="51" text-anchor="middle" fill="#052e16" font-size="13" font-weight="900">' + n + '</text>';
      } else {
        svg += '<text x="' + x.toFixed(1) + '" y="48" text-anchor="middle" fill="' + (isMid ? '#e2e8f0' : '#64748b') + '" font-size="13" font-weight="700">' + (isMid && !isExplain ? '?' : n) + '</text>';
      }
      svg += '<text x="' + x.toFixed(1) + '" y="94" text-anchor="middle" fill="#64748b" font-size="11" font-weight="700">' + (isMid && !isExplain ? '' : n) + '</text>';
    }
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="135" y="100" width="330" height="25" rx="12" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      var txt = inclusive
        ? ('头尾都算：' + end + ' - ' + start + ' + 1 = ' + ans + ' 页')
        : ('不算两头：' + end + ' - ' + start + ' - 1 = ' + ans + ' 个');
      svg += '<text x="300" y="117" text-anchor="middle" fill="#ecfdf5" font-size="14" font-weight="900">' + esc(txt) + '</text>';
    } else {
      svg += '<rect x="170" y="100" width="260" height="25" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="300" y="117" text-anchor="middle" fill="#fde047" font-size="13" font-weight="900">' + (inclusive ? ('从第 ' + start + ' 页数到第 ' + end + ' 页（含头尾）') : ('数一数 ' + start + ' 和 ' + end + ' 中间有几个？')) + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  // 数位计数器（十位 / 个位穿珠子）
  function renderMathPlace(v, isExplain) {
    var tens = Math.max(0, Math.min(9, parseInt(v.tens, 10) || 0));
    var ones = Math.max(0, Math.min(9, parseInt(v.ones, 10) || 0));
    var val = parseInt(v.value, 10); if (isNaN(val)) val = tens * 10 + ones;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 底座
    svg += '<rect x="150" y="92" width="300" height="16" rx="6" fill="#475569" stroke="#94a3b8" stroke-width="1.6"/>';
    svg += '<rect x="218" y="14" width="10" height="78" rx="4" fill="#94a3b8"/>';
    svg += '<rect x="372" y="14" width="10" height="78" rx="4" fill="#94a3b8"/>';
    for (var t = 0; t < tens; t++) {
      var ty = 82 - t * 11;
      svg += '<ellipse cx="223" cy="' + ty + '" rx="22" ry="6.5" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.4"/>';
    }
    for (var o = 0; o < ones; o++) {
      var oy = 82 - o * 11;
      svg += '<ellipse cx="377" cy="' + oy + '" rx="22" ry="6.5" fill="#fb923c" stroke="#ffedd5" stroke-width="1.4"/>';
    }
    svg += '<text x="223" y="105" text-anchor="middle" fill="#e0f2fe" font-size="13" font-weight="900">十位</text>';
    svg += '<text x="377" y="105" text-anchor="middle" fill="#ffedd5" font-size="13" font-weight="900">个位</text>';
    svg += '<text x="150" y="56" text-anchor="end" fill="#7dd3fc" font-size="22" font-weight="900">' + tens + '</text>';
    svg += '<text x="450" y="56" text-anchor="start" fill="#fdba74" font-size="22" font-weight="900">' + ones + '</text>';
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="165" y="110" width="270" height="19" rx="9" fill="#065f46" stroke="#34d399" stroke-width="1.6"/>';
      svg += '<text x="300" y="124" text-anchor="middle" fill="#ecfdf5" font-size="13" font-weight="900">' + tens + ' 个十 + ' + ones + ' 个一 = ' + val + '</text>';
    } else {
      svg += '<text x="300" y="123" text-anchor="middle" fill="#fde047" font-size="13" font-weight="800">十位 ' + tens + ' 颗 · 个位 ' + ones + ' 颗</text>';
    }
    svg += '</svg>';
    return svg;
  }

  // 错缝砌砖墙（虚线标出缺口）
  function renderMathBrick(v, isExplain) {
    var rows = Math.max(3, parseInt(v.rows, 10) || 5);
    var cols = Math.max(4, parseInt(v.cols, 10) || 6);
    var holes = v.holes || [];
    var holeMap = {};
    for (var i = 0; i < holes.length; i++) {
      holeMap[holes[i][0] + '_' + holes[i][1]] = i + 1;
    }
    var bw = 66, bh = 20, x0 = 96, y0 = 10;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    for (var r = 0; r < rows; r++) {
      var off = (r % 2 === 1) ? bw / 2 : 0;
      var y = y0 + r * (bh + 2);
      if (r % 2 === 1) {
        svg += '<rect x="' + x0 + '" y="' + y + '" width="' + (bw / 2 - 2) + '" height="' + bh + '" rx="3" fill="#9a3412" stroke="#fed7aa" stroke-width="1"/>';
      }
      var maxC = (r % 2 === 1) ? (cols - 1) : cols;
      for (var c = 0; c < maxC; c++) {
        var x = x0 + off + c * bw;
        var hIdx = holeMap[r + '_' + c];
        if (hIdx) {
          svg += '<rect class="' + (isExplain ? 'svg-diff-blink' : '') + '" x="' + x + '" y="' + y + '" width="' + (bw - 2) + '" height="' + bh + '" rx="3" fill="' + (isExplain ? 'rgba(52,211,153,0.28)' : 'rgba(251,191,36,0.16)') + '" stroke="' + (isExplain ? '#34d399' : '#fbbf24') + '" stroke-dasharray="4,3" stroke-width="2"/>';
          if (isExplain) {
            svg += '<text x="' + (x + bw / 2 - 1) + '" y="' + (y + 15) + '" text-anchor="middle" fill="#fde047" font-size="13" font-weight="900">' + hIdx + '</text>';
          }
        } else {
          svg += '<rect x="' + x + '" y="' + y + '" width="' + (bw - 2) + '" height="' + bh + '" rx="3" fill="#c2410c" stroke="#fed7aa" stroke-width="1"/>';
        }
      }
      if (r % 2 === 1) {
        svg += '<rect x="' + (x0 + off + maxC * bw) + '" y="' + y + '" width="' + (bw / 2 - 2) + '" height="' + bh + '" rx="3" fill="#9a3412" stroke="#fed7aa" stroke-width="1"/>';
      }
    }
    svg += '<text x="300" y="126" text-anchor="middle" fill="' + (isExplain ? '#6ee7b7' : '#fde047') + '" font-size="13" font-weight="900">' +
      (isExplain ? ('按层数齐，共缺 ' + holes.length + ' 块砖！') : '提示：每层对齐，一排共 6 块砖') + '</text>';
    svg += '</svg>';
    return svg;
  }

  // 第 N 笔纯图形田字格（前 N-1 笔墨色，待选与后续灰色；讲解态橙色高亮第 N 笔）
  function renderStrokeNth(v, isExplain) {
    var paths = v.paths || [];
    var nth = Math.max(1, parseInt(v.nth, 10) || 1);
    var total = parseInt(v.total, 10) || paths.length;
    var ch = v.char || '';
    var targetName = v.targetName || '';
    var svg = '<svg viewBox="0 0 600 138" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="136" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 田字格背景
    svg += '<rect x="234" y="9" width="120" height="120" rx="12" fill="#fffaf0" stroke="#d4917e" stroke-width="3"/>';
    svg += '<path d="M294 9 V129 M234 69 H354" stroke="#e9b2a9" stroke-width="1.6" stroke-dasharray="6 5"/>';
    svg += '<g transform="translate(234 114.5) scale(0.1172 -0.1172)">';
    for (var i = 0; i < paths.length; i++) {
      var fill = '#d1d5db';
      if (i < nth - 1) fill = '#183c47';
      else if (i === nth - 1 && isExplain) fill = '#ed6828';
      svg += '<path d="' + esc(paths[i]) + '" fill="' + fill + '"/>';
    }
    svg += '</g>';
    svg += '<text x="386" y="48" fill="#66dac0" font-size="16" font-weight="900">第 ' + nth + ' 笔 / 共 ' + total + ' 笔</text>';
    if (isExplain) {
      svg += '<text x="386" y="84" fill="#fde047" font-size="22" font-weight="900">“' + esc(ch) + '” → ' + esc(targetName) + '</text>';
    } else {
      svg += '<text x="386" y="82" fill="#cbd5e1" font-size="15" font-weight="800">深色已写，下一笔是？</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderVisualHtml(visual, mode) {
    if (!visual || typeof visual !== 'object') return '';
    var isExplain = mode === 'explain';
    var t = String(visual.type || '');
    if (t === 'math_add') return '<div class="sotv-visual-card">' + renderMathAdd(visual, isExplain) + '</div>';
    if (t === 'math_sub') return '<div class="sotv-visual-card">' + renderMathSub(visual, isExplain) + '</div>';
    if (t === 'math_compare') return '<div class="sotv-visual-card">' + renderMathCompare(visual, isExplain) + '</div>';
    if (t === 'math_queue') return '<div class="sotv-visual-card">' + renderMathQueue(visual, isExplain) + '</div>';
    if (t === 'math_reverse') return '<div class="sotv-visual-card">' + renderMathReverse(visual, isExplain) + '</div>';
    if (t === 'math_order') return '<div class="sotv-visual-card">' + renderMathOrder(visual, isExplain) + '</div>';
    if (t === 'math_carry10') return '<div class="sotv-visual-card">' + renderMathCarry10(visual, isExplain) + '</div>';
    if (t === 'math_borrow10') return '<div class="sotv-visual-card">' + renderMathBorrow10(visual, isExplain) + '</div>';
    if (t === 'math_twodigit') return '<div class="sotv-visual-card">' + renderMathTwoDigit(visual, isExplain) + '</div>';
    if (t === 'math_bracket') return '<div class="sotv-visual-card">' + renderMathBracket(visual, isExplain) + '</div>';
    if (t === 'math_clock') return '<div class="sotv-visual-card">' + renderMathClock(visual, isExplain) + '</div>';
    if (t === 'math_shape') return '<div class="sotv-visual-card">' + renderMathShape(visual, isExplain) + '</div>';
    if (t === 'math_between') return '<div class="sotv-visual-card">' + renderMathBetween(visual, isExplain) + '</div>';
    if (t === 'math_place') return '<div class="sotv-visual-card">' + renderMathPlace(visual, isExplain) + '</div>';
    if (t === 'math_brick') return '<div class="sotv-visual-card">' + renderMathBrick(visual, isExplain) + '</div>';
    if (t === 'stroke_nth') return '<div class="sotv-visual-card">' + renderStrokeNth(visual, isExplain) + '</div>';
    if (t === 'story_scene') return renderStoryScene(visual, isExplain);
    return '';
  }

  window.SOTV_VISUAL = {
    render: renderVisualHtml
  };
})();
