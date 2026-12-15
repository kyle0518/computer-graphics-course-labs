import { WIDTH, HEIGHT, DEFAULT_POSE, PRESETS, armScene, aim, forward, clamp } from '../shared/model.mjs';
import { stage } from '../shared/stage.mjs';

const find = selector => document.querySelector(selector);
const board = find('[data-stage]');
const status = find('[data-status]');
const bendButton = find('[data-bend]');
const releaseButton = find('[data-release]');
const inputs = [...document.querySelectorAll('input[type=range]')];
let pose = { ...DEFAULT_POSE }, target = null, reach = null, bend = 1;

const draw = stage({
  container: board, badge: find('[data-badge]'), explanation: find('[data-unavailable]'),
  onPoint: point => { target = point; solve(); render(); },
});

function solve() {
  if (!target) return;
  const result = aim(pose, target, bend);
  pose = result.pose;
  reach = result.reach;
}

function render() {
  const { wrist } = forward(pose);
  draw(armScene(pose, target, reach));
  find('[data-coordinates]').textContent = 'Wrist ' + wrist.map(Math.round).join(', ');
  const description = {
    reached: 'Target reached.',
    outer: 'Target is too far. Showing the closest reachable point.',
    inner: 'Target is too close. Showing the closest reachable point.',
  }[reach] || 'Direct pose. Select a point to aim the wrist.';
  if (status.textContent !== description) status.textContent = description;
  bendButton.disabled = releaseButton.disabled = !target;
  for (const input of inputs) {
    const display = Math.round(pose[input.id]);
    input.value = String(display);
    const unit = ['shoulder', 'elbow', 'grip'].includes(input.id) ? '°' : '';
    find('[data-value="' + input.id + '"]').textContent = display + unit;
  }
}

function release() {
  target = null;
  reach = null;
}
function set(next) {
  release();
  pose = { ...next };
  bend = pose.elbow < 0 ? -1 : 1;
  render();
}

inputs.forEach(input => {
  input.oninput = () => {
    if (input.id === 'shoulder' || input.id === 'elbow') release();
    pose[input.id] = Number(input.value);
    if (input.id === 'elbow') bend = pose.elbow < 0 ? -1 : 1;
    if (input.id === 'base' || input.id === 'extension') solve();
    render();
  };
});

board.addEventListener('keydown', event => {
  if (event.key === 'Escape' && target) {
    event.preventDefault();
    release();
    render();
    return;
  }
  const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (!Object.hasOwn(steps, event.key)) return;
  event.preventDefault();
  const [x, y] = target || forward(pose).wrist;
  const [dx, dy] = steps[event.key];
  const step = event.shiftKey ? 3 : 16;
  target = [clamp(x + dx * step, 0, WIDTH), clamp(y + dy * step, 0, HEIGHT)];
  solve();
  render();
});
for (const button of document.querySelectorAll('[data-pose]')) {
  button.onclick = () => set(PRESETS[button.dataset.pose]);
}
bendButton.onclick = () => { bend *= -1; solve(); render(); };
releaseButton.onclick = () => { release(); render(); board.focus(); };
find('[data-reset]').onclick = () => set(DEFAULT_POSE);
render();
