/* ==========================================================================
 * 学一会 · 电视端遥控器互动游戏引擎（严格 ES5，兼容 Android 6.0 老电视 WebView）
 * 支持：star_choice（星空听音识字/四声调/英语）、star_stroke（星空笔画拼字）、
 *       match_grid（汉字拼音/20以内口算消消乐）、stroop（ADHD 色彩抗干扰）
 * ========================================================================== */
(function () {
  'use strict';

  var STAR_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6l7.8 16.2L58 24.8 44.8 37.4 48 55.4 32 46.8 16 55.4 19.2 37.4 6 24.8l18.2-2.6z" fill="#facc15" stroke="#fef08a" stroke-width="2.5" stroke-linejoin="round"/></svg>';
  var SPEAKER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4h4l5 4V6L7 10H3zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" fill="currentColor"/></svg>';

  var cur = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderPyHtml(py) {
    if (window.SOTV_KID && typeof window.SOTV_KID.renderRichHtml === 'function') {
      return window.SOTV_KID.renderRichHtml('[[py:' + String(py || '') + ']]');
    }
    return esc(py);
  }

  function shuffleCopy(arr) {
    var out = (arr || []).slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  function clearTimers() {
    if (!cur) return;
    window.clearTimeout(cur.timer);
    window.clearTimeout(cur.audioTimer);
    window.clearInterval(cur.animTimer);
    cur.animTimer = 0;
    if (cur.strokeGame) {
      try { cur.strokeGame.dispose(); } catch (e) {}
      cur.strokeGame = null;
    }
  }

  function playSfx(kind) {
    if (window.SOTV_KID && typeof window.SOTV_KID.playSfx === 'function') {
      try { window.SOTV_KID.playSfx(kind); } catch (e) {}
    }
  }

  function playAudio(url, fallbackText) {
    if (!cur || !cur.playAudio) return;
    cur.playAudio(url, fallbackText || '');
  }

  function preloadAudioUrl(url) {
    try {
      if (!cur || !url) return;
      // 支持 url1|url2 拼接音频逐段静默预热
      var parts = String(url).split('|');
      if (!cur.preloadedMap) cur.preloadedMap = {};
      for (var i = 0; i < parts.length; i++) {
        var u = parts[i];
        if (!u || u.indexOf('http') !== 0 || cur.preloadedMap[u]) continue;
        cur.preloadedMap[u] = true;
        var xhr = new XMLHttpRequest();
        xhr.open('GET', u, true);
        xhr.send(null);
      }
    } catch (e) {}
  }

  function preloadLiteracyAround(idx) {
    if (!cur || !cur.game) return;
    var cards = cur.game.cards || [];
    for (var k = idx; k < Math.min(cards.length, idx + 3); k++) {
      if (cards[k] && cards[k].leadAudio) preloadAudioUrl(cards[k].leadAudio);
    }
  }

  function preloadCheckAudios(chk) {
    if (!chk) return;
    if (chk.sentenceAudio) preloadAudioUrl(chk.sentenceAudio);
    var arr = chk.blanks || chk.slots || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].wrongAudio) preloadAudioUrl(arr[i].wrongAudio);
    }
  }

  function reportKp(kpList, correct) {
    try {
      if (!cur || !kpList || !kpList.length) return;
      var url = (cur.game && cur.game.reportUrl) || (cur.lesson && cur.lesson.reportUrl) || '';
      if (!url) return;
      var kpSep = url.indexOf('?') >= 0 ? '&' : '?';
      var kpEv = encodeURIComponent(JSON.stringify([{ kp: kpList, correct: !!correct }]));
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url + kpSep + 'events=' + kpEv, true);
      xhr.send(null);
    } catch (e) {}
  }

  function renderHeader(doneCount, totalCount, counterText) {
    var stars = [];
    var cap = Math.min(totalCount, 12);
    for (var i = 0; i < cap; i++) {
      stars.push('<span class="tvg-star-dot' + (i < doneCount ? ' lit' : '') + '">' + STAR_SVG + '</span>');
    }
    return '<div class="tvg-head">' +
      '<div class="tvg-head-left">' +
        '<span class="tvg-badge">' + esc(cur.lesson.badge || '电视游戏') + '</span>' +
        '<span class="tvg-title">' + esc(cur.lesson.title || '互动学习游戏') + '</span>' +
      '</div>' +
      '<div class="tvg-head-right">' +
        '<div class="tvg-stars">' + stars.join('') + '</div>' +
        '<span class="tvg-counter">' + esc(counterText) + '</span>' +
      '</div>' +
    '</div>';
  }

  function renderFooter(hints) {
    var parts = [];
    for (var i = 0; i < hints.length; i++) {
      parts.push('<span class="tvg-foot-kbd">' + esc(hints[i][0]) + '</span><span>' + esc(hints[i][1]) + '</span>');
    }
    return '<div class="tvg-foot">' + parts.join('') + '</div>';
  }

  function renderSummary(title, sub) {
    clearTimers();
    cur.phase = 'summary';
    cur.summaryFocus = 0;
    var sec = Math.max(1, Math.round((Date.now() - cur.startedAt) / 1000));
    playSfx('right');
    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.total, cur.total, '已通关') +
        '<div class="tvg-stage"><div class="tvg-summary">' +
          '<div class="tvg-summary-icon">' + STAR_SVG + '</div>' +
          '<div class="tvg-summary-title">' + esc(title || '太棒啦！全部通关！') + '</div>' +
          '<div class="tvg-summary-sub">' + esc(sub || ('用时 ' + sec + ' 秒，奖励你一颗闪亮大星星！')) + '</div>' +
          '<div class="tvg-summary-btns">' +
            '<button class="tvg-action-btn focused" data-tvg-sum="0">再来一局</button>' +
            '<button class="tvg-action-btn" data-tvg-sum="1">完成退出</button>' +
          '</div>' +
        '</div></div>' +
        renderFooter([['左右', '选择'], ['OK', '确认'], ['返回', '退出游戏']]) +
      '</div>';
    var btns = cur.container.querySelectorAll('[data-tvg-sum]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].onclick = function () {
        var idx = +this.getAttribute('data-tvg-sum');
        if (idx === 0) restartGame();
        else exitGame();
      };
    }
  }

  function exitGame() {
    var cb = cur && cur.onExit;
    dispose();
    if (cb) cb();
  }

  function restartGame() {
    if (!cur) return;
    var lsn = cur.lesson, container = cur.container, opts = { playAudio: cur.playAudio, onExit: cur.onExit };
    if (lsn && lsn.game && lsn.game.engine === 'literacy_hall') {
      lsn = JSON.parse(JSON.stringify(lsn));
      lsn.game.cards = shuffleCopy(lsn.game.cards);
      if (lsn.game.checks) {
        for (var ci = 0; ci < lsn.game.checks.length; ci++) {
          if (lsn.game.checks[ci].options) {
            lsn.game.checks[ci].options = shuffleCopy(lsn.game.checks[ci].options);
          }
        }
      }
    } else if (lsn && lsn.game && lsn.game.engine === 'match_grid') {
      lsn = JSON.parse(JSON.stringify(lsn));
      lsn.game.cards = shuffleCopy(lsn.game.cards);
    } else if (lsn && lsn.game && lsn.game.rounds) {
      lsn = JSON.parse(JSON.stringify(lsn));
      lsn.game.rounds = shuffleCopy(lsn.game.rounds);
    } else if (lsn && lsn.game && lsn.game.items) {
      lsn = JSON.parse(JSON.stringify(lsn));
      lsn.game.items = shuffleCopy(lsn.game.items);
    }
    mount(lsn, container, opts);
  }

  /* ==================== 引擎 1：星音小队听辨（识字 / 四声调 / 英语） ==================== */
  function renderStarChoice() {
    clearTimers();
    var rounds = cur.game.rounds || [];
    if (cur.roundIdx >= rounds.length) {
      var sec = Math.max(1, Math.round((Date.now() - cur.startedAt) / 1000));
      renderSummary(
        '星音小队通关啦！',
        '共闯过 ' + rounds.length + ' 关 · 一次答对 ' + cur.firstRight + ' 关 · 用时 ' + sec + ' 秒'
      );
      return;
    }
    var rd = rounds[cur.roundIdx];
    cur.phase = 'play';
    cur.locked = false;
    cur.triedWrong = false;
    cur.focusIdx = 0;

    var modeCls = 'mode-' + (cur.game.subMode || 'hanzi');
    var optHtml = [];
    for (var i = 0; i < rd.options.length; i++) {
      var o = rd.options[i];
      var mainHtml = (cur.game.subMode === 'tone') ? renderPyHtml(o.main) : esc(o.main);
      optHtml.push(
        '<button class="tvg-planet' + (i === 0 ? ' focused' : '') + '" data-tvg-opt="' + i + '">' +
          '<div class="tvg-planet-main">' + mainHtml + '</div>' +
          (o.sub ? '<div class="tvg-planet-sub">' + esc(o.sub) + '</div>' : '') +
        '</button>'
      );
    }
    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.roundIdx, rounds.length, '第 ' + (cur.roundIdx + 1) + ' / ' + rounds.length + ' 关') +
        '<div class="tvg-stage">' +
          '<div class="tvg-prompt">' + esc(rd.prompt) + '</div>' +
          '<div class="tvg-audio-bar" id="tvgAudioBar">' + SPEAKER_SVG + '<span>按 上方向键 或 菜单键 可重听声音</span></div>' +
          '<div class="tvg-reveal" id="tvgReveal"></div>' +
          '<div class="tvg-planets ' + modeCls + '">' + optHtml.join('') + '</div>' +
        '</div>' +
        renderFooter([['左右', '选星球'], ['OK', '确认'], ['上 / 菜单', '重听声音'], ['返回', '退出']]) +
      '</div>';

    var btns = cur.container.querySelectorAll('[data-tvg-opt]');
    for (var j = 0; j < btns.length; j++) {
      btns[j].onclick = function () { chooseStarChoice(+this.getAttribute('data-tvg-opt')); };
    }
    var ab = document.getElementById('tvgAudioBar');
    if (ab) ab.onclick = function () { playAudio(rd.audio, ''); };
    cur.audioTimer = window.setTimeout(function () { playAudio(rd.audio, ''); }, 260);
  }

  function chooseStarChoice(idx) {
    if (!cur || cur.phase !== 'play' || cur.locked) return;
    var rd = (cur.game.rounds || [])[cur.roundIdx];
    if (!rd) return;
    var btns = cur.container.querySelectorAll('[data-tvg-opt]');
    var rev = document.getElementById('tvgReveal');
    if (idx === rd.answerIdx) {
      cur.locked = true;
      if (!cur.triedWrong) {
        cur.firstRight++;
        if (rd.kp && rd.kp.length) reportKp(rd.kp, true);
      }
      playSfx('right');
      if (btns[idx]) btns[idx].classList.add('right');
      if (rev) {
        rev.className = 'tvg-reveal show';
        rev.textContent = rd.revealTitle + (rd.revealSub ? ('   ·   ' + rd.revealSub) : '');
      }
      if (rd.extraAudio) {
        cur.audioTimer = window.setTimeout(function () { playAudio(rd.extraAudio, ''); }, 350);
      }
      var waitMs = rd.extraAudio ? 2400 : 1450;
      cur.timer = window.setTimeout(function () {
        if (!cur) return;
        cur.roundIdx++;
        renderStarChoice();
      }, waitMs);
    } else {
      if (!cur.triedWrong && rd.kp && rd.kp.length) {
        reportKp(rd.kp, false);
      }
      cur.triedWrong = true;
      playSfx('wrong');
      if (btns[idx]) btns[idx].classList.add('wrong');
      if (rev) {
        rev.className = 'tvg-reveal show wrong';
        rev.textContent = '再仔细听一听，换一颗星球试试！';
      }
      cur.audioTimer = window.setTimeout(function () {
        if (btns[idx]) btns[idx].classList.remove('wrong');
        playAudio(rd.audio, '');
      }, 650);
    }
  }

  /* ==================== 引擎 2：星空笔画拼字（复用 SOTV_STROKES 纯大号笔画组件） ==================== */
  function renderStarStroke() {
    clearTimers();
    var items = cur.game.items || [];
    if (cur.roundIdx >= items.length) {
      var sec = Math.max(1, Math.round((Date.now() - cur.startedAt) / 1000));
      renderSummary(
        '笔画小达人通关啦！',
        '连续拼出 ' + items.length + ' 个汉字 · 用时 ' + sec + ' 秒'
      );
      return;
    }
    var item = items[cur.roundIdx];
    cur.phase = 'play';
    cur.focusIdx = 0;

    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.roundIdx, items.length, '第 ' + (cur.roundIdx + 1) + ' / ' + items.length + ' 字') +
        '<div class="tvg-stage">' +
          '<div class="tvg-prompt">' + esc(item.q || '') + '</div>' +
          '<div class="tvg-stroke-wrap">' +
            '<div id="tvgStrokeMedia"></div>' +
            '<div id="tvgStrokeOpts" class="options"></div>' +
          '</div>' +
        '</div>' +
        renderFooter([['左右', '选笔画'], ['OK', '确认'], ['上 / 菜单', '重听题目'], ['返回', '退出']]) +
      '</div>';

    var mediaEl = document.getElementById('tvgStrokeMedia');
    var optEl = document.getElementById('tvgStrokeOpts');
    var snapRound = cur.roundIdx;
    cur.strokeGame = window.SOTV_STROKES.mount(item, mediaEl, optEl, function () {
      if (!cur || cur.roundIdx !== snapRound) return;
      if (item.kp && item.kp.length) reportKp(item.kp, true);
      if (item.rightAudio) playAudio(item.rightAudio, '');
      cur.timer = window.setTimeout(function () {
        if (!cur || cur.roundIdx !== snapRound) return;
        cur.roundIdx++;
        renderStarStroke();
      }, 1100);
    }, { inLesson: true });

    var btns = optEl.querySelectorAll('.stroke-card');
    for (var i = 0; i < btns.length; i++) {
      btns[i].onclick = function () {
        if (!cur || !cur.strokeGame || cur.strokeGame.locked()) return;
        window.clearTimeout(cur.audioTimer);
        cur.strokeGame.choose(+this.getAttribute('data-opt'));
      };
    }
    if (btns[0]) btns[0].classList.add('focused');
    if (item.audio) {
      cur.audioTimer = window.setTimeout(function () { playAudio(item.audio, ''); }, 260);
    }
  }

  function scheduleStrokeCardAudio(item, idx) {
    window.clearTimeout(cur.audioTimer);
    if (!item || !item.optionAudioMap || !item.a) return;
    var key = String(item.a[idx] || '');
    var url = item.optionAudioMap[key] || '';
    if (!url) return;
    cur.audioTimer = window.setTimeout(function () {
      if (!cur || !cur.strokeGame || cur.strokeGame.locked()) return;
      playAudio(url, '');
    }, 280);
  }

  /* ==================== 引擎 3：4x3 电视消消乐（汉字拼音 / 20以内算式） ==================== */
  function renderMatchGrid() {
    clearTimers();
    var cards = cur.game.cards || [];
    cur.phase = 'play';
    cur.cols = cur.game.cols || 4;
    cur.matchedPairs = 0;
    cur.totalPairs = Math.floor(cards.length / 2);
    cur.matchedMap = {};
    cur.wrongPairMap = {};
    cur.selectedIdx = -1;
    cur.focusIdx = 0;
    cur.locked = false;

    var cardHtml = [];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var tag = c.kind === 'hz' ? '汉字' : (c.kind === 'py' ? '拼音' : (c.kind === 'expr' ? '算式' : '得数'));
      var txtHtml = (c.kind === 'py') ? renderPyHtml(c.text) : esc(c.text);
      cardHtml.push(
        '<button class="tvg-mcard kind-' + esc(c.kind) + (i === 0 ? ' focused' : '') + '" data-tvg-m="' + i + '">' +
          '<div class="tvg-mcard-txt">' + txtHtml + '</div>' +
          '<div class="tvg-mcard-tag">' + tag + '</div>' +
        '</button>'
      );
    }
    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(0, cur.totalPairs, '已消除 0 / ' + cur.totalPairs + ' 对') +
        '<div class="tvg-stage">' +
          '<div class="tvg-match-bar" id="tvgMatchBar">' + esc(cur.game.subtitle || '配对消除全部卡片') + '</div>' +
          '<div class="tvg-match-grid">' + cardHtml.join('') + '</div>' +
        '</div>' +
        renderFooter([['上下左右', '移动卡片'], ['OK', '选中配对'], ['返回', '退出游戏']]) +
      '</div>';

    var btns = cur.container.querySelectorAll('[data-tvg-m]');
    for (var j = 0; j < btns.length; j++) {
      btns[j].onclick = function () { pickMatchCard(+this.getAttribute('data-tvg-m')); };
    }
  }

  function updateMatchHeader() {
    var dots = cur.container.querySelectorAll('.tvg-star-dot');
    for (var i = 0; i < dots.length; i++) {
      if (i < cur.matchedPairs) dots[i].classList.add('lit');
    }
    var cnt = cur.container.querySelector('.tvg-counter');
    if (cnt) cnt.textContent = '已消除 ' + cur.matchedPairs + ' / ' + cur.totalPairs + ' 对';
  }

  function findNextUnmatched(fromIdx) {
    var cards = cur.game.cards || [];
    for (var step = 1; step <= cards.length; step++) {
      var idx = (fromIdx + step) % cards.length;
      if (!cur.matchedMap[idx]) return idx;
    }
    return -1;
  }

  function moveMatchFocus(dir) {
    var total = (cur.game.cards || []).length;
    if (!total) return;
    var cols = cur.cols || 4;
    var step = dir === 'right' ? 1 : (dir === 'left' ? -1 : (dir === 'down' ? cols : -cols));
    var idx = cur.focusIdx;
    // 先沿所按方向寻找下一个未消除卡片，避免落到已消失的空位
    for (var tries = 0; tries < total; tries++) {
      idx = (idx + step + total * 4) % total;
      if (!cur.matchedMap[idx]) {
        setMatchFocus(idx);
        return;
      }
      if ((dir === 'down' || dir === 'up') && tries === Math.ceil(total / cols) - 1) {
        // 这一列全部消光，顺移到相邻可见卡
        var fallback = findNextUnmatched(cur.focusIdx);
        if (fallback >= 0) setMatchFocus(fallback);
        return;
      }
    }
  }

  function setMatchFocus(idx) {
    var btns = cur.container.querySelectorAll('[data-tvg-m]');
    for (var i = 0; i < btns.length; i++) btns[i].classList.remove('focused');
    if (btns[idx]) {
      btns[idx].classList.add('focused');
      cur.focusIdx = idx;
      window.clearTimeout(cur.audioTimer);
      if (cur.game.audioMode === 'hz_hint' && !cur.matchedMap[idx]) {
        var c = (cur.game.cards || [])[idx];
        if (c && c.kind === 'hz' && c.sound) {
          cur.audioTimer = window.setTimeout(function () {
            if (!cur || cur.phase !== 'play' || cur.focusIdx !== idx || cur.locked) return;
            playAudio(c.sound, c.text);
          }, 350);
        }
      }
    }
  }

  function pickMatchCard(idx) {
    if (!cur || cur.phase !== 'play' || cur.locked || cur.matchedMap[idx]) return;
    var cards = cur.game.cards || [];
    var card = cards[idx];
    if (!card) return;
    var btns = cur.container.querySelectorAll('[data-tvg-m]');
    var bar = document.getElementById('tvgMatchBar');
    var audioMode = cur.game.audioMode || 'wrong_teach';

    if (audioMode === 'hz_hint' && card.kind === 'hz' && card.sound) {
      window.clearTimeout(cur.audioTimer);
      playAudio(card.sound, card.text);
    }

    if (cur.selectedIdx === idx) {
      btns[idx].classList.remove('selected');
      cur.selectedIdx = -1;
      return;
    }
    if (cur.selectedIdx < 0) {
      cur.selectedIdx = idx;
      btns[idx].classList.add('selected');
      if (bar) {
        bar.textContent = card.kind === 'hz'
          ? ('已选中汉字「' + card.text + '」，请拼一拼找出它的拼音！')
          : (card.kind === 'py'
            ? ('已选中拼音「' + card.text + '」，请找出对应的汉字！')
            : ('已选中「' + card.text + '」，请找它的配对卡片！'));
      }
      return;
    }

    var firstIdx = cur.selectedIdx;
    var firstCard = cards[firstIdx];
    cur.selectedIdx = -1;

    if (firstCard.pairId === card.pairId && firstCard.kind !== card.kind) {
      playSfx('right');
      cur.matchedMap[firstIdx] = true;
      cur.matchedMap[idx] = true;
      btns[firstIdx].classList.remove('selected');
      btns[firstIdx].classList.add('matched');
      btns[idx].classList.add('matched');
      cur.matchedPairs++;
      updateMatchHeader();
      if (!cur.wrongPairMap[card.pairId]) {
        var kpOk = (card.kp && card.kp.length) ? card.kp : (firstCard.kp || []);
        if (kpOk.length) reportKp(kpOk, true);
      }
      if (card.sound || firstCard.sound) {
        var rightSnd = card.sound || firstCard.sound;
        cur.audioTimer = window.setTimeout(function () { playAudio(rightSnd, ''); }, 220);
      }
      if (bar) {
        var firstHtml = firstCard.kind === 'py' ? renderPyHtml(firstCard.text) : esc(firstCard.text);
        var secondHtml = card.kind === 'py' ? renderPyHtml(card.text) : esc(card.text);
        bar.innerHTML = '配对成功：' + firstHtml + '  =  ' + secondHtml + (card.hint ? ('（' + esc(card.hint) + '）') : '');
      }
      if (cur.matchedPairs >= cur.totalPairs) {
        cur.locked = true;
        cur.timer = window.setTimeout(function () {
          if (!cur) return;
          var sec = Math.max(1, Math.round((Date.now() - cur.startedAt) / 1000));
          renderSummary('全部消光光！太厉害了！', '成功配对 ' + cur.totalPairs + ' 组卡片 · 用时 ' + sec + ' 秒');
        }, 850);
      } else {
        var nxt = findNextUnmatched(idx);
        if (nxt >= 0) setMatchFocus(nxt);
      }
    } else {
      cur.locked = true;
      playSfx('wrong');
      btns[firstIdx].classList.add('wrong');
      btns[idx].classList.add('wrong');
      var hzCard = card.kind === 'hz' ? card : (firstCard.kind === 'hz' ? firstCard : null);
      if (hzCard && !cur.wrongPairMap[hzCard.pairId]) {
        cur.wrongPairMap[hzCard.pairId] = true;
        if (hzCard.kp && hzCard.kp.length) reportKp(hzCard.kp, false);
      }
      var unlockMs = 700;
      if (hzCard && (hzCard.teachAudio || hzCard.sound)) {
        unlockMs = 1400;
        var tUrl = hzCard.teachAudio || hzCard.sound;
        var tTxt = '这个字念' + hzCard.text + '，这个字念' + hzCard.text;
        window.clearTimeout(cur.audioTimer);
        cur.audioTimer = window.setTimeout(function () { playAudio(tUrl, tTxt); }, 260);
        if (bar) bar.textContent = '仔细听两遍：记住「' + hzCard.text + '」怎么念，再拼一拼找它的拼音！';
      } else if (firstCard.kind === 'py' && card.kind === 'py') {
        if (bar) bar.textContent = '这两张都是拼音哦，要选一张「汉字」配一张「拼音」！';
      } else {
        if (bar) bar.textContent = '这两张不是一对哦，再仔细算一算！';
      }
      cur.timer = window.setTimeout(function () {
        if (!cur) return;
        btns[firstIdx].classList.remove('selected');
        btns[firstIdx].classList.remove('wrong');
        btns[idx].classList.remove('wrong');
        cur.locked = false;
      }, unlockMs);
    }
  }

  /* ==================== 引擎 4：ADHD Stroop 颜色抗干扰大挑战 ==================== */
  function renderStroop() {
    clearTimers();
    var rounds = cur.game.rounds || [];
    if (cur.roundIdx >= rounds.length) {
      var sec = Math.max(1, Math.round((Date.now() - cur.startedAt) / 1000));
      renderSummary(
        '专注力满分通关！',
        '完成 ' + rounds.length + ' 次抗干扰挑战 · 一次答对 ' + cur.firstRight + ' 题 · 用时 ' + sec + ' 秒'
      );
      return;
    }
    var rd = rounds[cur.roundIdx];
    var colors = cur.game.colors || [];
    cur.phase = 'play';
    cur.locked = false;
    cur.triedWrong = false;
    cur.focusIdx = 0;

    var cHtml = [];
    for (var i = 0; i < colors.length; i++) {
      var c = colors[i];
      var txtCol = c.name === '黄' ? '#1e1b0a' : '#ffffff';
      cHtml.push(
        '<button class="tvg-cbtn' + (i === 0 ? ' focused' : '') + '" data-tvg-c="' + i + '" style="background:' + esc(c.hex) + ';color:' + txtCol + ';">' +
          '<span class="tvg-cbtn-dot" style="background:' + esc(c.hex) + ';"></span>' +
          '<span>' + esc(c.label) + '</span>' +
        '</button>'
      );
    }
    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.roundIdx, rounds.length, '第 ' + (cur.roundIdx + 1) + ' / ' + rounds.length + ' 关') +
        '<div class="tvg-stage">' +
          '<div class="tvg-prompt">' + esc(cur.game.subtitle || '选出这个字的颜色！') + '</div>' +
          '<div class="tvg-stroop-box"><div class="tvg-stroop-word" style="color:' + esc(rd.inkHex) + ';">' + esc(rd.word) + '</div></div>' +
          '<div class="tvg-reveal" id="tvgReveal"></div>' +
          '<div class="tvg-colors">' + cHtml.join('') + '</div>' +
        '</div>' +
        renderFooter([['左右', '选颜色'], ['OK', '确认'], ['返回', '退出游戏']]) +
      '</div>';

    var btns = cur.container.querySelectorAll('[data-tvg-c]');
    for (var j = 0; j < btns.length; j++) {
      btns[j].onclick = function () { chooseStroop(+this.getAttribute('data-tvg-c')); };
    }
  }

  function chooseStroop(idx) {
    if (!cur || cur.phase !== 'play' || cur.locked) return;
    var rd = (cur.game.rounds || [])[cur.roundIdx];
    var btns = cur.container.querySelectorAll('[data-tvg-c]');
    var rev = document.getElementById('tvgReveal');
    if (idx === rd.answerIdx) {
      cur.locked = true;
      if (!cur.triedWrong) {
        cur.firstRight++;
        if (rd.kp && rd.kp.length) reportKp(rd.kp, true);
      }
      playSfx('right');
      if (rev) {
        rev.className = 'tvg-reveal show';
        rev.textContent = '答对啦！这个字的颜色是 ' + rd.inkName + '！';
      }
      cur.timer = window.setTimeout(function () {
        if (!cur) return;
        cur.roundIdx++;
        renderStroop();
      }, 850);
    } else {
      if (!cur.triedWrong && rd.kp && rd.kp.length) {
        reportKp(rd.kp, false);
      }
      cur.triedWrong = true;
      playSfx('wrong');
      if (btns[idx]) btns[idx].classList.add('wrong');
      if (rev) {
        rev.className = 'tvg-reveal show wrong';
        rev.textContent = '别看字面意思，看它是什么颜色哦！';
      }
      cur.timer = window.setTimeout(function () {
        if (btns[idx]) btns[idx].classList.remove('wrong');
      }, 550);
    }
  }

  /* ==================== 引擎 5：大屏识字学堂（单字领读 + 配对/句子补字防蒙混验收） ==================== */
  var TIANZIGE_BG_SVG =
    '<svg class="lh-grid-bg" viewBox="0 0 200 200" preserveAspectRatio="none" aria-hidden="true">' +
      '<line x1="100" y1="0" x2="100" y2="200" stroke="rgba(251,191,36,0.28)" stroke-width="2" stroke-dasharray="8 8"/>' +
      '<line x1="0" y1="100" x2="200" y2="100" stroke="rgba(251,191,36,0.28)" stroke-width="2" stroke-dasharray="8 8"/>' +
      '<line x1="0" y1="0" x2="200" y2="200" stroke="rgba(251,191,36,0.12)" stroke-width="1.5" stroke-dasharray="6 10"/>' +
      '<line x1="200" y1="0" x2="0" y2="200" stroke="rgba(251,191,36,0.12)" stroke-width="1.5" stroke-dasharray="6 10"/>' +
    '</svg>';

  function buildCharSvg(paths, activeStep) {
    if (!paths || !paths.length) return '';
    var parts = [];
    for (var i = 0; i < paths.length; i++) {
      var fill = '#ffffff';
      if (activeStep >= 0) {
        if (i < activeStep) fill = '#ffffff';
        else if (i === activeStep) fill = '#facc15';
        else fill = 'rgba(148,163,184,0.22)';
      }
      parts.push('<path d="' + esc(paths[i]) + '" fill="' + fill + '"/>');
    }
    return '<svg class="lh-char-svg" viewBox="0 0 1024 1024" aria-hidden="true">' +
      '<g transform="translate(0,900) scale(1,-1)">' + parts.join('') + '</g></svg>';
  }

  function renderLiteracyLearn() {
    clearTimers();
    var cards = cur.game.cards || [];
    if (cur.lhIdx >= cards.length) {
      startLiteracyVerify();
      return;
    }
    var c = cards[cur.lhIdx];
    cur.phase = 'lh_learn';
    cur.locked = false;
    // 默认焦点放在中间「已熟练」，按左/上随时领读看笔顺，按右标不熟
    cur.focusIdx = 1;
    cur.lhRevealed = !cur.game.hidePinyin || !!cur.lhAssisted[c.hz];

    var topHtml = '';
    if (c.polyCount && c.polyCount > 1) {
      topHtml += '<span class="lh-poly-tag">' + c.polyCount + '音多音字</span>';
    }
    if (cur.lhRevealed) {
      topHtml += '<span class="lh-pinyin">' + renderPyHtml(c.py) + '</span>';
    } else {
      topHtml += '<span class="lh-pinyin-hidden">? 自己先拼读</span>';
    }
    if (cur.lhRevealed && c.word) {
      topHtml += '<span class="lh-word-chip">' + esc(c.word) + '</span>';
    }

    var charInner = (c.paths && c.paths.length)
      ? buildCharSvg(c.paths, -1)
      : '<div class="lh-char-fallback">' + esc(c.hz) + '</div>';
    var strokeBadge = c.strokeCount ? ('共 ' + c.strokeCount + ' 画') : '';

    var tipText = cur.lhAssisted[c.hz]
      ? '已听领读示范 · 学完本批后需通过配对/句子验收才算学会哦！'
      : '先看拼音自己大声读一读 · 不会就按「上键」听领读看笔顺';

    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.lhIdx, cards.length, '认字 ' + (cur.lhIdx + 1) + ' / ' + cards.length + '（学完大验收）') +
        '<div class="tvg-stage"><div class="lh-stage">' +
          '<div class="lh-top-bar" id="lhTopBar">' + topHtml + '</div>' +
          '<div class="lh-tianzige-wrap" id="lhTzWrap">' +
            TIANZIGE_BG_SVG +
            '<div id="lhCharHost" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;">' + charInner + '</div>' +
            (strokeBadge ? '<div class="lh-stroke-badge" id="lhStrokeBadge">' + esc(strokeBadge) + '</div>' : '') +
          '</div>' +
          '<div class="lh-sub-tip" id="lhSubTip">' + esc(tipText) + '</div>' +
          '<div class="lh-actions">' +
            '<button class="lh-btn" data-lh-act="0">' + SPEAKER_SVG + '<span style="margin-left:0.6vw;">领读 + 笔顺</span></button>' +
            '<button class="lh-btn kind-know focused" data-lh-act="1">已熟练（进验收）</button>' +
            '<button class="lh-btn kind-hard" data-lh-act="2">不熟（再加强）</button>' +
          '</div>' +
        '</div></div>' +
        renderFooter([['上键', '随时领读看笔顺'], ['左右', '选按钮'], ['OK', '确认'], ['返回', '退出']]) +
      '</div>';

    var btns = cur.container.querySelectorAll('[data-lh-act]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].onclick = function () {
        triggerLiteracyLearnAction(+this.getAttribute('data-lh-act'));
      };
    }
    // 静默预加载当前字与接下来 2 个字的领读音频，点「领读」秒出声
    preloadLiteracyAround(cur.lhIdx);
  }

  function playLiteracyDemo() {
    var cards = cur.game.cards || [];
    var c = cards[cur.lhIdx];
    if (!c) return;
    cur.lhAssisted[c.hz] = true;
    cur.lhRevealed = true;

    var topBar = cur.container.querySelector('#lhTopBar');
    if (topBar) {
      var h = '';
      if (c.polyCount && c.polyCount > 1) h += '<span class="lh-poly-tag">' + c.polyCount + '音多音字</span>';
      h += '<span class="lh-pinyin">' + renderPyHtml(c.py) + '</span>';
      if (c.word) h += '<span class="lh-word-chip">' + esc(c.word) + '</span>';
      topBar.innerHTML = h;
    }
    var tip = cur.container.querySelector('#lhSubTip');
    if (tip) {
      tip.className = 'lh-sub-tip warn';
      tip.textContent = '正在领读：' + (c.leadSpeech || ('跟着读：' + c.hz));
    }
    if (c.leadAudio) playAudio(c.leadAudio, c.leadSpeech || c.hz);
    else if (c.sound) playAudio(c.sound, c.hz);

    // 若有矢量笔顺路径，逐笔暖金高亮演示运笔顺序
    window.clearInterval(cur.animTimer);
    cur.animTimer = 0;
    if (c.paths && c.paths.length) {
      var wrap = cur.container.querySelector('#lhTzWrap');
      var host = cur.container.querySelector('#lhCharHost');
      var badge = cur.container.querySelector('#lhStrokeBadge');
      if (wrap) wrap.classList.add('animating');
      var step = 0;
      var renderStep = function () {
        if (!cur || cur.phase !== 'lh_learn') return;
        if (step >= c.paths.length) {
          window.clearInterval(cur.animTimer);
          cur.animTimer = 0;
          if (wrap) wrap.classList.remove('animating');
          if (host) host.innerHTML = buildCharSvg(c.paths, -1);
          if (badge) badge.textContent = '共 ' + c.paths.length + ' 画 · 演示完毕';
          return;
        }
        if (host) host.innerHTML = buildCharSvg(c.paths, step);
        var nm = (c.strokeNames && c.strokeNames[step]) ? (' · ' + c.strokeNames[step]) : '';
        if (badge) badge.textContent = '第 ' + (step + 1) + '/' + c.paths.length + ' 笔' + nm;
        step++;
      };
      renderStep();
      cur.animTimer = window.setInterval(renderStep, 620);
    }
  }

  function triggerLiteracyLearnAction(actIdx) {
    if (!cur || cur.locked || cur.phase !== 'lh_learn') return;
    var cards = cur.game.cards || [];
    var c = cards[cur.lhIdx];
    if (!c) return;
    if (actIdx === 0) {
      playLiteracyDemo();
      return;
    }
    if (actIdx === 1) {
      // 已熟练：不直接记真学会，推进下一字并等本批结束统一防蒙混验收
      playSfx('right');
      cur.lhIdx++;
      renderLiteracyLearn();
      return;
    }
    if (actIdx === 2) {
      // 不熟：立刻上报薄弱并轻播领读一次，稍后同样进验收巩固
      cur.locked = true;
      cur.lhMarkedHard[c.hz] = true;
      cur.lhAssisted[c.hz] = true;
      reportKp(c.kp, false);
      playLiteracyDemo();
      var tip = cur.container.querySelector('#lhSubTip');
      if (tip) {
        tip.className = 'lh-sub-tip warn';
        tip.textContent = '已记入重点加强本！听完读音马上进入下一个字…';
      }
      cur.timer = window.setTimeout(function () {
        if (!cur) return;
        cur.locked = false;
        cur.lhIdx++;
        renderLiteracyLearn();
      }, 1700);
    }
  }

  function startLiteracyVerify() {
    clearTimers();
    var checks = cur.game.checks || [];
    if (!checks.length) {
      renderLiteracySummary();
      return;
    }
    cur.phase = 'lh_verify';
    cur.lhCheckIdx = 0;
    renderLiteracyCheck();
  }

  function settleVerifyChar(hz, failedInCheck) {
    if (!hz || cur.lhSettled[hz]) return;
    cur.lhSettled[hz] = true;
    var isFailed = !!failedInCheck || !!cur.lhVerifyFailed[hz] || !!cur.lhMarkedHard[hz];
    if (isFailed) {
      cur.lhHardList.push(hz);
      // 若此前未报过错，再补报一次薄弱
      if (!cur.lhReportedWrong[hz]) {
        cur.lhReportedWrong[hz] = true;
        reportKp(['hz:' + hz], false);
      }
    } else if (!cur.lhAssisted[hz]) {
      // 方案 A：未点领读 + 验收一次选对 = 真正独立学会！
      cur.lhMasteredList.push(hz);
      reportKp(['hz:' + hz], true);
    } else {
      // 方案 A：听过领读 + 验收一次选对 = 跟读巩固过关（暂不刷独立熟练度）
      cur.lhPracticedList.push(hz);
    }
  }

  function renderLiteracyCheck() {
    clearTimers();
    var checks = cur.game.checks || [];
    if (cur.lhCheckIdx >= checks.length) {
      renderLiteracySummary();
      return;
    }
    var chk = checks[cur.lhCheckIdx];
    cur.phase = 'lh_verify';
    cur.locked = false;
    cur.lhAdvanceReady = false;
    cur.lhSlotPos = 0;
    cur.lhUsedOpt = {};
    cur.lhSlotTriedWrong = false;
    cur.focusIdx = 0;

    if (chk.type === 'sentence_fill') {
      renderSentenceFillCheck(chk);
    } else {
      renderOrderPairCheck(chk);
    }
    preloadCheckAudios(chk);
  }

  function renderSentenceFillCheck(chk) {
    var checks = cur.game.checks || [];
    var tokHtml = [];
    var blankOrder = 0;
    for (var i = 0; i < chk.tokens.length; i++) {
      var t = chk.tokens[i];
      if (!t.isCjk) {
        tokHtml.push('<span class="lh-tok-punct">' + esc(t.ch) + '</span>');
      } else if (t.isBlank) {
        var isCur = (blankOrder === cur.lhSlotPos);
        var isFilled = (blankOrder < cur.lhSlotPos);
        var cls = 'lh-tok blank' + (isCur ? ' current' : '') + (isFilled ? ' filled' : '');
        // 裸字挑战模式（hidePinyin=true）下，未填对前不亮出空位上方拼音，防止孩子“看拼音选字”绕过字形识别
        var showBlankPy = isFilled || !cur.game.hidePinyin;
        tokHtml.push(
          '<span class="' + cls + '" data-lh-blank="' + blankOrder + '">' +
            '<span class="lh-tok-py">' + (showBlankPy && t.py ? renderPyHtml(t.py) : '&nbsp;') + '</span>' +
            '<span class="lh-tok-ch">' + (isFilled ? esc(t.ch) : '？') + '</span>' +
          '</span>'
        );
        blankOrder++;
      } else {
        tokHtml.push(
          '<span class="lh-tok">' +
            '<span class="lh-tok-py">' + (t.py ? renderPyHtml(t.py) : '') + '</span>' +
            '<span class="lh-tok-ch">' + esc(t.ch) + '</span>' +
          '</span>'
        );
      }
    }

    var optHtml = [];
    for (var j = 0; j < chk.options.length; j++) {
      var o = chk.options[j];
      var usedCls = cur.lhUsedOpt[j] ? ' used' : '';
      var focCls = (j === cur.focusIdx) ? ' focused' : '';
      optHtml.push(
        '<button class="lh-opt-card' + focCls + usedCls + '" data-lh-opt="' + j + '">' +
          esc(o.hz) +
        '</button>'
      );
    }

    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.lhCheckIdx, checks.length, '句子补字验收 ' + (cur.lhCheckIdx + 1) + ' / ' + checks.length) +
        '<div class="tvg-stage"><div class="lh-stage">' +
          '<div class="lh-verify-title">【句子补字】' + esc(chk.title || '把刚学过的字填回句子里') + '</div>' +
          '<div class="lh-sent-board">' + tokHtml.join('') + '</div>' +
          '<div class="lh-opts-row">' + optHtml.join('') + '</div>' +
          '<div class="lh-feedback" id="lhFeedback">用左右键选出正确的汉字，按 OK 填进黄色空框！</div>' +
        '</div></div>' +
        renderFooter([['左右', '选汉字'], ['OK', '填入句子'], ['返回', '退出']]) +
      '</div>';

    var btns = cur.container.querySelectorAll('[data-lh-opt]');
    for (var k = 0; k < btns.length; k++) {
      btns[k].onclick = function () { pickLiteracyVerifyOpt(+this.getAttribute('data-lh-opt')); };
    }
  }

  function renderOrderPairCheck(chk) {
    var checks = cur.game.checks || [];
    var isPyToHz = (chk.direction === 'py_to_hz');
    var slotHtml = [];
    for (var i = 0; i < chk.slots.length; i++) {
      var s = chk.slots[i];
      var isCur = (i === cur.lhSlotPos);
      var isFilled = (i < cur.lhSlotPos);
      var cls = 'lh-slot' + (isCur ? ' current' : '') + (isFilled ? ' filled' : '');
      var promptHtml = isPyToHz ? renderPyHtml(s.py) : esc(s.hz);
      var ansHtml = isFilled ? (isPyToHz ? esc(s.hz) : renderPyHtml(s.py)) : (isCur ? '？' : '·');
      slotHtml.push(
        '<div class="' + cls + '">' +
          '<div class="lh-slot-prompt' + (isPyToHz ? '' : ' is-hz') + '">' + promptHtml + '</div>' +
          '<div class="lh-slot-ans">' + ansHtml + '</div>' +
        '</div>'
      );
    }

    var optHtml = [];
    for (var j = 0; j < chk.options.length; j++) {
      var o = chk.options[j];
      var usedCls = cur.lhUsedOpt[j] ? ' used' : '';
      var focCls = (j === cur.focusIdx) ? ' focused' : '';
      var inner = isPyToHz ? esc(o.value) : renderPyHtml(o.value);
      optHtml.push(
        '<button class="lh-opt-card' + (isPyToHz ? '' : ' is-py') + focCls + usedCls + '" data-lh-opt="' + j + '">' +
          inner +
        '</button>'
      );
    }

    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.lhCheckIdx, checks.length, '有序配对验收 ' + (cur.lhCheckIdx + 1) + ' / ' + checks.length) +
        '<div class="tvg-stage"><div class="lh-stage">' +
          '<div class="lh-verify-title">【有序配对】' + esc(chk.title || '按顺序完成配对验收') + '</div>' +
          '<div class="lh-slots-row">' + slotHtml.join('') + '</div>' +
          '<div class="lh-opts-row">' + optHtml.join('') + '</div>' +
          '<div class="lh-feedback" id="lhFeedback">先看高亮框，再从下面乱序卡片里找出正确配对！</div>' +
        '</div></div>' +
        renderFooter([['左右', '选卡片'], ['OK', '确认配对'], ['返回', '退出']]) +
      '</div>';

    var btns = cur.container.querySelectorAll('[data-lh-opt]');
    for (var k = 0; k < btns.length; k++) {
      btns[k].onclick = function () { pickLiteracyVerifyOpt(+this.getAttribute('data-lh-opt')); };
    }
  }

  function findNextAvailOpt(chk, startIdx, dir) {
    var n = (chk.options || []).length;
    if (!n) return 0;
    var step = (dir === 'left') ? -1 : 1;
    var idx = startIdx;
    for (var t = 0; t < n; t++) {
      idx = (idx + step + n) % n;
      if (!cur.lhUsedOpt[idx]) return idx;
    }
    return startIdx;
  }

  function pickLiteracyVerifyOpt(optIdx) {
    if (!cur || cur.locked || cur.phase !== 'lh_verify') return;
    if (cur.lhUsedOpt[optIdx]) return;
    var chk = (cur.game.checks || [])[cur.lhCheckIdx];
    if (!chk) return;
    var opt = chk.options[optIdx];
    if (!opt) return;

    var isSentence = (chk.type === 'sentence_fill');
    var target = isSentence ? chk.blanks[cur.lhSlotPos] : chk.slots[cur.lhSlotPos];
    if (!target) return;

    var isRight = isSentence
      ? (opt.hz === target.hz)
      : ((chk.direction === 'py_to_hz') ? (opt.value === target.hz) : (opt.value === target.py));

    var fb = cur.container.querySelector('#lhFeedback');
    var btns = cur.container.querySelectorAll('[data-lh-opt]');

    if (isRight) {
      playSfx('right');
      cur.lhUsedOpt[optIdx] = true;
      settleVerifyChar(target.hz, cur.lhSlotTriedWrong);
      cur.lhSlotTriedWrong = false;
      cur.lhSlotPos++;

      var totalSlots = isSentence ? chk.blanks.length : chk.slots.length;
      // 刷新界面显示填入成功
      cur.focusIdx = findNextAvailOpt(chk, optIdx, 'right');
      if (isSentence) renderSentenceFillCheck(chk);
      else renderOrderPairCheck(chk);

      fb = cur.container.querySelector('#lhFeedback');
      if (cur.lhSlotPos >= totalSlots) {
        cur.locked = true;
        cur.lhAdvanceReady = true;
        var waitMs = 1500;
        if (isSentence) {
          var durMs = (chk.sentenceDurationMs && chk.sentenceDurationMs > 0)
            ? chk.sentenceDurationMs
            : Math.max(4500, Math.min(10500, String(chk.sentence || '').length * 340 + 1400));
          // 260ms 避开叮咚音效 + 完整 MP3 时长 + 1600ms 电视缓冲与尾韵留白，确保绝不截断整句朗读
          waitMs = durMs + 1860;
        }
        if (fb) {
          fb.className = 'lh-feedback ok';
          fb.textContent = isSentence
            ? ('太棒啦！正在朗读：' + chk.sentence + '（听完自动继续，按 OK 立即下一关）')
            : '这一组全部配对成功！马上进入下一关…';
        }
        if (isSentence && chk.sentenceAudio) {
          cur.audioTimer = window.setTimeout(function () {
            if (!cur || cur.phase !== 'lh_verify') return;
            playAudio(chk.sentenceAudio, chk.sentence);
          }, 260);
        }
        cur.timer = window.setTimeout(function () {
          if (!cur) return;
          cur.lhAdvanceReady = false;
          cur.lhCheckIdx++;
          renderLiteracyCheck();
        }, waitMs);
      } else {
        if (fb) {
          fb.className = 'lh-feedback ok';
          fb.textContent = '选对啦！接着填下一个空吧！';
        }
      }
    } else {
      playSfx('wrong');
      cur.lhSlotTriedWrong = true;
      cur.lhVerifyFailed[target.hz] = true;
      if (!cur.lhReportedWrong[target.hz]) {
        cur.lhReportedWrong[target.hz] = true;
        reportKp(['hz:' + target.hz], false);
      }
      if (btns[optIdx]) btns[optIdx].classList.add('wrong');
      if (fb) {
        fb.className = 'lh-feedback warn';
        fb.textContent = '再想想哦！听一听提示：' + (target.leadSpeech || target.hz);
      }
      if (target.wrongAudio) playAudio(target.wrongAudio, target.leadSpeech || target.hz);
      cur.timer = window.setTimeout(function () {
        if (btns[optIdx]) btns[optIdx].classList.remove('wrong');
      }, 700);
    }
  }

  function renderLiteracySummary() {
    clearTimers();
    cur.phase = 'summary';
    cur.summaryFocus = 0;
    var sec = Math.max(1, Math.round((Date.now() - cur.startedAt) / 1000));
    playSfx('right');
    var mList = cur.lhMasteredList || [];
    var pList = cur.lhPracticedList || [];
    var hList = cur.lhHardList || [];
    var pillHtml = [];
    for (var i = 0; i < mList.length; i++) pillHtml.push('<span class="lh-sum-pill ok">学会·' + esc(mList[i]) + '</span>');
    for (var j = 0; j < pList.length; j++) pillHtml.push('<span class="lh-sum-pill prac">巩固·' + esc(pList[j]) + '</span>');
    for (var k = 0; k < hList.length; k++) pillHtml.push('<span class="lh-sum-pill hard">加强·' + esc(hList[k]) + '</span>');

    var subText = '独立真学会 ' + mList.length + ' 字 · 领读巩固 ' + pList.length + ' 字 · 待回炉 ' + hList.length + ' 字 · 用时 ' + sec + ' 秒';
    cur.container.innerHTML =
      '<div class="tvg-root">' +
        renderHeader(cur.total, cur.total, '验收完成') +
        '<div class="tvg-stage"><div class="tvg-summary">' +
          '<div class="tvg-summary-icon">' + STAR_SVG + '</div>' +
          '<div class="tvg-summary-title">大屏识字学堂 · 本轮验收完成！</div>' +
          '<div class="tvg-summary-sub">' + esc(subText) + '</div>' +
          '<div class="lh-sum-pills">' + pillHtml.join('') + '</div>' +
          '<div class="tvg-summary-btns">' +
            '<button class="tvg-action-btn focused" data-tvg-sum="0">再来一轮</button>' +
            '<button class="tvg-action-btn" data-tvg-sum="1">完成退出</button>' +
          '</div>' +
        '</div></div>' +
        renderFooter([['左右', '选择'], ['OK', '确认'], ['返回', '退出']]) +
      '</div>';
    var btns = cur.container.querySelectorAll('[data-tvg-sum]');
    for (var b = 0; b < btns.length; b++) {
      btns[b].onclick = function () {
        var idx = +this.getAttribute('data-tvg-sum');
        if (idx === 0) restartGame();
        else exitGame();
      };
    }
  }

  /* ==================== 统一遥控器按键分发 ==================== */
  function moveHorizontal(selector, dir, onFocused) {
    var btns = cur.container.querySelectorAll(selector);
    if (!btns || !btns.length) return;
    var next = cur.focusIdx;
    if (dir === 'right') next = (cur.focusIdx + 1) % btns.length;
    else if (dir === 'left') next = (cur.focusIdx - 1 + btns.length) % btns.length;
    for (var i = 0; i < btns.length; i++) btns[i].classList.remove('focused');
    cur.focusIdx = next;
    btns[next].classList.add('focused');
    if (onFocused) onFocused(next);
  }

  function handleKey(action) {
    if (!cur) return false;
    if (action === 'back') { exitGame(); return true; }

    if (cur.phase === 'summary') {
      var sBtns = cur.container.querySelectorAll('[data-tvg-sum]');
      if (action === 'left' || action === 'right') {
        cur.summaryFocus = cur.summaryFocus === 0 ? 1 : 0;
        for (var s = 0; s < sBtns.length; s++) sBtns[s].classList.toggle('focused', s === cur.summaryFocus);
        return true;
      }
      if (action === 'ok') {
        if (cur.summaryFocus === 0) restartGame();
        else exitGame();
        return true;
      }
      return true;
    }

    var eng = cur.game.engine;
    if (eng === 'star_choice') {
      var rd = (cur.game.rounds || [])[cur.roundIdx];
      if (action === 'left' || action === 'right') {
        if (!cur.locked) moveHorizontal('[data-tvg-opt]', action);
        return true;
      }
      if (action === 'up' || action === 'menu') {
        if (rd && rd.audio) playAudio(rd.audio, '');
        return true;
      }
      if (action === 'ok') { chooseStarChoice(cur.focusIdx); return true; }
      return true;
    }

    if (eng === 'star_stroke') {
      if (cur.strokeGame && cur.strokeGame.locked()) return true;
      var item = (cur.game.items || [])[cur.roundIdx];
      if (action === 'left' || action === 'right') {
        moveHorizontal('#tvgStrokeOpts .stroke-card', action, function (idx) {
          scheduleStrokeCardAudio(item, idx);
        });
        return true;
      }
      if (action === 'up' || action === 'menu') {
        if (item && item.audio) playAudio(item.audio, '');
        return true;
      }
      if (action === 'ok') {
        if (cur.strokeGame) cur.strokeGame.choose(cur.focusIdx);
        return true;
      }
      return true;
    }

    if (eng === 'match_grid') {
      if (cur.locked) return true;
      if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
        moveMatchFocus(action);
        return true;
      }
      if (action === 'ok') { pickMatchCard(cur.focusIdx); return true; }
      return true;
    }

    if (eng === 'stroop') {
      if (action === 'left' || action === 'right') {
        if (!cur.locked) moveHorizontal('[data-tvg-c]', action);
        return true;
      }
      if (action === 'ok') { chooseStroop(cur.focusIdx); return true; }
      return true;
    }

    if (eng === 'literacy_hall') {
      if (cur.phase === 'lh_verify' && cur.lhAdvanceReady) {
        var doneChk = (cur.game.checks || [])[cur.lhCheckIdx];
        if (action === 'ok' || action === 'right') {
          clearTimers();
          cur.lhAdvanceReady = false;
          cur.locked = false;
          cur.lhCheckIdx++;
          renderLiteracyCheck();
          return true;
        }
        if ((action === 'up' || action === 'menu') && doneChk && doneChk.sentenceAudio) {
          playAudio(doneChk.sentenceAudio, doneChk.sentence);
          return true;
        }
        return true;
      }
      if (cur.locked) return true;
      if (cur.phase === 'lh_learn') {
        if (action === 'left' || action === 'right') {
          moveHorizontal('[data-lh-act]', action);
          return true;
        }
        if (action === 'up' || action === 'menu') {
          playLiteracyDemo();
          return true;
        }
        if (action === 'ok') {
          triggerLiteracyLearnAction(cur.focusIdx);
          return true;
        }
        return true;
      }
      if (cur.phase === 'lh_verify') {
        var chk = (cur.game.checks || [])[cur.lhCheckIdx];
        if (!chk) return true;
        if (action === 'left' || action === 'right') {
          var nextIdx = findNextAvailOpt(chk, cur.focusIdx, action);
          var oBtns = cur.container.querySelectorAll('[data-lh-opt]');
          for (var oi = 0; oi < oBtns.length; oi++) oBtns[oi].classList.remove('focused');
          cur.focusIdx = nextIdx;
          if (oBtns[nextIdx]) oBtns[nextIdx].classList.add('focused');
          return true;
        }
        if (action === 'ok') {
          pickLiteracyVerifyOpt(cur.focusIdx);
          return true;
        }
        return true;
      }
      return true;
    }
    return true;
  }

  function dispose() {
    clearTimers();
    cur = null;
  }

  function mount(lesson, container, opts) {
    dispose();
    var game = (lesson && lesson.game) || {};
    var total = (game.rounds && game.rounds.length) || (game.items && game.items.length) || (game.engine === 'literacy_hall' ? (game.cards || []).length : Math.floor(((game.cards || []).length) / 2)) || 1;
    cur = {
      lesson: lesson,
      game: game,
      container: container,
      playAudio: (opts && opts.playAudio) || null,
      onExit: (opts && opts.onExit) || null,
      startedAt: Date.now(),
      roundIdx: 0,
      firstRight: 0,
      total: total,
      focusIdx: 0,
      summaryFocus: 0,
      phase: 'play',
      locked: false,
      triedWrong: false,
      timer: 0,
      audioTimer: 0,
      animTimer: 0,
      strokeGame: null,
      selectedIdx: -1,
      matchedPairs: 0,
      totalPairs: total,
      matchedMap: {},
      cols: 4,
      lhIdx: 0,
      lhCheckIdx: 0,
      lhSlotPos: 0,
      lhRevealed: true,
      lhAssisted: {},
      lhMarkedHard: {},
      lhVerifyFailed: {},
      lhReportedWrong: {},
      lhSettled: {},
      lhUsedOpt: {},
      lhSlotTriedWrong: false,
      lhMasteredList: [],
      lhPracticedList: [],
      lhHardList: []
    };
    if (game.engine === 'literacy_hall') renderLiteracyLearn();
    else if (game.engine === 'star_choice') renderStarChoice();
    else if (game.engine === 'star_stroke') renderStarStroke();
    else if (game.engine === 'match_grid') renderMatchGrid();
    else if (game.engine === 'stroop') renderStroop();
  }

  window.SOTV_TV_GAME = {
    mount: mount,
    handleKey: handleKey,
    dispose: dispose,
    isActive: function () { return !!cur; }
  };
})();
