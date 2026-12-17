/* ==========================================================================
 * 学一会 · 拍照纸质复习单分关闯关大屏点读引擎（严格 ES5，兼容 Android 6.0 WebView）
 * 遥控器：←/→ 逐词点读、↑/↓ 行间移动或换关、OK 重读、菜单 切拼音显隐、返回 退出
 * ========================================================================== */
(function () {
  'use strict';

  var cur = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderPyHtml(py) {
    if (!py) return '';
    if (window.SOTV_KID && typeof window.SOTV_KID.renderRichHtml === 'function') {
      return window.SOTV_KID.renderRichHtml('[[py:' + String(py) + ']]');
    }
    return esc(py);
  }

  function playSfx(kind) {
    if (window.SOTV_KID && typeof window.SOTV_KID.playSfx === 'function') {
      try { window.SOTV_KID.playSfx(kind); } catch (e) {}
    }
  }

  function clearTimers() {
    if (!cur) return;
    window.clearTimeout(cur.audioTimer);
    cur.seqToken = (cur.seqToken || 0) + 1;
  }

  function playAudioSeq(urls, fallbackText) {
    if (!cur || !cur.playAudio) return;
    var list = (urls || []).filter(function (u) { return !!u; });
    if (!list.length) {
      if (fallbackText) cur.playAudio('', fallbackText);
      return;
    }
    if (list.length === 1) {
      cur.playAudio(list[0], fallbackText || '');
      return;
    }
    var tok = ++cur.seqToken;
    var idx = 0;
    function step() {
      if (!cur || cur.seqToken !== tok || idx >= list.length) return;
      cur.playAudio(list[idx], '');
      idx++;
      if (idx < list.length) {
        cur.audioTimer = window.setTimeout(step, 560);
      }
    }
    step();
  }

  function getLayout(stage) {
    var kind = stage.kind || 'phrase';
    var items = stage.items || [];
    if (kind === 'sentence') return { cols: 1, rows: 4, pageSize: 4 };
    if (kind === 'hanzi') return { cols: 5, rows: 3, pageSize: 15 };
    if (kind === 'poem') return { cols: 3, rows: 3, pageSize: 9 };
    var maxLen = 0;
    for (var i = 0; i < items.length; i++) {
      var t = String((items[i] && items[i].text) || '');
      if (t.length > maxLen) maxLen = t.length;
    }
    if (kind === 'pinyin') {
      if (maxLen <= 6) return { cols: 5, rows: 3, pageSize: 15 };
      if (maxLen <= 11) return { cols: 4, rows: 3, pageSize: 12 };
      return { cols: 3, rows: 3, pageSize: 9 };
    }
    if (maxLen <= 3) return { cols: 4, rows: 3, pageSize: 12 };
    if (maxLen <= 6) return { cols: 3, rows: 3, pageSize: 9 };
    return { cols: 2, rows: 3, pageSize: 6 };
  }

  function renderTokensHtml(item, isFocus, hidePy) {
    if (item.isPinyinOnly) {
      return '<div class="' + (isFocus ? 'ss-focus-py-only' : 'ss-card-pyonly') + '">' + renderPyHtml(item.text) + '</div>';
    }
    var toks = item.tokens || [];
    if (!toks.length) {
      return '<div class="' + (isFocus ? 'ss-ftok-ch' : 'ss-ctok-ch') + '">' + esc(item.text) + '</div>';
    }
    var out = [];
    var wrapCls = isFocus ? 'ss-focus-toks' : 'ss-ctoks';
    var itemCls = isFocus ? 'ss-ftok' : 'ss-ctok';
    var pyCls = (isFocus ? 'ss-ftok-py' : 'ss-ctok-py') + (hidePy ? ' hidden-py' : '');
    var chCls = isFocus ? 'ss-ftok-ch' : 'ss-ctok-ch';
    for (var i = 0; i < toks.length; i++) {
      var tk = toks[i];
      out.push(
        '<span class="' + itemCls + '">' +
          '<span class="' + pyCls + '">' + (tk.isCjk && tk.py ? renderPyHtml(tk.py) : '') + '</span>' +
          '<span class="' + chCls + '">' + esc(tk.ch) + '</span>' +
        '</span>'
      );
    }
    return '<div class="' + wrapCls + '">' + out.join('') + '</div>';
  }

  function countStageVisited(sIdx) {
    var stg = (cur.stages || [])[sIdx];
    if (!stg) return 0;
    var map = cur.visited[sIdx] || {};
    var n = 0;
    for (var i = 0; i < (stg.items || []).length; i++) {
      if (map[i]) n++;
    }
    return n;
  }

  function speakCurrent(delayMs) {
    if (!cur) return;
    clearTimers();
    var stg = cur.stages[cur.stageIdx];
    if (!stg || !stg.items || !stg.items.length) return;
    var item = stg.items[cur.itemIdx];
    if (!item) return;
    var snapS = cur.stageIdx, snapI = cur.itemIdx;
    cur.audioTimer = window.setTimeout(function () {
      if (!cur || cur.stageIdx !== snapS || cur.itemIdx !== snapI) return;
      if (item.audioList && item.audioList.length > 1) {
        playAudioSeq(item.audioList, '');
      } else if (item.audio) {
        playAudioSeq([item.audio], item.isPinyinOnly ? '' : item.text);
      } else if (!item.isPinyinOnly) {
        playAudioSeq([], item.text);
      }
    }, delayMs || 180);
  }

  function render() {
    if (!cur || !cur.container) return;
    var stages = cur.stages || [];
    var stg = stages[cur.stageIdx];
    if (!stg) return;
    var items = stg.items || [];
    if (cur.itemIdx >= items.length) cur.itemIdx = Math.max(0, items.length - 1);
    if (!cur.visited[cur.stageIdx]) cur.visited[cur.stageIdx] = {};
    if (items.length > 0) cur.visited[cur.stageIdx][cur.itemIdx] = true;

    var visCount = countStageVisited(cur.stageIdx);
    var layout = getLayout(stg);
    cur.layout = layout;
    var pageIdx = Math.floor(cur.itemIdx / layout.pageSize);
    var totalPages = Math.max(1, Math.ceil(items.length / layout.pageSize));
    var start = pageIdx * layout.pageSize;
    var end = Math.min(items.length, start + layout.pageSize);
    var activeItem = items[cur.itemIdx] || { text: '' };
    var hidePy = !!(cur.hidePinyin && !activeItem.isPinyinOnly);

    // 顶部关卡胶囊（最多显示 6 个当前窗口胶囊防止溢出）
    var tabStart = Math.max(0, Math.min(cur.stageIdx - 2, stages.length - 6));
    var tabEnd = Math.min(stages.length, tabStart + 6);
    var tabsHtml = [];
    for (var si = tabStart; si < tabEnd; si++) {
      var sObj = stages[si];
      var sTotal = (sObj.items || []).length;
      var sDone = sTotal > 0 && countStageVisited(si) >= sTotal;
      tabsHtml.push(
        '<div class="ss-tab' + (si === cur.stageIdx ? ' active' : '') + (sDone ? ' done' : '') + '" data-ss-stage="' + si + '">' +
          (sDone ? '✓ ' : ((si + 1) + '. ')) + esc(sObj.name || ('第' + (si + 1) + '关')) +
        '</div>'
      );
    }

    var cardsHtml = [];
    for (var i = start; i < end; i++) {
      var it = items[i];
      var isFoc = (i === cur.itemIdx);
      var isVis = !!(cur.visited[cur.stageIdx] && cur.visited[cur.stageIdx][i]);
      var cls = 'ss-card' + (isFoc ? ' focused' : '') + (isVis ? ' visited' : '') + (it.marked ? ' marked' : '');
      cardsHtml.push(
        '<div class="ss-cell-wrap">' +
          '<div class="' + cls + '" data-ss-idx="' + i + '">' +
            (it.marked ? '<span class="ss-card-star">★</span>' : '') +
            '<span class="ss-card-done">✓</span>' +
            renderTokensHtml(it, false, hidePy) +
          '</div>' +
        '</div>'
      );
    }

    var pageLabel = totalPages > 1 ? ('第 ' + (pageIdx + 1) + '/' + totalPages + ' 页 · ') : '';
    var pyLabel = stg.kind === 'pinyin' ? '纯拼音拼读' : (cur.hidePinyin ? '拼音已隐藏（考一考）' : '三色拼音：显示');

    cur.container.innerHTML =
      '<div class="ss-root">' +
        '<div class="ss-top">' +
          '<div class="ss-top-left">' +
            '<span class="ss-badge">📷 拍照复习单</span>' +
            '<span class="ss-title">' + esc(cur.lesson.title || '纸质复习闯关单') + '</span>' +
          '</div>' +
          '<div class="ss-top-right">' +
            '<span class="ss-pill">' + esc(pyLabel) + '</span>' +
            '<span class="ss-pill gold">' + esc(pageLabel) + '本关 ' + visCount + ' / ' + items.length + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ss-tabs">' + tabsHtml.join('') + '</div>' +
        '<div class="ss-focus' + (stg.kind === 'sentence' ? ' is-sentence' : '') + '">' +
          '<div class="ss-focus-main">' + renderTokensHtml(activeItem, true, hidePy) + '</div>' +
          '<div class="ss-focus-side">' +
            (activeItem.marked ? '<span class="ss-star-tag">★ 纸上标记重点</span>' : '') +
            '<span class="ss-stage-sub">' + esc(stg.name || '') + ' · 第 ' + (cur.itemIdx + 1) + '/' + items.length + ' 项</span>' +
          '</div>' +
        '</div>' +
        '<div class="ss-grid ss-cols-' + layout.cols + '">' + cardsHtml.join('') + '</div>' +
        '<div class="ss-foot">' +
          '<span><span class="ss-kbd">← →</span>逐个点读</span>' +
          '<span><span class="ss-kbd">↑ ↓</span>上下/换关</span>' +
          '<span><span class="ss-kbd">OK</span>再读一遍</span>' +
          '<span><span class="ss-kbd">菜单</span>显隐拼音</span>' +
          '<span><span class="ss-kbd">返回</span>退出</span>' +
        '</div>' +
      '</div>';

    // 支持鼠标/触屏直接点击
    var tabEls = cur.container.querySelectorAll('[data-ss-stage]');
    for (var ti = 0; ti < tabEls.length; ti++) {
      tabEls[ti].onclick = function () {
        cur.stageIdx = +this.getAttribute('data-ss-stage');
        cur.itemIdx = 0;
        render();
        speakCurrent(120);
      };
    }
    var cardEls = cur.container.querySelectorAll('[data-ss-idx]');
    for (var ci = 0; ci < cardEls.length; ci++) {
      cardEls[ci].onclick = function () {
        cur.itemIdx = +this.getAttribute('data-ss-idx');
        render();
        speakCurrent(80);
      };
    }
  }

  function handleKey(action) {
    if (!cur) return false;
    if (action === 'back') {
      var exitFn = cur.onExit;
      unmount();
      if (exitFn) exitFn();
      return true;
    }
    var stages = cur.stages || [];
    var stg = stages[cur.stageIdx];
    if (!stg || !stg.items || !stg.items.length) return true;
    var n = stg.items.length;
    var cols = (cur.layout && cur.layout.cols) || 4;

    if (action === 'ok') {
      speakCurrent(40);
      return true;
    }
    if (action === 'menu') {
      cur.hidePinyin = !cur.hidePinyin;
      render();
      return true;
    }
    if (action === 'right') {
      if (cur.itemIdx + 1 < n) {
        cur.itemIdx++;
        render();
        speakCurrent(140);
      } else if (cur.stageIdx + 1 < stages.length) {
        playSfx('right');
        cur.stageIdx++;
        cur.itemIdx = 0;
        render();
        speakCurrent(260);
      } else {
        playSfx('right');
        if (cur.lesson.allDoneAudio) playAudioSeq([cur.lesson.allDoneAudio], '');
      }
      return true;
    }
    if (action === 'left') {
      if (cur.itemIdx > 0) {
        cur.itemIdx--;
        render();
        speakCurrent(140);
      } else if (cur.stageIdx > 0) {
        cur.stageIdx--;
        var prevItems = (stages[cur.stageIdx].items || []);
        cur.itemIdx = Math.max(0, prevItems.length - 1);
        render();
        speakCurrent(200);
      }
      return true;
    }
    if (action === 'down') {
      if (cur.itemIdx + cols < n) {
        cur.itemIdx += cols;
        render();
        speakCurrent(140);
      } else if (cur.stageIdx + 1 < stages.length) {
        playSfx('right');
        cur.stageIdx++;
        cur.itemIdx = 0;
        render();
        speakCurrent(260);
      }
      return true;
    }
    if (action === 'up') {
      if (cur.itemIdx - cols >= 0) {
        cur.itemIdx -= cols;
        render();
        speakCurrent(140);
      } else if (cur.stageIdx > 0) {
        cur.stageIdx--;
        cur.itemIdx = 0;
        render();
        speakCurrent(200);
      }
      return true;
    }
    return false;
  }

  function mount(lesson, container, opts) {
    unmount();
    var stages = (lesson && lesson.stages) || [];
    cur = {
      lesson: lesson || {},
      stages: stages,
      container: container,
      playAudio: opts && opts.playAudio,
      onExit: opts && opts.onExit,
      stageIdx: 0,
      itemIdx: 0,
      hidePinyin: false,
      visited: {},
      layout: { cols: 4, rows: 3, pageSize: 12 },
      audioTimer: null,
      seqToken: 0
    };
    render();
    speakCurrent(320);
  }

  function unmount() {
    clearTimers();
    cur = null;
  }

  window.SOTV_STUDY_SHEET = {
    mount: mount,
    unmount: unmount,
    handleKey: handleKey
  };
})();
