import { WIDTH, HEIGHT, TOOLS, MAX_MARKS, clamp, makeMark, makeSpecimen, geometryScene } from '../shared/model.mjs';
import { stage } from '../shared/stage.mjs';

const find = selector => document.querySelector(selector);
const plane = find('[data-stage]');
const status = find('[data-status]');
const size = find('#size'), segments = find('#segments');
const topologyButton = find('[data-topology]');
const undo = find('[data-undo]'), clear = find('[data-clear]');
let marks = makeSpecimen(), tool = 'circle', ink = 'mint', topology = false;
let cursor = [WIDTH / 2, HEIGHT / 2];

const draw = stage({
  container: plane, badge: find('[data-badge]'), explanation: find('[data-unavailable]'),
  onPoint: point => { cursor = point; stamp(); },
});

function render() {
  const { shapes, triangles } = geometryScene(marks, topology, cursor);
  draw(shapes);
  const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's');
  find('[data-count]').textContent = count(marks.length, 'mark') + ' · ' + count(triangles, 'fill triangle');
  undo.disabled = clear.disabled = !marks.length;
}

function stamp() {
  if (marks.length >= MAX_MARKS) {
    status.textContent = 'The board holds ' + MAX_MARKS + ' marks. Undo or clear to add more.';
    return;
  }
  if (plane.dataset.backend === 'none') return;
  const [x, y] = cursor;
  marks.push(makeMark({ x, y, color: ink, type: tool, size: Number(size.value), segments: Number(segments.value) }));
  status.textContent = TOOLS[tool] + ' placed at ' + Math.round(x) + ', ' + Math.round(y) + '.';
  render();
}

plane.addEventListener('keydown', event => {
  const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!event.repeat) stamp();
  } else if (Object.hasOwn(steps, event.key)) {
    event.preventDefault();
    const step = event.shiftKey ? 3 : 16;
    const [dx, dy] = steps[event.key];
    cursor = [clamp(cursor[0] + dx * step, 0, WIDTH), clamp(cursor[1] + dy * step, 0, HEIGHT)];
    render();
  }
});

for (const [key, set] of [['tool', value => {
  tool = value;
  segments.disabled = tool !== 'circle';
}], ['ink', value => { ink = value; }]]) {
  const buttons = [...document.querySelectorAll('[data-' + key + ']')];
  for (const button of buttons) button.onclick = () => {
    set(button.dataset[key]);
    for (const candidate of buttons) candidate.setAttribute('aria-pressed', String(button === candidate));
  };
}

for (const input of [size, segments]) input.oninput = () => {
  find('[data-value="' + input.id + '"]').textContent = input.value;
};

topologyButton.onclick = () => {
  topology = !topology;
  topologyButton.setAttribute('aria-pressed', String(topology));
  render();
};
undo.onclick = () => {
  marks.pop();
  // Keep repeated undo possible; restore focus if the last mark disabled the control.
  render();
  if (undo.disabled) find('[data-sample]').focus();
  status.textContent = 'Last mark removed.';
};
clear.onclick = () => {
  marks = [];
  render();
  plane.focus();
  status.textContent = 'Plane cleared.';
};
find('[data-sample]').onclick = () => {
  marks = makeSpecimen();
  render();
  status.textContent = 'Six specimens loaded.';
};
render();
