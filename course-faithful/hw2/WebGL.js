'use strict';

// The hierarchy and dimensions reproduce the original crane; setup and draw code are new.
window.main = () => {
  const canvas = document.getElementById('webgl');
  const gpu = CourseLabGPU.open(canvas);
  const box = gpu.shape([-.5,.5, .5,.5, -.5,-.5, .5,-.5], 'TRIANGLE_STRIP');
  const point = gpu.shape([0,.5, -.433,-.25, .433,-.25], 'TRIANGLES');
  const diameter = Array.from({length:360}, (_, i) => {
    const a = Math.PI * (i/360), x = .5 * Math.cos(a), y = .5 * Math.sin(a);
    return [x,y,-x,-y];
  }).flat();
  const joint = gpu.shape(diameter, 'LINES');
  const yellow=[1,.95,.4], orange=[1,.58,.3], blue=[.32,.6,1], mint=[.2,1,.78];
  const values = { x:0, y:0, size:1, shoulder:0, elbow:0, length:0, claw:0 };

  const move = (from,x,y) => new Matrix4(from).translate(x,y,0);
  const scale = (from,x,y) => new Matrix4(from).scale(x,y,0);
  const rotate = (from,angle) => new Matrix4(from).rotate(angle,0,0,1);
  function redraw() {
    gpu.frame();
    const {x,y,size,shoulder,elbow,length,claw} = values;
    const root = scale(move(new Matrix4(),x,y),size,size);
    const stand = move(root,.7,-.2);
    box(scale(stand,.2,1.2),yellow);
    const hinge = move(stand,0,.75);
    joint(scale(hinge,.3,.3),orange);
    const beam = move(rotate(hinge,shoulder),-.65,0);
    box(scale(beam,1,.15),blue);
    const link = move(beam,-.6,0);
    joint(scale(link,.2,.2),orange);
    const segment = move(rotate(link,elbow),0,-.3-length/2);
    box(scale(segment,.05,.4+length),blue);
    const hand = move(segment,0,-.2-length/2);
    joint(scale(hand,.15,.15),mint);
    for (const angle of [45-claw,315+claw]) {
      const finger = move(rotate(hand,angle),0,-.22);
      box(scale(finger,.12,.3),yellow);
      point(scale(rotate(move(finger,0,-.20),180),.25,.25),mint);
    }
  }

  const controls = [
    ['Translate-X','x',n=>n/100], ['Translate-Y','y',n=>n/100], ['Size','size',n=>n*.018+.2],
    ['jointForFirst','shoulder',n=>n], ['jointForSecond','elbow',n=>n],
    ['lengthForLine','length',n=>n/50], ['jointForClaw','claw',n=>n],
  ];
  for (const [id, key, toValue] of controls) {
    const element = document.getElementById(id);
    element.addEventListener('input', () => {
      values[key] = toValue(Number(element.value));
      redraw();
    });
  }
  window.readCraneLab = () => ({ ...values });
  redraw();
};
