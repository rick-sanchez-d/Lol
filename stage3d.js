import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const HDRI = ''; // optional: URL of an .hdr file

export function makeStage(el) {
  const W = el.clientWidth || 360, H = el.clientHeight || 300;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(W, H);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; el.append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0c16); scene.fog = new THREE.FogExp2(0x0a0c16, .07);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .35;
  if (HDRI) new RGBELoader().load(HDRI, t => { scene.environment = pm.fromEquirectangular(t).texture; t.dispose(); });
  const light = (color, power, x, y, z) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); return l; };
  const key = light(0xffe2c4, 2.6, 3, 5, 4); light(0x6c8cff, .7, -5, 2, 3); light(0x45d8ff, 3, -3, 3, -4); light(0xff4f7a, 3, 3, 3, -4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -.0005;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshStandardMaterial({ color: 0x161a2a, metalness: .6, roughness: .35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, .025, 8, 100), new THREE.MeshBasicMaterial({ color: 0x7a5cff })); ring.rotation.x = Math.PI / 2; scene.add(ring);

  const camera = new THREE.PerspectiveCamera(38, W / H, .1, 60); camera.position.set(0, 1.7, 7);
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  const ssao = new SSAOPass(scene, camera, W, H); ssao.kernelRadius = .25; ssao.minDistance = .001; ssao.maxDistance = .08; composer.addPass(ssao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), .7, .4, .85));
  // Chromatic aberration plus radial blur, driven by "punch"
  const lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, punch: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform float punch;varying vec2 v;
    void main(){vec2 d=v-.5;vec3 c=vec3(0);for(int i=0;i<6;i++){vec2 u=v-d*punch*.012*float(i);
    c+=vec3(texture2D(tDiffuse,u+d*punch*.02).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-d*punch*.02).b);}
    gl_FragColor=vec4(c/6.*(1.-dot(d,d)*.6),1);}` });
  composer.addPass(lens); composer.addPass(new OutputPass());

  const fx = [];
  const add = (obj, life, step) => { scene.add(obj); fx.push({ obj, life, max: life, step }); };
  const glowMat = color => new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  function burst(at, color, count = 70, speed = 4, gravity = 7, size = .06) {
    const pos = new Float32Array(count * 3), vel = [];
    for (let i = 0; i < count; i++) { at.toArray(pos, i * 3); vel.push(new THREE.Vector3().randomDirection().multiplyScalar(speed * (.3 + Math.random()))); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    add(new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(color).multiplyScalar(2), size, transparent: true, depthWrite: false })), .6, (dt, k) => {
      vel.forEach((v, i) => { v.y -= gravity * dt; pos[i * 3] += v.x * dt; pos[i * 3 + 1] = Math.max(.02, pos[i * 3 + 1] + v.y * dt); pos[i * 3 + 2] += v.z * dt; });
      g.attributes.position.needsUpdate = true;
    });
  }
  function shockwave(at, color) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.18, .24, 48), glowMat(color)); m.position.copy(at);
    add(m, .4, (dt, k) => m.scale.setScalar(1 + (1 - k) * 7));
  }
  // Ribbon between elbow and fist over the last 12 frames
  function trail(f) {
    const n = 12, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), past = [];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex([...Array(n - 1).keys()].flatMap(i => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]));
    const m = new THREE.Mesh(g, glowMat(f.color)); m.material.opacity = .45; m.frustumCulled = false;
    add(m, .55, () => {
      if (!f.hand || !f.elbow) return;
      past.unshift([f.hand.getWorldPosition(new THREE.Vector3()), f.elbow.getWorldPosition(new THREE.Vector3())]); past.length = Math.min(past.length, n);
      for (let i = 0; i < n; i++) { const [a, b] = past[Math.min(i, past.length - 1)]; a.toArray(pos, i * 6); a.clone().lerp(b, .7 * (1 - i / n)).toArray(pos, i * 6 + 3); }
      g.attributes.position.needsUpdate = true;
    });
  }
  let shake = 0; const look = new THREE.Vector3(0, 1.1, 0), eye = camera.position.clone();
  function frame(dt, a, b) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i]; e.life -= dt; const k = Math.max(0, e.life / e.max); e.step(dt, k);
      if (e.obj.material.opacity > k) e.obj.material.opacity = k;
      if (!k) { scene.remove(e.obj); e.obj.geometry.dispose(); e.obj.material.dispose(); fx.splice(i, 1); }
    }
    // Camera follows the midpoint and pulls back as the gap grows; narrow screens stand farther
    const mid = (a.root.position.x + b.root.position.x) / 2, gap = Math.abs(a.root.position.x - b.root.position.x);
    const dist = (2.6 + gap * 1.05) * Math.max(1, 1.25 / camera.aspect), s = 1 - Math.exp(-dt * 4);
    eye.lerp(new THREE.Vector3(mid * .8, 1.35 + gap * .1, dist), s); look.lerp(new THREE.Vector3(mid, 1.05, 0), s);
    shake *= Math.exp(-dt * 8); lens.uniforms.punch.value *= Math.exp(-dt * 7);
    camera.position.copy(eye).add(new THREE.Vector3().randomDirection().multiplyScalar(shake)); camera.lookAt(look);
    composer.render();
  }
  const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w) return; renderer.setSize(w, h); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(el);
  return { scene, frame, burst, shockwave, trail, jolt: n => { shake = .12 * n; lens.uniforms.punch.value = n; } };
}
