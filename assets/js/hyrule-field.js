// Hyrule-ish meadow for hailsong.github.io
// Original scene: wind-swept grass, distant castle, and a rider (Hail, wearing an HMD) who gallops by on click.
import * as THREE from 'three';

const canvas = document.getElementById('field');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('no-webgl');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const PALETTE = {
  skyTop: new THREE.Color('#ffffff'),
  skyHorizon: new THREE.Color('#eef2ea'),
  sunGlow: new THREE.Color('#f6e7bf'),
  fog: new THREE.Color('#e9eee5'),
  grassBase: new THREE.Color('#2f5a37'),
  grassMid: new THREE.Color('#5e8a45'),
  grassTip: new THREE.Color('#b7c66b'),
  gold: new THREE.Color('#c9a24a'),
  ground: new THREE.Color('#567f40'),
};

const scene = new THREE.Scene();
const FOG_DENSITY = 0.0085;
scene.fog = new THREE.FogExp2(PALETTE.fog, FOG_DENSITY);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1200);
const EYE = 1.65;
camera.position.set(0, EYE, 0);

const SUN_DIR = new THREE.Vector3(-0.35, 0.16, -1).normalize();

// ---------------------------------------------------------------- ground height (shared JS/GLSL)
function groundH(x, z) {
  return 0.45 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038) +
         0.22 * Math.sin(x * 0.11 + z * 0.07) +
         0.12 * Math.cos(x * 0.23 - z * 0.19);
}
const GROUND_GLSL = `
float groundH(vec2 p){
  return 0.45*sin(p.x*0.045+1.3)*cos(p.y*0.038)
       + 0.22*sin(p.x*0.11+p.y*0.07)
       + 0.12*cos(p.x*0.23-p.y*0.19);
}`;
const NOISE_GLSL = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y);
}`;

// ---------------------------------------------------------------- sky
{
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: PALETTE.skyTop }, horizon: { value: PALETTE.skyHorizon },
      glow: { value: PALETTE.sunGlow }, sunDir: { value: SUN_DIR },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top, horizon, glow, sunDir; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 c = mix(horizon, top, smoothstep(0.0, 0.32, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c = mix(c, glow, pow(s, 18.0)*0.55 + pow(s, 3.0)*0.12);
        c += vec3(1.0,0.98,0.92)*pow(s, 400.0)*0.6;
        gl_FragColor = vec4(c,1.0);
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
}

// soft clouds (canvas texture sprites)
function cloudTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = 50 + Math.random() * 156, y = 64 + (Math.random() - 0.5) * 30, r = 22 + Math.random() * 30;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const clouds = [];
{
  const tex = cloudTexture();
  for (let i = 0; i < 7; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
    const s = new THREE.Sprite(m);
    s.position.set(-260 + i * 90 + Math.random() * 40, 70 + Math.random() * 60, -420 - Math.random() * 120);
    s.scale.set(180 + Math.random() * 80, 60 + Math.random() * 25, 1);
    scene.add(s); clouds.push(s);
  }
}

// ---------------------------------------------------------------- lights
scene.add(new THREE.HemisphereLight(0xffffff, 0x4f6f3e, 1.25));
const sun = new THREE.DirectionalLight(0xfff1d6, 1.6);
sun.position.copy(SUN_DIR).multiplyScalar(-1).add(new THREE.Vector3(0, 0.9, 0)).multiplyScalar(50);
sun.position.set(30, 40, 20);
scene.add(sun);

// ---------------------------------------------------------------- ground
{
  const geo = new THREE.PlaneGeometry(900, 900, 220, 220);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = 0.5 + 0.5 * Math.sin(x * 0.07) * Math.cos(z * 0.05);
    c.copy(PALETTE.ground).lerp(PALETTE.grassMid, 0.35 + n * 0.45);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.position.z = -300;
  // keep groundH consistent with the shifted mesh: recompute with offset
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), zLocal = pos.getZ(i), z = zLocal - 300;
    let y = groundH(x, z);
    const far = Math.max(0, -z - 90) / 200;
    y += Math.min(far * far, 1.0) * (8 * Math.sin(x * 0.012 + 0.6) + 5 * Math.cos(x * 0.031) + 6);
    pos.setY(i, y);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  scene.add(ground);
}

// ---------------------------------------------------------------- distant mountain ridges (aerial perspective)
function ridge(z, height, color, seed, opacity = 1) {
  const pts = [];
  const W = 1400, N = 90;
  for (let i = 0; i <= N; i++) {
    const x = -W / 2 + (W * i) / N;
    const r = Math.sin(i * 0.31 + seed) * 0.5 + Math.sin(i * 0.77 + seed * 2) * 0.3 + Math.sin(i * 1.9 + seed * 3) * 0.12;
    pts.push(new THREE.Vector2(x, Math.max(2, height * (0.55 + r * 0.6))));
  }
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, -20);
  pts.forEach(p => shape.lineTo(p.x, p.y));
  shape.lineTo(W / 2, -20); shape.lineTo(-W / 2, -20);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color, fog: false, transparent: opacity < 1, opacity, depthWrite: true }));
  m.position.set(0, 0, z);
  scene.add(m);
}
ridge(-700, 70, new THREE.Color('#dfe6e2'), 1.0);
ridge(-600, 46, new THREE.Color('#d3ded6'), 4.2);
ridge(-520, 26, new THREE.Color('#c8d6c8'), 7.7);

// ---------------------------------------------------------------- castle (original design)
function buildCastle() {
  const g = new THREE.Group();
  const stone = new THREE.MeshLambertMaterial({ color: '#e6e8df', emissive: new THREE.Color('#9aa69c'), emissiveIntensity: 0.45, fog: false });
  const stoneDark = new THREE.MeshLambertMaterial({ color: '#d6dbd1', emissive: new THREE.Color('#9aa69c'), emissiveIntensity: 0.4, fog: false });
  const roof = new THREE.MeshLambertMaterial({ color: '#93a6aa', emissive: new THREE.Color('#7f9196'), emissiveIntensity: 0.35, fog: false });
  const goldM = new THREE.MeshLambertMaterial({ color: PALETTE.gold, emissive: new THREE.Color('#3a2a05'), fog: false });

  const tips = [];
  const tower = (x, z, r, h, roofH, mat = stone) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 14), mat);
    t.position.set(x, h / 2, z); g.add(t);
    // crenellation ring
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.18, h * 0.06, 14), stoneDark);
    ring.position.set(x, h, z); g.add(ring);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 1.25, roofH, 14), roof);
    cone.position.set(x, h + roofH / 2 + h * 0.03, z); g.add(cone);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.12, roofH * 0.35, 6), goldM);
    tip.position.set(x, h + roofH + roofH * 0.15, z); g.add(tip);
    tips.push(tip);
  };
  const wall = (x1, z1, x2, z2, h, th = 1.6) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const w = new THREE.Mesh(new THREE.BoxGeometry(len, h, th), stone);
    w.position.set((x1 + x2) / 2, h / 2, (z1 + z2) / 2);
    w.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    g.add(w);
    // merlons
    const n = Math.floor(len / 2.2);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, th * 1.05), stoneDark);
      m.position.set(x1 + (x2 - x1) * t, h + 0.5, z1 + (z2 - z1) * t);
      m.rotation.y = w.rotation.y; g.add(m);
    }
  };
  // outer curtain wall
  const R = 22;
  const corners = [[-R, R * 0.6], [R, R * 0.6], [R * 0.8, -R * 0.7], [-R * 0.8, -R * 0.7]];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    wall(a[0], a[1], b[0], b[1], 8);
    tower(a[0], a[1], 2.6, 12, 6);
  }
  // gatehouse
  const gate = new THREE.Mesh(new THREE.BoxGeometry(8, 11, 4), stone);
  gate.position.set(0, 5.5, R * 0.6 + 0.5); g.add(gate);
  // inner keep: stepped mass
  const keep1 = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 14), stone); keep1.position.set(0, 8, -2); g.add(keep1);
  const keep2 = new THREE.Mesh(new THREE.BoxGeometry(13, 10, 9), stoneDark); keep2.position.set(-1, 21, -3); g.add(keep2);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(12, 4, 9.2), roof); hall.position.set(-1, 27.5, -3); hall.scale.set(1, 1, 1); g.add(hall);
  // gabled roof
  const gable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 6.2, 5, 4, 1), roof);
  gable.rotation.y = Math.PI / 4; gable.scale.set(1.35, 1, 1); gable.position.set(-1, 31.5, -3); g.add(gable);
  // keep towers
  tower(-9, 4, 2.2, 22, 8);
  tower(9, 4, 2.2, 20, 7);
  tower(8, -9, 2.0, 26, 9);
  tower(-8, -9, 1.8, 24, 8);
  // great spire
  tower(3.5, -1, 3.0, 40, 16, stone);
  tower(-5, -4, 1.5, 33, 8);
  // flags
  const flagMat = new THREE.MeshLambertMaterial({ color: '#3d6b48', side: THREE.DoubleSide, fog: false });
  const flags = [];
  [[3.5, 40 + 16 + 3, -1], [8, 26 + 9 + 2, -9]].forEach(([x, y, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4, 5), goldM);
    pole.position.set(x, y, z); g.add(pole);
    const fg = new THREE.PlaneGeometry(3.2, 1.6, 8, 1); fg.translate(1.6, 0, 0);
    const f = new THREE.Mesh(fg, flagMat); f.position.set(x, y + 1.2, z); g.add(f);
    flags.push(f);
  });
  g.userData.flags = flags;
  g.userData.tips = tips;
  return g;
}
const castle = buildCastle();
const CASTLE_X = isSmall ? 30 : 44;
{
  // hill under the castle
  const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: '#557f44' }));
  hill.scale.set(95, 16, 70);
  hill.position.set(CASTLE_X, -2, -250);
  scene.add(hill);
  castle.position.set(CASTLE_X, 12.5, -250);
  castle.rotation.y = -0.35;
  castle.scale.setScalar(1.05);
  scene.add(castle);
}

// ---------------------------------------------------------------- trees
{
  const trunkM = new THREE.MeshLambertMaterial({ color: '#6b5036' });
  const leafM = new THREE.MeshLambertMaterial({ color: '#3f6b38', flatShading: true });
  const leafM2 = new THREE.MeshLambertMaterial({ color: '#557d3c', flatShading: true });
  const spots = [[30, -62, 1.1], [37, -70, 0.8], [-75, -125, 1.4], [86, -135, 1.3], [-46, -185, 1.2], [-120, -95, 1.6], [12, -110, 0.6]];
  spots.forEach(([x, z, s], i) => {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 4, 6), trunkM); trunk.position.y = 2; t.add(trunk);
    const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.8, 1), i % 2 ? leafM : leafM2); c1.position.set(0, 5.4, 0); c1.scale.set(1.15, 0.9, 1.1); t.add(c1);
    const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), leafM2); c2.position.set(1.3, 4.6, 0.6); t.add(c2);
    t.position.set(x, groundH(x, z) - 0.2, z); t.scale.setScalar(s * 1.6);
    scene.add(t);
  });
}

// ---------------------------------------------------------------- grass (instanced, wrapping tile around camera)
const TILE = isSmall ? 34 : 46;
const BLADES = reduceMotion ? 26000 : (isSmall ? 34000 : 90000);
const grassUniforms = {
  uTime: { value: 0 },
  uCam: { value: new THREE.Vector3() },
  uTile: { value: TILE },
  uWind: { value: reduceMotion ? 0.25 : 1.0 },
  uBase: { value: PALETTE.grassBase }, uMid: { value: PALETTE.grassMid }, uTip: { value: PALETTE.grassTip },
  uGold: { value: PALETTE.gold },
  uFogColor: { value: PALETTE.fog }, uFogDensity: { value: FOG_DENSITY },
  uTrail: { value: Array.from({ length: 20 }, () => new THREE.Vector4(9999, 9999, 0, 0)) },
};
{
  const blade = new THREE.PlaneGeometry(1, 1, 1, 5);
  blade.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = blade.index;
  geo.setAttribute('position', blade.attributes.position);
  geo.setAttribute('uv', blade.attributes.uv);
  const off = new Float32Array(BLADES * 4);
  const scl = new Float32Array(BLADES * 2);
  for (let i = 0; i < BLADES; i++) {
    off[i * 4] = (Math.random() - 0.5) * TILE;
    off[i * 4 + 1] = (Math.random() - 0.5) * TILE;
    off[i * 4 + 2] = Math.random() * Math.PI;
    off[i * 4 + 3] = Math.random();
    scl[i * 2] = 0.45 + Math.random() * 0.6;
    scl[i * 2 + 1] = 0.05 + Math.random() * 0.05;
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 4));
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scl, 2));
  geo.instanceCount = BLADES;

  const mat = new THREE.ShaderMaterial({
    uniforms: grassUniforms, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 aOffset; attribute vec2 aScale;
      uniform float uTime, uTile, uWind; uniform vec3 uCam; uniform vec4 uTrail[20];
      varying float vY; varying float vRnd; varying float vGust; varying float vFogDepth; varying float vShade;
      ${GROUND_GLSL}
      ${NOISE_GLSL}
      void main(){
        vec2 center = uCam.xz + vec2(0.0, -uTile*0.42);
        vec2 wp = aOffset.xy - uTile*floor((aOffset.xy - center)/uTile + 0.5);
        vec2 d2 = abs(wp - center)/(uTile*0.5);
        float edge = 1.0 - smoothstep(0.72, 1.0, max(d2.x, d2.y));
        float distCam = length(wp - uCam.xz);
        float h = aScale.x * edge * (1.0 + smoothstep(4.0, 24.0, distCam)*0.5);
        float w = aScale.y * (1.0 + smoothstep(3.0, 22.0, distCam)*1.6);
        float y = position.y;
        vec3 local = vec3(position.x * w * (1.0 - y*0.9), y*h, 0.0);
        float a = aOffset.z; float ca = cos(a), sa = sin(a);
        local = vec3(local.x*ca, local.y, -local.x*sa);
        // wind: travelling gusts + per-blade flutter
        vec2 windDir = normalize(vec2(1.0, -0.35));
        float gust = vnoise(wp*0.09 - windDir*uTime*0.9*uWind) ;
        gust = smoothstep(0.35, 0.95, gust);
        float flutter = sin(uTime*2.3*uWind + aOffset.w*6.283 + wp.x*0.8 + wp.y*0.5)*0.12;
        float bend = (0.18 + gust*0.85)*uWind + flutter;
        // part the grass along the rider's path; older trail points spring back
        vec2 part = vec2(0.0);
        for (int i = 0; i < 20; i++) {
          vec4 t = uTrail[i];
          if (t.z <= 0.001) continue;
          vec2 toR = wp - t.xy; float dr = length(toR);
          float r = mix(1.6, 2.3, t.w);
          float infl = (1.0 - smoothstep(0.25, r, dr)) * t.z;
          part += toR / max(dr, 0.001) * infl;
        }
        float pl = length(part);
        if (pl > 1.0) part /= pl;
        bend *= (1.0 - min(pl, 1.0) * 0.7);
        vec3 off = vec3(windDir.x, 0.0, windDir.y) * bend + vec3(part.x, 0.0, part.y) * 1.05;
        float k = y*y;
        local.xz += off.xz * k * h;
        local.y -= length(off.xz) * k * h * 0.35;
        vec3 world = vec3(wp.x, groundH(wp) - 0.02, wp.y) + local;
        vec4 mv = modelViewMatrix * vec4(world, 1.0);
        vFogDepth = -mv.z;
        vY = y; vRnd = aOffset.w; vGust = gust;
        vShade = 0.82 + 0.18*sin(a*2.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uBase, uMid, uTip, uGold, uFogColor; uniform float uFogDensity;
      varying float vY; varying float vRnd; varying float vGust; varying float vFogDepth; varying float vShade;
      void main(){
        vec3 tip = mix(uTip, uGold, step(0.93, vRnd)*0.75);
        vec3 c = mix(uBase, uMid, smoothstep(0.0, 0.55, vY));
        c = mix(c, tip, smoothstep(0.45, 1.0, vY) * (0.55 + vRnd*0.45));
        c *= vShade;
        // silvery sheen as gusts pass (light catching bent blades)
        c = mix(c, vec3(0.93,0.95,0.82), vGust*vY*0.32);
        float f = 1.0 - exp(-uFogDensity*uFogDensity*vFogDepth*vFogDepth);
        c = mix(c, uFogColor, clamp(f,0.0,1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const grass = new THREE.Mesh(geo, mat);
  grass.frustumCulled = false;
  scene.add(grass);
}

// ---------------------------------------------------------------- pollen
let pollen;
{
  const N = isSmall ? 120 : 260;
  const p = new Float32Array(N * 3); const seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * 40; p[i * 3 + 1] = Math.random() * 4; p[i * 3 + 2] = -Math.random() * 40; seeds[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: grassUniforms.uTime, uCam: grassUniforms.uCam, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `
      attribute float seed; uniform float uTime, uPx; uniform vec3 uCam; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uTime*0.3 + seed*20.0)*1.5 + uTime*0.6;
        p.y += sin(uTime*0.7 + seed*12.0)*0.4;
        p.x = mod(p.x - uCam.x + 20.0, 40.0) - 20.0 + uCam.x;
        p.z = mod(p.z - uCam.z + 40.0, 40.0) - 40.0 + uCam.z;
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_PointSize = (2.0 + seed*2.5) * uPx * (12.0 / -mv.z);
        vA = (0.35 + 0.5*seed) * smoothstep(40.0, 6.0, -mv.z);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(1.0,0.93,0.7, vA*(1.0-d*2.0)); }`,
  });
  pollen = new THREE.Points(g, m); pollen.frustumCulled = false;
  scene.add(pollen);
}

// ---------------------------------------------------------------- rider: free glTF models
// Horse: "Horse.glb" from the three.js examples (ro.me project, by mirada).
// Rider: Male_Adult_08 from Microsoft Rocketbox (MIT license), retextured (jacket, lanyard, chinos, skin, hair),
// given a white headset, converted to glTF and re-posed in code to sit astride.
const riderObj = new THREE.Group();
riderObj.visible = false;
scene.add(riderObj);
let horseMixer = null, riderBody = null, riderReady = false, rideQueued = false;

// soft contact shadow under the horse
{
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(20,40,20,0.45)'); grd.addColorStop(1, 'rgba(20,40,20,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(1.8, 4.2, 1); m.position.y = 0.04; m.rotation.z = Math.PI / 2;
  riderObj.add(m);
}

function poseRider(rider) {
  // Rocketbox / 3ds Max biped skeleton. The model faces +z (toward the horse's head) at rest.
  const B = n => rider.getObjectByName('Bip01_' + n);
  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion(), q = new THREE.Quaternion();
  const aim = (bn, cn, d) => {
    const b = B(bn), c = B(cn); if (!b || !c) return;
    rider.updateMatrixWorld(true);
    b.getWorldPosition(v0); c.getWorldPosition(v1);
    q.setFromUnitVectors(v1.sub(v0).normalize(), new THREE.Vector3(...d).normalize());
    b.getWorldQuaternion(wq); b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
  };
  const lean = (bn, angle) => {
    const b = B(bn); if (!b) return;
    rider.updateMatrixWorld(true);
    b.getWorldQuaternion(wq); b.parent.getWorldQuaternion(pq);
    q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle);
    b.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
  };
  lean('Spine', 0.2); lean('Spine1', 0.12); lean('Head', -0.18);
  aim('L_Thigh', 'L_Calf', [0.42, -0.62, 0.62]); aim('R_Thigh', 'R_Calf', [-0.42, -0.62, 0.62]);
  aim('L_Calf', 'L_Foot', [0.16, -0.95, -0.28]); aim('R_Calf', 'R_Foot', [-0.16, -0.95, -0.28]);
  aim('L_UpperArm', 'L_Forearm', [0.22, -0.85, 0.42]); aim('R_UpperArm', 'R_Forearm', [-0.22, -0.85, 0.42]);
  aim('L_Forearm', 'L_Hand', [-0.12, -0.35, 1]); aim('R_Forearm', 'R_Hand', [0.12, -0.35, 1]);
  rider.updateMatrixWorld(true);
  const hp = new THREE.Vector3(); B('Pelvis').getWorldPosition(hp);
  rider.position.x -= hp.x; rider.position.y += 1.47 - hp.y; rider.position.z += -0.18 - hp.z;
}

let RoundedBoxGeometry;
function addHMD(rider) {
  // A white standalone headset (Quest-3-like silhouette), placed in the model's rest pose, then parented to the head bone.
  const head = rider.getObjectByName('Bip01_Head');
  if (!head) return;
  rider.updateMatrixWorld(true);
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.45, metalness: 0 });
  const strapM = new THREE.MeshStandardMaterial({ color: '#e9e9e6', roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: 0.35 });
  const gasket = new THREE.MeshStandardMaterial({ color: '#3a3b3e', roughness: 0.9 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.108, 0.088, 5, 0.04), shell);
  body.position.set(0, 1.705, 0.168); g.add(body);
  const face = new THREE.Mesh(new RoundedBoxGeometry(0.168, 0.088, 0.03, 3, 0.012), gasket);
  face.position.set(0, 1.70, 0.118); g.add(face);
  [-0.052, 0, 0.052].forEach(x => {
    const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.026, 4, 10), dark);
    pill.position.set(x, 1.705, 0.2125); pill.scale.z = 0.35; g.add(pill);
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.011, 8, 48), strapM);
  ring.rotation.x = Math.PI / 2 - 0.22; ring.scale.set(1, 1.22, 1.6);
  ring.position.set(0, 1.70, 0.028); g.add(ring);
  const top = new THREE.Mesh(new THREE.TorusGeometry(0.097, 0.009, 8, 32, Math.PI), strapM);
  top.position.set(0, 1.715, 0.02); top.rotation.y = 0.0; g.add(top);
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  rider.add(g);
  head.attach(g);
}

async function loadRider() {
  const [{ GLTFLoader }, { MeshoptDecoder }, rb] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
    import('three/addons/geometries/RoundedBoxGeometry.js'),
  ]);
  RoundedBoxGeometry = rb.RoundedBoxGeometry;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const [h, r] = await Promise.all([loader.loadAsync('/assets/models/horse.glb'), loader.loadAsync('/assets/models/hail.glb')]);
  const mount = new THREE.Group(); // local frame: +z = forward, metres
  const horse = h.scene; horse.scale.setScalar(0.0095);
  horse.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) o.material.fog = true; } });
  mount.add(horse);
  horseMixer = new THREE.AnimationMixer(horse);
  horseMixer.clipAction(h.animations[0]).play();
  const rider = r.scene;
  rider.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  addHMD(rider);
  poseRider(rider);
  riderBody = new THREE.Group(); riderBody.add(rider); mount.add(riderBody);
  riderObj.add(mount);
  riderObj.userData.mount = mount;
  riderReady = true;
  if (rideQueued) { rideQueued = false; startRide(); }
}
loadRider().catch(err => console.warn('rider models failed to load', err));

// dust puffs
const DUST = 70;
const dust = [];
{
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(225,212,180,0.75)'); grd.addColorStop(1, 'rgba(225,212,180,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  for (let i = 0; i < DUST; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false; scene.add(s); dust.push({ s, life: 0, v: new THREE.Vector3() });
  }
}
let dustIdx = 0;
function puff(x, y, z) {
  const d = dust[dustIdx++ % DUST];
  d.s.position.set(x, y, z); d.s.visible = true; d.life = 1;
  d.v.set(-1.2 - Math.random(), 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6);
  d.s.scale.setScalar(0.4);
}

const ride = { active: false, t: 0, pts: null, cum: null, total: 0, speed: 8.5, heading: 0, lastPuff: 0, lastTrail: 0 };
const trail = grassUniforms.uTrail.value; // [0] = live rider position, [1..] = fading footprints
let trailHead = 1;

function setPath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  ride.pts = pts; ride.cum = cum; ride.total = cum[cum.length - 1];
}
function samplePath(d, out) {
  const { pts, cum } = ride;
  let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
  const t = THREE.MathUtils.clamp((d - cum[i - 1]) / Math.max(1e-4, cum[i] - cum[i - 1]), 0, 1);
  out.x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
  out.z = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t;
  return out;
}
function beginRide(pts, speed = 8.5) {
  if (!riderReady || ride.active) return false;
  setPath(pts);
  ride.speed = speed; ride.t = 0; ride.active = true;
  const a = pts[0], b = pts[Math.min(3, pts.length - 1)];
  ride.heading = Math.atan2(b.x - a.x, b.z - a.z);
  riderObj.visible = true;
  document.documentElement.classList.add('is-riding');
  return true;
}
function startRide() {
  if (!riderReady) { rideQueued = true; return false; }
  if (ride.active) return false;
  const dist = camera.aspect < 0.8 ? 14 : 11;
  const vfov = THREE.MathUtils.degToRad(camera.fov);
  const halfW = Math.tan(vfov / 2) * camera.aspect * dist + 4;
  const dir = Math.random() < 0.7 ? 1 : -1;
  const z = camera.position.z - dist;
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    pts.push({ x: camera.position.x + halfW * dir * (u * 2 - 1), z: z - Math.sin(u * Math.PI) * 1.2 });
  }
  return beginRide(pts);
}
window.hailRide = startRide;
window.__rideScreen = (pts) => rideAlongScreenPath(pts);

// drag easter egg: the rider follows the path you draw across the field
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
function screenToGround(px, py) {
  const rect = canvas.getBoundingClientRect();
  _ndc.set(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  const o = _ray.ray.origin, d = _ray.ray.direction;
  const gy = groundH(o.x, o.z);
  let t = d.y < -0.004 ? (gy - o.y) / d.y : Infinity;
  t = Math.min(t, 55);
  // keep far points from shooting off toward the horizon
  const flat = Math.hypot(d.x, d.z) || 1;
  return { x: o.x + d.x * t, z: o.z + d.z * t, far: t >= 55, flat };
}
function rideAlongScreenPath(screenPts) {
  if (!riderReady || ride.active || screenPts.length < 2) return false;
  let pts = screenPts.map(p => screenToGround(p[0], p[1]));
  // resample at ~0.8 m and smooth (Chaikin)
  const res = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const last = res[res.length - 1];
    const dx = pts[i].x - last.x, dz = pts[i].z - last.z, L = Math.hypot(dx, dz);
    const n = Math.floor(L / 0.8);
    for (let k = 1; k <= n; k++) res.push({ x: last.x + dx * (k * 0.8 / L), z: last.z + dz * (k * 0.8 / L) });
  }
  if (res.length < 3) return false;
  for (let it = 0; it < 3; it++) {
    const sm = [res[0]];
    for (let i = 0; i < res.length - 1; i++) {
      const a = res[i], b = res[i + 1];
      sm.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    sm.push(res[res.length - 1]);
    res.splice(0, res.length, ...sm);
  }
  // run-up before the first point and a run-out after the last, so the rider enters and leaves naturally
  const dirAt = (i, j) => { const dx = res[j].x - res[i].x, dz = res[j].z - res[i].z, L = Math.hypot(dx, dz) || 1; return { x: dx / L, z: dz / L }; };
  const d0 = dirAt(0, Math.min(6, res.length - 1)), d1 = dirAt(Math.max(0, res.length - 7), res.length - 1);
  const pre = [], post = [];
  for (let k = 10; k >= 1; k--) pre.push({ x: res[0].x - d0.x * k * 1.2, z: res[0].z - d0.z * k * 1.2 });
  const e = res[res.length - 1];
  for (let k = 1; k <= 30; k++) post.push({ x: e.x + d1.x * k * 1.2, z: e.z + d1.z * k * 1.2 });
  return beginRide(pre.concat(res, post), 9.5);
}

function updateRide(dt, time) {
  // footprints fade back
  for (let i = 1; i < trail.length; i++) trail[i].z = Math.max(0, trail[i].z - dt * 0.28);
  if (!ride.active) { trail[0].z = Math.max(0, trail[0].z - dt * 2); return; }
  ride.t += dt;
  const d = ride.t * ride.speed;
  if (d >= ride.total) {
    ride.active = false; riderObj.visible = false; trail[0].z = 0;
    document.documentElement.classList.remove('is-riding');
    return;
  }
  const p = samplePath(d, { x: 0, z: 0 });
  const ahead = samplePath(Math.min(ride.total, d + 1.2), { x: 0, z: 0 });
  const target = Math.atan2(ahead.x - p.x, ahead.z - p.z);
  let dh = target - ride.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  ride.heading += dh * (1 - Math.pow(0.002, dt));
  riderObj.position.set(p.x, groundH(p.x, p.z) + 0.02, p.z);
  riderObj.rotation.y = ride.heading;
  riderObj.rotation.z = THREE.MathUtils.clamp(-dh * 0.5, -0.12, 0.12); // lean into turns
  horseMixer.update(dt * 1.15);
  const ph = time * 2.3 * Math.PI * 2;
  riderBody.position.y = Math.max(0, Math.sin(ph)) * 0.07;
  riderBody.rotation.x = Math.sin(ph + 0.6) * 0.035;
  trail[0].set(p.x, p.z, 1, 1);
  if (time - ride.lastTrail > 0.22) {
    ride.lastTrail = time;
    trail[trailHead].set(p.x, p.z, 0.85, 0);
    trailHead = trailHead % (trail.length - 1) + 1;
  }
  if (time - ride.lastPuff > 0.07) {
    ride.lastPuff = time;
    const bx = -Math.sin(ride.heading), bz = -Math.cos(ride.heading);
    puff(p.x + bx * (0.7 + Math.random() * 0.6), groundH(p.x, p.z) + 0.15, p.z + bz * (0.7 + Math.random() * 0.6));
  }
}
function updateDust(dt) {
  dust.forEach(d => {
    if (d.life <= 0) return;
    d.life -= dt * 0.9;
    d.s.position.addScaledVector(d.v, dt);
    d.v.multiplyScalar(0.96);
    d.s.scale.setScalar(0.4 + (1 - d.life) * 1.6);
    d.s.material.opacity = Math.max(0, d.life) * 0.55;
    if (d.life <= 0) d.s.visible = false;
  });
}

// ---------------------------------------------------------------- camera / scroll / pointer
const state = { scroll: 0, scrollS: 0, px: 0, pxS: 0 };
function readScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  state.scroll = THREE.MathUtils.clamp(window.scrollY / max, 0, 1);
}
window.addEventListener('scroll', readScroll, { passive: true });
let castleHoverAt = 0;
window.addEventListener('pointermove', e => {
  state.px = (e.clientX / window.innerWidth) * 2 - 1;
  if (e.pointerType !== 'mouse' || typeof pg === 'undefined' || pg.active) return;
  const now = performance.now(); if (now - castleHoverAt < 80) return; castleHoverAt = now;
  const over = !e.target.closest(NO_FIELD + ', ' + TEXTY) && (hitsCastle(e.clientX, e.clientY) || hitsBubble(e.clientX, e.clientY));
  document.documentElement.classList.toggle('castle-hover', over);
}, { passive: true });

function resize() {
  // size the drawing buffer to the canvas's CSS box so projection matches what's on screen
  const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.8 ? 62 : 48;
  camera.updateProjectionMatrix();
  readScroll();
}
window.addEventListener('resize', resize);
resize();

// Horizon placement: tilt camera up so the field sits in the lower part of the viewport.
function horizonPitch() {
  const target = camera.aspect < 0.8 ? 0.30 : 0.26; // fraction of half-height below center
  return Math.atan(target * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}

// ---------------------------------------------------------------- click to ride, drag to steer
const NO_FIELD = 'a, button, video, input, textarea, select, summary, details, label, .no-ride, .sheet, .topbar, .menu';
const TEXTY = 'h1, h2, h3, p, li';
const ink = document.createElement('canvas');
ink.setAttribute('aria-hidden', 'true');
ink.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:1';
if (CSS.supports && CSS.supports('height', '100lvh')) ink.style.height = '100lvh';
document.body.appendChild(ink);
const inkCtx = ink.getContext('2d');
let drag = null, suppressClick = false, inkFade = 0, inkPts = [];
let inkW = 0, inkH = 0;
function sizeInk() { const r = Math.min(window.devicePixelRatio || 1, 2); inkW = ink.clientWidth || innerWidth; inkH = ink.clientHeight || innerHeight; ink.width = inkW * r; ink.height = inkH * r; inkCtx.setTransform(r, 0, 0, r, 0, 0); }
sizeInk(); window.addEventListener('resize', sizeInk);
if ('ResizeObserver' in window) { new ResizeObserver(() => { resize(); sizeInk(); }).observe(canvas); }
function drawInk(alpha) {
  inkCtx.clearRect(0, 0, inkW, inkH);
  const oy = ink.getBoundingClientRect().top, ox = ink.getBoundingClientRect().left;
  if (inkPts.length < 2 || alpha <= 0) return;
  inkCtx.lineCap = 'round'; inkCtx.lineJoin = 'round';
  const path = () => { inkCtx.beginPath(); inkCtx.moveTo(inkPts[0][0] - ox, inkPts[0][1] - oy); for (let i = 1; i < inkPts.length; i++) inkCtx.lineTo(inkPts[i][0] - ox, inkPts[i][1] - oy); };
  inkCtx.setLineDash([]); inkCtx.strokeStyle = `rgba(255,255,255,${0.55 * alpha})`; inkCtx.lineWidth = 7; path(); inkCtx.stroke();
  inkCtx.setLineDash([1, 10]); inkCtx.strokeStyle = `rgba(184,140,42,${alpha})`; inkCtx.lineWidth = 4.5; path(); inkCtx.stroke();
}
document.addEventListener('pointerdown', e => {
  if (pg.active || e.button !== 0 || e.target.closest(NO_FIELD) || e.target.closest(TEXTY)) return;
  drag = { id: e.pointerId, pts: [[e.clientX, e.clientY]], len: 0 };
  if (e.pointerType === 'mouse') e.preventDefault(); // no text selection while drawing
});
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const last = drag.pts[drag.pts.length - 1];
  const step = Math.hypot(e.clientX - last[0], e.clientY - last[1]);
  if (step < 4) return;
  drag.len += step; drag.pts.push([e.clientX, e.clientY]);
  if (drag.len > 24) { inkPts = drag.pts; inkFade = 1; drawInk(1); }
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (d.len > 60) {
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 50);
    rideAlongScreenPath(d.pts);
  }
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) { drag = null; inkFade = Math.min(inkFade, 1); } });
document.addEventListener('click', e => {
  if (suppressClick || pg.active) return;
  if (e.target.closest(NO_FIELD + ', .pg')) return;
  if (hitsCastle(e.clientX, e.clientY) || hitsBubble(e.clientX, e.clientY)) { openPlayground(); return; }
  const sel = window.getSelection && window.getSelection();
  if (sel && String(sel).length > 0) return;
  startRide();
});
document.querySelectorAll('[data-ride]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); startRide(); }));
function updateInk(dt) {
  if (drag || inkFade <= 0) return;
  inkFade = Math.max(0, inkFade - dt * 1.4);
  drawInk(inkFade);
}


// ---------------------------------------------------------------- playground (easter egg)
// Click the castle: the camera flies to it, and each tower top links to something I've built.
const SERVICES = [
  { tip: 9, name: 'Group Chat Villain', sub: 'talkv.me', desc: 'AI reads a KakaoTalk group chat and names its villain, with member profiles and relationship maps.', url: 'https://talkv.me/dantalk?lang=en', img: '/assets/playground/dantalk.webp' },
  { tip: 7, name: 'Crush Villain', sub: 'talkv.me', desc: 'AI reads a two-person chat for signs of mutual interest, then coaches the next move.', url: 'https://talkv.me/ssum?lang=en', img: '/assets/playground/ssum.webp' },
  { tip: 8, name: 'UVRoom', sub: 'UVR Lab', desc: 'A desktop widget where the UVR Lab raises pets together in a shared 3D meadow.', url: 'https://drive.google.com/drive/folders/1vwk6G5xHLMZsBGi1L9WjIAwUBEfe68Hm?hl=ko', video: '/assets/playground/uvroom.mp4', img: '/assets/playground/uvroom.webp' },
  { tip: 6, name: 'Talk Gangho', sub: 'talkv.me · beta', desc: 'A martial-arts duel fought in chat with words alone.', url: 'https://talkv.me/gangho/', img: '/assets/playground/gangho.webp' },
  { tip: 1, name: 'Coming soon', sub: 'Next tower', desc: 'Something new is being built here.', soon: true },
];
const pg = { active: false, t: 0, target: 0, from: null };
const _v = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const pgPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };

function castleCenter(out) { return out.set(castle.position.x, castle.position.y + 26, castle.position.z); }
function computePgPose() {
  const c = castleCenter(new THREE.Vector3());
  const dist = camera.aspect < 0.8 ? 150 : 98;
  pgPose.pos.set(c.x - 8, c.y - 6, c.z + dist);
  _m.lookAt(pgPose.pos, new THREE.Vector3(c.x, c.y + 6, c.z), new THREE.Vector3(0, 1, 0));
  pgPose.quat.setFromRotationMatrix(_m);
}

function hitsCastle(x, y) {
  const rect = canvas.getBoundingClientRect();
  _ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  return _ray.intersectObject(castle, true).length > 0;
}

// a small "playground!" bubble beside the castle (sits under the page content, so it only shows over the open field)
const bubble = document.createElement('div');
bubble.className = 'pg-bubble'; bubble.textContent = 'Playground!'; bubble.setAttribute('aria-hidden', 'true');
document.body.appendChild(bubble);
// keep the bubble off any text: it only shows once nothing readable sits under it (e.g. after scrolling on mobile)
const BUBBLE_TEXT = '.hero__name, .hero__lede, .hero__hint, .contact h2, .contact__mail, .contact__foot, .field-footer footer p, .field-footer .page__footer-copyright';
const BUBBLE_BOXES = '.hero__links a, .contact__links a, .field-footer .social-icons a, .topbar, .sheet, .pg__panel';
const _range = document.createRange();
function bubbleClear(x, y) {
  const w = bubble.offsetWidth || 90, h = bubble.offsetHeight || 22, pad = 10;
  const l = x - pad, t = y - pad, r = x + w + pad, b = y + h + pad;
  const hit = q => q.width > 0 && q.height > 0 && q.right > l && q.left < r && q.bottom > t && q.top < b;
  for (const el of document.querySelectorAll(BUBBLE_BOXES)) if (hit(el.getBoundingClientRect())) return false;
  // text blocks: test the actual line boxes, not the (often much wider) block
  for (const el of document.querySelectorAll(BUBBLE_TEXT)) {
    if (!hit(el.getBoundingClientRect())) continue;
    if (getComputedStyle(el).opacity === '0') continue;
    _range.selectNodeContents(el);
    for (const q of _range.getClientRects()) if (hit(q)) return false;
  }
  return true;
}
function hitsBubble(x, y) {
  if (bubble.style.opacity === '0') return false;
  const r = bubble.getBoundingClientRect();
  return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6;
}

// overlay UI
const ui = document.createElement('div');
ui.className = 'pg'; ui.hidden = true;
ui.innerHTML = `
  <div class="pg__panel">
    <h2 class="pg__title">Playground</h2>
    <p class="pg__lede">Side projects, unrelated to my research.</p>
    <button type="button" class="pg__back">Back to the field</button>
  </div>
  <div class="pg__markers"></div>
  <div class="pg__card" hidden>
    <div class="pg__media"></div>
    <div class="pg__text"><p class="pg__name"></p><p class="pg__sub"></p><p class="pg__desc"></p><a class="pg__open" target="_blank" rel="noopener">Open</a></div>
  </div>`;
document.body.appendChild(ui);
const markerLayer = ui.querySelector('.pg__markers');
const card = ui.querySelector('.pg__card');
const media = ui.querySelector('.pg__media');
const markers = SERVICES.map((sv, i) => {
  const el = document.createElement(sv.soon ? 'span' : 'a');
  el.className = 'pg-marker' + (sv.soon ? ' is-soon' : '');
  if (!sv.soon) { el.href = sv.url; el.target = '_blank'; el.rel = 'noopener'; }
  else el.tabIndex = 0;
  el.innerHTML = `<span class="pg-marker__dot"></span><span class="pg-marker__label">${sv.name}</span>`;
  el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') showCard(i); });
  el.addEventListener('focus', () => showCard(i));
  el.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hideCard(i); });
  el.addEventListener('blur', () => hideCard(i));
  el.addEventListener('click', e => {
    // touch: first tap previews, the card's Open link navigates
    if (e.pointerType === 'touch' || (e.detail && matchMedia('(hover: none)').matches)) {
      if (cardFor !== i || sv.soon) { e.preventDefault(); showCard(i); }
    }
    if (sv.soon) e.preventDefault();
  });
  markerLayer.appendChild(el);
  return el;
});
let cardFor = -1, hideTimer = 0;
function showCard(i) {
  clearTimeout(hideTimer);
  const sv = SERVICES[i];
  if (cardFor !== i) {
    cardFor = i;
    media.innerHTML = sv.video
      ? `<video src="${sv.video}" poster="${sv.img}" muted loop playsinline autoplay></video>`
      : sv.img ? `<img src="${sv.img}" alt="">` : `<div class="pg__soon">Soon</div>`;
    card.querySelector('.pg__name').textContent = sv.name;
    card.querySelector('.pg__sub').textContent = sv.sub;
    card.querySelector('.pg__desc').textContent = sv.desc;
    const open = card.querySelector('.pg__open');
    open.hidden = !!sv.soon; if (!sv.soon) open.href = sv.url;
  }
  card.hidden = false;
  card.classList.toggle('is-soon', !!sv.soon);
  requestAnimationFrame(() => card.classList.add('is-on'));
  placeCard();
}
function hideCard(i) {
  hideTimer = setTimeout(() => { if (cardFor === i && !card.matches(':hover')) { card.classList.remove('is-on'); } }, 120);
}
card.addEventListener('pointerleave', () => { if (cardFor >= 0) hideCard(cardFor); });
card.addEventListener('click', e => { const sv = SERVICES[cardFor]; if (!sv || sv.soon || e.target.closest('.pg__open')) return; window.open(sv.url, '_blank', 'noopener'); });
card.addEventListener('pointerenter', () => clearTimeout(hideTimer));
function placeCard() {
  if (cardFor < 0) return;
  const m = markers[cardFor].getBoundingClientRect();
  const W = Math.min(300, innerWidth - 24), H = card.offsetHeight || 260;
  let x = m.left + m.width / 2 + 18, y = m.top - 10;
  if (x + W > innerWidth - 12) x = m.left + m.width / 2 - 18 - W;
  x = Math.max(12, Math.min(x, innerWidth - W - 12));
  y = Math.max(76, Math.min(y, innerHeight - H - 12));
  card.style.width = W + 'px';
  card.style.transform = `translate(${x}px, ${y}px)`;
}
ui.querySelector('.pg__back').addEventListener('click', closePlayground);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && pg.active) closePlayground(); });
document.addEventListener('pointerdown', e => {
  if (pg.active && !e.target.closest('.pg-marker, .pg__card')) { card.classList.remove('is-on'); cardFor = -1; }
});

function openPlayground() {
  if (pg.active) return;
  computePgPose();
  pg.from = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
  pg.active = true; pg.target = 1;
  ride.active = false; riderObj.visible = false;
  document.documentElement.classList.add('in-playground');
  ui.hidden = false; requestAnimationFrame(() => ui.classList.add('is-on'));
  setTimeout(() => ui.querySelector('.pg__back').focus({ preventScroll: true }), 50);
}
function closePlayground() {
  if (!pg.active) return;
  pg.active = false; pg.target = 0;
  card.classList.remove('is-on'); cardFor = -1;
  ui.classList.remove('is-on');
  document.documentElement.classList.remove('in-playground');
  setTimeout(() => { if (!pg.active) ui.hidden = true; }, 400);
}
window.hailPlayground = openPlayground;

const _sp = new THREE.Vector3();
function project(world, out) {
  _sp.copy(world).project(camera);
  const rect = canvas.getBoundingClientRect();
  out.x = rect.left + (_sp.x * 0.5 + 0.5) * rect.width;
  out.y = rect.top + (-_sp.y * 0.5 + 0.5) * rect.height;
  out.visible = _sp.z < 1 && _sp.z > -1;
  return out;
}
const _scr = { x: 0, y: 0, visible: false };
function updatePlayground(dt, time) {
  // camera blend between the scroll-driven view and the castle view
  const speed = reduceMotion ? 6 : 1.1;
  pg.t += (pg.target - pg.t) * (1 - Math.pow(0.02, dt * speed));
  if (Math.abs(pg.target - pg.t) < 0.0005) pg.t = pg.target;
  if (pg.t > 0) {
    const k = pg.t * pg.t * (3 - 2 * pg.t);
    computePgPose();
    camera.position.lerp(pgPose.pos, k);
    camera.quaternion.slerp(pgPose.quat, k);
    camera.position.y += Math.sin(time * 0.6) * 0.3 * k;
  }
  camera.updateMatrixWorld();

  // speech bubble next to the spire
  const tips = castle.userData.tips;
  tips[8].getWorldPosition(_v);
  project(_v, _scr);
  const bw = bubble.offsetWidth || 90;
  // beside the spire tip: right if it fits, otherwise left
  let bx = Math.round(_scr.x + 12), by = Math.round(_scr.y - 4);
  let side = 'r';
  if (bx + bw > innerWidth - 6) { bx = Math.round(_scr.x - 12 - bw); side = 'l'; }
  bubble.classList.toggle('is-left', side === 'l');
  const showBubble = !pg.active && pg.t < 0.02 && _scr.visible && bx > 4 && bx + bw < innerWidth - 4 && by > 70 && by < innerHeight - 30 && bubbleClear(bx, by);
  bubble.style.opacity = showBubble ? '' : '0';
  if (showBubble) bubble.style.transform = `translate(${bx}px, ${Math.round(by + Math.sin(time * 1.6) * 3)}px)`;

  // markers on the tower tops
  if (!ui.hidden) {
    SERVICES.forEach((sv, i) => {
      tips[sv.tip].getWorldPosition(_v); _v.y += 2.2;
      project(_v, _scr);
      markers[i].style.transform = `translate(${Math.round(_scr.x)}px, ${Math.round(_scr.y)}px)`;
      markers[i].style.visibility = _scr.visible ? '' : 'hidden';
    });
    placeCard();
  }
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let running = true;
document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) clock.getDelta(); });

function frame() {
  const dt = window.__fieldManual ? clock.getDelta() : Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  const ease = 1 - Math.pow(0.001, dt);
  state.scrollS += (state.scroll - state.scrollS) * ease;
  state.pxS += (state.px - state.pxS) * (1 - Math.pow(0.05, dt));

  const s = state.scrollS;
  camera.position.z = -s * 70;
  camera.position.x = Math.sin(s * 2.2) * 3;
  camera.position.y = EYE + groundH(camera.position.x, camera.position.z) + s * 1.2;
  const pitch = horizonPitch() - s * 0.02;
  const yaw = -state.pxS * 0.025 + Math.sin(s * 2.2) * -0.04;
  camera.rotation.set(pitch, yaw, 0, 'YXZ');

  updatePlayground(dt, time);
  grassUniforms.uTime.value = time;
  grassUniforms.uCam.value.copy(camera.position);

  const flags = castle.userData.flags;
  const pos = flags[0].geometry.attributes.position;
  flags.forEach(fl => {
    const p = fl.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin(x * 2.2 - time * 5) * 0.25 * (x / 3.2));
    }
    p.needsUpdate = true;
  });
  clouds.forEach((c, i) => { c.position.x += dt * (1.2 + i * 0.15); if (c.position.x > 380) c.position.x = -380; });

  updateRide(dt, time);
  updateInk(dt);
  updateDust(dt);
  renderer.render(scene, camera);
}

function loop() {
  if (running) frame();
  requestAnimationFrame(loop);
}
document.documentElement.classList.add('field-ready');
if (window.__fieldManual) {
  // test hook: render on demand
  window.__fieldStep = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { clock.elapsedTime += dt; const old = clock.getDelta; clock.getDelta = () => dt; frame(); clock.getDelta = old; } };
} else {
  requestAnimationFrame(loop);
  // one orchestrated moment: a single ride shortly after the page settles
  if (!reduceMotion && !document.body.classList.contains('field-inner') && !sessionStorageGet('hail-rode')) {
    setTimeout(() => { if (window.scrollY < window.innerHeight * 0.5) { startRide(); sessionStorageSet('hail-rode', '1'); } }, 1800);
  }
}
function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
