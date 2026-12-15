'use strict';

window.addEventListener('load', async () => {
  const canvas = document.getElementById('webgl');
  const error = document.querySelector('[data-original-error]');
  const status = document.querySelector('[data-original-state]');
  const controls = document.querySelector('[data-course-controls]');
  function fail(message) {
    document.body.dataset.originalState = 'unavailable';
    status.textContent = message;
    error.hidden = false;
    controls.hidden = true;
  }
  let gl;
  try { gl = canvas.getContext('webgl2'); } catch { /* Some devices block WebGL. */ }
  if (!gl) {
    fail('此裝置無法啟用 WebGL 2。');
    return;
  }
  canvas.addEventListener('webglcontextlost', () => fail('原版的 WebGL 連線已中斷。請重新整理，或改用其他支援 WebGL 2 的瀏覽器。'));
  try {
    // The final calls the unmodified historical entry point; labs call their faithful ports.
    await window.main();
    if (document.body.dataset.originalState === 'unavailable') return;
    document.body.dataset.originalState = 'ready';
    status.textContent = '原版 WebGL 2 已就緒。';
  } catch (problem) {
    console.warn('Original WebGL demo could not start:', problem);
    fail('原版無法載入。請重新整理，或使用明確標示的替代模式。');
    return;
  }
  const sendKey = key => document.dispatchEvent(new KeyboardEvent('keydown', { key }));
  for (const button of controls.querySelectorAll('button[data-key]')) {
    button.addEventListener('click', () => {
      sendKey(button.dataset.key);
      const group = button.dataset.keyGroup;
      if (group) for (const other of controls.querySelectorAll('[data-key-group="' + group + '"]')) {
        other.setAttribute('aria-pressed', String(other === button));
      }
    });
  }
  // Informational wrappers only; all original controls still work directly.
  for (const [id, name] of Object.entries({
    'Translate-X': 'Translate X', 'Translate-Y': 'Translate Y', Size: 'Overall size',
    jointForFirst: 'First joint', jointForSecond: 'Second joint',
    lengthForLine: 'Line length', jointForClaw: 'Claw angle',
  })) document.getElementById(id)?.setAttribute('aria-label', name);
  controls.hidden = !controls.querySelector('button');
});
