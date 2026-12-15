'use strict';

// Board positions are row-major cell IDs. Rendering (WebGL or Canvas) never
// advances the simulation, so the same inputs work at any refresh rate.
const SnakeGame = (() => {
  const size = 11;
  const directions = {
    up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0],
  };
  const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const coords = cell => [cell % size, Math.floor(cell / size)];
  const duration = game => Math.max(115, 380 - game.score * 12);

  function create() {
    const middle = Math.floor(size * size / 2);
    return {
      phase: 'ready', body: [middle, middle - 1, middle - 2], rose: middle + 3,
      direction: 'right', turns: [], score: 0, elapsed: 0,
      autopilot: false, assisted: false, reason: '',
    };
  }

  function toggle(game) {
    if (game.phase === 'lost' || game.phase === 'won') Object.assign(game, create());
    game.phase = game.phase === 'running' ? 'paused' : 'running';
  }

  function turn(game, direction) {
    if (game.phase !== 'running' || game.autopilot || game.turns.length >= 2) return;
    const last = game.turns[game.turns.length - 1] || game.direction;
    if (Object.hasOwn(directions, direction) && direction !== last && direction !== opposite[last]) {
      game.turns.push(direction);
    }
  }

  function assist(game) {
    if (game.phase === 'lost' || game.phase === 'won') return;
    game.autopilot = !game.autopilot;
    game.assisted = true; // Turning the helper off does not restore high-score eligibility.
    game.turns.length = 0;
  }

  function neighbor(cell, direction) {
    const [x, y] = coords(cell);
    const [dx, dy] = directions[direction];
    if (x + dx < 0 || x + dx >= size || y + dy < 0 || y + dy >= size) return -1;
    return cell + dx + dy * size;
  }

  // Keep only the board and intent needed to resume. Never trust scores,
  // timers, drawing state or arbitrary properties from browser storage.
  function snapshot(game) {
    const { body, direction, rose, autopilot, assisted } = game;
    return JSON.stringify({ body, direction, rose, autopilot, assisted });
  }

  function restore(text) {
    let data;
    try { data = JSON.parse(text); } catch { return null; }
    if (!data || !Array.isArray(data.body)) return null;
    const { body, direction, rose, autopilot, assisted } = data;
    const cell = id => Number.isInteger(id) && id >= 0 && id < size * size;
    if (body.length < 3 || body.length >= size * size || !body.every(cell) ||
        new Set(body).size !== body.length || !cell(rose) || body.includes(rose) ||
        typeof direction !== 'string' || !Object.hasOwn(directions, direction) ||
        typeof assisted !== 'boolean' || typeof autopilot !== 'boolean' ||
        (autopilot && !assisted) || neighbor(body[1], direction) !== body[0]) return null;
    for (let i = 1; i < body.length; i++) {
      if (!Object.keys(directions).some(d => neighbor(body[i], d) === body[i - 1])) return null;
    }
    return { ...create(), phase: 'paused', score: body.length - 3,
      body, direction, rose, autopilot, assisted };
  }

  function freeCell(body, random) {
    const occupied = new Set(body);
    const available = [];
    for (let id = 0; id < size * size; id++) {
      if (!occupied.has(id)) available.push(id);
    }
    return available.length ? available[Math.floor(random() * available.length)] : null;
  }

  // Breadth-first search treats the trailing cell as free: it vacates this tick.
  // If the rose is boxed in, take a legal move and try again on the next step.
  function route(game) {
    const seen = new Set(game.body.slice(0, -1));
    const queue = [{ cell: game.body[0], first: null }];
    let escape = null;
    for (let i = 0; i < queue.length; i++) {
      const { cell, first } = queue[i];
      for (const direction of Object.keys(directions)) {
        const next = neighbor(cell, direction);
        if (next < 0 || seen.has(next)) continue;
        if (!escape) escape = direction;
        if (next === game.rose) return first || direction;
        seen.add(next);
        queue.push({ cell: next, first: first || direction });
      }
    }
    return escape || game.direction;
  }

  function step(game, random = Math.random) {
    if (game.phase !== 'running') return;
    game.direction = game.autopilot ? route(game) : (game.turns.shift() || game.direction);
    const next = neighbor(game.body[0], game.direction);
    const growing = next === game.rose;
    const occupied = growing ? game.body : game.body.slice(0, -1);
    if (next < 0 || occupied.includes(next)) {
      game.phase = 'lost';
      game.reason = next < 0 ? 'wall' : 'tail';
      return;
    }
    if (!growing) game.body.pop();
    game.body.unshift(next);
    if (growing) {
      game.score++;
      game.rose = freeCell(game.body, random);
      if (game.rose === null) game.phase = 'won';
    }
  }

  function advance(game, milliseconds, random = Math.random) {
    if (game.phase !== 'running') return;
    game.elapsed += milliseconds;
    while (game.phase === 'running' && game.elapsed >= duration(game)) {
      game.elapsed -= duration(game);
      step(game, random);
    }
  }

  return { size, coords, create, toggle, turn, assist, step, advance, duration, snapshot, restore };
})();

if (typeof module !== 'undefined') module.exports = SnakeGame;
