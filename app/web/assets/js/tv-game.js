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
    if (lsn && lsn.game && lsn.game.engine === 'match_grid') {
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
    return true;
  }

  function dispose() {
    clearTimers();
    cur = null;
  }

  function mount(lesson, container, opts) {
    dispose();
    var game = (lesson && lesson.game) || {};
    var total = (game.rounds && game.rounds.length) || (game.items && game.items.length) || Math.floor(((game.cards || []).length) / 2) || 1;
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
      strokeGame: null,
      selectedIdx: -1,
      matchedPairs: 0,
      totalPairs: total,
      matchedMap: {},
      cols: 4
    };
    if (game.engine === 'star_choice') renderStarChoice();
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
