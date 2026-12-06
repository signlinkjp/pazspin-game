// PAZSPIN opening: seven PAZPY run in, hop, and flip into the PAZSPIN title.
// Self-contained overlay: no game state is touched, and every step is skippable.

const ROLES = [
  { letter: 'P', x: 0, y: 0, color: '#1f8bff', side: 'left' },
  { letter: 'A', x: 33.333, y: 0, color: '#5ec22c', side: 'left' },
  { letter: 'Z', x: 66.667, y: 0, color: '#ff3f95', side: 'back' },
  { letter: 'S', x: 100, y: 0, color: '#ff2f2f', side: 'back' },
  { letter: 'P', x: 0, y: 100, color: '#a440ff', side: 'back' },
  { letter: 'I', x: 33.333, y: 100, color: '#ffc21f', side: 'right' },
  { letter: 'N', x: 66.667, y: 100, color: '#1ec8e8', side: 'right' },
];

// Timeline (ms) — about 1.9s in total, then the home screen is already underneath.
const T = {
  hop: 560,
  flipFirst: 780,
  flipStep: 92,
  subtitle: 1350,
  fade: 1880,
  remove: 2140,
};

function build(onDone) {
  const root = document.createElement('div');
  root.id = 'intro';
  root.className = 'intro';
  root.setAttribute('role', 'presentation');

  const inner = document.createElement('div');
  inner.className = 'intro-inner';
  const row = document.createElement('div');
  row.className = 'intro-row';
  row.setAttribute('aria-hidden', 'true');

  ROLES.forEach((role, i) => {
    const cell = document.createElement('div');
    cell.className = `intro-cell from-${role.side}`;
    cell.dataset.side = role.side;
    const face = document.createElement('div');
    face.className = 'intro-face intro-char';
    face.style.setProperty('--x', role.x + '%');
    face.style.setProperty('--y', role.y + '%');
    const letter = document.createElement('div');
    letter.className = 'intro-face intro-letter';
    letter.style.setProperty('--c', role.color);
    letter.setAttribute('data-letter', role.letter);
    const outline = document.createElement('span');
    outline.className = 'intro-outline';
    outline.textContent = role.letter;
    const fill = document.createElement('span');
    fill.className = 'intro-fill';
    fill.textContent = role.letter;
    letter.append(outline, fill);
    cell.append(face, letter);
    cell.style.transitionDelay = `${i * 45}ms`;
    row.append(cell);
  });

  const sub = document.createElement('div');
  sub.className = 'intro-sub';
  sub.innerHTML = '<span class="intro-star">★</span><b>PUZZLE SPIN</b><span class="intro-star">★</span>';

  inner.append(row, sub);
  root.append(inner);
  document.body.append(root);
  return { root, cells: [...row.querySelectorAll('.intro-cell')], sub };
}

export function playIntro({ reduce = false, onDone = null } = {}) {
  if (document.getElementById('intro')) return;
  const prefersReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const quiet = reduce || prefersReduced || document.body.classList.contains('reduced');

  const timers = [];
  let finished = false;
  const { root, cells, sub } = build();

  const cleanup = () => {
    timers.forEach(clearTimeout);
    timers.length = 0;
    root.classList.add('gone');
    if (typeof onDone === 'function') onDone();
    // The node is removed after the fade, on a timer of its own so cleanup()
    // cancelling the timeline cannot cancel the removal as well.
    setTimeout(remove, 300);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    timers.length = 0;
    cells.forEach((cell) => {
      cell.style.transitionDelay = '0ms';
      cell.classList.add('in', 'flipped');
    });
    sub.classList.add('show');
    root.style.pointerEvents = 'none';
    timers.push(setTimeout(cleanup, 120));
  };

  const remove = () => {
    root.remove();
    document.body.classList.remove('intro-on');
  };

  document.body.classList.add('intro-on');

  if (quiet) {
    // Reduce motion: no run-in, no flip — the finished title appears, then fades.
    cells.forEach((cell) => cell.classList.add('in', 'flipped'));
    sub.classList.add('show');
    timers.push(setTimeout(cleanup, 260));
  } else {
    timers.push(setTimeout(() => cells.forEach((cell, i) => {
      cell.style.transitionDelay = `${i * 45}ms`;
      cell.classList.add('in');
    }), 20));
    timers.push(setTimeout(() => cells.forEach((cell, i) => {
      cell.style.animationDelay = `${i * 26}ms`;
      cell.classList.add('hop');
    }), T.hop));
    cells.forEach((cell, i) => {
      timers.push(setTimeout(() => cell.classList.add('flipped'), T.flipFirst + i * T.flipStep));
    });
    timers.push(setTimeout(() => sub.classList.add('show'), T.subtitle));
    timers.push(setTimeout(cleanup, T.fade));
  }

  // Any tap, click or key skips straight to the finished title.
  root.addEventListener('pointerdown', finish, { passive: true });
  root.addEventListener('click', finish);
  const onKey = (event) => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') finish();
  };
  window.addEventListener('keydown', onKey);
  timers.push(setTimeout(() => window.removeEventListener('keydown', onKey), 6000));

  return { finish };
}
