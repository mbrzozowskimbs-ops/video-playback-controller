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
    if (panel) panel.hidden = true;
  }

  // Restarts the hide countdown; the bar stays visible while the pointer is over it.
  function scheduleHidePanel() {
    clearTimeout(panelTimer);
    if (!panelHovered) panelTimer = setTimeout(hidePanel, 2500);
  }

  function createPanel() {
    const bar = document.createElement('div');
    for (const [label, message] of [
      ['−1 min', { action: 'seek', seconds: -60 }],
      ['−10 s', { action: 'seek', seconds: -10 }],
      ['⏯', { action: 'toggle' }],
      ['+10 s', { action: 'seek', seconds: 10 }],
      ['+1 min', { action: 'seek', seconds: 60 }],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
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
    bar.addEventListener('pointerenter', () => { panelHovered = true; scheduleHidePanel(); });
    bar.addEventListener('pointerleave', () => { panelHovered = false; scheduleHidePanel(); });
    return createOverlay(':host{transform:translateX(-50%)}'
      + 'div{display:flex;gap:6px;padding:6px;background:rgba(20,20,28,.8);border-radius:12px}'
      + 'button{font:600 15px system-ui;color:white;background:transparent;border:1px solid #777;border-radius:8px;padding:8px 12px;cursor:pointer}'
      + 'button:hover,button:focus-visible{background:#3a3a48}', bar);
  }

  function showPanel(x, y) {
    const video = findVideo();
    const rect = video?.getBoundingClientRect();
    if (!rect || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return;
    panel ??= createPanel();
    mount(panel);
    panel.style.left = `${rect.left + rect.width / 2}px`;
    // Above the player's own bottom control bar.
    panel.style.top = `${Math.max(rect.top + 8, rect.bottom - 140)}px`;
    panel.hidden = false;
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
      } else if (message.action === 'status') {
        return { ok: true, text: video.paused ? 'Program jest na pauzie.' : 'Program jest odtwarzany.' };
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
    if (seconds === undefined && event.code !== 'Space') return;
    if (!findVideo()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void perform(seconds === undefined ? { action: 'toggle' } : { action: 'seek', seconds });
  }, true);

  document.addEventListener('mousemove', event => {
    if (panelFrame) return;
    const { clientX, clientY } = event;
    panelFrame = requestAnimationFrame(() => {
      panelFrame = 0;
      showPanel(clientX, clientY);
    });
  }, { capture: true, passive: true });

  document.addEventListener('fullscreenchange', hidePanel);
})();
