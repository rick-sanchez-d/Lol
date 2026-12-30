import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const V = THREE.Vector3;

// Built-in jointed fighter, used when no GLB is found
function mannequin(color) {
  const armor = new THREE.MeshStandardMaterial({ color, metalness: .9, roughness: .28 });
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xb98265, roughness: .5, clearcoat: .5, clearcoatRoughness: .35 });
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 4 });
  const root = new THREE.Group();
  const bone = (name, parent, x, y) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, 0); parent.add(b); return b; };
  const part = (b, r, len, mat, y = -len / 2) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), mat); m.position.y = y; m.castShadow = m.receiveShadow = true; b.add(m); return m; };
  const hips = bone('hips', root, 0, 1), spine = bone('spine', hips, 0, .08), chest = bone('chest', spine, 0, .27), head = bone('head', chest, 0, .36);
  part(hips, .15, .08, armor, 0); part(spine, .14, .2, skin, .1); part(chest, .23, .16, armor, .08); part(head, .12, .07, skin, .02);
  part(chest, .045, .01, glow, .1).position.z = .21;
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    const arm = bone('arm' + s, chest, .31 * x, .2), fore = bone('fore' + s, arm, 0, -.32), hand = bone('hand' + s, fore, 0, -.3);
    part(arm, .085, .24, skin); part(arm, .12, .03, armor, 0); part(fore, .075, .22, armor); part(hand, .085, .03, glow, 0);
    const leg = bone('leg' + s, hips, .13 * x, -.05), shin = bone('shin' + s, leg, 0, -.45);
    part(leg, .105, .34, armor); part(shin, .085, .35, armor); part(shin, .07, .12, skin, -.43).rotation.x = Math.PI / 2;
  }
  return root;
}

// Poses are bone rotations in degrees. Anything not listed stays at zero.
const G = { spine: [8, 0, 0], armL: [-40, 0, 12], foreL: [-105, 0, 0], armR: [-25, 0, -12], foreR: [-115, 0, 0], legL: [-22, 0, 6], shinL: [28, 0, 0], legR: [15, 0, -6], shinR: [18, 0, 0] };
const P = o => ({ ...G, ...o });
const jab = P({ spine: [10, -25, 0], armL: [-90, 0, 0], foreL: [-5, 0, 0] });
const cross = P({ spine: [18, 40, 0], armR: [-95, 0, 0], foreR: [0, 0, 0] });
const CLIPS = {
  idle: [[0, G], [.7, P({ spine: [13, 0, 0] })], [1.4, G]],
  light: [[0, G], [.14, jab], [.24, G], [.34, cross], [.62, G]],
  heavy: [[0, G], [.22, P({ spine: [-8, -45, 0], armR: [20, 0, -40] })], [.32, cross], [.5, cross], [.8, G]],
  kick: [[0, G], [.2, P({ legR: [-60, 0, 0], shinR: [100, 0, 0] })], [.32, P({ spine: [-22, 0, 0], legR: [-105, 0, 0], shinR: [5, 0, 0] })], [.5, P({ legR: [-80, 0, 0] })], [.8, G]],
  block: [[0, G], [.15, P({ armL: [-75, 0, -25], armR: [-75, 0, 25], foreL: [-125, 0, 0], foreR: [-125, 0, 0] })], [.7, G]],
  hurt: [[0, G], [.08, P({ spine: [-28, 15, 0], head: [-30, 0, 0] })], [.45, G]],
  down: [[0, G], [.2, P({ spine: [-35, 0, 0] })], [.65, P({ hips: [-90, 0, 0], armL: [0, 0, 70], armR: [0, 0, -70] }), .18]]
};
function clip(name, frames) {
  const names = ['hips', 'spine', 'chest', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR'], times = frames.map(f => f[0]);
  const tracks = names.map(n => new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, frames.flatMap(f => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(f[1][n] || [0, 0, 0]).map(THREE.MathUtils.degToRad))).toArray())));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, frames.flatMap(f => [0, f[2] ?? 1, 0])));
  return new THREE.AnimationClip(name, -1, tracks);
}

export async function makeFighter(url, color, side) {
  let model, clips;
  try { const g = await new GLTFLoader().loadAsync(url); model = g.scene; clips = g.animations; model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); }
  catch { model = mannequin(color); clips = Object.entries(CLIPS).map(([n, f]) => clip(n, f)); }
  const root = new THREE.Group(); root.add(model);
  root.position.x = home(side); root.rotation.y = -side * Math.PI / 2;
  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const n of Object.keys(CLIPS)) { const c = clips.find(c => c.name.toLowerCase().includes(n)) || clips[0]; if (c) actions[n] = mixer.clipAction(n === 'idle' ? c : c.clone()); }
  let now;
  const play = name => {
    const next = actions[name]; if (!next || (name === 'idle' && now === next)) return;
    next.reset().setLoop(name === 'idle' ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); next.clampWhenFinished = true; next.play();
    if (now && now !== next) now.crossFadeTo(next, .12, false);
    now = next;
  };
  mixer.addEventListener('finished', e => { if (e.action !== actions.down) play('idle'); });
  play('idle');
  // Accepts built-in names or Mixamo names
  const find = (...n) => { let hit; model.traverse(o => { if (!hit && n.some(x => o.name.endsWith(x))) hit = o; }); return hit; };
  return { root, mixer, play, side, color, goal: home(side), hand: find('handR', 'RightHand'), elbow: find('foreR', 'RightForeArm') };
}
export const home = side => side * 1.7;
