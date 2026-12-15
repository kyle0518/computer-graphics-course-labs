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
  const keyButtons = [...controls.querySelectorAll('button[data-key]')];
  for (const button of keyButtons) {
    button.addEventListener('click', () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: button.dataset.key }));
    });
  }
  const choices = keyButtons.filter(button => button.dataset.keyGroup);
  if (choices.length) document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const selected = choices.find(button => button.dataset.key === event.key);
    if (!selected) return;
    // Mirror the original lab's selected drawing mode for either input method.
    for (const other of choices) if (other.dataset.keyGroup === selected.dataset.keyGroup) {
      other.setAttribute('aria-pressed', String(other === selected));
    }
  });
  // The readout mirrors the native range input without setting its value.
  for (const chip of document.querySelectorAll('[data-slider-value]')) {
    const slider = document.getElementById(chip.dataset.sliderValue);
    if (!slider) continue;
    const update = () => { chip.value = slider.value + chip.dataset.unit; };
    slider.addEventListener('input', update);
    update();
  }
  controls.hidden = !controls.querySelector('button, input');
});
