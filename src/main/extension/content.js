(() => {
  'use strict';
  const controls = globalThis.PlayNowControls;
  let feedback;
  let feedbackTimer;
  let panel;
  let panelTimer;
  let panelHovered = false;
  let panelFrame = 0;

  const findVideo = () => controls.pickVideo(document.querySelectorAll('video'));

  // Returns the host of a closed shadow root, isolated from the page's styles and scripts.
  function createOverlay(css, content) {
    const host = document.createElement('div');
    const style = document.createElement('style');
    // all:initial overrides the browser's own [hidden] rule, so hiding needs an explicit one.
    style.textContent = `:host{all:initial;position:fixed;z-index:2147483647}:host([hidden]){display:none}${css}`;
    host.attachShadow({ mode: 'closed' }).append(style, content);
    return host;
  }

  function mount(host) {
    const parent = document.fullscreenElement || document.documentElement;
    if (host.parentNode !== parent) parent.append(host);
  }

  function hidePanel() {
    panelHovered = false;
    if (panel) panel.host.hidden = true;
  }

  // Restarts the hide countdown; the bar stays visible while the pointer is over it or it has keyboard focus.
  function scheduleHidePanel() {
    clearTimeout(panelTimer);
    if (panelHovered) return;
    panelTimer = setTimeout(() => {
      // :focus-visible leaves out focus from mouse clicks, which must not keep the bar open.
      if (panel?.toggle.parentNode.querySelector(':focus-visible')) scheduleHidePanel();
      else hidePanel();
    }, 2500);
  }

  function setButton(button, text, label) {
    if (button.ariaLabel === label) return;
    button.ariaLabel = label;
    button.textContent = text;
  }

  // Keeps the bar in step with the video, also when the player itself changes the state.
  function updatePanel() {
    const video = panel && findVideo();
    if (!video) return;
    // The toggle shows what it will do next. U+FE0E asks for a plain text glyph instead of an emoji.
    if (video.paused) setButton(panel.toggle, '▶\uFE0E', 'Odtwarzaj');
    else setButton(panel.toggle, '⏸\uFE0E', 'Pauza');
    const speed = controls.formatSpeed(video.playbackRate);
    setButton(panel.speed, speed, `Prędkość ${speed}, zmień`);
  }

  function createPanel() {
    const bar = document.createElement('div');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Sterowanie odtwarzaniem');
    const buttons = {};
    for (const [text, label, message] of [
      ['−1 min', 'Cofnij o 1 minutę', { action: 'seek', seconds: -60 }],
      ['−10 s', 'Cofnij o 10 sekund', { action: 'seek', seconds: -10 }],
      ['', '', { action: 'toggle' }],
      ['+10 s', 'Przewiń o 10 sekund', { action: 'seek', seconds: 10 }],
      ['+1 min', 'Przewiń o 1 minutę', { action: 'seek', seconds: 60 }],
      ['', '', { action: 'speed', step: 1, wrap: true }],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.setAttribute('aria-label', label);
      button.className = message.action;
      buttons[message.action] = button;
      button.addEventListener('click', event => {
        event.stopPropagation();
        scheduleHidePanel();
        void perform(message);
      });
      bar.append(button);
    }
    // Keep clicks and presses from reaching the player underneath.
    for (const type of ['pointerdown', 'mousedown', 'dblclick']) {
      bar.addEventListener(type, event => event.stopPropagation());
    }
    // Enter and Space activate the focused button; the player must not handle them as well.
    for (const type of ['keydown', 'keyup']) {
      bar.addEventListener(type, event => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
    }
    bar.addEventListener('focusout', scheduleHidePanel);
    bar.addEventListener('pointerenter', () => { panelHovered = true; scheduleHidePanel(); });
    bar.addEventListener('pointerleave', () => { panelHovered = false; scheduleHidePanel(); });
    const host = createOverlay(':host{transform:translateX(-50%)}'
      + 'div{display:flex;gap:6px;padding:6px;background:rgba(20,20,28,.8);border-radius:12px}'
      + 'button{font:600 15px system-ui;color:white;background:transparent;border:1px solid #777;border-radius:8px;padding:8px 12px;cursor:pointer}'
      + '.toggle{min-width:52px}.speed{min-width:76px}'
      + 'button:hover,button:focus-visible{background:#3a3a48}', bar);
    return { host, toggle: buttons.toggle, speed: buttons.speed };
  }

  function showPanel(x, y) {
    const video = findVideo();
    const rect = video?.getBoundingClientRect();
    if (!rect || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return;
    panel ??= createPanel();
    updatePanel();
    mount(panel.host);
    panel.host.style.left = `${rect.left + rect.width / 2}px`;
    // Above the player's own bottom control bar.
    panel.host.style.top = `${Math.max(rect.top + 8, rect.bottom - 140)}px`;
    panel.host.hidden = false;
    scheduleHidePanel();
  }

  function createFeedback() {
    const label = document.createElement('div');
    label.setAttribute('role', 'status');
    label.setAttribute('aria-live', 'polite');
    const host = createOverlay(':host{top:100px;right:24px;pointer-events:none}'
      + 'div{font:600 16px system-ui;color:white;background:#20202a;padding:12px 18px;border:1px solid #777;border-radius:10px}', label);
    return { host, label };
  }

  function showFeedback(text) {
    feedback ??= createFeedback();
    mount(feedback.host);
    feedback.label.textContent = text;
    feedback.host.hidden = false;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { feedback.host.hidden = true; }, 1800);
  }

  async function perform(message) {
    const video = findVideo();
    if (!video) return { ok: false, text: 'Najpierw uruchom program w PLAY NOW.' };
    try {
      let text;
      if (message.action === 'seek') {
        const change = controls.seek(video, message.seconds);
        text = `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(0)} s`;
      } else if (message.action === 'toggle') {
        if (video.paused) { await video.play(); text = 'Odtwarzanie'; }
        else { video.pause(); text = 'Pauza'; }
      } else if (message.action === 'speed') {
        const rate = message.rate ?? controls.nextSpeed(video.playbackRate, message.step, message.wrap);
        text = `Prędkość ${controls.formatSpeed(controls.setSpeed(video, rate))}`;
      } else if (message.action === 'status') {
        const state = video.paused ? 'Program jest na pauzie.' : 'Program jest odtwarzany.';
        const speed = video.playbackRate === 1 ? '' : ` Prędkość ${controls.formatSpeed(video.playbackRate)}.`;
        return { ok: true, text: state + speed };
      } else return { ok: false, text: 'Nieznane polecenie.' };
      showFeedback(text);
      return { ok: true, text };
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Nie udało się wykonać polecenia.';
      showFeedback(text);
      return { ok: false, text };
    }
  }

  browser.runtime.onMessage.addListener((message, sender) => {
    if (sender.id !== browser.runtime.id || message?.type !== 'PLAYNOW_CONTROL') return;
    return perform(message);
  });

  document.addEventListener('keydown', event => {
    if (!event.isTrusted || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.composedPath().some(el => el instanceof HTMLElement && (
      el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
    ))) return;
    const seconds = { ArrowLeft: -10, ArrowRight: 10, ArrowDown: -60, ArrowUp: 60 }[event.key];
    // Alt and Shift change the typed character, so these keys are matched by position.
    const message = seconds !== undefined ? { action: 'seek', seconds } : {
      Space: { action: 'toggle' },
      Comma: { action: 'speed', step: -1 },
      Period: { action: 'speed', step: 1 },
    }[event.code];
    if (!message || !findVideo()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void perform(message);
  }, true);

  document.addEventListener('mousemove', event => {
    if (panelFrame) return;
    const { clientX, clientY } = event;
    panelFrame = requestAnimationFrame(() => {
      panelFrame = 0;
      showPanel(clientX, clientY);
    });
  }, { capture: true, passive: true });

  // Media events do not bubble, but they can be captured.
  for (const type of ['play', 'pause', 'ratechange']) document.addEventListener(type, updatePanel, true);

  document.addEventListener('fullscreenchange', hidePanel);
})();
