/* ==========================================================================
 * 学一会 · 电视端教学黑板 / 渐隐背诵 / 数学分步讲解 / 听写机 / 随堂小测 / 云端扫码配对
 * 严格 ES5 语法，兼容 Android 5.0 / 6.0 老电视 WebView。
 * ========================================================================== */
(function () {
  'use strict';

  var st = {
    mode: '',          // 'lesson' | 'dictation' | 'push-quiz' | 'cloud-pair'
    lesson: null,
    runMode: 'guided', // 'guided' | 'auto'
    readSpeed: 1.0,    // 0.8 | 1.0 | 1.15
    storyFinished: false,
    viewTab: 0,        // 0=原文, 1=讲解, 2=背诵
    reciteLevel: 0,    // 0=原文+拼音, 1=去拼音, 2=隐去后半句, 3=留首字, 4=只留标题
    pinyinLevel: 0,    // 0=全注音, 1=只注生字, 2=无注音
    activeLine: 0,
    revealedLines: {},
    stepIndex: 0,
    startedAt: 0,
    autoTimer: 0,
    fingerTimer: 0,
    eyeTimer: 0,
    toastTimer: 0,
    dictIndex: 0,
    dictRound: 1,
    dictSeconds: 10,
    dictPhase: 'listen', // 'listen' | 'check'
    dictTimer: 0,
    pushQuiz: null,
    pqIndex: 0,
    pqFirstCorrect: 0,
    pqTriedCurrent: false,
    pqOptAudioTimer: 0,
    pqStrokeGame: null,
    pqStrokeNextTimer: 0,
    pointIndex: 0,
    pointPinyinMode: 0, // 0=全显拼音, 1=仅当前字显拼音, 2=全隐考认字
    pointAudioTimer: 0,
    pointFinishTimer: 0,
    pointWordFlashTimer: 0,
    pointVisited: {},
    pointCelebrated: false,
    pairTimer: 0,
    pairCode: ''
  };

  function $(id) { return document.getElementById(id); }

  function nativeCall(name, args) {
    var b = window.SOTVNative;
    try { if (b && typeof b[name] === 'function') return b[name].apply(b, args || []); } catch (e) {}
    return null;
  }

  function apiReq(method, path, body, cb) {
    var xhr = new XMLHttpRequest(), done = false;
    function fin(err, data) { if (done) return; done = true; if (cb) cb(err, data); }
    xhr.open(method, path, true);
    xhr.timeout = 9000;
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('X-Device-Token', nativeCall('apiToken') || '');
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      var parsed;
      try { parsed = JSON.parse(xhr.responseText || '{}'); } catch (e) { return fin('解析失败'); }
      if (xhr.status < 200 || xhr.status >= 300 || parsed.error) return fin(parsed.message || parsed.error || '请求失败');
      fin(null, parsed);
    };
    xhr.onerror = function () { fin('网络错误'); };
    xhr.ontimeout = function () { fin('请求超时'); };
    xhr.send(body ? JSON.stringify(body) : null);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function clearTimers() {
    window.clearTimeout(st.autoTimer);
    window.clearTimeout(enExTimer);
    window.clearInterval(st.fingerTimer);
    window.clearTimeout(st.eyeTimer);
    window.clearInterval(st.dictTimer);
    window.clearInterval(st.pairTimer);
    window.clearTimeout(st.pqOptAudioTimer);
    window.clearTimeout(st.pqStrokeNextTimer);
    window.clearTimeout(st.pointAudioTimer);
    window.clearTimeout(st.pointFinishTimer);
    window.clearTimeout(st.pointWordFlashTimer);
  }

  function showScreen(name) {
    var list = document.querySelectorAll('.screen');
    for (var i = 0; i < list.length; i++) list[i].className = 'screen';
    var target = $('screen-' + name);
    if (target) target.className = 'screen active';
    document.body.className = 'on-' + name;
  }

  function speedLabel(spd) {
    var s = +spd || 1.0;
    if (s < 0.9) return '0.8x 慢速';
    if (s > 1.05) return '1.15x 流畅';
    return '1.0x 标准';
  }

  var lessonAudioMeta = {};
  var lessonAudioGen = 0;
  var pqKaraokeTimer = 0, pqKaraokeDelay = 0, pqOptKaraokeTimer = 0, pqOptKaraokeDelay = 0;

  function probeLessonAudio(url, cb) {
    if (!url || !/^https?:\/\//.test(url)) { cb(0, false); return; }
    var hit = lessonAudioMeta[url];
    if (hit && hit.ready) { cb(hit.durMs || 0, !!hit.played); return; }
    try {
      var xhr = new XMLHttpRequest();
      var done = false;
      function fin(d) {
        if (done) return;
        done = true;
        lessonAudioMeta[url] = { ready: true, durMs: d || 0, played: false };
        cb(d || 0, false);
      }
      xhr.open('HEAD', url, true);
      xhr.timeout = 4800;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var dur = 0;
        try { dur = parseInt(xhr.getResponseHeader('X-Audio-Duration-Ms') || '0', 10) || 0; } catch (e) {}
        fin(dur);
      };
      xhr.onerror = function () { fin(0); };
      xhr.ontimeout = function () { fin(0); };
      xhr.send(null);
    } catch (e) { cb(0, false); }
  }

  function playLessonAudioSynced(url, fallbackText, onStartAnim) {
    var myGen = ++lessonAudioGen;
    if (!url || !/^https?:\/\//.test(url)) {
      playLessonAudio('', fallbackText);
      if (onStartAnim) onStartAnim(0, 220);
      return;
    }
    probeLessonAudio(url, function (durMs, alreadyPlayed) {
      if (myGen !== lessonAudioGen) return;
      playLessonAudio(url, fallbackText);
      if (lessonAudioMeta[url]) lessonAudioMeta[url].played = true;
      else lessonAudioMeta[url] = { ready: true, durMs: durMs || 0, played: true };
      var startDelay = window.SOTVNative ? (alreadyPlayed ? 160 : 460) : 120;
      if (onStartAnim) onStartAnim(durMs || 0, startDelay);
    });
  }

  function clearPqKaraoke(root) {
    if (!root) return;
    var nodes = root.querySelectorAll('.sotv-iruby, .sotv-ruby');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.remove('sotv-k-wait');
      nodes[i].classList.remove('sotv-k-now');
      nodes[i].classList.remove('sotv-k-done');
    }
  }
  function stopPqOptKaraoke() {
    window.clearTimeout(pqOptKaraokeDelay); pqOptKaraokeDelay = 0;
    window.clearInterval(pqOptKaraokeTimer); pqOptKaraokeTimer = 0;
    clearPqKaraoke($('qOptions'));
  }
  function stopPqKaraoke() {
    window.clearTimeout(pqKaraokeDelay); pqKaraokeDelay = 0;
    window.clearInterval(pqKaraokeTimer); pqKaraokeTimer = 0;
    clearPqKaraoke($('qText'));
    stopPqOptKaraoke();
  }
  function runPqKaraoke(container, expectIdx, audioDurMs, startDelayMs, isOption) {
    if (!container || st.mode !== 'push-quiz') return;
    if (isOption) stopPqOptKaraoke(); else stopPqKaraoke();
    var nodes = container.querySelectorAll('.sotv-iruby, .sotv-ruby');
    if (!nodes || nodes.length < 2) return;
    var spd = (+st.readSpeed) || 1.0;
    var raw = [], totalU = 0;
    function walk(nd) {
      if (!nd) return;
      if (nd.nodeType === 1) {
        if (nd.classList && (nd.classList.contains('sotv-iruby') || nd.classList.contains('sotv-ruby'))) {
          raw.push({ el: nd, startU: totalU });
          totalU += 1.0;
          return;
        }
        if (nd.classList && nd.classList.contains('letter')) return;
        for (var c = 0; c < nd.childNodes.length; c++) walk(nd.childNodes[c]);
      } else if (nd.nodeType === 3) {
        var t = String(nd.nodeValue || '');
        for (var k = 0; k < t.length; k++) {
          var ch = t.charAt(k);
          if ('，、：,'.indexOf(ch) >= 0) totalU += 0.85;
          else if ('。？！；?!'.indexOf(ch) >= 0) totalU += 1.35;
          else if (/[\u4e00-\u9fa50-9]/.test(ch)) totalU += 1.0;
        }
      }
    }
    walk(container);
    if (raw.length < 2 || totalU <= 0) return;
    var hasDur = audioDurMs && audioDurMs >= 350 && audioDurMs <= 30000;
    var activeMs = hasDur ? Math.max(400, Math.round((audioDurMs - 160) / spd)) : Math.round((totalU * 255) / spd);
    var unitMs = activeMs / totalU;
    var tl = [];
    for (var i = 0; i < raw.length; i++) tl.push({ el: raw[i].el, start: Math.round(raw[i].startU * unitMs) });

    function begin() {
      if (st.mode !== 'push-quiz' || st.pqIndex !== expectIdx || (isOption && !container.classList.contains('focused'))) return;
      for (var i2 = 0; i2 < tl.length; i2++) tl[i2].el.classList.add('sotv-k-wait');
      var t0 = Date.now(), tEnd = activeMs + 180;
      var tid = window.setInterval(function () {
        if (st.mode !== 'push-quiz' || st.pqIndex !== expectIdx || (isOption && !container.classList.contains('focused'))) {
          if (isOption) stopPqOptKaraoke(); else stopPqKaraoke();
          return;
        }
        var elap = Date.now() - t0;
        if (elap >= tEnd) {
          for (var j = 0; j < tl.length; j++) { tl[j].el.classList.remove('sotv-k-wait'); tl[j].el.classList.remove('sotv-k-now'); tl[j].el.classList.add('sotv-k-done'); }
          window.clearInterval(tid);
          if (isOption) pqOptKaraokeTimer = 0; else pqKaraokeTimer = 0;
          return;
        }
        var curA = -1;
        for (var j2 = 0; j2 < tl.length; j2++) { if (elap >= tl[j2].start) curA = j2; else break; }
        for (var m = 0; m < tl.length; m++) {
          var e = tl[m].el;
          if (m < curA) { e.classList.remove('sotv-k-wait'); e.classList.remove('sotv-k-now'); e.classList.add('sotv-k-done'); }
          else if (m === curA) { e.classList.remove('sotv-k-wait'); e.classList.remove('sotv-k-done'); e.classList.add('sotv-k-now'); }
          else { e.classList.remove('sotv-k-now'); e.classList.remove('sotv-k-done'); e.classList.add('sotv-k-wait'); }
        }
      }, 50);
      if (isOption) pqOptKaraokeTimer = tid; else pqKaraokeTimer = tid;
    }
    var dl = Math.max(0, parseInt(startDelayMs, 10) || 0);
    if (dl > 0) {
      var did = window.setTimeout(begin, dl);
      if (isOption) pqOptKaraokeDelay = did; else pqKaraokeDelay = did;
    } else begin();
  }

  function playLessonAudio(url, fallbackText) {
    nativeCall('stopReading');
    var spd = (+st.readSpeed) || 1.0;
    if (url && /^https?:\/\//.test(url)) {
      if (window.SOTVNative) {
        if (typeof window.SOTVNative.playAudioWithSpeed === 'function') nativeCall('playAudioWithSpeed', [url, spd]);
        else nativeCall('playAudio', [url]);
      } else {
        try {
          var a = new Audio(url);
          a.playbackRate = spd;
          a.play();
        } catch (e) {}
      }
      return;
    }
    if (fallbackText) {
      if (window.SOTVNative && typeof window.SOTVNative.readInLanguageWithSpeed === 'function') {
        nativeCall('readInLanguageWithSpeed', [fallbackText, 'zh-CN', spd]);
      } else {
        nativeCall('readInLanguage', [fallbackText, 'zh-CN']);
      }
    }
  }

  function showCloudToast(text, badge) {
    var box = $('cloudToastBanner');
    if (!box) return;
    box.innerHTML = (badge === 'flower' ? '★ ' : '● ') + esc(text);
    box.className = 'cloud-toast-banner show';
    window.clearTimeout(st.toastTimer);
    st.toastTimer = window.setTimeout(function () { box.className = 'cloud-toast-banner'; }, 6000);
  }

  function startEyeGuardTimer() {
    window.clearTimeout(st.eyeTimer);
    st.eyeTimer = window.setTimeout(function () {
      showCloudToast('已经学了 15 分钟啦，看看远处休息一会吧！', 'flower');
    }, 15 * 60 * 1000);
  }

  function exitToNormal() {
    if (window.SOTV_TV_GAME) { try { window.SOTV_TV_GAME.dispose(); } catch (e) {} }
    stopPqStrokeGame();
    clearTimers();
    nativeCall('stopReading');
    var sec = st.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : 0;
    if (st.lesson && sec > 2) {
      apiReq('POST', '/api/lesson/exit', { lessonId: st.lesson.lessonId || '', seconds: sec }, function () {});
    }
    st.mode = '';
    st.pushQuiz = null;
    var lrn = window.TV && window.TV.state && window.TV.state.learning;
    var locked = !!(lrn && !lrn.free && lrn.reason);
    if (typeof window.SOTV_RESUME === 'function') {
      try { window.SOTV_RESUME(); } catch (e) {}
    }
    if (!locked) {
      nativeCall('exitToLauncher');
    }
  }

  /* ---------- 三档拼音脚手架 + 五档渐隐背诵渲染 ---------- */
  function renderSectionTokens(sec, lineIdx) {
    var raw = sec.text || '';
    var mask = sec.knownMask || [];
    var revealed = !!st.revealedLines[lineIdx];
    var recite = (st.viewTab === 2) ? st.reciteLevel : 0;
    if (recite === 4 && !revealed) {
      return '<span style="color:#64748b;font-size:26px;">【按 OK 键核对第 ' + (lineIdx + 1) + ' 句】</span>';
    }
    var charCount = 0;
    var parts = [];
    var re = /\[\[ruby:([^|\]]+)\|([^\]]+)\]\]/g;
    var lastIndex = 0;
    var m;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > lastIndex) parts.push(esc(raw.slice(lastIndex, m.index)));
      var py = m[1], ch = m[2];
      var hidePy = (st.pinyinLevel === 2) || (st.pinyinLevel === 1 && mask[charCount] === true) || (recite >= 1);
      var hideChar = false;
      if (!revealed) {
        if (recite === 2 && charCount >= 2) hideChar = true;
        if (recite === 3 && charCount >= 1) hideChar = true;
      }
      var pyHtml = (window.SOTV_KID && window.SOTV_KID.renderRichHtml) ? window.SOTV_KID.renderRichHtml('[[py:' + py + ']]') : esc(py);
      var pyCls = 'sotv-ruby-py' + (hidePy ? ' py-hidden' : '');
      var hzCls = 'sotv-ruby-hz sotv-tian' + (hideChar ? ' lesson-char-hidden' : '');
      var hzText = hideChar ? '？' : esc(ch);
      parts.push('<span class="sotv-ruby"><span class="' + pyCls + '">' + pyHtml + '</span><span class="' + hzCls + '">' + hzText + '</span></span>');
      charCount++;
      lastIndex = re.lastIndex;
    }
    if (lastIndex < raw.length) parts.push(esc(raw.slice(lastIndex)));
    return parts.join('');
  }

  function renderMathTenFrameSvg(tf) {
    if (!tf || !tf.kind) return '';
    var a = +tf.a || 8, b = +tf.b || 7, need = +tf.need || 2, rest = +tf.rest || 5;
    var cells = [];
    for (var i = 0; i < 10; i++) {
      var col = i % 5, row = Math.floor(i / 5);
      var cx = 44 + col * 72, cy = 44 + row * 72;
      var fill = (i < a) ? '#38bdf8' : 'none';
      var stroke = (i < a) ? '#38bdf8' : '#34d399';
      var dash = (i < a) ? '' : ' stroke-dasharray="6,4"';
      cells.push('<circle cx="' + cx + '" cy="' + cy + '" r="26" fill="' + fill + '" stroke="' + stroke + '" stroke-width="3"' + dash + '/>');
    }
    var subDots = [];
    if (tf.kind === 'make_ten') {
      for (var j = 0; j < b; j++) {
        var sx = 44 + j * 46;
        var sfill = (j < need) ? '#34d399' : '#fb923c';
        subDots.push('<circle cx="' + sx + '" cy="215" r="16" fill="' + sfill + '"/>');
      }
    }
    return '<svg viewBox="0 0 400 250" width="100%" height="240">' +
      '<rect x="8" y="8" width="384" height="146" rx="14" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.2)"/>' +
      cells.join('') +
      '<text x="16" y="182" fill="#94a3b8" font-size="18">' + esc(a + ' 格已有，凑十还差 ' + need + ' 格') + '</text>' +
      subDots.join('') +
      '</svg>';
  }

  function renderStorySectionTokens(sec) {
    var raw = (sec && sec.text) || '';
    var mask = (sec && sec.knownMask) || [];
    var charIdx = 0;
    var parts = [];
    var re = /\[\[ruby:([^|\]]+)\|([^\]]+)\]\]/g;
    var lastIndex = 0;
    var m;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > lastIndex) {
        var gap = raw.slice(lastIndex, m.index);
        for (var g = 0; g < gap.length; g++) {
          var chGap = gap.charAt(g);
          if (chGap !== ' ') parts.push('<span class="story-punc">' + esc(chGap) + '</span>');
        }
      }
      var py = m[1], ch = m[2];
      var hidePy = (st.pinyinLevel === 2) || (st.pinyinLevel === 1 && mask[charIdx] === true);
      var pyHtml = (window.SOTV_KID && window.SOTV_KID.renderRichHtml) ? window.SOTV_KID.renderRichHtml('[[py:' + py + ']]') : esc(py);
      var pyCls = 'sotv-ruby-py' + (hidePy ? ' py-hidden' : '');
      parts.push(
        '<span class="story-char" data-cidx="' + charIdx + '">' +
          '<span class="' + pyCls + '">' + pyHtml + '</span>' +
          '<span class="sotv-ruby-hz sotv-tian">' + esc(ch) + '</span>' +
        '</span>'
      );
      charIdx++;
      lastIndex = re.lastIndex;
    }
    if (lastIndex < raw.length) {
      var tail = raw.slice(lastIndex);
      for (var t = 0; t < tail.length; t++) {
        var chTail = tail.charAt(t);
        if (chTail !== ' ') parts.push('<span class="story-punc">' + esc(chTail) + '</span>');
      }
    }
    return parts.join('');
  }

  function startStoryFingerRead(sec, realDurMs, startDelayMs) {
    window.clearTimeout(st.fingerDelayTimer);
    window.clearInterval(st.fingerTimer);
    if (!sec) return;
    var nodes = document.querySelectorAll('#lessonContainer .story-char');
    if (!nodes || !nodes.length) return;
    var timings = sec.timings || [];
    var hasRealDur = realDurMs && realDurMs >= 400 && realDurMs <= 30000;
    var totalDur = hasRealDur ? Math.max(500, realDurMs - 160) : ((+sec.durationMs) || Math.max(2000, nodes.length * 290));
    var useTimings = (!hasRealDur && timings.length === nodes.length);

    function applyHighlight(activeIdx) {
      for (var i = 0; i < nodes.length; i++) {
        var cls = 'story-char';
        if (i < activeIdx) cls += ' is-done';
        else if (i === activeIdx) cls += ' is-active';
        if (nodes[i].className !== cls) nodes[i].className = cls;
      }
    }

    function beginFinger() {
      if (st.mode !== 'lesson' || !st.lesson || st.lesson.mode !== 'story') return;
      var startAt = Date.now();
      applyHighlight(0);
      st.fingerTimer = window.setInterval(function () {
        if (st.mode !== 'lesson' || !st.lesson || st.lesson.mode !== 'story') {
          window.clearInterval(st.fingerTimer);
          return;
        }
        var spd = (+st.readSpeed) || 1.0;
        var elapsed = (Date.now() - startAt) * spd;
        var hit = -1;
        if (useTimings) {
          for (var i = 0; i < timings.length; i++) {
            if (elapsed >= timings[i][0] && elapsed <= timings[i][1]) { hit = i; break; }
            if (elapsed > timings[i][1]) hit = i;
          }
        } else {
          hit = Math.min(nodes.length - 1, Math.floor((elapsed / totalDur) * nodes.length));
        }
        if (hit >= 0) applyHighlight(hit);
        if (elapsed >= totalDur + 260) {
          for (var k = 0; k < nodes.length; k++) nodes[k].className = 'story-char is-done';
          window.clearInterval(st.fingerTimer);
        }
      }, 50);
    }

    var dl = Math.max(0, parseInt(startDelayMs, 10) || 0);
    if (dl > 0) st.fingerDelayTimer = window.setTimeout(beginFinger, dl);
    else beginFinger();
  }

  function markCloudConnected() {
    var pill = document.querySelector('.topbar .pill');
    if (pill && pill.textContent && pill.textContent.indexOf('正在连接') >= 0) {
      pill.textContent = '已连云端';
    }
  }

  function renderInlineRuby(rubyText, fallbackPlain) {
    var src = rubyText || fallbackPlain || '';
    if (rubyText && window.SOTV_KID && typeof window.SOTV_KID.renderInlineRubyHtml === 'function') {
      return window.SOTV_KID.renderInlineRubyHtml(rubyText, st.pinyinLevel === 2);
    }
    return esc(src);
  }

  function startInlineStoryQuiz() {
    var lsn = st.lesson;
    if (!lsn || !lsn.quiz || !lsn.quiz.length) return false;
    clearTimers();
    nativeCall('stopReading');
    st.mode = 'push-quiz';
    var qSuffix = lsn.mode === 'english' ? ' · 英语小问答' : (lsn.mode === 'html' ? ' · 知识小问答' : ' · 故事小问答');
    st.pushQuiz = {
      title: (lsn.title || '随堂') + qSuffix,
      quizMode: 'practice',
      items: lsn.quiz
    };
    st.pqIndex = 0;
    st.pqFirstCorrect = 0;
    showScreen('quiz');
    renderPushQuizQuestion();
    return true;
  }

  function cycleReadSpeed() {
    var cur = (+st.readSpeed) || 1.0;
    if (cur < 0.9) st.readSpeed = 1.0;
    else if (cur < 1.05) st.readSpeed = 1.15;
    else st.readSpeed = 0.8;
    showCloudToast('指读语速：' + speedLabel(st.readSpeed), 'flower');
    if (st.mode === 'lesson' && st.lesson) {
      st.storyFinished = false;
      renderLesson();
      if (st.runMode === 'auto') scheduleAutoAdvance();
      else speakActiveLine();
    }
  }

  function sanitizeCanvasHtml(raw) {
    var s = String(raw || '');
    s = s.replace(/<\s*(script|iframe|object|embed|form|meta|link|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
    s = s.replace(/<\s*(script|iframe|object|embed|form|input|meta|link|base)[^>]*\/?\s*>/gi, '');
    s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    s = s.replace(/(?:javascript|vbscript)\s*:/gi, '');
    return s;
  }

  /* ---------- 汉字注音逐字点读板（遥控器 ←→ 逐字移动并朗读） ---------- */
  function getPointCjkList(lsn) {
    var raw = (lsn && lsn.chars) || [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (raw[i] && raw[i].isCjk) out.push(raw[i]);
    }
    return out;
  }

  function renderPointPinyinHtml(py) {
    if (!py) return '&nbsp;';
    if (window.SOTV_KID) {
      if (window.SOTV_KID.renderPinyinHtml) {
        return window.SOTV_KID.renderPinyinHtml(py);
      }
      if (window.SOTV_KID.renderRichHtml) {
        return window.SOTV_KID.renderRichHtml('[[py:' + py + ']]');
      }
    }
    return esc(py);
  }

  function countPointVisited(total) {
    var n = 0;
    var map = st.pointVisited || {};
    for (var i = 0; i < total; i++) {
      if (map[i]) n++;
    }
    return n;
  }

  function triggerPointCelebrate(lsn) {
    if (st.pointCelebrated) return;
    st.pointCelebrated = true;
    var badge = $('pointDoneBadge');
    if (badge) badge.className = 'point-done-badge show';
    window.clearTimeout(st.pointFinishTimer);
    st.pointFinishTimer = window.setTimeout(function () {
      if (st.mode !== 'lesson' || !st.lesson || st.lesson.mode !== 'point_read') return;
      if (window.SOTV_KID && window.SOTV_KID.playSfx) {
        try { window.SOTV_KID.playSfx('right'); } catch (e) {}
      }
      if (lsn && lsn.finishAudio && /^https?:\/\//.test(lsn.finishAudio)) {
        playLessonAudio(lsn.finishAudio, '太棒啦，这组汉字全部读完啦！');
      }
    }, 760);
  }

  function playPointCharAudio(immediate) {
    window.clearTimeout(st.pointAudioTimer);
    var lsn = st.lesson;
    if (!lsn || lsn.mode !== 'point_read') return;
    var cjkList = getPointCjkList(lsn);
    var cur = cjkList[st.pointIndex];
    if (!cur) return;
    nativeCall('stopReading');
    var targetIdx = st.pointIndex;
    function fire() {
      if (st.mode !== 'lesson' || !st.lesson || st.lesson.mode !== 'point_read' || st.pointIndex !== targetIdx) return;
      if (cur.audio && /^https?:\/\//.test(cur.audio)) {
        playLessonAudio(cur.audio, cur.ch || '');
      } else if (cur.ch) {
        playLessonAudio('', cur.ch);
      }
    }
    if (immediate) fire();
    else st.pointAudioTimer = window.setTimeout(fire, 180);
  }

  function playPointWordOrChar() {
    window.clearTimeout(st.pointAudioTimer);
    var lsn = st.lesson;
    if (!lsn || lsn.mode !== 'point_read') return;
    var cjkList = getPointCjkList(lsn);
    var cur = cjkList[st.pointIndex];
    if (!cur) return;
    if (cur.isWordGroup && cur.wordText) {
      nativeCall('stopReading');
      // 给当前整个词块一个短暂高光呼吸反馈，视觉+听觉同步强化整词记忆
      var groups = document.querySelectorAll('#pointReadGrid .point-word-group');
      for (var i = 0; i < groups.length; i++) {
        if (String(groups[i].getAttribute('data-word-idx')) === String(cur.wordIdx)) {
          groups[i].classList.add('word-speaking');
        } else {
          groups[i].classList.remove('word-speaking');
        }
      }
      window.clearTimeout(st.pointWordFlashTimer);
      st.pointWordFlashTimer = window.setTimeout(function () {
        var gs = document.querySelectorAll('#pointReadGrid .point-word-group.word-speaking');
        for (var j = 0; j < gs.length; j++) gs[j].classList.remove('word-speaking');
      }, 950);
      if (cur.wordAudio && /^https?:\/\//.test(cur.wordAudio)) {
        playLessonAudio(cur.wordAudio, cur.wordText);
        return;
      }
      playLessonAudio('', cur.wordText);
      return;
    }
    playPointCharAudio(true);
  }

  function syncPointHighlight() {
    var lsn = st.lesson;
    if (!lsn || lsn.mode !== 'point_read') return;
    var cjkList = getPointCjkList(lsn);
    var total = cjkList.length;
    if (!total) return;
    if (st.pointIndex < 0) st.pointIndex = 0;
    if (st.pointIndex >= total) st.pointIndex = total - 1;
    var cur = cjkList[st.pointIndex];
    if (!st.pointVisited) st.pointVisited = {};
    st.pointVisited[st.pointIndex] = true;
    var visitedCount = countPointVisited(total);

    var curWordIdx = cur.isWordGroup ? String(cur.wordIdx) : '';
    var groups = document.querySelectorAll('#pointReadGrid .point-word-group');
    for (var g = 0; g < groups.length; g++) {
      var gWid = String(groups[g].getAttribute('data-word-idx') || '');
      if (curWordIdx && gWid === curWordIdx) {
        groups[g].classList.add('word-active');
      } else {
        groups[g].classList.remove('word-active');
      }
    }

    var cells = document.querySelectorAll('#pointReadGrid .point-cell');
    var activeEl = null;
    for (var i = 0; i < cells.length; i++) {
      var idx = +cells[i].getAttribute('data-cjk-idx');
      var isAct = (idx === st.pointIndex);
      if (isAct) {
        cells[i].classList.add('active');
        activeEl = cells[i];
      } else {
        cells[i].classList.remove('active');
      }
      if (st.pointVisited[idx]) {
        cells[i].classList.add('visited');
      } else {
        cells[i].classList.remove('visited');
      }
      var pyEl = cells[i].querySelector('.point-py');
      if (pyEl) {
        var hidePy = (st.pointPinyinMode === 2) || (st.pointPinyinMode === 1 && !isAct);
        if (hidePy) pyEl.classList.add('py-hidden');
        else pyEl.classList.remove('py-hidden');
      }
    }
    if (activeEl && activeEl.scrollIntoView) {
      try { activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {
        try { activeEl.scrollIntoView(false); } catch (e2) {}
      }
    }
    var prog = $('pointProgressPill');
    if (prog) prog.textContent = '已读 ' + visitedCount + ' / ' + total + ' 字';
    var progText = $('pointProgressText');
    if (progText) progText.textContent = '已读 ' + visitedCount + ' / ' + total + ' 字';
    var progBar = $('pointProgressBar');
    if (progBar) progBar.style.width = Math.round((visitedCount * 100) / total) + '%';

    var modePill = $('pointPyModePill');
    var pyModeNames = ['拼音：全显示', '拼音：仅当前字', '拼音：已隐藏'];
    if (modePill) modePill.textContent = pyModeNames[st.pointPinyinMode] || '拼音：全显示';
    var fCh = $('pointFocusChar');
    if (fCh) fCh.textContent = cur.ch || '';
    var fPy = $('pointFocusPy');
    if (fPy) {
      if (st.pointPinyinMode === 2) {
        fPy.innerHTML = '<span style="color:#94a3b8;font-size:17px;font-weight:700;">拼音已隐藏（按 OK 听读音）</span>';
      } else {
        fPy.innerHTML = renderPointPinyinHtml(cur.py || '');
      }
    }
    var fSub = $('pointFocusSub');
    if (fSub) {
      if (cur.isWordGroup && cur.wordText) {
        fSub.innerHTML = '<span class="point-word-tag">当前词：' + esc(cur.wordText) + '</span><span class="point-word-tip">按 OK 连读整词</span>';
      } else {
        fSub.textContent = lsn.title || '汉字注音点读';
      }
    }
    if (total > 0 && visitedCount >= total && !st.pointCelebrated) {
      triggerPointCelebrate(lsn);
    }
  }

  function movePointVertical(dir) {
    var cells = document.querySelectorAll('#pointReadGrid .point-cell');
    if (!cells || !cells.length) return;
    var curEl = null;
    for (var i = 0; i < cells.length; i++) {
      if (+cells[i].getAttribute('data-cjk-idx') === st.pointIndex) { curEl = cells[i]; break; }
    }
    if (!curEl) return;
    var cr = curEl.getBoundingClientRect();
    var cx = cr.left + cr.width / 2;
    var cy = cr.top + cr.height / 2;
    var bestIdx = -1;
    var bestScore = 1e12;
    for (var j = 0; j < cells.length; j++) {
      var idx = +cells[j].getAttribute('data-cjk-idx');
      if (idx === st.pointIndex) continue;
      var r = cells[j].getBoundingClientRect();
      var dy = (r.top + r.height / 2) - cy;
      if (dir === 'down' && dy <= 16) continue;
      if (dir === 'up' && dy >= -16) continue;
      var absDy = Math.abs(dy);
      var absDx = Math.abs((r.left + r.width / 2) - cx);
      // 优先找相邻行的水平最近汉字
      var score = absDy * 2.2 + absDx;
      if (score < bestScore) { bestScore = score; bestIdx = idx; }
    }
    if (bestIdx >= 0) {
      st.pointIndex = bestIdx;
      syncPointHighlight();
      playPointCharAudio(false);
    }
  }

  function renderPointRead(box, lsn) {
    var raw = lsn.chars || [];
    var cjkList = getPointCjkList(lsn);
    var total = cjkList.length;
    if (st.pointIndex >= total) st.pointIndex = 0;
    if (!st.pointVisited) st.pointVisited = {};
    if (total > 0) st.pointVisited[st.pointIndex] = true;
    var visitedCount = countPointVisited(total);
    var cur = cjkList[st.pointIndex] || { ch: '', py: '' };
    var densityCls = total <= 12 ? 'size-lg' : (total <= 36 ? 'size-md' : 'size-sm');
    var pyModeNames = ['拼音：全显示', '拼音：仅当前字', '拼音：已隐藏'];
    var hasWordGroups = false;
    for (var chk = 0; chk < cjkList.length; chk++) {
      if (cjkList[chk] && cjkList[chk].isWordGroup) { hasWordGroups = true; break; }
    }

    function buildCellHtml(item, cIdx) {
      var isAct = (cIdx === st.pointIndex);
      var isVis = !!(st.pointVisited && st.pointVisited[cIdx]);
      var hidePy = (st.pointPinyinMode === 2) || (st.pointPinyinMode === 1 && !isAct);
      return (
        '<div class="point-cell' + (isAct ? ' active' : '') + (isVis ? ' visited' : '') + '" data-cjk-idx="' + cIdx + '">' +
          '<span class="point-done-dot"><svg viewBox="0 0 16 16" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3.2L13 4.5"/></svg></span>' +
          '<div class="point-py' + (hidePy ? ' py-hidden' : '') + '">' + renderPointPinyinHtml(item.py || '') + '</div>' +
          '<div class="point-hz sotv-tian">' + esc(item.ch) + '</div>' +
        '</div>'
      );
    }

    var gridHtml = [];
    var cjkIdx = 0;
    var curWordIdx = cur.isWordGroup ? String(cur.wordIdx) : '';
    var i = 0;
    while (i < raw.length) {
      var item = raw[i];
      if (!item) { i++; continue; }
      if (item.isBreak) {
        gridHtml.push('<div class="point-break"></div>');
        i++;
        continue;
      }
      if (!item.isCjk) {
        if (item.isSpace) {
          if (!hasWordGroups) gridHtml.push('<span class="point-space"></span>');
        } else if (item.ch && item.ch.replace(/\s+/g, '')) {
          gridHtml.push('<span class="point-punc">' + esc(item.ch) + '</span>');
        }
        i++;
        continue;
      }
      if (item.isWordGroup) {
        var wid = item.wordIdx;
        var grpCells = [];
        while (i < raw.length && raw[i] && raw[i].isCjk && raw[i].isWordGroup && raw[i].wordIdx === wid) {
          grpCells.push(buildCellHtml(raw[i], cjkIdx));
          cjkIdx++;
          i++;
        }
        var isWordAct = (curWordIdx && String(wid) === curWordIdx);
        gridHtml.push(
          '<div class="point-word-group' + (isWordAct ? ' word-active' : '') + '" data-word-idx="' + esc(wid) + '">' +
            grpCells.join('') +
          '</div>'
        );
      } else {
        gridHtml.push(buildCellHtml(item, cjkIdx));
        cjkIdx++;
        i++;
      }
    }

    var pct = total > 0 ? Math.round((visitedCount * 100) / total) : 0;
    var focusSubHtml = (cur.isWordGroup && cur.wordText)
      ? '<span class="point-word-tag">当前词：' + esc(cur.wordText) + '</span><span class="point-word-tip">按 OK 连读整词</span>'
      : esc(lsn.title || '汉字注音点读');

    box.innerHTML =
      '<div class="lesson-head">' +
        '<div class="lesson-pills"><span class="lesson-pill accent">汉字注音点读</span>' +
        '<span class="lesson-pill" id="pointPyModePill">' + pyModeNames[st.pointPinyinMode] + '</span>' +
        '<span class="point-done-badge' + (st.pointCelebrated ? ' show' : '') + '" id="pointDoneBadge">★ 全部读完啦！真棒！</span></div>' +
        '<div class="lesson-pills"><span class="lesson-pill accent" id="pointProgressPill">已读 ' + visitedCount + ' / ' + total + ' 字</span></div>' +
      '</div>' +
      '<div class="point-focus-bar">' +
        '<div class="point-focus-tile sotv-tian" id="pointFocusChar">' + esc(cur.ch || '') + '</div>' +
        '<div class="point-focus-info">' +
          '<div class="point-focus-py" id="pointFocusPy">' +
            (st.pointPinyinMode === 2 ? '<span style="color:#94a3b8;font-size:17px;font-weight:700;">拼音已隐藏（按 OK 听读音）</span>' : renderPointPinyinHtml(cur.py || '')) +
          '</div>' +
          '<div class="point-focus-sub" id="pointFocusSub">' + focusSubHtml + '</div>' +
        '</div>' +
        '<div class="point-prog-wrap">' +
          '<div class="point-prog-label" id="pointProgressText">已读 ' + visitedCount + ' / ' + total + ' 字</div>' +
          '<div class="point-prog-track"><div class="point-prog-fill" id="pointProgressBar" style="width:' + pct + '%;"></div></div>' +
        '</div>' +
      '</div>' +
      '<div class="point-stage">' +
        '<div class="point-grid focus-spotlight ' + densityCls + (hasWordGroups ? ' has-words' : '') + '" id="pointReadGrid">' + gridHtml.join('') + '</div>' +
      '</div>' +
      '<div class="lesson-foot">' +
        '<div class="hint">' +
          '<span class="kbd">←→</span><span class="hint-text">逐字拼读</span>' +
          '<span class="kbd">↑↓</span><span class="hint-text">换行跳字</span>' +
          '<span class="kbd">OK</span><span class="hint-text">' + (hasWordGroups ? '连读整词' : '重读此字') + '</span>' +
          '<span class="kbd">菜单</span><span class="hint-text">拼音显隐</span>' +
          '<span class="kbd">返回</span><span class="hint-text">退出</span>' +
        '</div>' +
        '<div class="lesson-pill">专注点读</div>' +
      '</div>';

    var cells = document.querySelectorAll('#pointReadGrid .point-cell');
    for (var k = 0; k < cells.length; k++) {
      cells[k].onclick = function () {
        st.pointIndex = +this.getAttribute('data-cjk-idx');
        syncPointHighlight();
        playPointCharAudio(true);
      };
    }
  }

  function renderLesson() {
    var box = $('lessonContainer');
    var lsn = st.lesson;
    if (!box || !lsn) return;
    if (lsn.mode === 'tv_game' && window.SOTV_TV_GAME) {
      window.SOTV_TV_GAME.mount(lsn, box, {
        playAudio: playLessonAudio,
        onExit: exitToNormal
      });
      return;
    }
    if (lsn.mode === 'study_sheet' && window.SOTV_STUDY_SHEET) {
      window.SOTV_STUDY_SHEET.mount(lsn, box, {
        playAudio: playLessonAudio,
        onExit: exitToNormal
      });
      return;
    }
    if (lsn.mode === 'point_read') {
      renderPointRead(box, lsn);
      return;
    }
    var modeLabel = { poem: '古诗', text: '课文', 'char': '生字', math: '数学讲解', story: '指读故事绘本', html: 'AI 知识画布', english: '英语单词图鉴', point_read: '汉字注音点读' }[lsn.mode] || '教学板';
    var pyLabels = ['全注音', '仅生字', '无注音'];
    var reciteLabels = ['1.全文+拼音', '2.去拼音', '3.隐后半句', '4.留首字', '5.只留标题'];

    var secs = lsn.sections || [];
    var secsLen = secs.length;

    if (lsn.mode === 'english') {
      var enSec = secs[st.activeLine] || secs[0] || {};
      var enDots = [];
      for (var ed = 0; ed < secsLen; ed++) {
        var edCls = ed < st.activeLine ? 'story-dot done' : (ed === st.activeLine ? 'story-dot active' : 'story-dot');
        enDots.push('<span class="' + edCls + '"></span>');
      }
      var hasEnQuiz = !!(lsn.quiz && lsn.quiz.length);
      var enEndHtml = '';
      if (st.storyFinished || (st.activeLine + 1 >= secsLen && hasEnQuiz)) {
        enEndHtml = '<div class="story-end-bar">' +
          (hasEnQuiz
            ? '<button type="button" class="story-end-btn primary" id="btnEnQuiz">按 OK 进入英语小问答（' + lsn.quiz.length + ' 题）</button>'
            : '') +
          '<button type="button" class="story-end-btn" id="btnEnReplay">↻ 重头再学</button>' +
        '</div>';
      }
      var imgHtml = enSec.image
        ? '<img class="en-card-img" src="' + esc(enSec.image) + '" alt="' + esc(enSec.word || '') + '" />'
        : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:900;color:#38bdf8;">ABC</div>';
      box.innerHTML =
        '<div class="lesson-head">' +
          '<div class="lesson-pills"><span class="lesson-pill accent">英语单词图鉴</span>' +
          (enSec.topicZh ? '<span class="lesson-pill">' + esc(enSec.topicZh) + '</span>' : '') + '</div>' +
          '<div class="lesson-pills"><span class="lesson-pill accent">语速：' + speedLabel(st.readSpeed) + '</span>' +
          '<span class="lesson-pill">第 ' + (st.activeLine + 1) + ' / ' + Math.max(1, secsLen) + ' 词</span></div>' +
        '</div>' +
        '<h1 class="lesson-title story-title">' + esc(lsn.title || '') + '</h1>' +
        '<div class="en-card-stage">' +
          '<div class="en-card-img-wrap">' + imgHtml + '</div>' +
          '<div class="en-card-info">' +
            '<div class="en-word-big">' + esc(enSec.word || enSec.plain || '') + '</div>' +
            '<div class="en-phonetic">' + esc(enSec.us || '') + (enSec.pos ? '  ·  ' + esc(enSec.pos) : '') + '</div>' +
            '<div class="en-zh">' + renderInlineRuby(enSec.zhRuby, enSec.zh) + '</div>' +
            (enSec.exEn
              ? '<div class="en-example-box"><div class="en-ex-en">' + esc(enSec.exEn) + '</div>' +
                (enSec.exZh ? '<div class="en-ex-zh">' + renderInlineRuby(enSec.exZhRuby, enSec.exZh) + '</div>' : '') + '</div>'
              : '') +
            '<div class="story-progress-dots">' + enDots.join('') + '</div>' +
            enEndHtml +
            '<div class="en-attr-note">插画与美音源自 Word Atlas (CC BY 4.0)</div>' +
          '</div>' +
        '</div>' +
        '<div class="lesson-foot">' +
          '<div class="hint"><span class="kbd">OK</span><span class="hint-text">' + (st.storyFinished && hasEnQuiz ? '进入小问答' : '听单词发音') + '</span>' +
          '<span class="kbd">菜单</span><span class="hint-text">听例句朗读</span>' +
          '<span class="kbd">←→</span><span class="hint-text">切换单词</span>' +
          '<span class="kbd">↑↓</span><span class="hint-text">调语速</span>' +
          '<span class="kbd">返回</span><span class="hint-text">退出</span></div>' +
          '<div class="lesson-pill">Word Atlas 精选</div>' +
        '</div>';
      var beq = $('btnEnQuiz');
      if (beq) beq.onclick = function () { startInlineStoryQuiz(); };
      var ber = $('btnEnReplay');
      if (ber) ber.onclick = function () {
        st.storyFinished = false;
        st.activeLine = 0;
        renderLesson();
        if (st.runMode === 'auto') scheduleAutoAdvance();
        else speakActiveLine();
      };
      return;
    }

    if (lsn.mode === 'html') {
      var hasCanvasQuiz = !!(lsn.quiz && lsn.quiz.length);
      var canvasSafe = sanitizeCanvasHtml(lsn.html || '');
      var quizBtnHtml = hasCanvasQuiz
        ? '<button type="button" class="story-end-btn primary" id="btnCanvasQuiz">按 → 进入随堂小问答（' + lsn.quiz.length + ' 题）</button>'
        : '';
      box.innerHTML =
        '<div class="lesson-head">' +
          '<div class="lesson-pills"><span class="lesson-pill accent">AI 知识画布</span>' +
          (lsn.subtitle ? '<span class="lesson-pill">' + esc(lsn.subtitle) + '</span>' : '') + '</div>' +
          '<div class="lesson-pills"><span class="lesson-pill accent">语速：' + speedLabel(st.readSpeed) + '</span></div>' +
        '</div>' +
        '<h1 class="lesson-title story-title">' + esc(lsn.title || '') + '</h1>' +
        '<div class="html-canvas-stage" id="htmlCanvasStage">' + canvasSafe + '</div>' +
        (quizBtnHtml ? '<div class="story-end-bar">' + quizBtnHtml + '</div>' : '') +
        '<div class="lesson-foot">' +
          '<div class="hint"><span class="kbd">OK</span><span class="hint-text">重听讲解</span><span class="kbd">↑↓</span><span class="hint-text">上下滚动</span>' +
          (hasCanvasQuiz ? '<span class="kbd">→</span><span class="hint-text">随堂问答</span>' : '') +
          '<span class="kbd">返回</span><span class="hint-text">退出</span></div>' +
          '<div class="lesson-pill">AI 自由画布</div>' +
        '</div>';
      if (hasCanvasQuiz) {
        var cbq = $('btnCanvasQuiz');
        if (cbq) cbq.onclick = function () { startInlineStoryQuiz(); };
      }
      return;
    }

    if (lsn.mode === 'story') {
      var curSec = secs[st.activeLine] || secs[0] || { text: '', plain: '', scene: 'forest' };
      var svgHtml = window.SOTV_STORY_SCENES ? window.SOTV_STORY_SCENES.render(curSec.scene, curSec.customSvg) : '';
      var dots = [];
      for (var sd = 0; sd < secsLen; sd++) {
        var dCls = sd < st.activeLine ? 'story-dot done' : (sd === st.activeLine ? 'story-dot active' : 'story-dot');
        dots.push('<span class="' + dCls + '"></span>');
      }
      var hasQuiz = !!(lsn.quiz && lsn.quiz.length);
      var endBarHtml = '';
      if (st.storyFinished) {
        endBarHtml = '<div class="story-end-bar">' +
          (hasQuiz
            ? '<button type="button" class="story-end-btn primary" id="btnStoryQuiz">按 OK 进入故事小问答（' + lsn.quiz.length + ' 题）</button>' +
              '<button type="button" class="story-end-btn" id="btnStoryReplay">↻ 按 ← 再听一遍</button>'
            : '<button type="button" class="story-end-btn primary" id="btnStoryReplay">↻ 按 OK 再听一遍</button>') +
        '</div>';
      }
      box.innerHTML =
        '<div class="lesson-head">' +
          '<div class="lesson-pills"><span class="lesson-pill accent">指读绘本</span>' +
          (curSec.focusWord ? '<span class="lesson-pill">重点词：' + esc(curSec.focusWord) + '</span>' : '') + '</div>' +
          '<div class="lesson-pills"><span class="lesson-pill accent">语速：' + speedLabel(st.readSpeed) + '</span><span class="lesson-pill">拼音：' + pyLabels[st.pinyinLevel] + '</span></div>' +
        '</div>' +
        '<h1 class="lesson-title story-title">' + esc(lsn.title || '') + '</h1>' +
        '<div class="story-stage-wrap">' +
          '<div class="story-svg-box">' + svgHtml + '</div>' +
          '<div class="story-right-col">' +
            '<div class="story-text-card">' + renderStorySectionTokens(curSec) + '</div>' +
            '<div class="story-progress-dots">' + dots.join('') + '</div>' +
            endBarHtml +
          '</div>' +
        '</div>' +
        '<div class="lesson-foot">' +
          '<div class="hint"><span class="kbd">OK</span><span class="hint-text">' + (st.storyFinished && hasQuiz ? '进入小问答' : '重读本幕') + '</span><span class="kbd">←→</span><span class="hint-text">切换幕</span><span class="kbd">↑↓</span><span class="hint-text">调语速</span><span class="kbd">菜单</span><span class="hint-text">拼音档位</span><span class="kbd">返回</span><span class="hint-text">退出</span></div>' +
          '<div class="lesson-pill">第 ' + (st.activeLine + 1) + ' / ' + Math.max(1, secsLen) + ' 幕</div>' +
        '</div>';
      if (st.storyFinished) {
        var bq = $('btnStoryQuiz');
        if (bq) bq.onclick = function () { startInlineStoryQuiz(); };
        var br = $('btnStoryReplay');
        if (br) br.onclick = function () {
          st.storyFinished = false;
          st.activeLine = 0;
          renderLesson();
          if (st.runMode === 'auto') scheduleAutoAdvance();
          else speakActiveLine();
        };
      }
      return;
    }

    var mainHtml = '';
    if (lsn.mode === 'math' && lsn.steps && lsn.steps.length) {
      var tfHtml = lsn.tenFrame ? renderMathTenFrameSvg(lsn.tenFrame) : '<div style="font-size:28px;color:#fbbf24;">思考步骤</div>';
      var stepRows = [];
      for (var i = 0; i < lsn.steps.length; i++) {
        var sp = lsn.steps[i];
        var cls = i < st.stepIndex ? 'done' : (i === st.stepIndex ? 'current' : 'locked');
        var rightTxt = i < st.stepIndex ? esc(sp.answer) : (i === st.stepIndex ? '按 OK 揭示' : '？');
        var leftHtml = i <= st.stepIndex
          ? ((i + 1) + '. ' + renderInlineRuby(sp.promptRuby, sp.prompt))
          : ((i + 1) + '. 想一想…');
        stepRows.push('<div class="math-step-row ' + cls + '"><span>' + leftHtml + '</span><b>' + rightTxt + '</b></div>');
      }
      mainHtml = '<div class="math-split">' +
        '<div class="math-tenframe-box">' + tfHtml + (lsn.note && st.stepIndex >= lsn.steps.length ? '<div class="math-note-box">' + renderInlineRuby(lsn.noteRuby, lsn.note) + '</div>' : '') + '</div>' +
        '<div class="math-steps-box">' + stepRows.join('') + '</div></div>';
    } else if (st.viewTab === 1) {
      mainHtml = '<div class="lesson-note-box">' +
        (lsn.image ? '<img src="' + esc(lsn.image) + '" style="max-height:130px;margin-bottom:12px;border-radius:10px;display:block;"/>' : '') +
        '<div>' + renderInlineRuby(lsn.noteRuby, lsn.note || '暂无更多讲解') + '</div></div>';
    } else {
      var isHeroImageMode = !!(lsn.image && lsn.mode === 'text' && st.viewTab === 0);
      if (isHeroImageMode) {
        var capText = (secs[0] && (secs[0].plain || secs[0].text)) || lsn.title || '';
        mainHtml = '<div class="lesson-hero-stage">' +
          '<div class="lesson-hero-frame"><img class="lesson-hero-img" src="' + esc(lsn.image) + '" alt="' + esc(lsn.title || '') + '" /></div>' +
          (capText && capText !== lsn.title ? '<div class="lesson-hero-caption">' + esc(capText) + '</div>' : '') +
        '</div>';
      } else {
        var reciteBar = '';
        if (st.viewTab === 2) {
          var rItems = [];
          for (var r = 0; r < reciteLabels.length; r++) {
            rItems.push('<span class="recite-step ' + (st.reciteLevel === r ? 'active' : '') + '">' + reciteLabels[r] + '</span>');
          }
          reciteBar = '<div class="recite-bar">' + rItems.join('') + '</div>';
        }
        var linesHtml = [];
        for (var j = 0; j < secs.length; j++) {
          var isAct = (j === st.activeLine);
          linesHtml.push('<div class="lesson-line-card ' + (isAct ? 'active' : '') + '" data-line="' + j + '">' + renderSectionTokens(secs[j], j) + '</div>');
        }
        mainHtml = reciteBar + linesHtml.join('');
      }
    }

    var hideSide = (lsn.mode === 'math') || !!(lsn.image && lsn.mode === 'text' && st.viewTab === 0);
    var sideHtml = '<div class="lesson-side">' +
      '<div class="lesson-side-item ' + (st.viewTab === 0 ? 'active' : '') + '">• 原文</div>' +
      '<div class="lesson-side-item ' + (st.viewTab === 1 ? 'active' : '') + '">• 讲解</div>' +
      '<div class="lesson-side-item ' + (st.viewTab === 2 ? 'active' : '') + '">• 背诵</div>' +
      (lsn.quiz && lsn.quiz.length ? '<div style="margin-top:14px;font-size:13px;color:#34d399;">附 ' + lsn.quiz.length + ' 道小测</div>' : '') +
      '</div>';

    var secsLen = (lsn.sections || []).length;
    box.innerHTML =
      '<div class="lesson-head">' +
        '<div class="lesson-pills"><span class="lesson-pill accent">教学板 · ' + esc(modeLabel) + '</span>' +
        '<span class="lesson-pill">' + (st.runMode === 'auto' ? '自学范读模式' : '陪学模式') + '</span></div>' +
        '<div class="lesson-pills"><span class="lesson-pill">拼音：' + pyLabels[st.pinyinLevel] + '</span></div>' +
      '</div>' +
      '<h1 class="lesson-title">' + (lsn.titleRuby ? renderInlineRuby(lsn.titleRuby, lsn.title) : esc(lsn.title || '')) + '</h1>' +
      '<div class="lesson-subtitle">' + esc(lsn.subtitle || '') + '</div>' +
      '<div class="lesson-body"><div class="lesson-main">' + mainHtml + '</div>' + (!hideSide ? sideHtml : '') + '</div>' +
      '<div class="lesson-foot">' +
        '<div class="hint"><span class="kbd">↑↓</span><span class="hint-text">换句</span><span class="kbd">OK</span><span class="hint-text">' + (lsn.mode === 'math' ? '下一步' : (st.viewTab === 2 ? '揭示/核对' : '朗读')) + '</span><span class="kbd">←→</span><span class="hint-text">原文·讲解·背诵</span><span class="kbd">菜单</span><span class="hint-text">拼音档位</span><span class="kbd">返回</span><span class="hint-text">退出</span></div>' +
        '<div class="lesson-pill">第 ' + (st.activeLine + 1) + ' / ' + Math.max(1, secsLen) + ' 句</div>' +
      '</div>';
  }

  var enExTimer = 0;

  function speakActiveLine() {
    window.clearTimeout(enExTimer);
    var lsn = st.lesson;
    if (!lsn) return;
    var secs = lsn.sections || [];
    var sec = secs[st.activeLine];
    if (!sec) return;
    if (lsn.mode === 'english') {
      playLessonAudio(sec.audio || lsn.fullAudio, sec.word || sec.plain);
      if (sec.exAudio && st.runMode === 'auto') {
        enExTimer = window.setTimeout(function () {
          if (st.mode === 'lesson' && st.lesson && st.lesson.mode === 'english') {
            playLessonAudio(sec.exAudio, sec.exEn || '');
          }
        }, 1700);
      }
      return;
    }
    if (lsn.mode === 'story') {
      var snapLine = st.activeLine;
      playLessonAudioSynced(sec.audio || lsn.fullAudio, sec.plain, function (durMs, delayMs) {
        if (st.mode === 'lesson' && st.lesson && st.lesson.mode === 'story' && st.activeLine === snapLine) {
          startStoryFingerRead(sec, durMs, delayMs);
        }
      });
    } else {
      playLessonAudio(sec.audio || lsn.fullAudio, sec.plain);
    }
  }

  function scheduleAutoAdvance() {
    window.clearTimeout(st.autoTimer);
    if (st.runMode !== 'auto' || st.mode !== 'lesson' || !st.lesson) return;
    var secs = st.lesson.sections || [];
    if (st.activeLine >= secs.length) return;
    st.storyFinished = false;
    speakActiveLine();
    var sec = secs[st.activeLine] || {};
    var textLen = (sec.plain || '').length;
    var spd = (+st.readSpeed) || 1.0;
    var baseDur = sec.durationMs ? (+sec.durationMs) : Math.max(2500, Math.min(8000, textLen * 380));
    var waitMs = Math.round(baseDur / spd) + (st.lesson.mode === 'english' ? 2800 : 1500);
    st.autoTimer = window.setTimeout(function () {
      if (st.mode !== 'lesson' || st.runMode !== 'auto') return;
      if (st.activeLine + 1 < secs.length) {
        st.activeLine++;
        renderLesson();
        scheduleAutoAdvance();
      } else {
        if (st.lesson.mode === 'story' || st.lesson.mode === 'english') {
          st.storyFinished = true;
          renderLesson();
          var hasQuiz = !!(st.lesson.quiz && st.lesson.quiz.length);
          var doneTxt = st.lesson.mode === 'english'
            ? (hasQuiz ? '这组英语单词学完啦！按 OK 键开始小问答吧' : '单词学完啦，真棒！')
            : (hasQuiz ? '故事听完啦！按 OK 键开始故事小问答吧' : (st.lesson.note || '故事听完啦，你真棒！'));
          showCloudToast(doneTxt, 'flower');
        } else {
          showCloudToast('范读完成！请自己试着读一遍哦', 'flower');
        }
      }
    }, waitMs);
  }

  function openLesson() {
    clearTimers();
    st.mode = 'lesson';
    st.startedAt = Date.now();
    showScreen('lesson');
    startEyeGuardTimer();
    apiReq('GET', '/api/lesson/current', null, function (err, data) {
      if (err || !data || !data.lesson) {
        $('lessonContainer').innerHTML = '<h1 class="lesson-title">暂无待展示教学内容</h1><p style="text-align:center;color:#94a3b8;">请在家长手机端选择课文或古诗后点击推屏</p>';
        return;
      }
      st.lesson = data.lesson;
      st.runMode = data.runMode || 'guided';
      var spd = parseFloat(data.readSpeed);
      st.readSpeed = (!isNaN(spd) && spd >= 0.7 && spd <= 1.3) ? spd : 1.0;
      st.storyFinished = false;
      st.viewTab = 0;
      st.reciteLevel = 0;
      st.activeLine = 0;
      st.stepIndex = 0;
      st.revealedLines = {};
      st.pointIndex = 0;
      st.pointPinyinMode = 0;
      st.pointVisited = {};
      st.pointCelebrated = false;
      renderLesson();
      if (st.lesson.mode === 'tv_game' || st.lesson.mode === 'study_sheet') {
        return;
      }
      if (st.lesson.mode === 'point_read') {
        playPointCharAudio(true);
      } else if (st.runMode === 'auto') scheduleAutoAdvance();
      else speakActiveLine();
    });
  }

  /* ---------- 听写机 ---------- */
  function renderDictation() {
    var box = $('dictationContainer');
    var lsn = st.lesson;
    if (!box || !lsn) return;
    var secs = lsn.sections || [];
    if (st.dictPhase === 'check') {
      var cards = [];
      for (var i = 0; i < secs.length; i++) {
        cards.push('<div class="dict-word-card">' + ((window.SOTV_KID && window.SOTV_KID.renderRichHtml) ? window.SOTV_KID.renderRichHtml(secs[i].text) : esc(secs[i].plain)) + '</div>');
      }
      box.innerHTML =
        '<div class="lesson-head"><div class="lesson-pills"><span class="lesson-pill accent">听写核对 · 共 ' + secs.length + ' 词</span></div></div>' +
        '<h1 class="lesson-title">' + esc(lsn.title) + ' · 对照答案</h1>' +
        '<div class="lesson-subtitle">在手机端勾选写错的词语会自动纳入重点复习</div>' +
        '<div class="dict-grid">' + cards.join('') + '</div>' +
        '<div class="lesson-foot"><div class="hint"><span class="kbd">←</span><span class="hint-text">重听一遍</span><span class="kbd">返回</span><span class="hint-text">结束听写</span></div></div>';
      return;
    }

    var cur = secs[st.dictIndex] || { charCount: 2, plain: '' };
    var slotCount = cur.charCount || (cur.plain || '').length || 2;
    var slots = [];
    for (var s = 0; s < slotCount; s++) slots.push('<div class="dict-slot"></div>');
    var dots = [];
    for (var d = 0; d < secs.length; d++) {
      var dc = d < st.dictIndex ? '#34d399' : (d === st.dictIndex ? '#f59e0b' : 'rgba(255,255,255,0.2)');
      dots.push('<span style="display:inline-block;width:12px;height:12px;border-radius:50%;margin:0 4px;background:' + dc + ';"></span>');
    }
    box.innerHTML =
      '<div class="lesson-head"><div class="lesson-pills"><span class="lesson-pill accent">听写 · 第 ' + (st.dictIndex + 1) + ' / ' + secs.length + ' 词</span></div></div>' +
      '<h1 class="lesson-title">听一听，写在本子上</h1>' +
      '<div class="lesson-subtitle">每个词读两遍，写完坐端正等下一个</div>' +
      '<div class="dict-stage">' +
        '<div><div style="font-size:28px;font-weight:900;color:#fbbf24;text-align:center;">第 ' + st.dictRound + ' 遍</div></div>' +
        '<div class="dict-slots">' + slots.join('') + '</div>' +
        '<div class="dict-ring">' + st.dictSeconds + '</div>' +
      '</div>' +
      '<div style="text-align:center;color:#94a3b8;font-size:18px;margin-bottom:14px;">共 ' + slotCount + ' 个字</div>' +
      '<div style="text-align:center;">' + dots.join('') + '</div>' +
      '<div class="lesson-foot"><div class="hint"><span class="kbd">OK</span><span class="hint-text">再读一遍</span><span class="kbd">→</span><span class="hint-text">下一个</span><span class="kbd">←</span><span class="hint-text">上一个</span><span class="kbd">返回</span><span class="hint-text">退出</span></div></div>';
  }

  function startDictationWord() {
    window.clearInterval(st.dictTimer);
    var secs = (st.lesson && st.lesson.sections) || [];
    if (st.dictIndex >= secs.length) {
      st.dictPhase = 'check';
      renderDictation();
      return;
    }
    var cur = secs[st.dictIndex];
    st.dictRound = 1;
    st.dictSeconds = 10;
    renderDictation();
    playLessonAudio(cur.audio, cur.plain);
    st.dictTimer = window.setInterval(function () {
      if (st.mode !== 'dictation' || st.dictPhase !== 'listen') { window.clearInterval(st.dictTimer); return; }
      st.dictSeconds--;
      if (st.dictSeconds === 6 && st.dictRound === 1) {
        st.dictRound = 2;
        playLessonAudio(cur.audio, cur.plain);
      }
      if (st.dictSeconds <= 0) {
        st.dictIndex++;
        startDictationWord();
        return;
      }
      renderDictation();
    }, 1000);
  }

  function openDictation() {
    clearTimers();
    st.mode = 'dictation';
    st.startedAt = Date.now();
    showScreen('dictation');
    apiReq('GET', '/api/lesson/current', null, function (err, data) {
      if (err || !data || !data.lesson) {
        $('dictationContainer').innerHTML = '<h1 class="lesson-title">暂无听写词表</h1>';
        return;
      }
      st.lesson = data.lesson;
      st.dictPhase = 'listen';
      st.dictIndex = 0;
      startDictationWord();
    });
  }

  /* ---------- 即时随堂小测（不扣额度，支持自由练/奖励上限） ---------- */
  function stopPqStrokeGame() {
    window.clearTimeout(st.pqStrokeNextTimer);
    if (st.pqStrokeGame) {
      try { st.pqStrokeGame.dispose(); } catch (e) {}
      st.pqStrokeGame = null;
    }
    var sq = $('screen-quiz');
    if (sq && sq.classList) sq.classList.remove('stroke-quiz');
  }

  function isPqStroke(item) {
    return !!(window.SOTV_STROKES && item && item.type === 'pinyin_seq' &&
      item.seqMode === 'stroke_build' && item.seq && item.seq.length &&
      item.strokeCards && item.strokeCards.length === (item.a || []).length);
  }

  function openPushQuiz() {
    stopPqStrokeGame();
    clearTimers();
    st.mode = 'push-quiz';
    showScreen('quiz');
    apiReq('GET', '/api/push-quiz/current', null, function (err, data) {
      if (err || !data || !data.items || !data.items.length) {
        $('qText').textContent = '暂无随堂小测题目';
        $('qOptions').innerHTML = '<button class="btn btn-primary focusable" data-action="home">返回</button>';
        return;
      }
      st.pushQuiz = data;
      st.pqIndex = 0;
      st.pqFirstCorrect = 0;
      renderPushQuizQuestion();
    });
  }

  function renderPushQuizQuestion() {
    stopPqStrokeGame();
    var pq = st.pushQuiz;
    var items = pq.items || [];
    if (st.pqIndex >= items.length) {
      apiReq('POST', '/api/push-quiz/finish', {
        correctFirstTry: st.pqFirstCorrect,
        total: items.length
      }, function (err, res) {
        var granted = (res && res.grantedMinutes) || 0;
        var tip = granted > 0 ? ('太棒啦！获得 ' + granted + ' 分钟看电视奖励！') : '随堂小测完成啦，按返回键继续！';
        $('qText').textContent = '答对 ' + st.pqFirstCorrect + ' / ' + items.length + ' 题 · ' + tip;
        $('qOptions').innerHTML = '<button class="btn btn-primary focusable focused" id="pqDoneExit" data-action="home">完成退出</button>';
        var exitBtn = $('pqDoneExit');
        if (exitBtn) {
          exitBtn.onclick = function () { exitToNormal(); };
          try { exitBtn.focus(); } catch (e) {}
        }
        $('qMedia').innerHTML = '';
        $('qFeedback').className = 'feedback';
      });
      return;
    }
    var item = items[st.pqIndex];
    st.pqTriedCurrent = false;
    $('qMode').textContent = pq.title || '随堂小测';
    $('qIndex').textContent = String(st.pqIndex + 1);
    $('qTotal').textContent = ' / ' + items.length;
    if (window.SOTV_KID) window.SOTV_KID.renderText($('qText'), item.q || '');
    else $('qText').textContent = item.q || '';
    if (item.image) {
      $('qMedia').innerHTML = '<img class="pq-media-img" src="' + esc(item.image) + '" alt="" />';
    } else {
      $('qMedia').innerHTML = '';
    }
    stopPqKaraoke();
    if (item.audio && item.autoAudio !== false) {
      var snapPqIdx = st.pqIndex;
      playLessonAudioSynced(item.audio, '', function (durMs, delayMs) {
        if (st.mode === 'push-quiz' && st.pqIndex === snapPqIdx) {
          runPqKaraoke($('qText'), snapPqIdx, durMs, delayMs, false);
        }
      });
    }
    if (item.optionAudioMap) {
      var omKeys = Object.keys(item.optionAudioMap);
      window.setTimeout(function () {
        for (var oi = 0; oi < omKeys.length; oi++) {
          var ou = item.optionAudioMap[omKeys[oi]];
          if (ou && /^https?:\/\//.test(ou) && !lessonAudioMeta[ou]) probeLessonAudio(ou, function () {});
        }
      }, 450);
    }
    $('qFeedback').className = 'feedback';
    if (isPqStroke(item)) {
      var sqEl = $('screen-quiz');
      if (sqEl && sqEl.classList) sqEl.classList.add('stroke-quiz');
      var snapStrokeIdx = st.pqIndex;
      st.pqStrokeGame = window.SOTV_STROKES.mount(item, $('qMedia'), $('qOptions'), function () {
        if (st.mode !== 'push-quiz' || st.pqIndex !== snapStrokeIdx) return;
        st.pqFirstCorrect++;
        if (item.rightAudio && /^https?:\/\//.test(item.rightAudio)) {
          playLessonAudio(item.rightAudio, '');
        }
        window.clearTimeout(st.pqStrokeNextTimer);
        st.pqStrokeNextTimer = window.setTimeout(function () {
          if (st.mode !== 'push-quiz' || st.pqIndex !== snapStrokeIdx) return;
          st.pqIndex++;
          renderPushQuizQuestion();
        }, 900);
      }, { inLesson: true });
      var sBtns = document.querySelectorAll('#qOptions .stroke-card');
      for (var sb = 0; sb < sBtns.length; sb++) {
        sBtns[sb].onclick = function () {
          if (!st.pqStrokeGame || st.pqStrokeGame.locked()) return;
          window.clearTimeout(st.pqOptAudioTimer);
          var sIdx = +this.getAttribute('data-opt');
          st.pqStrokeGame.choose(sIdx);
        };
      }
      if (sBtns[0]) sBtns[0].classList.add('focused');
      return;
    }
    $('qOptions').className = 'options';
    var opts = item.a || [];
    var html = [];
    for (var i = 0; i < opts.length; i++) {
      var txt = (window.SOTV_KID && window.SOTV_KID.renderRichHtml) ? window.SOTV_KID.renderRichHtml(opts[i]) : esc(opts[i]);
      html.push('<button class="option focusable" data-pq-opt="' + i + '"><span class="letter">' + String.fromCharCode(65 + i) + '</span><span class="opt-text">' + txt + '</span></button>');
    }
    $('qOptions').innerHTML = html.join('');
    var btns = document.querySelectorAll('#qOptions [data-pq-opt]');
    for (var b = 0; b < btns.length; b++) {
      btns[b].onclick = function () {
        window.clearTimeout(st.pqOptAudioTimer);
        var idx = +this.getAttribute('data-pq-opt');
        if (idx === item.k) {
          if (!st.pqTriedCurrent) st.pqFirstCorrect++;
          if (window.SOTV_KID && window.SOTV_KID.playSfx) window.SOTV_KID.playSfx('right');
          st.pqIndex++;
          renderPushQuizQuestion();
        } else {
          st.pqTriedCurrent = true;
          this.className = 'option focusable wrong';
          if (window.SOTV_KID && window.SOTV_KID.playSfx) window.SOTV_KID.playSfx('wrong');
        }
      };
    }
    if (btns[0]) btns[0].classList.add('focused');
  }

  /* ---------- 云端扫码配对 UI（#screen-pair 增强） ---------- */
  function startCloudPair() {
    window.clearInterval(st.pairTimer);
    var statusEl = $('cloudPairStatus'), digitsEl = $('cloudPairCodeBox');
    apiReq('GET', '/api/pair/state', null, function (err, info) {
      var curOrigin = (info && info.origin) || '';
      var origin = curOrigin || 'https://tv.icodebug.cn';
      if (!origin) return;
      if (statusEl) { statusEl.style.display = 'block'; statusEl.textContent = '正在向云端申请 6 位配对码…'; }
      apiReq('POST', '/api/pair/start', { origin: origin }, function (e2, data) {
        if (e2 || !data || !data.code) {
          if (statusEl) statusEl.textContent = e2 || '申请配对码失败';
          return;
        }
        st.pairCode = data.code;
        if (digitsEl) {
          digitsEl.style.display = 'flex';
          digitsEl.innerHTML = data.code.split('').map(function (c) { return '<div class="cloud-pair-digit">' + esc(c) + '</div>'; }).join('');
        }
        if ($('pairTitle')) $('pairTitle').textContent = '扫码连接云端';
        if ($('pairSteps')) {
          var firstLi = $('pairSteps').querySelector('li');
          if (firstLi) firstLi.innerHTML = '<b>1</b>手机任意网络（WiFi / 4G / 5G）扫码均可绑定';
        }
        if ($('pairUrl')) $('pairUrl').textContent = data.pairUrl || '';
        if (window.qrcode && data.pairUrl) {
          var qr = window.qrcode(0, 'M'); qr.addData(data.pairUrl); qr.make();
          $('pairQr').innerHTML = qr.createImgTag(8, 8);
        }
        if (statusEl) statusEl.textContent = '正在等待手机端扫码绑定（10 分钟内有效）…';
        st.pairTimer = window.setInterval(function () {
          apiReq('GET', '/api/pair/status?code=' + encodeURIComponent(st.pairCode), null, function (pe, pd) {
            if (!pe && pd && pd.status === 'bound') {
              window.clearInterval(st.pairTimer);
              if (statusEl) statusEl.textContent = '✓ 已成功绑定到「' + (pd.familyName || '我的家庭') + '」！';
              showCloudToast('云端连接成功！现在可以用手机随时推屏教学', 'flower');
            }
          });
        }, 3000);
      });
    });
  }

  /* ---------- 遥控器与手机教鞭统一按键处理 ---------- */
  function movePushQuizFocus(dir) {
    if (st.pqStrokeGame && st.pqStrokeGame.locked()) return true;
    var list = document.querySelectorAll('#qOptions .focusable');
    if (!list || !list.length) return true;
    var cur = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].classList.contains('focused')) { cur = i; break; }
    }
    var next = cur;
    if (dir === 'right') next = Math.min(list.length - 1, cur + 1);
    else if (dir === 'left') next = Math.max(0, cur - 1);
    else if (dir === 'down') next = st.pqStrokeGame ? cur : Math.min(list.length - 1, cur + 2);
    else if (dir === 'up') next = st.pqStrokeGame ? cur : Math.max(0, cur - 2);
    for (var j = 0; j < list.length; j++) list[j].classList.remove('focused');
    list[next].classList.add('focused');
    try { list[next].focus(); } catch (e) {}
    // 白名单语义理解随堂小测 / 笔画拼字卡片：切焦点停稳 300ms 自动朗读选项，连按滑过立刻掐断
    window.clearTimeout(st.pqOptAudioTimer);
    stopPqOptKaraoke();
    var pq = st.pushQuiz;
    var curItem = pq && pq.items && pq.items[st.pqIndex];
    var optAttr = list[next].getAttribute('data-pq-opt');
    if (optAttr === null) optAttr = list[next].getAttribute('data-opt');
    if (curItem && curItem.optionAudioMap && optAttr !== null && curItem.a) {
      var optKey = String(curItem.a[+optAttr] || '');
      var optUrl = curItem.optionAudioMap[optKey] || '';
      if (optUrl && /^https?:\/\//.test(optUrl)) {
        nativeCall('stopReading');
        var snapIdx = st.pqIndex;
        var focusBtn = list[next];
        st.pqOptAudioTimer = window.setTimeout(function () {
          if (st.mode !== 'push-quiz' || st.pqIndex !== snapIdx) return;
          if (st.pqStrokeGame && st.pqStrokeGame.locked()) return;
          if (!focusBtn.classList.contains('focused')) return;
          playLessonAudioSynced(optUrl, '', function (durMs, delayMs) {
            if (st.mode !== 'push-quiz' || st.pqIndex !== snapIdx || !focusBtn.classList.contains('focused')) return;
            if (!st.pqStrokeGame) runPqKaraoke(focusBtn, snapIdx, durMs, delayMs, true);
          });
        }, 300);
      }
    }
    return true;
  }

  function handleKey(action) {
    if (st.mode === 'push-quiz') {
      if (action === 'back') { exitToNormal(); return true; }
      if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
        return movePushQuizFocus(action);
      }
      if (action === 'menu') {
        var pq = st.pushQuiz;
        var curItem = pq && pq.items && pq.items[st.pqIndex];
        if (curItem && curItem.audio) {
          var snapM = st.pqIndex;
          playLessonAudioSynced(curItem.audio, '', function (durMs, delayMs) {
            if (st.mode === 'push-quiz' && st.pqIndex === snapM) {
              runPqKaraoke($('qText'), snapM, durMs, delayMs, false);
            }
          });
        }
        return true;
      }
      if (action === 'ok') {
        if (st.pqStrokeGame && st.pqStrokeGame.locked()) return true;
        var focused = document.querySelector('#qOptions .focused') || document.querySelector('#qOptions .focusable');
        if (focused && focused.click) { focused.click(); return true; }
      }
      return true;
    }
    if (st.mode === 'dictation') {
      if (action === 'back') { exitToNormal(); return true; }
      if (action === 'ok' && st.dictPhase === 'listen') {
        var cur = ((st.lesson && st.lesson.sections) || [])[st.dictIndex];
        if (cur) playLessonAudio(cur.audio, cur.plain);
        return true;
      }
      if (action === 'right' && st.dictPhase === 'listen') { st.dictIndex++; startDictationWord(); return true; }
      if (action === 'left') {
        if (st.dictPhase === 'check') { st.dictPhase = 'listen'; st.dictIndex = 0; startDictationWord(); }
        else if (st.dictIndex > 0) { st.dictIndex--; startDictationWord(); }
        return true;
      }
      return true;
    }
    if (st.mode !== 'lesson' || !st.lesson) return false;
    var secs = st.lesson.sections || [];
    var steps = st.lesson.steps || [];

    if (st.lesson.mode === 'tv_game' && window.SOTV_TV_GAME) {
      return window.SOTV_TV_GAME.handleKey(action);
    }
    if (st.lesson.mode === 'study_sheet' && window.SOTV_STUDY_SHEET) {
      return window.SOTV_STUDY_SHEET.handleKey(action);
    }
    if (action === 'back') { exitToNormal(); return true; }
    if (st.lesson.mode === 'point_read') {
      var prList = getPointCjkList(st.lesson);
      if (!prList.length) return true;
      if (action === 'left') {
        if (st.pointIndex > 0) {
          st.pointIndex--;
          syncPointHighlight();
          playPointCharAudio(false);
        }
        return true;
      }
      if (action === 'right') {
        if (st.pointIndex + 1 < prList.length) {
          st.pointIndex++;
          syncPointHighlight();
          playPointCharAudio(false);
        }
        return true;
      }
      if (action === 'up' || action === 'down') {
        movePointVertical(action);
        return true;
      }
      if (action === 'ok') {
        playPointWordOrChar();
        return true;
      }
      if (action === 'menu') {
        st.pointPinyinMode = (st.pointPinyinMode + 1) % 3;
        syncPointHighlight();
        return true;
      }
      return true;
    }
    if (st.lesson.mode === 'html') {
      var stg = $('htmlCanvasStage');
      if (action === 'up') { if (stg) stg.scrollTop = Math.max(0, stg.scrollTop - 150); return true; }
      if (action === 'down') { if (stg) stg.scrollTop = stg.scrollTop + 150; return true; }
      if (action === 'right') { if (startInlineStoryQuiz()) return true; return true; }
      if (action === 'ok') { speakActiveLine(); return true; }
      return true;
    }
    if (action === 'up') {
      if (st.lesson.mode === 'story' || st.lesson.mode === 'english') { cycleReadSpeed(); return true; }
      if (st.lesson.mode === 'math') { if (st.stepIndex > 0) st.stepIndex--; }
      else if (st.activeLine > 0) st.activeLine--;
      renderLesson(); return true;
    }
    if (action === 'down') {
      if (st.lesson.mode === 'story' || st.lesson.mode === 'english') { cycleReadSpeed(); return true; }
      if (st.lesson.mode === 'math') { if (st.stepIndex < steps.length) st.stepIndex++; }
      else if (st.activeLine + 1 < secs.length) st.activeLine++;
      renderLesson(); return true;
    }
    if (action === 'left') {
      if (st.lesson.mode === 'story' || st.lesson.mode === 'english') {
        if (st.storyFinished) {
          st.storyFinished = false;
          st.activeLine = 0;
          renderLesson();
          if (st.runMode === 'auto') scheduleAutoAdvance(); else speakActiveLine();
          return true;
        }
        if (st.activeLine > 0) {
          st.storyFinished = false;
          st.activeLine--;
          renderLesson();
          if (st.runMode === 'auto') scheduleAutoAdvance(); else speakActiveLine();
        }
        return true;
      }
      if (st.viewTab === 2 && st.reciteLevel > 0) st.reciteLevel--;
      else st.viewTab = (st.viewTab + 2) % 3;
      renderLesson(); return true;
    }
    if (action === 'right') {
      if (st.lesson.mode === 'story' || st.lesson.mode === 'english') {
        if (st.activeLine + 1 < secs.length) {
          st.storyFinished = false;
          st.activeLine++;
          renderLesson();
          if (st.runMode === 'auto') scheduleAutoAdvance(); else speakActiveLine();
        } else if (st.lesson.mode === 'english' && st.lesson.quiz && st.lesson.quiz.length) {
          st.storyFinished = true;
          renderLesson();
        }
        return true;
      }
      if (st.viewTab === 2 && st.reciteLevel < 4) st.reciteLevel++;
      else st.viewTab = (st.viewTab + 1) % 3;
      renderLesson(); return true;
    }
    if (action === 'menu') {
      if (st.lesson.mode === 'english') {
        var curEn = secs[st.activeLine];
        if (curEn && curEn.exAudio) playLessonAudio(curEn.exAudio, curEn.exEn || '');
        return true;
      }
      st.pinyinLevel = (st.pinyinLevel + 1) % 3;
      renderLesson(); return true;
    }
    if (action === 'ok') {
      if ((st.lesson.mode === 'story' || st.lesson.mode === 'english') && st.storyFinished) {
        if (startInlineStoryQuiz()) return true;
        st.storyFinished = false;
        st.activeLine = 0;
        renderLesson();
        if (st.runMode === 'auto') scheduleAutoAdvance(); else speakActiveLine();
        return true;
      }
      if (st.lesson.mode === 'math') {
        if (st.stepIndex < steps.length) st.stepIndex++;
        renderLesson();
      } else if (st.viewTab === 2 && st.reciteLevel >= 2 && !st.revealedLines[st.activeLine]) {
        st.revealedLines[st.activeLine] = true;
        renderLesson();
        speakActiveLine();
      } else {
        speakActiveLine();
      }
      return true;
    }
    return false;
  }

  var lastCloudSeq = 0;
  var cloudSeqInited = false;
  var cloudPollBusy = false;

  function handleCloudEvent(action, payload) {
    markCloudConnected();
    payload = payload || {};
    var seq = +payload._seq || 0;
    if (seq > 0) {
      if (seq <= lastCloudSeq) return;
      lastCloudSeq = seq;
    }
    if (action === 'toast' && payload.text) {
      showCloudToast(payload.text, payload.badge || 'flower');
      return;
    }
    if (action === 'lesson_updated') {
      if (payload.page === 'dictation') openDictation();
      else if (payload.page === 'lesson') openLesson();
      return;
    }
    if (action === 'web_updated') {
      var inQuiz = (st.mode === 'push-quiz') || (document.body && document.body.className === 'on-quiz');
      if (inQuiz) {
        showCloudToast('界面已热更新，下次打开自动生效', 'flower');
      } else {
        showCloudToast(payload.rollback ? '已恢复内置界面，正在刷新…' : ('界面已热更新 (' + (payload.version || '新版') + ')，正在刷新…'), 'flower');
        window.setTimeout(function () { window.location.reload(); }, 600);
      }
      return;
    }
    if (action === 'lesson_ctrl') {
      var act = payload.action;
      var isHoriz = !!(st.lesson && (st.lesson.mode === 'story' || st.lesson.mode === 'english' || st.lesson.mode === 'point_read' || st.lesson.mode === 'study_sheet'));
      if (act === 'prev_section') handleKey(isHoriz ? 'left' : 'up');
      else if (act === 'next_section') handleKey(isHoriz ? 'right' : 'down');
      else if (act === 'play') handleKey('ok');
      else if (act === 'speed') cycleReadSpeed();
      else if (act === 'recite_level') { st.viewTab = 2; st.reciteLevel = (st.reciteLevel + 1) % 5; renderLesson(); }
      else if (act === 'pinyin_level') handleKey('menu');
      else if (act === 'close') exitToNormal();
    }
  }

  function pollCloudEvents() {
    if (cloudPollBusy) return;
    cloudPollBusy = true;
    var sinceParam = cloudSeqInited ? lastCloudSeq : 0;
    apiReq('GET', '/api/cloud/events?since=' + sinceParam, null, function (err, data) {
      cloudPollBusy = false;
      if (err || !data) return;
      var latest = +data.seq || 0;
      if (!cloudSeqInited) {
        cloudSeqInited = true;
        if (latest > lastCloudSeq) lastCloudSeq = latest;
        return;
      }
      var list = data.events || [];
      for (var i = 0; i < list.length; i++) {
        var ev = list[i];
        var p = ev.payload || {};
        p._seq = ev.seq;
        handleCloudEvent(ev.action, p);
      }
      if (latest > lastCloudSeq) lastCloudSeq = latest;
    });
  }
  window.setInterval(pollCloudEvents, 1200);
  window.setTimeout(pollCloudEvents, 400);

  window.SOTV_LESSON = {
    openLesson: openLesson,
    openDictation: openDictation,
    openPushQuiz: openPushQuiz,
    startCloudPair: startCloudPair,
    handleKey: handleKey,
    handleCloudEvent: handleCloudEvent,
    isActive: function () { return st.mode === 'lesson' || st.mode === 'dictation' || st.mode === 'push-quiz'; }
  };
  window.SOTV_CLOUD_EVENT = handleCloudEvent;
})();
