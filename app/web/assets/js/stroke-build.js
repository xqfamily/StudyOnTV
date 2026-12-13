/* 一年级笔画拼字。SVG 是每笔的轮廓，不把封闭的外边界误当成运笔轨迹。 */
(function () {
  'use strict';
  function node(parent, tag, cls, text) {
    var el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  function svg(parent, tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
    parent.appendChild(el);
    return el;
  }
  function mount(item, media, options, onComplete) {
    var seq = item.seq, step = 0, errors = 0, readyAt = 0;
    var phase = 'build', timer = 0;
    media.innerHTML = '';
    options.innerHTML = '';
    options.className = 'options stroke-options';
    var board = node(media, 'div', 'stroke-board');
    var grid = svg(board, 'svg', { viewBox: '0 0 1024 1024', 'class': 'stroke-grid', role: 'img', 'aria-label': item.passage });
    svg(grid, 'path', { d: 'M512 0 V1024 M0 512 H1024', stroke: '#e9b2a9', 'stroke-width': '5', 'stroke-dasharray': '20 16' });
    var group = svg(grid, 'g', { transform: 'translate(0 900) scale(1 -1)' });
    var panel = node(board, 'div', 'stroke-info');
    panel.setAttribute('aria-live', 'polite');
    var badge = node(panel, 'div', 'stroke-badge', '笔画拼字');
    var prompt = node(panel, 'div', 'stroke-prompt');
    var progress = node(panel, 'div', 'stroke-progress');
    var message = node(panel, 'div', 'stroke-message');
    var paths = [], dots = [], buttons = [];
    seq.forEach(function (s) {
      paths.push(svg(group, 'path', { d: s.path, 'class': 'pending' }));
      dots.push(node(progress, 'i', ''));
    });
    item.a.forEach(function (name, i) {
      var card = item.strokeCards[i];
      var button = node(options, 'button', 'option focusable stroke-card');
      button.setAttribute('data-opt', i);
      button.setAttribute('aria-label', name);
      var icon = svg(button, 'svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' });
      svg(icon, 'path', { d: card.path, fill: 'none', stroke: 'currentColor',
        'stroke-width': '6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      var label = node(button, 'span', 'stroke-label');
      node(label, 'small', '', card.pinyin);
      node(label, 'b', '', name);
      buttons.push(button);
    });
    function paint(count, highlight) {
      paths.forEach(function (path, i) {
        path.setAttribute('class', i === highlight ? 'current' : (i < count ? 'ink' : 'pending'));
        dots[i].className = i < count ? 'filled' : '';
      });
    }
    function ask() {
      prompt.textContent = '第 ' + (step + 1) + ' 笔  /  共 ' + seq.length + ' 笔';
      message.textContent = step ? '刚才是“' + seq[step - 1].py + '”，下一笔呢？' : '从下面选出第一笔';
    }
    function mark(index, cls) {
      buttons.forEach(function (b, i) {
        b.classList.remove('wrong');
        b.classList.remove('stroke-hit');
        if (index === i) b.classList.add(cls);
      });
    }
    function finish() {
      phase = 'done';
      window.clearTimeout(timer);
      paint(seq.length, -1);
      mark(-1);
      badge.textContent = '拼字完成';
      prompt.textContent = '“' + item.passage + '”共 ' + seq.length + ' 画';
      message.textContent = '笔顺看完啦！';
    }
    function replay(i) {
      if (phase !== 'replay' || document.hidden || (window.SOTV_LESSON && window.SOTV_LESSON.isActive())) return;
      if (i === seq.length) {
        finish();
        onComplete();
        return;
      }
      var name = seq[i].py;
      paint(i + 1, i);
      mark(item.a.indexOf(name), 'stroke-hit');
      prompt.textContent = '第 ' + (i + 1) + ' 笔 · ' + name;
      message.textContent = '伸出手指，跟着写一写';
      timer = window.setTimeout(function () { replay(i + 1); }, 900 + (name.length - 1) * 120);
    }
    function restartReplay() {
      if (phase !== 'replay') return;
      window.clearTimeout(timer);
      paint(0, -1);
      mark(-1);
      badge.textContent = '笔顺回放';
      prompt.textContent = '再看一遍';
      message.textContent = '从第一笔开始';
      if (!document.hidden) timer = window.setTimeout(function () { replay(0); }, 550);
    }
    function choose(index) {
      if (phase !== 'build' || Date.now() < readyAt || !buttons[index]) return;
      readyAt = Date.now() + 330;
      var correct = item.a[index] === seq[step].py;
      if (window.SOTV_KID) window.SOTV_KID.playSfx(correct ? 'right' : 'wrong');
      if (!correct) {
        errors++;
        mark(index, 'wrong');
        paint(step, step);
        message.textContent = errors === 1 ? '看看橙色的这一笔，再试试' : '找一找“' + seq[step].py + '”';
        return;
      }
      errors = 0;
      mark(index, 'stroke-hit');
      step++;
      paint(step, -1);
      if (step < seq.length) { ask(); return; }
      phase = 'replay';
      options.classList.add('replaying');
      prompt.textContent = '拼好啦！';
      message.textContent = '一起看一遍笔顺';
      timer = window.setTimeout(restartReplay, 650);
    }
    document.addEventListener('visibilitychange', restartReplay);
    ask();
    return {
      choose: choose,
      finish: finish,
      locked: function () { return phase !== 'build'; },
      dispose: function () {
        phase = 'disposed';
        window.clearTimeout(timer);
        document.removeEventListener('visibilitychange', restartReplay);
      }
    };
  }
  window.SOTV_STROKES = { mount: mount };
})();
