// Emberfall Vale — keyboard + mouse input. Tracks held keys, the mouse
// position in canvas coordinates, click edges and one-shot key presses.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    clicked: false,
    clickX: 0,
    clickY: 0,
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (!event.repeat) input.pressed.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    input.keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPos(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPos(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.mouseDown = true;
    input.clicked = true;
    input.clickX = p.x;
    input.clickY = p.y;
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });

  input.axis = function axis() {
    let x = 0;
    let y = 0;
    if (input.keys.has('a') || input.keys.has('ArrowLeft')) x -= 1;
    if (input.keys.has('d') || input.keys.has('ArrowRight')) x += 1;
    if (input.keys.has('w') || input.keys.has('ArrowUp')) y -= 1;
    if (input.keys.has('s') || input.keys.has('ArrowDown')) y += 1;
    return { x, y };
  };
  input.isSprinting = function isSprinting() {
    return input.keys.has('Shift') && input.axis().x !== 0 || input.keys.has('Shift') && input.axis().y !== 0;
  };
  input.consumePress = function consumePress(key) {
    if (input.pressed.has(key)) { input.pressed.delete(key); return true; }
    return false;
  };
  input.consumeClick = function consumeClick() {
    if (input.clicked) { input.clicked = false; return { x: input.clickX, y: input.clickY }; }
    return null;
  };
  input.endFrame = function endFrame() {
    input.pressed.clear();
    input.clicked = false;
  };
  return input;
}
