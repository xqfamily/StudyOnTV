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

  function renderMathCarry10(v, isExplain) {
    var big = parseInt(v.big, 10) || Math.max(parseInt(v.a, 10) || 8, parseInt(v.b, 10) || 5);
    var small = parseInt(v.small, 10) || Math.min(parseInt(v.a, 10) || 8, parseInt(v.b, 10) || 5);
    var need = parseInt(v.need, 10) || (10 - big);
    var rem = parseInt(v.rem, 10) || Math.max(0, small - need);
    var sum = big + small;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    svg += '<text x="148" y="21" text-anchor="middle" fill="#7dd3fc" font-size="13" font-weight="900">凑十格（先放 ' + big + '，还差 ' + need + ' 凑成 10）</text>';
    // 左侧标准 2x5 十格阵
    for (var i = 0; i < 10; i++) {
      var col = i % 5, row = Math.floor(i / 5);
      var gx = 28 + col * 48, gy = 28 + row * 32;
      svg += '<rect x="' + gx + '" y="' + gy + '" width="44" height="28" rx="6" fill="rgba(255,255,255,0.04)" stroke="rgba(148,163,184,0.35)" stroke-width="1.5"/>';
      if (i < big) {
        svg += '<circle cx="' + (gx + 22) + '" cy="' + (gy + 14) + '" r="9.5" fill="#38bdf8"/>';
      } else if (isExplain) {
        svg += '<circle class="svg-pop-in" cx="' + (gx + 22) + '" cy="' + (gy + 14) + '" r="9.5" fill="#fb923c" stroke="#fde047" stroke-width="1.8"/>';
      } else {
        svg += '<circle class="svg-diff-blink" cx="' + (gx + 22) + '" cy="' + (gy + 14) + '" r="8.5" fill="none" stroke="#fbbf24" stroke-dasharray="3,2" stroke-width="2"/>';
      }
    }
    // 箭头引导：分出 need 颗补满十
    svg += '<path d="M320 56 Q298 44 276 56" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-dasharray="4,3"/>';
    svg += '<polygon points="274,56 282,51 281,61" fill="#fbbf24"/>';
    svg += '<text x="299" y="42" text-anchor="middle" fill="#fde047" font-size="12" font-weight="900">借' + need + '</text>';
    // 右侧小数分组：前 need 颗虚线标出凑十，剩余 rem 颗留右侧
    svg += '<text x="454" y="21" text-anchor="middle" fill="#fdba74" font-size="13" font-weight="900">把 ' + small + ' 拆成 ' + need + ' 和 ' + rem + '</text>';
    svg += '<rect x="330" y="28" width="246" height="60" rx="12" fill="rgba(251,146,60,0.08)" stroke="rgba(251,146,60,0.42)" stroke-width="1.6"/>';
    for (var j = 0; j < small; j++) {
      var rcol = j % 5, rrow = Math.floor(j / 5);
      var rx = 354 + rcol * 44, ry = 43 + rrow * 28;
      var moved = j < need;
      if (moved && isExplain) {
        svg += '<circle cx="' + rx + '" cy="' + ry + '" r="8.5" fill="none" stroke="#fb923c" stroke-dasharray="3,2" stroke-width="1.6" opacity="0.45"/>';
      } else {
        svg += '<circle class="' + (moved ? 'svg-diff-blink' : '') + '" cx="' + rx + '" cy="' + ry + '" r="9.5" fill="' + (moved ? '#fbbf24' : '#fb923c') + '"/>';
      }
    }
    // 底部口诀脚手架（做题态绝不剧透最终得数）
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="115" y="98" width="370" height="26" rx="13" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="15" font-weight="900">凑十法：' + big + ' + ' + need + ' = 10，10 + ' + rem + ' = ' + sum + '</text>';
    } else {
      svg += '<rect x="120" y="98" width="360" height="26" rx="13" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">凑十法：' + big + ' + ' + need + ' = 10，再算 10 + ' + rem + ' = ？</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderMathBorrow10(v, isExplain) {
    var a = parseInt(v.a, 10) || 15;
    var b = parseInt(v.b, 10) || 8;
    var ones = parseInt(v.ones, 10);
    if (isNaN(ones)) ones = a - 10;
    var tenLeft = Math.max(0, 10 - b);
    var ans = a - b;
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    svg += '<text x="150" y="21" text-anchor="middle" fill="#fca5a5" font-size="13" font-weight="900">先把 10 里面减掉 ' + b + '（剩 ' + tenLeft + '）</text>';
    // 左侧 10 格十格阵：先划掉后 b 颗，留下前 tenLeft 颗
    for (var i = 0; i < 10; i++) {
      var col = i % 5, row = Math.floor(i / 5);
      var gx = 28 + col * 48, gy = 28 + row * 32;
      svg += '<rect x="' + gx + '" y="' + gy + '" width="44" height="28" rx="6" fill="rgba(255,255,255,0.04)" stroke="rgba(148,163,184,0.35)" stroke-width="1.5"/>';
      var cx = gx + 22, cy = gy + 14;
      if (i < tenLeft) {
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="9.5" fill="#34d399"/>';
      } else {
        svg += '<g class="' + (isExplain ? 'svg-fly-away' : '') + '">';
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="9.5" fill="#f87171" opacity="0.72"/>';
        svg += '<line x1="' + (cx - 10) + '" y1="' + (cy - 9) + '" x2="' + (cx + 10) + '" y2="' + (cy + 9) + '" stroke="#fee2e2" stroke-width="2.4" stroke-linecap="round"/>';
        svg += '</g>';
      }
    }
    svg += '<text x="300" y="64" text-anchor="middle" fill="#fde047" font-size="22" font-weight="900">+</text>';
    // 右侧剩余个位 ones 颗
    svg += '<text x="454" y="21" text-anchor="middle" fill="#7dd3fc" font-size="13" font-weight="900">原来剩下的个位：' + ones + '</text>';
    svg += '<rect x="330" y="28" width="246" height="60" rx="12" fill="rgba(56,189,248,0.10)" stroke="rgba(56,189,248,0.45)" stroke-width="1.6"/>';
    for (var j = 0; j < ones; j++) {
      var rcol = j % 5, rrow = Math.floor(j / 5);
      var rx = 354 + rcol * 44, ry = 43 + rrow * 28;
      svg += '<circle cx="' + rx + '" cy="' + ry + '" r="9.5" fill="#38bdf8"/>';
    }
    if (isExplain) {
      svg += '<rect class="svg-pop-in" x="105" y="98" width="390" height="26" rx="13" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="15" font-weight="900">破十法：10 - ' + b + ' = ' + tenLeft + '，' + tenLeft + ' + ' + ones + ' = ' + ans + '</text>';
    } else {
      svg += '<rect x="110" y="98" width="380" height="26" rx="13" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
      svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">破十法：10 - ' + b + ' = ' + tenLeft + '，再算 ' + tenLeft + ' + ' + ones + ' = ？</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderMathTwoDigit(v, isExplain) {
    var a = parseInt(v.a, 10) || 25;
    var b = parseInt(v.b, 10) || 7;
    var isAdd = v.op === '+';
    var tens = Math.floor(a / 10);
    var ones = a % 10;
    var ans = isAdd ? (a + b) : (a - b);
    var svg = '<svg viewBox="0 0 600 132" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="1" y="1" width="598" height="130" rx="16" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>';
    // 左侧：整十捆
    var tenShown = Math.min(tens, 5);
    svg += '<text x="128" y="21" text-anchor="middle" fill="#7dd3fc" font-size="13" font-weight="900">十位：' + tens + ' 捆十（' + (tens * 10) + '）</text>';
    svg += '<rect x="18" y="28" width="220" height="60" rx="12" fill="rgba(56,189,248,0.09)" stroke="rgba(56,189,248,0.4)" stroke-width="1.6"/>';
    for (var t = 0; t < tenShown; t++) {
      var bx = 30 + t * 40;
      var borrowed = (!isAdd && t === tenShown - 1);
      svg += '<rect class="' + (borrowed ? 'svg-diff-blink' : '') + '" x="' + bx + '" y="36" width="32" height="44" rx="7" fill="' + (borrowed ? 'rgba(251,191,36,0.22)' : 'rgba(56,189,248,0.28)') + '" stroke="' + (borrowed ? '#fbbf24' : '#38bdf8') + '" stroke-width="1.8"/>';
      svg += '<text x="' + (bx + 16) + '" y="64" text-anchor="middle" fill="' + (borrowed ? '#fde047' : '#e0f2fe') + '" font-size="14" font-weight="900">10</text>';
    }
    // 右侧：个位操作区
    if (isAdd) {
      var onesSum = ones + b;
      svg += '<text x="414" y="21" text-anchor="middle" fill="#fdba74" font-size="13" font-weight="900">个位满十进 1：' + ones + ' + ' + b + '</text>';
      svg += '<rect x="256" y="28" width="326" height="60" rx="12" fill="rgba(251,146,60,0.09)" stroke="rgba(251,146,60,0.45)" stroke-width="1.6"/>';
      svg += drawIconCluster('star', ones, 264, 32, 146, 52, '#38bdf8');
      svg += '<text x="418" y="64" text-anchor="middle" fill="#fde047" font-size="18" font-weight="900">+</text>';
      svg += drawIconCluster('star', b, 430, 32, 144, 52, '#fb923c');
      if (isExplain) {
        svg += '<rect class="svg-pop-in" x="85" y="98" width="430" height="26" rx="13" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="14" font-weight="900">进位加法：' + ones + ' + ' + b + ' = ' + onesSum + '，再加 ' + (tens * 10) + ' = ' + ans + '</text>';
      } else {
        svg += '<rect x="95" y="98" width="410" height="26" rx="13" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">先算个位 ' + ones + ' + ' + b + '（满十进 1），再加十位 ' + (tens * 10) + ' = ？</text>';
      }
    } else {
      var borrowPool = 10 + ones;
      var remTens = (tens - 1) * 10;
      svg += '<text x="414" y="21" text-anchor="middle" fill="#fca5a5" font-size="13" font-weight="900">个位 ' + ones + ' 不够减 ' + b + '，向十位借 1 捆变 ' + borrowPool + '</text>';
      svg += '<rect x="256" y="28" width="326" height="60" rx="12" fill="rgba(248,113,113,0.09)" stroke="rgba(248,113,113,0.45)" stroke-width="1.6"/>';
      svg += '<text x="419" y="54" text-anchor="middle" fill="#fde047" font-size="16" font-weight="900">拆开 1 捆十：10 + ' + ones + ' = ' + borrowPool + '</text>';
      svg += '<text x="419" y="76" text-anchor="middle" fill="#cbd5e1" font-size="14" font-weight="800">还剩 ' + (tens - 1) + ' 捆十（' + remTens + '） · 先算 ' + borrowPool + ' - ' + b + '</text>';
      if (isExplain) {
        svg += '<rect class="svg-pop-in" x="80" y="98" width="440" height="26" rx="13" fill="#065f46" stroke="#34d399" stroke-width="2"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#ecfdf5" font-size="14" font-weight="900">退位减法：' + borrowPool + ' - ' + b + ' = ' + (borrowPool - b) + '，再加 ' + remTens + ' = ' + ans + '</text>';
      } else {
        svg += '<rect x="88" y="98" width="424" height="26" rx="13" fill="#1e293b" stroke="#fbbf24" stroke-width="1.8"/>';
        svg += '<text x="300" y="116" text-anchor="middle" fill="#fde047" font-size="14" font-weight="900">退位减法：先算 ' + borrowPool + ' - ' + b + '，再加上剩下的 ' + remTens + ' = ？</text>';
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
    if (t === 'story_scene') return renderStoryScene(visual, isExplain);
    return '';
  }

  window.SOTV_VISUAL = {
    render: renderVisualHtml
  };
})();
