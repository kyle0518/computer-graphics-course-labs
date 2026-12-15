// Keep the authored camera positions and base look vectors. Drag changes only
// yaw about the vertical axis and pitch about the camera's horizontal axis.
const finalLookSensitivity = 100; // degrees for one displayed canvas width/height
const finalMaxPitch = 89;
const finalRadians = Math.PI / 180;

function finalBasePitch([x, y, z]) {
  return Math.atan2(y, Math.hypot(x, z)) / finalRadians;
}

function finalDragAngles(base, yaw, pitch, dx, dy, width, height) {
  const nextYaw = yaw + finalLookSensitivity * dx / width;
  const basePitch = finalBasePitch(base);
  const elevation = basePitch + pitch - finalLookSensitivity * dy / height;
  return {
    yaw: ((nextYaw + 180) % 360 + 360) % 360 - 180,
    pitch: Math.max(-finalMaxPitch, Math.min(finalMaxPitch, elevation)) - basePitch,
  };
}

function finalCameraDirection(base, yaw, pitch) {
  if (yaw === 0 && pitch === 0) return base; // exact authored initial frame
  const [x, y, z] = base;
  const magnitude = Math.hypot(x, y, z);
  const heading = Math.atan2(x, -z) + yaw * finalRadians;
  const elevation = (finalBasePitch(base) + pitch) * finalRadians;
  const horizontal = magnitude * Math.cos(elevation);
  return [horizontal * Math.sin(heading), magnitude * Math.sin(elevation), -horizontal * Math.cos(heading)];
}

function bindFinalCameraDrag(surface, moveCamera) {
  let active = null;

  function stop() {
    if (active === null) return;
    const id = active.id;
    active = null;
    if (surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
  }

  surface.addEventListener('pointerdown', event => {
    if (active !== null || event.button !== 0 || event.isPrimary === false) return;
    const bounds = surface.getBoundingClientRect();
    if (!(bounds.width > 0 && bounds.height > 0)) return;
    active = {id: event.pointerId, x: event.clientX, y: event.clientY,
      width: bounds.width, height: bounds.height};
    surface.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  surface.addEventListener('pointermove', event => {
    if (active === null || event.pointerId !== active.id) return;
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
      stop(); // do not keep turning if a mouse release was lost
      return;
    }
    const dx = event.clientX - active.x, dy = event.clientY - active.y;
    active.x = event.clientX;
    active.y = event.clientY;
    if (dx || dy) moveCamera(dx, dy, active.width, active.height);
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface.addEventListener(type, event => {
      if (active !== null && event.pointerId === active.id) stop();
    });
  }
  return stop;
}
