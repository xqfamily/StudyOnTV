(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var all = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };
  var state = { screen: '', round: null, config: {}, learning: {}, busy: false, selected: [], version: 0, awaiting: false, reviewed: false, review: null, draft: null };
  var toastTimer, nextTimer, autoAudioTimer, optAudioTimer, karaokeTimer, optKaraokeTimer, karaokeDelayTimer, optKaraokeDelayTimer, srDwellTimer, srAutoQuizTimer, taps = 0, lastTap = 0, upTaps = 0, lastUpTap = 0;
  var audioSyncGen = 0;
  var strokeGame = null;
  function stopStrokeGame() {
    if (strokeGame) {
      strokeGame.dispose();
      strokeGame = null;
      $('qMedia').innerHTML = '';
      $('screen-quiz').classList.remove('stroke-quiz');
    }
  }
  function isStroke(item) {
    return !!(window.SOTV_STROKES && item && item.type === 'pinyin_seq' &&
      item.seqMode === 'stroke_build' && item.seq && item.seq.length &&
      item.strokeCards && item.strokeCards.length === item.a.length);
  }
  var audioMetaCache = {};
  function probeAudioReady(url, callback) {
    if (!url || !/^https?:\/\//.test(url)) { callback(0, false); return; }
    var hit = audioMetaCache[url];
    if (hit && hit.ready) {
      callback(hit.durMs || 0, !!hit.played);
      return;
    }
    try {
      var xhr = new XMLHttpRequest();
      var settled = false;
      function finish(dur) {
        if (settled) return;
        settled = true;
        audioMetaCache[url] = { ready: true, durMs: dur || 0, played: false };
        callback(dur || 0, false);
      }
      xhr.open('HEAD', url, true);
      xhr.timeout = 4800;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var dur = 0;
        try { dur = parseInt(xhr.getResponseHeader('X-Audio-Duration-Ms') || '0', 10) || 0; } catch (e) {}
        finish(dur);
      };
      xhr.onerror = function () { finish(0); };
      xhr.ontimeout = function () { finish(0); };
      xhr.send(null);
    } catch (e) {
      callback(0, false);
    }
  }
  function prewarmOptionAudios(item) {
    if (!item || !item.optionAudioMap) return;
    var map = item.optionAudioMap;
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      var u = map[keys[i]];
      if (u && /^https?:\/\//.test(u) && !audioMetaCache[u]) {
        probeAudioReady(u, function () {});
      }
    }
  }
  function playSyncedAudioWithKaraoke(urls, onStartKaraoke) {
    if (!urls || !urls.length) {
      if (onStartKaraoke) onStartKaraoke(0, 140);
      return;
    }
    var primaryUrl = urls[0];
    var myGen = ++audioSyncGen;
    probeAudioReady(primaryUrl, function (durMs, alreadyPlayed) {
      if (myGen !== audioSyncGen || state.feedback) return;
      playUrlQueue(urls);
      if (audioMetaCache[primaryUrl]) audioMetaCache[primaryUrl].played = true;
      else audioMetaCache[primaryUrl] = { ready: true, durMs: durMs || 0, played: true };
      // 原生首次需下载已缓存 MP3(~25KB)+prepareAsync，二次直接读电视本地缓存
      var startDelay = window.SOTVNative ? (alreadyPlayed ? 160 : 460) : 120;
      if (onStartKaraoke) onStartKaraoke(durMs || 0, startDelay);
    });
  }
  function nativeCall(name, args) {
    var bridge = window.SOTVNative;
    try { if (bridge && typeof bridge[name] === 'function') return bridge[name].apply(bridge, args || []); } catch (e) {}
    return null;
  }
  function request(path, body, callback) {
    var xhr = new XMLHttpRequest(), finished = false;
    function done(error, value) { if (finished) return; finished = true; callback(error, value); }
    xhr.open(body ? 'POST' : 'GET', path, true);
    xhr.timeout = 8000;
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('X-Device-Token', nativeCall('apiToken') || '');
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      var data;
      try { data = JSON.parse(xhr.responseText); } catch (e) { return done('连接设备失败'); }
      if (xhr.status < 200 || xhr.status >= 300 || data.error) return done(data.message || '请求失败，请重试');
      done(null, data);
    };
    xhr.onerror = function () { done('连接设备失败'); };
    xhr.ontimeout = function () { done('连接超时，请重试'); };
    xhr.send(body ? JSON.stringify(body) : null);
  }
  function toast(value) {
    var box = $('toast');
    if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.appendChild(box); }
    box.textContent = value; box.className = 'toast show';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { box.className = 'toast'; }, 3000);
  }
  function show(screen) {
    if (screen !== 'quiz') stopStrokeGame();
    all('.screen').forEach(function (el) { el.className = 'screen'; });
    $('screen-' + screen).className = 'screen active';
    state.screen = screen;
    document.body.className = 'on-' + screen;
  }
  function pill() {
    var c = state.config, st = state.learning;
    var who = (state.children && state.children.length > 1) ? (childName() + ' · ') : '';
    var left = Math.max(0, (c.roundsPerDay || 3) - (st.roundsDoneToday || 0));
    if (st.override && st.override.mode === 'unlock') { $('topPill').textContent = who + '家长已解锁 · ' + left2(st.override.remainingSeconds); return; }
    if (st.override && st.override.mode === 'indefinite') { $('topPill').textContent = who + '管控已关闭'; return; }
    var point = st.activePoint;
    var pointName = point && point.name ? point.name : '';
    if (st.free) {
      if (!pointName) { $('topPill').textContent = who + '自由时段'; return; }
      $('topPill').textContent = who + (point.mode === 'exempt' ? '大人豁免 · ' : '网课时间 · ') + pointName + (point.until ? ' 至 ' + point.until : '');
      return;
    }
    var remSec = (st.remainingSeconds || 0) + (st.freeQuotaSeconds || 0);
    var remStr = remSec > 0 ? (remSec < 3600 ? '剩 ' + Math.ceil(remSec / 60) + ' 分钟' : '剩 ' + Math.floor(remSec / 3600) + ' 小时 ' + Math.ceil((remSec % 3600) / 60) + ' 分') + ' · ' : '';
    $('topPill').textContent = who + (pointName ? '网课时间 · ' + pointName + ' 至 ' + (point.until || '') + ' · ' : '') + remStr + '还剩 ' + left + ' 组' + (st.extraPool > 0 ? ' · 加练池 ' + st.extraPool + ' 题' : '');
  }
  function left2(seconds) {
    var m = Math.ceil(seconds / 60);
    return m >= 60 ? '还剩 ' + Math.floor(m / 60) + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分' : '') : '还剩 ' + m + ' 分钟';
  }
  function loadState(callback) {
    request('/api/state', null, function (error, result) {
      if (!error) {
        state.config = result.config; state.learning = result.learning; state.speech = result.speech || {};
        // 多孩子（#132）：孩子列表和当前是谁由设备端算好，页面只负责显示 / 切换
        state.children = result.children || []; state.activeChild = result.activeChild || '';
        pill(); applyTheme(result.config.theme); applyFont();
      }
      if (callback) callback(error, result);
    });
  }
  function childName(id) {
    var list = state.children || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === (id === undefined ? state.activeChild : id)) return list[i].name;
    return '';
  }
  function applyFont() {
    var scale = Math.max(75, Math.min(200, +state.config.fontScale || 100));
    if (state.fontScale === scale) return;
    document.documentElement.style.fontSize = '';
    var base = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
    document.documentElement.style.setProperty('--learn-scale', String(scale / 100));
    document.documentElement.style.fontSize = (base * scale / 100) + 'px'; state.fontScale = scale;
  }
  window.addEventListener('resize', function () { state.fontScale = 0; applyFont(); window.setTimeout(fitQuiz, 0); });
  function start(level) {
    if (state.busy) return;
    stopStrokeGame();
    state.busy = true;
    request('/api/quiz/start', level ? { level: level } : {}, function (error, result) {
      state.busy = false;
      if (error) {
        show('quiz'); $('qText').textContent = error;
        $('qOptions').innerHTML = '<button class="btn btn-primary focusable" data-action="retry">重试</button>';
        return;
      }
      state.learning = result.status || state.learning;
      pill();
      if (result.videoLesson) {
        state.lockReason = state.learning.reason; state.wasFree = !!state.learning.free;
        show('lock'); icon($('lockIcon'), 'pencil'); $('lockTitle').textContent = '公益视频学习';
        $('lockDesc').textContent = '完成 ' + Math.ceil(result.videoLesson.remainingSeconds / 60) + ' 分钟观看后领取使用时间';
        $('lockNote').textContent = '播放暂停时不累计，拖动进度不能跳过学习时长';
        $('lockActions').innerHTML = '<button class="btn btn-primary focusable" data-action="watch-lesson">开始观看</button>';
        focusDefault(); return;
      }
      if (result.chooseLevel) {
        state.lockReason = state.learning.reason; state.wasFree = !!state.learning.free;
        show('lock'); icon($('lockIcon'), 'pencil'); $('lockTitle').textContent = '选择你的年级';
        $('lockDesc').textContent = '完成这一轮后可以重新选择'; $('lockNote').textContent = ''; $('lockActions').innerHTML = '';
        result.chooseLevel.forEach(function (value) { var button = document.createElement('button'); button.className = 'btn btn-primary focusable'; button.textContent = value; button.setAttribute('data-action', 'choose-level'); button.setAttribute('data-level', value); $('lockActions').appendChild(button); });
        focusDefault(); return;
      }
      if (result.heldFeedback) {
        // 兜底：解析内容丢先时不要白屏（主屏会重新取题）
        if (!result.question) { window.setTimeout(start, 800); return; }
        state.round = {question:result.question,mode:'round',answered:0,target:1};
        show('quiz'); renderQuestion(); state.busy = true; state.feedback = result.result; state.feedback.status = result.status;
        showFeedback(state.feedback, result.question, result.question.type === 'text' || result.question.type === 'subjective'); return;
      }
      if (result.pending) return pending(result.reviewId);
      if (result.reviewed) return reviewed(result);
      state.awaiting = false; state.reviewed = false;
      if (result.blocked) return lock(result.blocked);
      if (result.free) {
        // 「只在这段时间内需要先答题」模式下的时段外：不管控
        state.lockReason = '';
        var ov = state.learning.override;
        show('lock'); icon($('lockIcon'), 'check');
        $('lockTitle').textContent = ov && ov.mode === 'unlock' ? '家长已临时解锁' : '现在是自由时段';
        $('lockDesc').textContent = ov && ov.mode === 'unlock' ? left2(ov.remainingSeconds) + '，到时自动恢复学习规则' : '每天 ' + state.config.windowStart + ' — ' + state.config.windowEnd + ' 需要先完成学习任务，其余时间可以直接使用';
        $('lockNote').textContent = '';
        $('lockActions').innerHTML = '<button class="btn btn-primary focusable" data-action="home">返回桌面</button>';
        focusDefault(); return;
      }
      if (result.watching) {
        state.lockReason = '';
        show('lock'); $('lockTitle').textContent = '已解锁使用时间';
        $('lockDesc').textContent = '还可以使用 ' + Math.ceil(state.learning.remainingSeconds / 60) + ' 分钟';
        icon($('lockIcon'), 'check'); $('lockNote').textContent = '';
        $('lockActions').innerHTML = '<button class="btn btn-primary focusable" data-action="home">返回桌面</button>';
        focusDefault(); return;
      }
      state.round = result;
      show('quiz'); renderQuestion();
    });
  }
  // 题库被家长删空 / 答题范围没有题目：给出明确提示并允许重试，绝不能停在旧题上
  function quizEmpty(message) {
    stopStrokeGame();
    state.round = null; state.busy = false;
    show('quiz');
    $('qText').textContent = message || '题库为空，请由家长添加题目';
    $('qOptions').innerHTML = '<button class="btn btn-primary focusable" data-action="retry">重试</button>';
    focusDefault();
  }
  function renderQuestion() {
    stopStrokeGame();
    var round = state.round, item = round.question;
    if (window._pendingInput) { state.draft = { nonce: round.nonce, text: window._pendingInput.text || '', drawing: window._pendingInput.drawing || '' }; window._pendingInput = null; }
    else if (!state.draft || state.draft.nonce !== round.nonce) state.draft = { nonce: round.nonce, text: '', drawing: '' };
    state.selected = [];
    state.questionReadyAt = Date.now() + 850;
    stopStoryReadTimers();
    state.storyRead = isStoryRead(item) ? { phase: 'read', idx: 0, unlocked: {}, dwellDone: false, dwellMs: 950 } : null;
    state.seq = item.type === 'pinyin_seq' ? { step: 0, mistakes: 0, done: false } : null;
    if (window.SOTV_KID) window.SOTV_KID.renderText($('qText'), item.q);
    else $('qText').textContent = item.q;
    if (round.extra && round.extraPool > 0) {
      $('qIndex').textContent = '加练';
      $('qTotal').textContent = '剩 ' + round.extraPool + ' 题';
    } else {
      $('qIndex').textContent = round.mode === 'count' ? round.correct || 0 : round.mode === 'streak' ? round.streak : round.mode === 'practice' ? round.answered + 1 : Math.min(round.answered + 1, round.target);
      $('qTotal').textContent = round.mode === 'practice' ? '题' : '/ ' + round.target;
    }
    $('qMode').textContent = (round.extra ? '错题加练' : round.mode === 'streak' ? '连续答对' : round.mode === 'count' ? '答对指定题数' : round.mode === 'practice' ? '自由练习' : '本组任务') + ' · ' + new Array((item.difficulty || 2) + 1).join('★');
    $('qPool').textContent = round.extraPool > 0 ? '完成本组后还需加练 ' + round.extraPool + ' 题' : '';
    $('qDots').textContent = round.mode === 'streak' ? '连续答对 ' + round.streak + ' 题' : '';
    var qTextClean = window.SOTV_KID ? window.SOTV_KID.stripTokenText(item.q) : (item.q || '');
    var qLength = qTextClean.length;
    $('qText').className = 'question' + (qLength > 120 ? ' longer' : qLength > 56 ? ' long' : '');
    window.clearTimeout(autoAudioTimer);
    window.clearTimeout(optAudioTimer);
    stopQuestionKaraoke(true);
    nativeCall('stopReading');
    rememberTtsBase(item);
    var stemUrl = buildStemTtsUrl(item, qTextClean);
    var audioUrl = (item.audio && /^https?:\/\//.test(item.audio)) ? item.audio : '';
    var autoQueue = [];
    if (isStoryRead(item)) {
      // 逐字故事识字题：先播简短导语后自动播第 1 个字音并开始蓄力，不混播旧 seq 队列
      var firstTok = (item.seq && item.seq[0]) || null;
      var srInitQueue = [];
      if (firstTok && firstTok.audio && /^https?:\/\//.test(firstTok.audio)) srInitQueue.push(firstTok.audio);
      if (srInitQueue.length) autoQueue = srInitQueue;
    } else if (item.type === 'pinyin_seq' && !isStroke(item)) {
      var step0 = seqStepAudioUrls(item, 0, 2);
      if (stemUrl) {
        autoQueue.push(stemUrl);
        autoQueue = autoQueue.concat(step0.urls);
      } else if (audioUrl) {
        autoQueue.push(audioUrl);
        if (step0.urls.length) autoQueue.push(step0.urls[0]);
      } else {
        autoQueue = step0.urls;
      }
    } else {
      if (stemUrl) autoQueue.push(stemUrl);
      if (audioUrl && audioUrl !== stemUrl) autoQueue.push(audioUrl);
    }
    var allowAuto = item.autoAudio !== false;
    if (allowAuto && autoQueue.length) {
      var expectedId = item.id;
      autoAudioTimer = window.setTimeout(function () {
        if (state.round && state.round.question && state.round.question.id === expectedId && !state.feedback) {
          if (isStoryRead(item)) {
            playUrlQueue(autoQueue);
            startStoryReadDwell(item, 0);
          } else {
            playSyncedAudioWithKaraoke(autoQueue, function (durMs, delayMs) {
              if (state.round && state.round.question && state.round.question.id === expectedId && !state.feedback) {
                startQuestionKaraoke(item, durMs, delayMs);
              }
            });
          }
        }
      }, 150);
    } else if (allowAuto) {
      readQuestionStem(item);
    }
    window.setTimeout(function () {
      if (state.round && state.round.question && state.round.question.id === item.id) prewarmOptionAudios(item);
    }, 450);
    var options = $('qOptions'); options.innerHTML = '';
    if (isStroke(item)) {
      $('screen-quiz').classList.add('stroke-quiz');
      strokeGame = window.SOTV_STROKES.mount(item, $('qMedia'), options, function () {
        if (state.round !== round || state.screen !== 'quiz' || state.feedback || state.busy) return;
        state.seq.done = true;
        submit(true);
      });
      focusDefault();
      window.setTimeout(fitQuiz, 0);
      return;
    }
    renderMedia(item);
    var longest = 0;
    (item.a || []).forEach(function (value) {
      var plainOpt = window.SOTV_KID ? window.SOTV_KID.stripTokenText(value) : String(value);
      longest = Math.max(longest, plainOpt.length);
    });
    var isKidCards = item.type === 'pinyin_seq' || !!(item.type !== 'text' && item.type !== 'subjective' && window.SOTV_KID && window.SOTV_KID.isKidCardOptions(item.a));
    options.className = 'options' + (isStoryRead(item) ? ' sotv-sr-options sr-hidden' : (item.type === 'pinyin_seq' ? ' sotv-seq-options' : '')) + ((item.a || []).length > 4 ? ' many' : '') + (longest > 26 ? ' wordy' : '') + (isKidCards ? ' kid-cards' : '');
    if (item.type === 'text' || item.type === 'subjective') {
      var input = document.createElement('textarea'); input.id = 'writtenAnswer'; input.className = 'written-answer';
      input.placeholder = item.type === 'subjective' ? '写下您的思路和答案…' : '请输入答案'; input.maxLength = 10000; input.autocomplete = 'off'; input.rows = 4;
      input.value = state.draft.text;
      input.oninput = function () { state.draft.text = input.value; };
      if (isTv()) {
        // 遥控器无法直接在网页输入框里打字：按 OK 打开原生输入框（可调出系统输入法 / 语音）
        input.readOnly = true; input.className += ' focusable'; input.setAttribute('data-action', 'type-answer');
        input.placeholder = '按 OK 键输入答案';
      }
      options.appendChild(input);
      var tools = document.createElement('div'); tools.className = 'input-tools';
      tools.innerHTML = '<button class="btn btn-ghost focusable" data-action="voice">语音输入 / 重录</button>' + (!isTv() ? '<button class="btn btn-ghost focusable" data-action="handwrite">手写作答</button>' : '');
      options.appendChild(tools);
      if (state.draft.drawing) {
        var image = document.createElement('img'); image.className = 'drawing-preview'; image.src = state.draft.drawing; options.appendChild(image);
        var clear = document.createElement('button'); clear.className = 'btn btn-ghost focusable'; clear.setAttribute('data-action', 'clear-drawing'); clear.textContent = '清除手写'; options.appendChild(clear);
      }
    addSubmit(options, '提交答案');
    } else {
      item.a.forEach(function (value, index) {
        var button = document.createElement('button'); button.className = 'option focusable';
        button.setAttribute('data-opt', index);
        var letter = document.createElement('span'); letter.className = 'letter'; letter.textContent = String.fromCharCode(65 + index);
        var label = document.createElement('span'); label.className = 'opt-text';
        if (item.strokeCards && item.strokeCards.length === item.a.length && item.strokeCards[index] && item.strokeCards[index].path) {
          button.setAttribute('aria-label', String(value || ''));
          button.setAttribute('title', String(value || ''));
          label.innerHTML = '<svg viewBox="0 0 64 64" width="68" height="68" aria-hidden="true" style="display:block;margin:0 auto;">' +
            '<path d="' + String(item.strokeCards[index].path).replace(/"/g, '') + '" fill="none" stroke="currentColor" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        } else {
          var renderVal = (isStoryRead(item))
            ? ('[[hz:' + value + ']]')
            : ((item.type === 'pinyin_seq' && !/\[\[py:/.test(String(value))) ? ('[[py:' + value + ']]') : value);
          if (window.SOTV_KID) window.SOTV_KID.renderText(label, renderVal); else label.textContent = value;
        }
        button.appendChild(letter); button.appendChild(label); options.appendChild(button);
      });
      if (item.type === 'multiple') addSubmit(options, '确认所选答案');
    }
    var readBtn = document.createElement('button'); readBtn.className = 'btn btn-ghost focusable'; readBtn.setAttribute('data-action', 'read-aloud'); readBtn.textContent = '朗读题目'; options.appendChild(readBtn);
    if (typeof window.SOTV_MATH === 'function') { window.SOTV_MATH($('qText')); window.SOTV_MATH(options); }
    focusDefault();
    // #141：排版要等公式 / 图片渲染完再量；这一步不会改变正常字号下的显示
    window.setTimeout(fitQuiz, 0);
  }
  // #141：电视上系统字体被调大、或家长把「学习页字号」调大后，题干会被顶到页头后面、选项超出屏幕。
  // 先按原样量一次；放不下就换两档更紧凑的排版；还放不下就改成整页可滚动（舞台会跟着滚动）。
  function fitQuiz() {
    var wrap = document.querySelector('#screen-quiz .quiz-wrap');
    if (!wrap) return;
    if (!isTv() || !state.round || state.screen !== 'quiz') { wrap.className = 'quiz-wrap'; return; }
    var head = wrap.querySelector('.quiz-head'), foot = wrap.querySelector('.quiz-foot');
    var question = $('qText'), options = $('qOptions');
    // 前两档要求整屏放下；最后一档允许超出，交给 #stage 滚动
    var steps = ['', 'compact', 'compact-2'];
    for (var i = 0; i < steps.length; i++) {
      wrap.className = 'quiz-wrap' + (steps[i] ? ' ' + steps[i] : '');
      var headRect = head.getBoundingClientRect(), footRect = foot.getBoundingClientRect();
      var qRect = question.getBoundingClientRect(), optionsRect = options.getBoundingClientRect();
      if (qRect.top >= headRect.bottom + 6 && optionsRect.bottom <= footRect.top - 6) return;
    }
    wrap.className = 'quiz-wrap compact-2 scroll';
  }
  function renderSeqBoard(item) {
    var box = $('qMedia');
    var board = box.querySelector('.sotv-seq-board');
    if (!board) {
      board = document.createElement('div');
      board.className = 'sotv-seq-board';
      box.insertBefore(board, box.firstChild);
    }
    board.innerHTML = '';
    var step = (state.seq && state.seq.step) || 0;
    var seq = item.seq || [];
    seq.forEach(function (tok, idx) {
      var cell = document.createElement('div');
      var cls = 'sotv-seq-cell';
      if (idx < step) cls += ' is-done';
      else if (idx === step && !(state.seq && state.seq.done)) cls += ' is-current';
      else cls += ' is-pending';
      cell.className = cls;
      var pyEl = document.createElement('div');
      pyEl.className = 'sotv-seq-py';
      if (idx < step && tok.py) {
        if (window.SOTV_KID) window.SOTV_KID.renderText(pyEl, '[[py:' + tok.py + ']]');
        else pyEl.textContent = tok.py;
      } else if (idx === step && !(state.seq && state.seq.done)) {
        pyEl.textContent = '？';
      } else {
        pyEl.textContent = '';
      }
      var hzEl = document.createElement('div');
      hzEl.className = 'sotv-seq-hz';
      hzEl.textContent = tok.ch || '';
      cell.appendChild(pyEl);
      cell.appendChild(hzEl);
      board.appendChild(cell);
    });
  }
  function isStoryRead(item) {
    return !!(item && item.type === 'pinyin_seq' && item.seqMode === 'story_read' && item.seq && item.seq.length);
  }
  function stopStoryReadTimers() {
    window.clearInterval(srDwellTimer);
    window.clearTimeout(srAutoQuizTimer);
    srDwellTimer = 0;
    srAutoQuizTimer = 0;
  }
  function renderStoryReadBoard(item) {
    var box = $('qMedia');
    var sr = state.storyRead || { phase: 'read', idx: 0, unlocked: {}, dwellDone: false };
    var seq = item.seq || [];
    var total = seq.length;
    var badge = item.badge || '小故事';

    var wrap = document.createElement('div');
    wrap.className = 'sotv-sr-wrap';
    wrap.id = 'sotvSrWrap';

    var head = document.createElement('div');
    head.className = 'sotv-sr-head';
    head.innerHTML =
      '<span class="sotv-sr-badge">《' + String(badge).replace(/</g, '&lt;') + '》 · <b id="srProgress">' + (sr.idx + 1) + ' / ' + total + '</b> 字</span>' +
      '<span class="sotv-sr-tip" id="srTip">听完进度条亮绿后按 → 读下一字，按 OK 重读</span>';
    wrap.appendChild(head);

    var grid = document.createElement('div');
    grid.className = 'sotv-sr-grid' + (sr.phase === 'quiz' ? ' sotv-sr-hide-py' : '');
    grid.id = 'sotvSrGrid';

    var checkSvg = '<svg viewBox="0 0 16 16" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3.2L13 4.5"/></svg>';
    for (var i = 0; i < total; i++) {
      var tok = seq[i];
      var cell = document.createElement('div');
      var isCur = (sr.phase === 'read' && i === sr.idx);
      var isDone = !!sr.unlocked[i];
      cell.className = 'sotv-sr-cell' + (isCur ? ' is-current' : '') + (isDone ? ' is-done' : '') + (tok.isFocus ? ' is-focus-word' : '');
      cell.setAttribute('data-sr-idx', i);

      var pyHtml = (window.SOTV_KID && window.SOTV_KID.renderPinyinHtml)
        ? window.SOTV_KID.renderPinyinHtml(tok.py || '')
        : String(tok.py || '');
      cell.innerHTML =
        '<span class="sotv-sr-check">' + checkSvg + '</span>' +
        '<div class="sotv-sr-py">' + pyHtml + '</div>' +
        '<div class="sotv-sr-hz sotv-tian">' + String(tok.ch || '').replace(/</g, '&lt;') + '</div>' +
        '<div class="sotv-sr-bar-track"><div class="sotv-sr-bar-fill" style="width:' + (isDone ? '100%' : '0%') + ';"></div></div>';
      grid.appendChild(cell);

      if (tok.afterPunc) {
        var punc = document.createElement('span');
        punc.className = 'sotv-sr-punc';
        punc.textContent = tok.afterPunc;
        grid.appendChild(punc);
      }
    }
    wrap.appendChild(grid);

    var banner = document.createElement('div');
    banner.className = 'sotv-sr-quiz-banner';
    banner.id = 'sotvSrQuizBanner';
    wrap.appendChild(banner);

    box.appendChild(wrap);
  }
  function startStoryReadDwell(item, idx) {
    stopStoryReadTimers();
    var sr = state.storyRead;
    if (!sr || sr.phase !== 'read' || !item || !item.seq || !item.seq[idx]) return;
    var tok = item.seq[idx];
    var total = item.seq.length;
    var tipEl = $('srTip');
    var progEl = $('srProgress');
    if (progEl) progEl.textContent = (idx + 1) + ' / ' + total;

    var cells = document.querySelectorAll('#sotvSrGrid .sotv-sr-cell');
    var curCell = null;
    for (var i = 0; i < cells.length; i++) {
      var ci = +cells[i].getAttribute('data-sr-idx');
      if (ci === idx) {
        cells[i].classList.add('is-current');
        curCell = cells[i];
      } else {
        cells[i].classList.remove('is-current');
      }
      if (sr.unlocked[ci]) cells[i].classList.add('is-done');
    }

    // 已经完整蓄力听过的字直接解锁，不重复卡时间
    if (sr.unlocked[idx]) {
      sr.dwellDone = true;
      if (curCell) {
        var f0 = curCell.querySelector('.sotv-sr-bar-fill');
        if (f0) f0.style.width = '100%';
      }
      if (tipEl) tipEl.textContent = (idx + 1 >= total) ? '全部读完！按 → 或 OK 开始捉迷藏抽考' : '已读过，按 ← → 移动或按 OK 重读';
      return;
    }

    sr.dwellDone = false;
    var dwellMs = Math.max(550, Math.min(1400, parseInt(tok.dwellMs, 10) || 950));
    sr.dwellMs = dwellMs;
    var startAt = Date.now();
    var expectId = item.id;
    if (tipEl) tipEl.textContent = '仔细看字听读音…';

    srDwellTimer = window.setInterval(function () {
      if (!state.round || !state.round.question || state.round.question.id !== expectId || !state.storyRead || state.storyRead.phase !== 'read' || state.storyRead.idx !== idx) {
        stopStoryReadTimers();
        return;
      }
      var pct = Math.min(100, Math.round(((Date.now() - startAt) * 100) / dwellMs));
      if (curCell) {
        var fill = curCell.querySelector('.sotv-sr-bar-fill');
        if (fill) fill.style.width = pct + '%';
      }
      if (pct >= 100) {
        window.clearInterval(srDwellTimer);
        srDwellTimer = 0;
        sr.dwellDone = true;
        sr.unlocked[idx] = true;
        if (curCell) curCell.classList.add('is-done');
        var allDone = true;
        for (var k = 0; k < total; k++) {
          if (!sr.unlocked[k]) { allDone = false; break; }
        }
        if (allDone && idx + 1 >= total) {
          if (tipEl) tipEl.textContent = '故事读完啦！马上进入捉迷藏找字…';
          srAutoQuizTimer = window.setTimeout(function () {
            if (state.round && state.round.question && state.round.question.id === expectId && state.storyRead && state.storyRead.phase === 'read') {
              enterStoryReadQuiz(item);
            }
          }, 520);
        } else if (tipEl) {
          tipEl.textContent = '听完啦！按 → 读下一个字';
        }
      }
    }, 40);
  }
  function enterStoryReadQuiz(item) {
    stopStoryReadTimers();
    var sr = state.storyRead;
    if (!sr || sr.phase === 'quiz' || sr.phase === 'done') return;
    sr.phase = 'quiz';
    var grid = $('sotvSrGrid');
    if (grid) {
      grid.classList.add('sotv-sr-hide-py');
      var cells = grid.querySelectorAll('.sotv-sr-cell');
      for (var i = 0; i < cells.length; i++) cells[i].classList.remove('is-current');
    }
    var tipEl = $('srTip');
    if (tipEl) tipEl.textContent = '捉迷藏抽考：拼音已藏起来，找出刚才读过的字！';
    var qt = item.quizTarget || {};
    var pyHtml = (window.SOTV_KID && window.SOTV_KID.renderPinyinHtml)
      ? window.SOTV_KID.renderPinyinHtml(qt.py || '')
      : String(qt.py || '');
    var banner = $('sotvSrQuizBanner');
    if (banner) {
      var maskedWord = String(qt.word || '');
      if (qt.ch) maskedWord = maskedWord.split(qt.ch).join('？');
      var wordHint = maskedWord ? ('（' + maskedWord.replace(/</g, '&lt;') + '）') : '';
      banner.className = 'sotv-sr-quiz-banner show';
      banner.innerHTML = '捉迷藏：刚才的小故事里，哪个字读 <span class="sotv-sr-target-py">' + pyHtml + '</span>' + wordHint + '？';
    }
    var options = $('qOptions');
    if (options) options.classList.remove('sr-hidden');
    state.questionReadyAt = Date.now() + 650;
    focusDefault();
    window.setTimeout(fitQuiz, 20);
    if (qt.promptAudio && /^https?:\/\//.test(qt.promptAudio)) {
      playUrlQueue([qt.promptAudio]);
    } else if (qt.charAudio && /^https?:\/\//.test(qt.charAudio)) {
      playUrlQueue([qt.charAudio]);
    }
  }
  function handleStoryReadNav(action) {
    var item = state.round && state.round.question;
    var sr = state.storyRead;
    if (!item || !sr || sr.phase !== 'read' || state.feedback) return false;
    var seq = item.seq || [];
    var total = seq.length;
    if (!total) return false;

    if (action === 'ok') {
      var curTok = seq[sr.idx];
      var allDone = true;
      for (var a = 0; a < total; a++) if (!sr.unlocked[a]) { allDone = false; break; }
      if (allDone && sr.idx + 1 >= total) {
        enterStoryReadQuiz(item);
        return true;
      }
      if (curTok && curTok.audio && /^https?:\/\//.test(curTok.audio)) {
        playUrlQueue([curTok.audio]);
      } else if (curTok && curTok.ch) {
        nativeCall('readInLanguage', [curTok.ch, 'zh-CN']);
      }
      return true;
    }
    if (action === 'left') {
      if (sr.idx > 0) {
        sr.idx--;
        var prevTok = seq[sr.idx];
        if (prevTok && prevTok.audio && /^https?:\/\//.test(prevTok.audio)) playUrlQueue([prevTok.audio]);
        startStoryReadDwell(item, sr.idx);
      }
      return true;
    }
    if (action === 'right') {
      if (!sr.dwellDone && !sr.unlocked[sr.idx]) {
        var curEl = document.querySelector('#sotvSrGrid .sotv-sr-cell[data-sr-idx="' + sr.idx + '"]');
        if (curEl) {
          curEl.classList.remove('sotv-sr-shake');
          void curEl.offsetWidth;
          curEl.classList.add('sotv-sr-shake');
        }
        var tipEl = $('srTip');
        if (tipEl) tipEl.textContent = '先看清楚、听完这个字再往右哦！';
        return true;
      }
      if (sr.idx + 1 < total) {
        sr.idx++;
        var nextTok = seq[sr.idx];
        if (nextTok && nextTok.audio && /^https?:\/\//.test(nextTok.audio)) playUrlQueue([nextTok.audio]);
        startStoryReadDwell(item, sr.idx);
      } else {
        enterStoryReadQuiz(item);
      }
      return true;
    }
    return action === 'up' || action === 'down';
  }
  function chooseStoryReadQuiz(index) {
    var item = state.round && state.round.question;
    var sr = state.storyRead;
    if (!item || !sr || sr.phase !== 'quiz' || state.busy) return;
    var opts = item.a || [];
    var picked = String(opts[index] || '').trim();
    var targetCh = String((item.quizTarget && item.quizTarget.ch) || '').trim();
    var isRight = !!(picked && targetCh && picked === targetCh);
    sr.phase = 'done';
    state.selected = [index];
    if (state.seq) state.seq.done = isRight;
    // 揭晓答案后恢复上方故事全部拼音，收起底部已被浮层遮挡的选项占位，防止卡片上移遮挡题干
    var grid = $('sotvSrGrid');
    if (grid) grid.classList.remove('sotv-sr-hide-py');
    var banner = $('sotvSrQuizBanner');
    if (banner) banner.className = 'sotv-sr-quiz-banner';
    var options = $('qOptions');
    if (options) options.classList.add('sr-hidden');
    var tipEl = $('srTip');
    if (tipEl) tipEl.textContent = '已恢复拼音，对照故事再认一遍！';
    window.setTimeout(fitQuiz, 20);
    if (window.SOTV_KID) window.SOTV_KID.playSfx(isRight ? 'right' : 'wrong');
    submit(isRight);
  }
  function renderMedia(item, visualMode) {
    var box = $('qMedia'); box.innerHTML = '';
    if (isStoryRead(item)) {
      renderStoryReadBoard(item);
    } else if (item.type === 'pinyin_seq' && item.seq && item.seq.length) {
      renderSeqBoard(item);
    }
    if (item.visual && window.SOTV_VISUAL) {
      var vHtml = window.SOTV_VISUAL.render(item.visual, visualMode || 'question');
      if (vHtml) {
        var vWrap = document.createElement('div');
        vWrap.className = 'sotv-visual-wrap';
        vWrap.innerHTML = vHtml;
        box.appendChild(vWrap);
      }
    }
    if (item.image && /^(https?:\/\/|data:image\/)/.test(item.image)) {
      var image = document.createElement('img');
      image.src = item.image;
      image.alt = '题目配图';
      image.className = 'question-media-image';
      if ((item.q || '').indexOf('古文字') >= 0 && /^https?:\/\//.test(item.image)) {
        var wrap = document.createElement('div');
        wrap.className = 'sotv-evo-wrap';
        var mask = document.createElement('div');
        mask.className = 'sotv-evo-mask';
        mask.textContent = '？';
        wrap.appendChild(image);
        wrap.appendChild(mask);
        box.appendChild(wrap);
      } else {
        box.appendChild(image);
      }
    }
    if (item.audio && /^https?:\/\//.test(item.audio) && !window.SOTVNative) {
      var audio = document.createElement('audio'); audio.src = item.audio; audio.controls = true; audio.className = 'focusable'; audio.preload = 'auto'; if (item.autoAudio) audio.autoplay = true; box.appendChild(audio);
    }
  }
  function addSubmit(parent, value) {
    var button = document.createElement('button'); button.className = 'btn btn-primary focusable answer-submit';
    button.setAttribute('data-action', 'submit'); button.textContent = value; parent.appendChild(button);
  }
  function chooseSeq(index) {
    if (state.busy || !state.round || !state.seq || state.seq.done) return;
    var item = state.round.question;
    var step = state.seq.step || 0;
    var seq = item.seq || [];
    var tok = seq[step];
    if (!tok) return;
    var options = item.a || [];
    var rawPicked = options[index];
    var strip = window.SOTV_KID ? window.SOTV_KID.stripTokenText : function (s) { return String(s || ''); };
    var picked = strip(rawPicked).trim();
    var target = strip(tok.py).trim();
    var btn = document.querySelector('#qOptions [data-opt="' + index + '"]');
    all('#qOptions [data-opt]').forEach(function (el) { el.classList.remove('wrong'); el.classList.remove('seq-hit'); });
    if (picked && picked === target) {
      if (btn) {
        btn.classList.add('seq-hit');
        window.setTimeout(function () { if (btn) btn.classList.remove('seq-hit'); }, 360);
      }
      if (window.SOTV_KID && window.SOTV_KID.playSfx) window.SOTV_KID.playSfx('right');
      state.seq.step = step + 1;
      renderSeqBoard(item);
      if (state.seq.step < seq.length) {
        var nextStep = state.seq.step;
        var nextInfo = seqStepAudioUrls(item, nextStep, 2);
        var expectRoundId = item.id;
        window.clearTimeout(autoAudioTimer);
    window.clearTimeout(optAudioTimer);
        autoAudioTimer = window.setTimeout(function () {
          if (!state.round || !state.round.question || state.round.question.id !== expectRoundId || state.feedback) return;
          if (nextInfo.urls.length) playUrlQueue(nextInfo.urls);
          else if (nextInfo.ch) nativeCall('readInLanguage', [nextInfo.ch + '，' + nextInfo.ch, 'zh-CN']);
        }, 220);
      } else {
        state.seq.done = true;
        state.selected = [index];
        window.setTimeout(function () { submit(true); }, 180);
      }
    } else {
      state.seq.mistakes = (state.seq.mistakes || 0) + 1;
      if (btn) btn.classList.add('wrong');
      if (window.SOTV_KID && window.SOTV_KID.playSfx) window.SOTV_KID.playSfx('wrong');
      toast('不对哦，再听一遍「' + (tok.ch || '') + '」');
      var curStep = state.seq.step;
      var curInfo = seqStepAudioUrls(item, curStep, 2);
      var expectErrId = item.id;
      window.clearTimeout(autoAudioTimer);
    window.clearTimeout(optAudioTimer);
      autoAudioTimer = window.setTimeout(function () {
        if (!state.round || !state.round.question || state.round.question.id !== expectErrId || state.feedback) return;
        var wrongUrl = buildTtsUrl('不是 ' + picked + '，再听一遍');
        var queue = [];
        if (wrongUrl) queue.push(wrongUrl);
        queue = queue.concat(curInfo.urls);
        if (queue.length) playUrlQueue(queue);
        else if (curInfo.ch) nativeCall('readInLanguage', [curInfo.ch + '，' + curInfo.ch, 'zh-CN']);
      }, 220);
    }
  }
  function choose(index) {
    if (state.busy || !state.round) return;
    // 防误触连点保护：新题弹出 650ms 内忽略盲按 OK 提交，防止孩子连按遥控器连续答错
    if (state.questionReadyAt && Date.now() < state.questionReadyAt) return;
    if (strokeGame) {
      if (!strokeGame.locked()) {
        audioSyncGen++;
        window.clearTimeout(autoAudioTimer);
        nativeCall('stopReading');
        strokeGame.choose(index);
      }
      return;
    }
    if (isStoryRead(state.round.question)) {
      chooseStoryReadQuiz(index);
      return;
    }
    if (state.round.question.type === 'pinyin_seq') {
      chooseSeq(index);
      return;
    }
    if (state.round.question.type === 'multiple') {
      var pos = state.selected.indexOf(index);
      if (pos < 0) state.selected.push(index); else state.selected.splice(pos, 1);
      all('#qOptions [data-opt]').forEach(function (el) {
        el.classList.toggle('selected', state.selected.indexOf(+el.getAttribute('data-opt')) >= 0);
      });
    } else { state.selected = [index]; submit(); }
  }
  function submit(fromSeq) {
    if (state.busy || !state.round) return;
    var round = state.round, item = round.question, written = $('writtenAnswer');
    var seqPassed = item.type === 'pinyin_seq' && !!(fromSeq && state.seq && state.seq.done);
    if (isStroke(item) && !seqPassed) return;
    if (item.type !== 'pinyin_seq' && (written ? (!written.value.trim() && !state.draft.drawing) : !state.selected.length)) { toast('请先填写或选择答案'); return; }
    state.busy = true;
    request('/api/quiz/answer', { roundId: round.id, nonce: round.nonce, selections: state.selected.length ? state.selected : [0], seqPassed: seqPassed, text: written ? written.value : '', drawing: state.draft ? state.draft.drawing : '' }, function (error, result) {
      if (error) {
        state.busy = false;
        if (strokeGame && state.round === round && seqPassed) {
          $('qOptions').innerHTML = '<button class="btn btn-primary focusable" data-action="stroke-retry">重新提交</button>';
          focusDefault();
        }
        toast(error); return;
      }
      if (result.pending) { state.busy = false; pending(result.reviewId); return; }
      if (result.blocked) { state.busy = false; lock(result.blocked); return; }
      // 家长刚删掉这道题时后端返回可恢复结果：重新取题，不要停在旧题上
      if (result.recovered) {
        hideFeedback(); state.draft = null;
        if (result.quizEmpty) return quizEmpty(result.quizEmptyMessage);
        state.busy = false; start(); return;
      }
      if (!result.correctIndices) { state.busy = false; hideFeedback(); start(); return; }
      state.learning = result.status; pill();
      var displayCorrectIndices = result.correctIndices || [];
      if (isStoryRead(item) && !displayCorrectIndices.length && item.quizTarget && item.quizTarget.ch) {
        for (var ci = 0; ci < (item.a || []).length; ci++) {
          if (String(item.a[ci] || '').trim() === String(item.quizTarget.ch).trim()) {
            displayCorrectIndices = [ci];
            break;
          }
        }
        result.correctIndices = displayCorrectIndices;
      }
      all('#qOptions [data-opt]').forEach(function (el) {
        var i = +el.getAttribute('data-opt');
        if (displayCorrectIndices.indexOf(i) >= 0) el.className += ' right';
        else if (state.selected.indexOf(i) >= 0) el.className += ' wrong';
      });
      state.feedback = result;
      if (item && item.kpReportUrl && item.kp && item.kp.length) {
        try {
          var kpSep = item.kpReportUrl.indexOf('?') >= 0 ? '&' : '?';
          var kpEv = encodeURIComponent(JSON.stringify([{ kp: item.kp, correct: !!result.correct }]));
          var kpXhr = new XMLHttpRequest();
          kpXhr.open('GET', item.kpReportUrl + kpSep + 'events=' + kpEv, true);
          kpXhr.send(null);
        } catch (e) {}
      }
      showFeedback(result, item, written);
      var auto = +state.config.autoNextSeconds || 0;
      if (auto > 0) nextTimer = window.setTimeout(proceed, Math.max(auto, result.status.feedbackSeconds || 0) * 1000 + 200);
    });
  }
  var PRAISE = ['太棒了！', '答对啦！', '完全正确！', '真厉害！', '好样的，继续保持！', '漂亮！你越来越熟练了'];
  var ENCOURAGE = ['没关系，记住正确答案就好', '差一点点，下一题加油！', '错误也是学习的一部分', '别灰心，再接再厉！'];
  function phrase(list, fallback) {
    var pool = (list && list.length ? list : fallback).filter(function (v) { return v && String(v).trim(); });
    if (!pool.length) pool = fallback;
    return String(pool[Math.floor(Math.random() * pool.length)]);
  }
  function clearKaraokeClasses(root) {
    if (!root) return;
    var nodes = root.querySelectorAll('.sotv-iruby, .sotv-ruby');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.remove('sotv-k-wait');
      nodes[i].classList.remove('sotv-k-now');
      nodes[i].classList.remove('sotv-k-done');
    }
  }
  function stopOptionKaraoke(resetClasses) {
    window.clearTimeout(optKaraokeDelayTimer);
    optKaraokeDelayTimer = 0;
    window.clearInterval(optKaraokeTimer);
    optKaraokeTimer = 0;
    if (resetClasses) clearKaraokeClasses($('qOptions'));
  }
  function stopQuestionKaraoke(resetClasses) {
    window.clearTimeout(karaokeDelayTimer);
    karaokeDelayTimer = 0;
    window.clearInterval(karaokeTimer);
    karaokeTimer = 0;
    if (resetClasses) clearKaraokeClasses($('qText'));
    stopOptionKaraoke(resetClasses);
  }
  function runElementKaraoke(container, expectId, isOption, audioDurMs, startDelayMs) {
    if (!container || !expectId || state.feedback) return;
    var nodes = container.querySelectorAll('.sotv-iruby, .sotv-ruby');
    if (!nodes || nodes.length < 2) return;

    var spd = parseFloat((state.config && state.config.readSpeed) || 1.0);
    if (isNaN(spd) || spd < 0.7 || spd > 1.35) spd = 1.0;

    // 按权重分配时间轴（字符 1.0，数字音节 1~2.5，逗号 0.85，句号问号 1.35），若后端给了真实 MP3 时长则严格贴合真实总时长！
    var rawTimeline = [];
    var totalUnits = 0;
    function walk(node) {
      if (!node) return;
      if (node.nodeType === 1) {
        if (node.classList && (node.classList.contains('sotv-iruby') || node.classList.contains('sotv-ruby'))) {
          rawTimeline.push({ el: node, startU: totalUnits, endU: totalUnits + 1.0 });
          totalUnits += 1.0;
          return;
        }
        if (node.classList && node.classList.contains('letter')) return;
        for (var c = 0; c < node.childNodes.length; c++) walk(node.childNodes[c]);
      } else if (node.nodeType === 3) {
        var txt = String(node.nodeValue || '');
        var idx = 0;
        while (idx < txt.length) {
          var ch = txt.charAt(idx);
          if (ch >= '0' && ch <= '9') {
            var numStr = '';
            while (idx < txt.length && txt.charAt(idx) >= '0' && txt.charAt(idx) <= '9') {
              numStr += txt.charAt(idx);
              idx++;
            }
            totalUnits += (numStr.length <= 1 ? 1.0 : (numStr.length === 2 ? 1.8 : 2.6));
            continue;
          }
          if ('，、：,'.indexOf(ch) >= 0) totalUnits += 0.85;
          else if ('。？！；?!'.indexOf(ch) >= 0) totalUnits += 1.35;
          else if (/[\u4e00-\u9fa5]/.test(ch)) totalUnits += 1.0;
          idx++;
        }
      }
    }
    walk(container);
    if (rawTimeline.length < 2 || totalUnits <= 0) return;

    var hasRealDur = audioDurMs && audioDurMs >= 350 && audioDurMs <= 30000;
    var activeMs = hasRealDur
      ? Math.max(400, Math.round((audioDurMs - 160) / spd))
      : Math.round((totalUnits * 255) / spd);
    var unitMs = activeMs / totalUnits;
    var timeline = [];
    for (var ti = 0; ti < rawTimeline.length; ti++) {
      timeline.push({
        el: rawTimeline[ti].el,
        start: Math.round(rawTimeline[ti].startU * unitMs),
        end: Math.round(rawTimeline[ti].endU * unitMs)
      });
    }

    var delay = Math.max(0, parseInt(startDelayMs, 10) || 0);
    function beginRun() {
      if (!state.round || !state.round.question || state.round.question.id !== expectId || state.feedback || (isOption && !container.classList.contains('focused'))) {
        return;
      }
      for (var i = 0; i < timeline.length; i++) {
        timeline[i].el.classList.add('sotv-k-wait');
      }
      var startAt = Date.now();
      var totalEnd = activeMs + 180;
      var timerId = window.setInterval(function () {
        if (!state.round || !state.round.question || state.round.question.id !== expectId || state.feedback || (isOption && !container.classList.contains('focused'))) {
          if (isOption) stopOptionKaraoke(true); else stopQuestionKaraoke(true);
          return;
        }
        var elapsed = Date.now() - startAt;
        if (elapsed >= totalEnd) {
          for (var k = 0; k < timeline.length; k++) {
            var elFin = timeline[k].el;
            elFin.classList.remove('sotv-k-wait');
            elFin.classList.remove('sotv-k-now');
            elFin.classList.add('sotv-k-done');
          }
          window.clearInterval(timerId);
          if (isOption) optKaraokeTimer = 0; else karaokeTimer = 0;
          return;
        }
        var activeIdx = -1;
        for (var j = 0; j < timeline.length; j++) {
          if (elapsed >= timeline[j].start) activeIdx = j;
          else break;
        }
        for (var m = 0; m < timeline.length; m++) {
          var el = timeline[m].el;
          if (m < activeIdx) {
            el.classList.remove('sotv-k-wait');
            el.classList.remove('sotv-k-now');
            el.classList.add('sotv-k-done');
          } else if (m === activeIdx) {
            el.classList.remove('sotv-k-wait');
            el.classList.remove('sotv-k-done');
            el.classList.add('sotv-k-now');
          } else {
            el.classList.remove('sotv-k-now');
            el.classList.remove('sotv-k-done');
            el.classList.add('sotv-k-wait');
          }
        }
      }, 50);
      if (isOption) optKaraokeTimer = timerId;
      else karaokeTimer = timerId;
    }

    if (delay > 0) {
      var dId = window.setTimeout(beginRun, delay);
      if (isOption) optKaraokeDelayTimer = dId;
      else karaokeDelayTimer = dId;
    } else {
      beginRun();
    }
  }
  // 读题与读选项时，按音频真实时长与起播延迟精准对齐，让每个带拼音汉字与声音同步亮黄变色
  function startQuestionKaraoke(item, audioDurMs, startDelayMs) {
    stopQuestionKaraoke(true);
    if (!item || state.feedback) return;
    runElementKaraoke($('qText'), item.id, false, audioDurMs || 0, startDelayMs);
  }
  function startOptionKaraoke(optEl, item, audioDurMs, startDelayMs) {
    stopOptionKaraoke(true);
    if (!optEl || !item || state.feedback) return;
    runElementKaraoke(optEl, item.id, true, audioDurMs || 0, startDelayMs);
  }
  // 答题结果显示在题目下方（参考多邻国），孩子看完后自己按“继续”进入下一题（Issue #3）
  function showFeedback(result, item, written) {
    stopQuestionKaraoke(true);
    if (strokeGame) strokeGame.finish();
    var box = $('qFeedback'), c = state.config, right = !!result.correct;
    var title = right ? phrase(c.praisePhrases, PRAISE) : phrase(c.encouragePhrases, ENCOURAGE);
    if (right && state.round && state.round.mode !== 'practice' && result.next && result.next.streak >= 3) title = '连续答对 ' + result.next.streak + ' 题！' + title;
    var answer = '';
    if (!right) {
      if (written) answer = result.answerText;
      else if (isStoryRead(item) && item.quizTarget) answer = '[[ruby:' + (item.quizTarget.py || '') + '|' + (item.quizTarget.ch || '') + ']]（' + (item.quizTarget.word || '') + '）';
      else answer = (result.correctIndices || []).map(function (i) { return String.fromCharCode(65 + i) + '. ' + (item.a || [])[i]; }).join('　');
    }
    box.className = 'feedback show ' + (right ? 'is-right' : 'is-wrong');
    speakFeedbackResult(right, title, item, result, written);
    $('fbIcon').innerHTML = right
      ? '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
      : '!';
    $('fbTitle').textContent = title;
    if (window.SOTV_KID) {
      window.SOTV_KID.renderText($('fbAnswer'), answer ? '正确答案：' + answer : '');
      window.SOTV_KID.renderText($('fbTip'), result.tip ? '解析：' + result.tip : '');
    } else {
      $('fbAnswer').textContent = answer ? '正确答案：' + answer : '';
      $('fbTip').textContent = result.tip ? '解析：' + result.tip : '';
    }
    var fbVisual = $('fbVisual');
    if (fbVisual) {
      fbVisual.innerHTML = '';
      if (item && item.visual && window.SOTV_VISUAL) {
        if (item.visual.type === 'story_scene') {
          fbVisual.innerHTML = window.SOTV_VISUAL.render(item.visual, 'explain');
        } else {
          renderMedia(item, 'explain');
        }
      }
    }
    var go = $('fbNext');
    state.feedbackUntil = Date.now() + ((result.status && result.status.feedbackSeconds) || 0) * 1000;
    go.textContent = result.finished ? '查看结果' : '继续';
    updateFeedbackClock();
    go.className = 'btn ' + (right ? 'btn-primary' : 'btn-danger') + ' focusable';
    if (window.SOTV_MATH) { window.SOTV_MATH($('fbAnswer')); window.SOTV_MATH($('fbTip')); }
    // 选项已经作答，焦点只留在“继续”上
    all('#qOptions .focusable').forEach(function (el) { el.classList.remove('focusable'); el.classList.add('answered'); });
    var list = focusables(); for (var i = 0; i < list.length; i++) if (list[i] === go) { setFocus(i); break; }
    if (!isTv()) go.focus();
  }
  function hideFeedback() { window.clearTimeout(autoAudioTimer); $('qFeedback').className = 'feedback'; var fv = $('fbVisual'); if (fv) fv.innerHTML = ''; state.feedback = null; }
  function updateFeedbackClock() {
    if (!state.feedback) return;
    var seconds = Math.max(0, Math.ceil(((state.feedbackUntil || 0) - Date.now()) / 1000)), go = $('fbNext');
    go.disabled = seconds > 0;
    go.textContent = seconds > 0 ? '查看解析 · ' + seconds + ' 秒' : state.feedback.finished ? '查看结果' : '继续';
  }
  window.setInterval(updateFeedbackClock, 500);
  function proceed() {
    var result = state.feedback;
    if (!result || state.continuing || (state.feedbackUntil || 0) > Date.now()) return;
    state.continuing = true;
    request('/api/quiz/continue', {}, function (error, response) {
      state.continuing = false;
      if (error) { toast(error); return; }
      result.status = response.status; state.learning = response.status;
      proceedReady(result);
    });
  }
  function proceedReady(result) {
    if (!result) return;
    window.clearTimeout(nextTimer);
    hideFeedback();
    state.busy = false;
    if (state.screen !== 'quiz') return;
    if (result.finished) {
      state.round = null;
      if (result.passed) {
        if (result.status.reason) { lock(result.status.reason); toast('奖励已保存，达到可用时段后使用'); return; }
        var reward = Math.round((result.rewardMinutes || 0) * 10) / 10;
        show('lock'); $('lockTitle').textContent = '任务完成'; icon($('lockIcon'), 'check');
        $('lockDesc').textContent = reward > 0 ? '已解锁 ' + reward + ' 分钟' : '今天的时间额度已经领满，先使用已有的时间吧'; $('lockNote').textContent = '';
        $('lockActions').innerHTML = '<button class="btn btn-primary focusable" data-action="resume">开始使用</button>';
        focusDefault();
        // 解锁后回到解题前正在看的应用，不要跳回桌面（#68 / #74）
        window.setTimeout(function () { if (state.screen === 'lock') nativeCall('resumePrevious'); }, 2500);
      } else {
        var rTarget = (state.round && state.round.target) || (state.config && state.config.questionsPerRound) || 5;
        var needRight = Math.ceil(rTarget * ((state.config && state.config.passRatio) || 0.6));
        toast('本组答对未达到 ' + needRight + ' 题，再来一组加油！');
        start();
      }
    } else if (result.next) { state.round = result.next; renderQuestion(); }
    else quizEmpty(result.quizEmptyMessage);
  }
  function reviewed(result) {
    state.awaiting = false; state.reviewed = true; state.review = result;
    show('lock'); icon($('lockIcon'), result.result.correct ? 'check' : 'pencil');
    $('lockTitle').textContent = '批改完成 · ' + result.score + ' 分';
    $('lockDesc').textContent = result.feedback || '已保存本次批改结果';
    $('lockNote').textContent = result.result.correct ? '本题通过' : '查看反馈后继续练习';
    $('lockActions').innerHTML = '<button class="btn btn-primary focusable" data-action="review-continue">' + (result.result.finished && result.result.passed ? '继续使用' : '继续答题') + '</button>';
    if (window.SOTV_MATH) window.SOTV_MATH($('lockDesc'));
    focusDefault();
  }
  function pending(id) {
    state.awaiting = true; state.reviewed = false;
    show('lock'); icon($('lockIcon'), 'check'); $('lockTitle').textContent = '答案已保存';
    $('lockDesc').textContent = '等待家长或 AI 批改，通过后继续任务';
    $('lockNote').textContent = '';
    $('lockActions').innerHTML = '<button class="btn btn-primary focusable" data-action="retry">查看批改结果</button><button class="btn btn-ghost focusable" data-action="skip-review">先跳过这题</button>';
    focusDefault();
  }
  function lock(reason) {
    state.lockReason = reason;
    show('lock'); state.round = null;
    if (reason === 'feedback') { start(); return; }
    if (reason === 'rest') {
      icon($('lockIcon'), 'clock'); $('lockTitle').textContent = '休息一下';
      $('lockDesc').textContent = '还需休息 ' + Math.ceil((state.learning.restSeconds || 0) / 60) + ' 分钟';
      $('lockNote').textContent = '休息结束后继续原有学习计划，余额和每日额度不会重置'; $('lockActions').innerHTML = ''; focusDefault(); return;
    }
    if (reason === 'settings') {
      icon($('lockIcon'), 'hourglass');
      $('lockTitle').textContent = '管控期间暂不能打开系统设置';
      $('lockDesc').textContent = '家长验证后可临时进入，或返回学习页继续。';
      $('lockNote').textContent = '';
      $('lockActions').innerHTML = '<button class="btn btn-primary focusable" data-action="return-learning">返回学习页</button>';
      focusDefault(); return;
    }
    if (reason === 'locked') {
      var ov = state.learning.override || {};
      icon($('lockIcon'), 'lock');
      $('lockTitle').textContent = '家长已暂停使用';
      $('lockDesc').textContent = ov.remainingSeconds > 0 ? left2(ov.remainingSeconds) + '后自动恢复' : '需要使用时，请找家长解锁';
      $('lockNote').textContent = '';
      $('lockActions').innerHTML = '';
      focusDefault(); return;
    }
    icon($('lockIcon'), reason === 'schedule' ? 'clock' : 'hourglass');
    $('lockTitle').textContent = reason === 'schedule' ? '还没到可用时间' : reason === 'rounds' ? '今天的任务已全部完成' : reason === 'quota' ? '今天的使用时间已用完' : '使用时间到了';
    var when = '';
    if (state.learning.nextAvailableAt) {
      var date = new Date(state.learning.nextAvailableAt);
      when = (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日 ' + ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2);
    }
    $('lockDesc').textContent = when ? '下次可用：' + when : reason === 'timeup' ? '完成学习任务后才能使用设备' : '现在暂不可用';
    $('lockNote').textContent = state.config.allDay ? '' : '可用时段 ' + state.config.windowStart + ' — ' + state.config.windowEnd;
    if (reason === 'timeup' && (state.children || []).length > 1) {
      // 多个孩子时用「开始学习 · 名字」代替「开始答题」：谁开始就记在谁头上
      $('lockActions').innerHTML = '';
      appendChildChooser(true);
      $('lockNote').textContent = '选择自己的名字开始，进度和使用时间按人分开记录';
    } else {
      $('lockActions').innerHTML = reason === 'timeup' ? '<button class="btn btn-primary focusable" data-action="retry">开始答题</button>' : '';
    }
    focusDefault();
  }
  /**
   * 有多个孩子时，先问一句「是谁在学」再开始：每个人的进度、额度、历史都是分开的。
   * 只在每次打开学习页时问一次，同一轮答题不会反复打断。
   */
  function appendChildChooser(start) {
    (state.children || []).forEach(function (kid) {
      var button = document.createElement('button');
      button.className = 'btn ' + (kid.active ? 'btn-primary' : 'btn-ghost') + ' focusable';
      button.setAttribute('data-action', 'start-as-child');
      button.setAttribute('data-child', kid.id);
      button.textContent = start ? '开始学习 · ' + kid.name : kid.name;
      $('lockActions').appendChild(button);
    });
  }
  function chooseChild() {
    state.lockReason = state.learning.reason || 'timeup';   // 让 2 秒轮询不要把它冲掉
    state.wasFree = !!state.learning.free;
    show('lock'); icon($('lockIcon'), 'pencil');
    $('lockTitle').textContent = '是谁在学？';
    $('lockDesc').textContent = '每个孩子单独记录学习进度和使用时间';
    $('lockActions').innerHTML = '';
    appendChildChooser(false);
    $('lockNote').textContent = '选自己的名字开始；家长可以在「设置 → 孩子」里添加或改名';
    focusDefault();
  }
  function pair() {
    var raw = nativeCall('lanInfo'), info;
    try { info = JSON.parse(raw); } catch (e) {}
    if (!info) { nativeCall('openParent'); return; }
    show('pair');
    if (!info.ip) { $('pairQr').textContent = '请先连接 WiFi'; $('pairUrl').textContent = '暂无局域网地址，学习功能可离线使用'; focusDefault(); return; }
    var url = 'http://' + info.ip + ':' + info.port + '/admin/';
    $('pairUrl').textContent = url;
    var qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); $('pairQr').innerHTML = qr.createImgTag(8, 8);
    focusDefault();
  }
  // 深色 / 浅色 / 跟随系统（电视系统的深色模式设置）
  function applyTheme(name) {
    if (name === 'light' || name === 'daylight') name = 'light';
    else if (name === 'system') { var info = {}; try { info = JSON.parse(nativeCall('deviceInfo') || '{}'); } catch (e) {} name = info.night === false ? 'light' : 'dark'; }
    else name = 'dark';
    if (document.documentElement.getAttribute('data-mode') === name) return;
    document.documentElement.setAttribute('data-mode', name);
    try { window.localStorage.setItem('sotv_mode', name); } catch (e) {}
  }
  // 用内联 SVG 代替 ⌛ 等字符：很多电视的字体里没有这些符号，会显示成空白
  var ICONS = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    hourglass: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'
  };
  function icon(el, name) {
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
  }
  function isTv() { return document.documentElement.classList.contains('tv-device'); }
  function focusables() {
    var screen = document.querySelector('.screen.active');
    var list = screen ? Array.prototype.slice.call(screen.querySelectorAll('.focusable')) : [];
    // 右上角更新提示也要能用遥控器选中
    if ($('updateTip').className.indexOf('show') >= 0) list = list.concat(all('#updateTip .focusable'));
    return list.filter(function (el) { return el.offsetWidth > 0 || el.offsetHeight > 0; });
  }
  function reveal(el) {
    // 旧版电视 WebView 不支持 scrollIntoView({block}) 参数，手动滚动到可见
    var r = el.getBoundingClientRect(), h = window.innerHeight || document.documentElement.clientHeight;
    var stage = $('stage');
    // #141：电视上 body 不滚动，放不下时滚动的是 #stage；只为 #stage 滚动会失效
    if (stage && stage.scrollHeight > stage.clientHeight + 1) {
      var s = stage.getBoundingClientRect();
      if (r.top < s.top + 12) stage.scrollTop += r.top - s.top - 12;
      else if (r.bottom > s.bottom - 12) stage.scrollTop += r.bottom - s.bottom + 12;
      return;
    }
    if (r.top < 0) window.scrollBy(0, r.top - 24); else if (r.bottom > h) window.scrollBy(0, r.bottom - h + 24);
  }
  function scheduleOptionAudio(el) {
    window.clearTimeout(optAudioTimer);
    stopOptionKaraoke(true);
    if (!el || !el.hasAttribute('data-opt') || state.feedback || (strokeGame && strokeGame.locked())) return;
    var q = state.round && state.round.question;
    if (!q || !q.optionAudioMap || !q.a) return;
    var optIdx = +el.getAttribute('data-opt');
    var rawOpt = q.a[optIdx];
    var url = rawOpt != null ? q.optionAudioMap[String(rawOpt)] : '';
    if (!url || !/^https?:\/\//.test(url)) return;
    // 先立即掐断旧选项语音，停稳 300ms 后等音频就绪再同步播报与逐字变色
    nativeCall('stopReading');
    optAudioTimer = window.setTimeout(function () {
      if (state.feedback) return;
      var curQ = state.round && state.round.question;
      if (!curQ || curQ.id !== q.id) return;
      if (!el.classList.contains('focused')) return;
      playSyncedAudioWithKaraoke([url], function (durMs, delayMs) {
        if (state.feedback || !el.classList.contains('focused')) return;
        var curQ2 = state.round && state.round.question;
        if (!curQ2 || curQ2.id !== q.id) return;
        startOptionKaraoke(el, curQ2, durMs, delayMs);
      });
    }, 300);
  }
  function setFocus(index, byUser) {
    var list = focusables();
    all('.focused').forEach(function (el) { el.classList.remove('focused'); });
    if (list[index]) {
      list[index].classList.add('focused');
      reveal(list[index]);
      state.focusKey = focusKey(list[index]);
      if (byUser) scheduleOptionAudio(list[index]);
      else window.clearTimeout(optAudioTimer);
    }
  }
  function focusKey(el) { return el.getAttribute('data-opt') !== null ? 'opt' + el.getAttribute('data-opt') : el.getAttribute('data-action') || el.id || ''; }
  function focusDefault() {
    if (!isTv()) return;
    if (state.round && state.round.question && state.round.question.type === 'pinyin_seq') {
      var list = focusables();
      for (var i = 0; i < list.length; i++) {
        if (list[i].hasAttribute('data-opt')) { setFocus(i); return; }
      }
    }
    setFocus(0);
  }
  // 返回 true 表示焦点移动了；false 表示已到边缘（原生层据此判断“在最上方连按 ↑”打开家长入口）
  function move(dir) {
    var list = focusables(), index = -1, best = -1, score = 1e12;
    list.forEach(function (el, i) { if (el.classList.contains('focused')) index = i; });
    if (index < 0) { if (!list.length) return false; setFocus(0); return true; }
    var rect = list[index].getBoundingClientRect();
    list.forEach(function (el, i) {
      if (i === index) return;
      var r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - rect.left - rect.width / 2, dy = r.top + r.height / 2 - rect.top - rect.height / 2;
      var primary = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      var secondary = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (primary > 8 && primary + secondary * 1.8 < score) { score = primary + secondary * 1.8; best = i; }
    });
    if (best >= 0) { setFocus(best, true); return true; }
    return false;
  }
  function activate(el) {
    window.clearTimeout(optAudioTimer);
    if (!el) el = document.querySelector('.screen.active .focused') || document.querySelector('.focused');
    if (!el) return;
    if (el.hasAttribute('data-opt')) return choose(+el.getAttribute('data-opt'));
    var action = el.getAttribute('data-action');
    if (action === 'stroke-retry' && strokeGame && state.seq.done) return submit(true);
    if (action === 'submit') submit();
    if (action === 'next') proceed();
    if (action === 'review-continue' && !state.busy) {
      state.busy = true;
      request('/api/quiz/review', { reviewId: state.review.reviewId }, function (error, result) {
        state.busy = false;
        if (error) { toast(error); return; }
        var finished = state.review.result.finished && state.review.result.passed;
        state.reviewed = false;
        if (finished && !result.status.reason && result.status.remainingSeconds > 0) nativeCall('resumePrevious');
        else start();
      });
    }
    if (action === 'voice') nativeCall('answerVoice', [state.draft ? state.draft.text : '', state.round ? state.round.question.q : '', state.round ? state.round.question.language || '' : '']);
    if (action === 'handwrite') nativeCall('answerInput', [false]);
    if (action === 'choose-level') start(el.getAttribute('data-level'));
    if (action === 'type-answer' && !state.busy) nativeCall('answerText', [state.draft ? state.draft.text : '', state.round ? state.round.question.q : '']);
    if (action === 'update-go') { var u = window.currentUpdate; if (u) nativeCall('installUpdate', [u.url, u.latest, u.notes || '']); }
    if (action === 'update-close') { $('updateTip').className = 'update-tip'; try { if (window.currentUpdate) window.localStorage.setItem('sotv_update_dismissed', window.currentUpdate.latest); } catch (e) {} if (el.classList.contains('focused')) focusDefault(); }
    if (action === 'permissions' || action === 'password') nativeCall(action === 'permissions' ? 'openPermissions' : 'changePassword');
    if (action === 'clear-drawing') { state.draft.drawing = ''; renderQuestion(); }
    if (action === 'watch-lesson') nativeCall('watchLesson');
    if (action === 'play-audio' && state.round) { replayAudio(); }
    if (action === 'read-aloud' && state.round) {
      readQuestionStem(state.round.question);
    }
    if (action === 'retry') start();
    if (action === 'start-as-child' && !state.busy) {
      var kidId = el.getAttribute('data-child');
      var wantStart = !state.chosen || state.lockReason === 'timeup';
      state.chosen = true;
      if (kidId === state.activeChild) { if (wantStart) start(); return; }
      state.busy = true;
      request('/api/children/switch', { id: kidId }, function (error, result) {
        state.busy = false;
        if (error) { toast(error); return; }
        state.children = result.items || []; state.activeChild = result.active || ''; pill();
        // 点名字就是为了开始：切换成功后直接开这一轮，不必再点一次
        if (wantStart) start(); else route();
      });
    }
    if (action === 'skip-review') { request('/api/quiz/skip', {}, function (error, result) { if (error) { toast(error); return; } state.awaiting = false; state.reviewed = false; state.busy = false; start(); }); }
    if (action === 'return-learning') nativeCall('backToQuiz');
    if (action === 'home') nativeCall('exitToLauncher');
    if (action === 'resume') nativeCall('resumePrevious');
    if (action === 'quiz') { if (state.screen === 'pair') nativeCall('backToQuiz'); else start(); }
    if (action === 'cloud-pair' && window.SOTV_LESSON) { window.SOTV_LESSON.startCloudPair(); }
  }
  function route() {
    stopStrokeGame();
    window.clearTimeout(nextTimer); state.busy = false; hideFeedback();
    var hash = location.hash || '#/quiz';
    state.settingsGate = hash.indexOf('reason=settings') >= 0;
    if (hash.indexOf('#/lesson') === 0 && window.SOTV_LESSON) return window.SOTV_LESSON.openLesson();
    if (hash.indexOf('#/dictation') === 0 && window.SOTV_LESSON) return window.SOTV_LESSON.openDictation();
    if (hash.indexOf('#/push-quiz') === 0 && window.SOTV_LESSON) return window.SOTV_LESSON.openPushQuiz();
    if (hash.indexOf('#/pair') === 0) return pair();
    loadState(function (error) {
      if (error) { $('qText').textContent = error; return; }
      if (state.settingsGate) {
        if (state.config.blockSettingsDuringControl !== false && !state.learning.free) lock('settings');
        else { state.settingsGate = false; start(); }
      } else if (hash.indexOf('#/lock') === 0 && !state.learning.free) lock(state.learning.reason || 'timeup');
      else if ((state.children || []).length > 1 && !state.chosen) chooseChild();
      else start();
    });
  }
  function boot() {
    show('quiz');
    document.querySelector('.brand').addEventListener('click', function () {
      var now = Date.now(); taps = now - lastTap < 900 ? taps + 1 : 1; lastTap = now;
      if (taps >= 5) { taps = 0; nativeCall('openParent'); }
    });
    document.addEventListener('click', function (event) {
      var el = event.target;
      while (el && el !== document.body) {
        if (el.classList && el.classList.contains('focusable')) { activate(el); return; }
        el = el.parentNode;
      }
    });
    // 只有家长页 / 实体键盘会走到这里（学习页的遥控器按键由原生层转发给 window.TV）
    document.addEventListener('keydown', function (event) {
      if (event.target.tagName === 'INPUT' || (event.target.tagName === 'TEXTAREA' && !event.target.readOnly)) return;
      var dir = {37:'left',38:'up',39:'right',40:'down'}[event.keyCode];
      if (dir) {
        var moved = move(dir);
        if (dir === 'up' && !moved && !event.repeat && state.screen !== 'pair') {
          var now = Date.now(); upTaps = now - lastUpTap < 900 ? upTaps + 1 : 1; lastUpTap = now;
          if (upTaps >= 5) { upTaps = 0; nativeCall('openParent'); }
        } else if (!event.repeat) upTaps = 0;
      } else if (event.keyCode === 13) { if (!event.repeat) activate(); } else return;
      event.preventDefault();
    });
    var info = nativeCall('deviceInfo');
    if (info && JSON.parse(info).platform === 'android-tv') document.documentElement.classList.add('tv-device');
    else if (info) { var analytics = document.createElement('script'); analytics.src = 'assets/js/analytics.js'; analytics.async = true; document.head.appendChild(analytics); }
    // 先用上次的主题，避免加载配置前闪一下默认配色
    try { applyTheme(window.localStorage.getItem('sotv_mode')); } catch (e) { applyTheme('dark'); }
    // 启动时显示已缓存的更新信息（原生层在页面加载前拿到结果时，回调会丢失）
    try { var cached = nativeCall('updateInfo'); if (cached) window.SOTV_UPDATE(JSON.parse(cached)); } catch (e) {}
    route();
    window.setInterval(function () {
      $('clock').textContent = new Date().toTimeString().slice(0, 5);
      if ((window.SOTV_LESSON && window.SOTV_LESSON.isActive()) || (state.busy && !state.feedback) || state.screen === 'pair') return;
      var version = state.config.version, quizGeneration = state.learning.quizGeneration || 0, wasFree = !!state.learning.free;
      loadState(function (error) {
        if (error) return;
        if (quizGeneration !== (state.learning.quizGeneration || 0)) {
          window.clearTimeout(nextTimer); state.busy = false; state.awaiting = false; state.reviewed = false;
          state.round = null; hideFeedback(); start(); return;
        }
        if (state.settingsGate) {
          if (!state.learning.free && state.config.blockSettingsDuringControl !== false) return;
          state.settingsGate = false; start(); return;
        }
        if (wasFree !== !!state.learning.free && state.config.playMode !== 'practice') {
          window.clearTimeout(nextTimer); state.busy = false; state.awaiting = false; state.reviewed = false;
          hideFeedback(); start(); return;
        }
        var ovKey = state.learning.override ? state.learning.override.mode + state.learning.override.at : '';
        if (ovKey !== (state.ovKey || '')) {
          state.ovKey = ovKey;
          window.clearTimeout(nextTimer); state.busy = false; state.awaiting = false; state.reviewed = false;
          hideFeedback(); start(); return;
        }
        if (state.feedback) { state.feedbackUntil = Date.now() + (state.learning.feedbackSeconds || 0) * 1000; updateFeedbackClock(); }
        if (state.screen === 'lock' && state.learning.reason === 'rest') { lock('rest'); return; }
        if (state.reviewed || state.feedback) return;
        if (state.awaiting) { if (!state.learning.awaitingReview) start(); return; }
        if (state.screen === 'lock' && (state.lockReason !== state.learning.reason || state.wasFree !== !!state.learning.free)) {
          state.wasFree = !!state.learning.free;
          if (!state.learning.reason) start(); else lock(state.learning.reason);
          return;
        }
        if (state.screen === 'quiz' && state.learning.reason && ['quota','rounds','schedule','rest','feedback'].indexOf(state.learning.reason) >= 0 && state.config.playMode !== 'practice') lock(state.learning.reason);
        else if (version !== state.config.version && state.screen === 'quiz') start();
      });
    }, 2000);
  }
  window.SOTV_INPUT = function (result, token) {
    // 原生侧靠这个标记确认注入成功，失败会重试（部分电视 WebView 切回来时 JS 尚未就绪）
    if (token) window.__sotvAck = token;
    if (!state.round) { window._pendingInput = result; return; }
    state.draft = { nonce: state.round.nonce, text: result.text || '', drawing: result.drawing || '' };
    window._pendingInput = null;
    renderQuestion();
    // 遥控器输入完成后直接把焦点放到“提交答案”
    if (isTv() && state.draft.text) { var list = focusables(); for (var i = 0; i < list.length; i++) if (list[i].getAttribute('data-action') === 'submit') { setFocus(i); break; } }
  };
  window.SOTV_UPDATE = function (info) { if (!info || !info.latest) return; window.currentUpdate = info;
    try { if (!info.force && window.localStorage.getItem('sotv_update_dismissed') === info.latest) return; } catch (e) {} $('updateText').textContent = '发现新版本 v' + info.latest; $('updateTip').className = 'update-tip show'; };
  function rememberTtsBase(q) {
    if (!q) return;
    var candidates = [q.stemAudio, q.audio];
    for (var i = 0; i < candidates.length; i++) {
      var u = candidates[i];
      if (u && /^https?:\/\/[^\/]+\/ziyin\/tv\//.test(u)) {
        var m = u.match(/^(https?:\/\/[^\/]+)/);
        if (m) { state.ttsBase = m[1] + '/ziyin/tv/tts.mp3'; return; }
      }
    }
  }
  var PUBLIC_SAFE_TTS = {
    '答对啦！': 1, '答对啦，真棒！': 1, '答错了，再仔细看看解析吧。': 1, '答错了，再仔细看看吧。': 1
  };
  function isPublicSafeTts(text) {
    if (!text) return false;
    var t = String(text).replace(/^\s+|\s+$/g, '');
    if (PUBLIC_SAFE_TTS[t]) return true;
    return /^连续答对 \d{1,2} 题！$/.test(t);
  }
  function isLocalTtsBase(base) {
    return /^https?:\/\/(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|localhost[:/])/i.test(base || '');
  }
  function buildTtsUrl(text) {
    if (!state.ttsBase || !text) return '';
    var t = String(text).slice(0, 260);
    // 公网模式 /ziyin/tv/tts.mp3 要求 sig 签名，前端未持密钥时不发必 403 的裸动态请求（白名单鼓励语除外）
    if (!isLocalTtsBase(state.ttsBase) && !isPublicSafeTts(t)) return '';
    return state.ttsBase + '?text=' + encodeURIComponent(t);
  }
  function toSpokenText(raw, isMath) {
    var s = window.SOTV_KID ? window.SOTV_KID.stripTokenText(raw) : String(raw || '');
    s = s.replace(/[（(]\s*#\d+\s*[)）]/g, '');
    if (isMath) {
      s = s.replace(/＋|\+/g, ' 加 ').replace(/－|-/g, ' 减 ').replace(/＝|=/g, ' 等于 ');
    }
    return s.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }
  function playUrlQueue(urls) {
    if (!urls || !urls.length) return;
    var joined = urls.join('|');
    if (window.SOTVNative) {
      nativeCall('playAudio', [joined]);
    } else {
      try { new Audio(urls[0]).play(); } catch (e) {}
    }
  }
  function speakFeedbackResult(right, title, item, result, written) {
    rememberTtsBase(item);
    window.clearTimeout(autoAudioTimer);
    window.clearTimeout(optAudioTimer);
    nativeCall('stopReading');
    var isMath = !!(item && item.subject === '数学');
    var speech = '';
    var signedUrl = '';
    if (right) {
      if (item && item.type === 'pinyin_seq') {
        if (item.completeAudio && /^https?:\/\//.test(item.completeAudio)) {
          autoAudioTimer = window.setTimeout(function () { if (state.feedback) playUrlQueue([item.completeAudio]); }, 120);
          return;
        }
        speech = '太棒了！你完整拼出了：' + (item.passage || '');
      } else {
        var praise = (title && title.indexOf('连续答对') >= 0) ? title : '答对啦！';
        speech = praise;
        if (praise === '答对啦！' && item && item.rightAudio && /^https?:\/\//.test(item.rightAudio)) {
          signedUrl = item.rightAudio;
        }
      }
    } else {
      if (item && item.wrongAudio && /^https?:\/\//.test(item.wrongAudio)) {
        signedUrl = item.wrongAudio;
      }
      var letterPart = '';
      if (written) {
        letterPart = result.answerText ? ('正确答案是 ' + toSpokenText(result.answerText, isMath) + '。') : '';
      } else {
        var indices = result.correctIndices || [];
        var parts = [];
        for (var i = 0; i < indices.length; i++) {
          var idx = indices[i];
          var optVal = (item.a || [])[idx] || '';
          var optClean = toSpokenText(optVal, isMath);
          var hasCjkOrDigit = /[\u4e00-\u9fa50-9]/.test(optClean);
          parts.push('选 ' + String.fromCharCode(65 + idx) + (hasCjkOrDigit ? '，' + optClean : ''));
        }
        letterPart = parts.length ? ('正确答案' + parts.join('；') + '。') : '';
      }
      var tipClean = result.tip ? toSpokenText(result.tip, isMath) : '';
      speech = '答错了，' + letterPart + (tipClean ? tipClean : '');
    }
    var url = signedUrl || buildTtsUrl(speech) || (!right ? buildTtsUrl('答错了，再仔细看看解析吧。') : buildTtsUrl('答对啦！'));
    autoAudioTimer = window.setTimeout(function () {
      if (!state.feedback) return;
      if (url) playUrlQueue([url]);
      else nativeCall('readInLanguage', [speech, (item && item.language) || 'zh-CN']);
    }, 120);
  }
  function seqStepAudioUrls(q, step, repeat) {
    if (!q || !q.seq || !q.seq[step]) return { urls: [], ch: '' };
    rememberTtsBase(q);
    var tok = q.seq[step];
    var ch = tok.ch || '';
    var u = (tok.audio && /^https?:\/\//.test(tok.audio))
      ? tok.audio
      : buildTtsUrl('第 ' + (step + 1) + ' 个字，' + ch);
    var urls = [];
    var n = Math.max(1, repeat || 1);
    if (u) {
      for (var i = 0; i < n; i++) urls.push(u);
    }
    return { urls: urls, ch: ch };
  }
  function buildStemTtsUrl(q, cleanText) {
    if (!q) return '';
    rememberTtsBase(q);
    if (q.stemAudio && /^https?:\/\//.test(q.stemAudio)) return q.stemAudio;
    return buildTtsUrl(toSpokenText(cleanText, q.subject === '数学'));
  }
  function readQuestionStem(q) {
    if (!q) return;
    if (strokeGame && strokeGame.locked()) return;
    var qTextClean = window.SOTV_KID ? window.SOTV_KID.stripTokenText(q.q) : (q.q || '');
    var ttsUrl = buildStemTtsUrl(q, qTextClean);
    if (isStoryRead(q)) {
      if (state.storyRead && state.storyRead.phase === 'quiz' && q.quizTarget) {
        var pa = q.quizTarget.promptAudio || q.quizTarget.charAudio;
        if (pa && /^https?:\/\//.test(pa)) { playUrlQueue([pa]); return; }
      }
      if (state.storyRead && state.storyRead.phase === 'read') {
        handleStoryReadNav('ok');
        return;
      }
      if (q.completeAudio && /^https?:\/\//.test(q.completeAudio)) { playUrlQueue([q.completeAudio]); return; }
    }
    if (q.type === 'pinyin_seq' && !isStroke(q)) {
      if (state.seq && !state.seq.done && q.seq && q.seq[state.seq.step]) {
        var stepInfo = seqStepAudioUrls(q, state.seq.step, 2);
        var seqQueue = [];
        if (ttsUrl) seqQueue.push(ttsUrl);
        seqQueue = seqQueue.concat(stepInfo.urls);
        if (seqQueue.length) { playUrlQueue(seqQueue); return; }
        nativeCall('readInLanguage', [qTextClean + '。' + stepInfo.ch + '，' + stepInfo.ch, q.language || 'zh-CN']);
        return;
      }
      if (q.completeAudio && /^https?:\/\//.test(q.completeAudio)) {
        playUrlQueue([q.completeAudio]);
        return;
      }
    }
    var urls = [];
    if (ttsUrl) urls.push(ttsUrl);
    if (q.audio && /^https?:\/\//.test(q.audio) && q.audio !== ttsUrl) urls.push(q.audio);
    if (urls.length) {
      var expectQid = q.id;
      playSyncedAudioWithKaraoke(urls, function (durMs, delayMs) {
        if (state.round && state.round.question && state.round.question.id === expectQid && !state.feedback) {
          startQuestionKaraoke(q, durMs, delayMs);
        }
      });
      return;
    }
    nativeCall('readInLanguage', [qTextClean, q.language || '']);
    startQuestionKaraoke(q, 0, 220);
  }
  function replayAudio() {
    if (window.SOTV_LESSON && window.SOTV_LESSON.isActive()) { window.SOTV_LESSON.handleKey('menu'); return; }
    if (!state.round || !state.round.question) return;
    readQuestionStem(state.round.question);
  }
  window.TV = {
    move: function (dir) {
      if (window.SOTV_LESSON && window.SOTV_LESSON.isActive()) {
        if (window.SOTV_LESSON.handleKey(dir)) return true;
      }
      if (state.screen === 'quiz' && !state.feedback && state.round && isStoryRead(state.round.question) && state.storyRead && state.storyRead.phase === 'read') {
        return handleStoryReadNav(dir);
      }
      return move(dir);
    },
    select: function () {
      if (window.SOTV_LESSON && window.SOTV_LESSON.isActive()) { window.SOTV_LESSON.handleKey('ok'); return; }
      if (state.screen === 'quiz' && !state.feedback && state.round && isStoryRead(state.round.question) && state.storyRead && state.storyRead.phase === 'read') {
        handleStoryReadNav('ok');
        return;
      }
      activate();
    },
    replayAudio: replayAudio,
    back: function () {
      if (window.SOTV_LESSON && window.SOTV_LESSON.isActive()) { window.SOTV_LESSON.handleKey('back'); return; }
      if (!state.learning.reason && (state.learning.remainingSeconds > 0 || state.learning.free)) nativeCall('exitToLauncher');
      else toast('现在暂不可用');
    },
    state: state
  };
  window.SOTV_RESUME = function () {
    if (window.SOTV_LESSON && window.SOTV_LESSON.isActive()) return;
    if (document.readyState === 'complete' && !state.busy && state.screen !== 'pair') route();
  };
  window.addEventListener('hashchange', route);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
