// Keyboard + mouse -> one actions object per frame. `*P` fields are edge-triggered
// (pressed this frame); the rest are held state. P1-2: main.js clears actions the frame
// the screen changes, so a key never leaks into the next screen.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mx = 640, my = 360, mouseDown = false, rightDown = false, wheel = 0;
  let click = null;
  const onKey = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    mx = (e.clientX - r.left) * 1280 / r.width;
    my = (e.clientY - r.top) * 720 / r.height;
  };
  const onDown = (e) => {
    onMove(e);
    if (e.button === 0) { mouseDown = true; click = { x: mx, y: my }; }
    if (e.button === 2) { rightDown = true; pressed.add('MouseRight'); }
  };
  const onUp = (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) rightDown = false; };
  const onWheel = (e) => { wheel += e.deltaY > 0 ? 1 : -1; };
  const onCtx = (e) => e.preventDefault();
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mousedown', onDown);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('contextmenu', onCtx);

  function takeActions() {
    const k = (c) => keys.has(c);
    const p = (c) => pressed.has(c);
    const a = {
      up: k('KeyW') || k('ArrowUp'), down: k('KeyS') || k('ArrowDown'),
      left: k('KeyA') || k('ArrowLeft'), right: k('KeyD') || k('ArrowRight'),
      sprint: k('ShiftLeft') || k('ShiftRight'),
      attack: mouseDown || k('Space'),
      mx, my,
      interactP: p('KeyE'), useP: p('KeyQ') || p('MouseRight'),
      slot1P: p('Digit1'), slot2P: p('Digit2'), slot3P: p('Digit3'),
      mapP: p('KeyM'), pauseP: p('Escape') || p('KeyP'),
      confirmP: p('Enter') || p('Space') || !!click,
      restartP: p('KeyR'), titleP: p('KeyT'),
      buy1P: p('Digit1'), buy2P: p('Digit2'), buy3P: p('Digit3'),
      clickP: !!click, clickX: click ? click.x : 0, clickY: click ? click.y : 0,
    };
    if (wheel !== 0) { a.wheel = wheel; wheel = 0; }
    pressed.clear();
    click = null;
    return a;
  }
  return { takeActions };
}
