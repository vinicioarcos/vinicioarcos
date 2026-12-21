import React, {useLayoutEffect, useMemo} from 'react';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';

/* ---------- helpers ---------- */
const CUT = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (x: number) => x * x * (3 - 2 * x);
const ramp = (t: number, a: number, b: number) => sm(clamp((t - a) / (b - a)));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const gauss = (y: number, c: number, w: number) => Math.exp(-(((y - c) / w) ** 2));
// pop with overshoot (back-out)
const pop = (t: number, a: number, b: number) => {
  const x = clamp((t - a) / (b - a));
  const c1 = 1.9, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

/* ---------- palette (warm toy diorama) ---------- */
const C = {
  bg: '#f4dcb4', table: '#e9b97c', bone: '#f1e6cf', fat: '#ffcf3f', fatWater: '#8fd3ff',
  skin: '#f6b996', skinDark: '#e8956f', cheek: '#f29a86', eyeW: '#fffdf6', iris: '#3d7fc4',
  ink: '#3b2a24', septum: '#ffe6b0', water: '#52b7ff', salt: '#ffffff', cap: '#e5503c', moon: '#ffe27a',
};

/* ---------- camera keyframes: t, camX, camY, camZ, tgtX, tgtY ---------- */
const CAM: [number, number, number, number, number, number][] = [
  [0, 0.3, 0.6, 17, 0.1, 0.6],
  [4, 0.2, 0.3, 13, 0.0, 0.2],
  [7, 0.8, 0.3, 12, 0.9, 0.1],
  [12, 0.8, 0.3, 12, 1.0, 0.0],
  [16.5, 1.3, 0.0, 10.5, 1.2, -0.3],
  [20.5, 0.9, 0.0, 11, 0.9, -0.3],
  [24, 0.4, 0.0, 13, 0.5, -0.5],
  [27.5, 1.0, -1.4, 11, 1.2, -1.6],
  [30, 1.5, 0.4, 12, 1.4, 0.1],
  [33, 1.8, 1.0, 10, 1.5, 0.9],
  [36, 1.2, -0.5, 12, 1.0, -0.8],
  [40, 1.0, 0.2, 13, 0.9, -0.2],
  [43, 1.0, -0.8, 12, 1.1, -0.9],
  [48.0, 0.6, -0.4, 15, 0.6, -0.3],
  [49.3, 0, 0.2, 21, 0, 0],
  [51.6, 0, 0.4, 17.5, 0, 0.2],
];
const camAt = (t: number) => {
  let i = 0;
  while (i < CAM.length - 2 && t > CAM[i + 1][0]) i++;
  const a = CAM[i], b = CAM[i + 1];
  const k = sm(clamp((t - a[0]) / (b[0] - a[0])));
  const r = [1, 2, 3, 4, 5].map((j) => lerp(a[j], b[j], k));
  r[2] *= lerp(1.25, 1, ramp(t, 48.0, 49.3));
  return r;
};
const CamRig: React.FC<{t: number}> = ({t}) => {
  const {camera, gl} = useThree();
  useLayoutEffect(() => {
    gl.localClippingEnabled = true;
    const [x, y, z, tx, ty] = camAt(t);
    // subject sits a bit above centre: shorts UI covers the bottom 25 %
    const bias = z * 0.06;
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty - bias, 0);
    camera.updateProjectionMatrix();
  }, [t, camera]);
  return null;
};

/* ---------- state per time ---------- */
const stateAt = (t: number) => {
  const idle = Math.sin(t * 2.1) * 0.5 + 0.5;
  const blink = (() => {
    const p = (t % 3.1) / 3.1;
    return p > 0.93 ? 1 - Math.abs((p - 0.965) / 0.035) : 0;
  })();
  const sleepClose = ramp(t, 38.9, 39.5) * (1 - ramp(t, 41.0, 41.4));
  const eyeClose = Math.max(blink * (t > 5 ? 1 : 0.6), sleepClose);
  const sockIn = pop(t, 0.0, 1.0);
  const eyeIn = pop(t, 0.3, 1.2);
  const fatIn = pop(t, 0.7, 1.8);
  const strain = ramp(t, 4.6, 5.4) * (1 - ramp(t, 7.0, 7.5)); // fat leans forward, shaking
  const wallIn = ramp(t, 7.85, 8.5);
  const thin = ramp(t, 13.4, 16.2);
  const bulge = ramp(t, 16.9, 19.8) + 0.25 * ramp(t, 41.2, 43.0) + 0.1 * ramp(t, 43.7, 44.6);
  const eyeSink = ramp(t, 22.5, 24.6) * 0.35;
  const cheekIn = t < 25.0 ? 0 : pop(t, 25.0, 25.7);
  const cheekDrop = ramp(t, 25.8, 27.2) * 0.9 + 0.25 * ramp(t, 45.2, 46.3);
  const groove = ramp(t, 27.4, 28.8);
  const skin = ramp(t, 29.7, 31.2);
  const forehead = ramp(t, 31.8, 33.2) * (1 - ramp(t, 35.0, 35.6));
  const water = ramp(t, 36.3, 37.6) + 0.3 * ramp(t, 41.2, 43.0) * 0 + 0.35 * ramp(t, 47.0, 48.6);
  return {cheekIn, idle, eyeClose, sockIn, eyeIn, fatIn, strain, wallIn, thin, bulge, eyeSink, cheekDrop, groove, skin, forehead, water};
};
type S = ReturnType<typeof stateAt>;

/* ---------- segmented ribbon along y (wall and skin) ---------- */
const Ribbon: React.FC<{
  x: (y: number) => number; thick: (y: number) => number; y0: number; y1: number;
  color: string; opacity?: number; depth?: number; seg?: number; roughness?: number; glow?: number;
}> = ({x, thick, y0, y1, color, opacity = 1, depth = 2.6, seg = 36, roughness = 0.7, glow = 0}) => {
  const items = [];
  const dy = (y1 - y0) / seg;
  for (let i = 0; i < seg; i++) {
    const y = y0 + (i + 0.5) * dy;
    const slope = (x(y + dy * 0.5) - x(y - dy * 0.5)) / dy;
    items.push(
      <mesh key={i} position={[x(y), y, 0]} rotation={[0, 0, -Math.atan(slope)]} castShadow receiveShadow>
        <boxGeometry args={[Math.max(thick(y), 0.001), dy * 1.12, depth]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} transparent={opacity < 1} opacity={opacity} roughness={roughness} />
      </mesh>
    );
  }
  return <group>{items}</group>;
};

/* ---------- parts ---------- */
const Eye: React.FC<{s: S; t: number}> = ({s, t}) => {
  const look = Math.sin(t * 0.9) * 0.06;
  const sc = s.eyeIn * (1 + 0.012 * Math.sin(t * 2.4));
  return (
    <group position={[0.1 - s.eyeSink, 0.7, 0]} scale={[sc, sc * (1 - 0.88 * s.eyeClose), sc]}>
      <mesh castShadow><sphereGeometry args={[0.9, 40, 28]} /><meshStandardMaterial color={C.eyeW} roughness={0.35} /></mesh>
      <mesh position={[0.82, look, 0]} rotation={[0, 0, -Math.PI / 2]}><cylinderGeometry args={[0.42, 0.42, 0.14, 32]} /><meshStandardMaterial color={C.iris} roughness={0.3} /></mesh>
      <mesh position={[0.9, look, 0]} rotation={[0, 0, -Math.PI / 2]}><cylinderGeometry args={[0.2, 0.2, 0.1, 24]} /><meshStandardMaterial color={C.ink} /></mesh>
      <mesh position={[0.62, 0.05, 0]} scale={[0.7, 1, 1]}><sphereGeometry args={[0.5, 24, 18]} /><meshStandardMaterial color="#ffffff" transparent opacity={0.22} roughness={0.05} /></mesh>
      <mesh position={[0.95, look + 0.15, 0.12]}><sphereGeometry args={[0.07, 12, 12]} /><meshBasicMaterial color="#ffffff" /></mesh>
    </group>
  );
};

const Socket: React.FC<{s: S}> = ({s}) => (
  <group position={[-0.5, 0.45, 0]} scale={s.sockIn}>
    <mesh rotation={[0, 0, Math.PI / 2]} receiveShadow>
      {/* shell open towards +x, cut in half along z so we see inside (cross section) */}
      <sphereGeometry args={[2.0, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
      <meshStandardMaterial color={C.bone} roughness={0.8} side={THREE.DoubleSide} clippingPlanes={CUT} />
    </mesh>
  </group>
);

const Fat: React.FC<{s: S; t: number}> = ({s, t}) => {
  const wob = 1 + 0.035 * Math.sin(t * 3.2) + 0.02 * Math.sin(t * 5.1 + 1);
  const shake = s.strain * 0.05 * Math.sin(t * 38);
  const push = s.strain * 0.28 + s.bulge * 1.0 + s.water * 0.1;
  const x = 0.05 + push + shake - s.eyeSink * 0.3;
  const y = -0.85 - s.cheekDrop * 0.05;
  const size = s.fatIn * (1 + s.water * 0.45 + s.bulge * 0.2);
  const col = new THREE.Color(C.fat).lerp(new THREE.Color(C.fatWater), clamp(s.water * 1.2));
  return (
    <group position={[x, y, 0]} scale={[size * wob * 0.9, size * (2 - wob) * 0.7, size * 0.95]}>
      <mesh castShadow><sphereGeometry args={[0.95, 40, 28]} /><meshStandardMaterial color={col} roughness={0.35} /></mesh>
      <mesh position={[0.2, 0.4, 0.55]}><sphereGeometry args={[0.18, 12, 12]} /><meshStandardMaterial color="#fff3b0" roughness={0.2} /></mesh>
    </group>
  );
};

const Wall: React.FC<{s: S}> = ({s}) => {
  const bulgeX = (y: number) => s.bulge * 1.0 * gauss(y, -0.85, 0.65) + s.strain * 0.1 * gauss(y, -0.85, 0.6);
  const thick = (y: number) => lerp(0.3, 0.07, s.thin) * s.wallIn * (0.9 + 0.1 * gauss(y, -0.8, 1.5));
  if (s.wallIn <= 0.001) return null; // the wall only exists once the voice says "pared"
  const wy = lerp(-3.2, 0, s.wallIn); // rises from below the eye
  return (
    <group position={[0, wy, 0]} scale={[1, 1, 1]}>
      <Ribbon x={(y) => 1.15 + bulgeX(y)} thick={thick} y0={-2.0} y1={0.1} color={C.septum} depth={2.3} seg={28} glow={0.35} />
    </group>
  );
};

const Cheek: React.FC<{s: S}> = ({s}) => s.cheekIn <= 0.001 ? null : (
  <group position={[1.0, -3.3 - s.cheekDrop, 0]} scale={s.cheekIn}>
    <mesh castShadow scale={[1.25, 0.8, 1.15]}><sphereGeometry args={[1.05, 40, 28]} /><meshStandardMaterial color={C.cheek} roughness={0.6} /></mesh>
  </group>
);

const Groove: React.FC<{s: S}> = ({s}) => (
  <mesh position={[1.62 + s.bulge * 0.3, -1.75 - s.cheekDrop * 0.1, 0]} scale={[s.groove, s.groove, s.groove]} rotation={[0, 0, 0]}>
    <boxGeometry args={[0.1, 0.12, 2.0]} />
    <meshStandardMaterial color="#8f4f45" roughness={0.9} />
  </mesh>
);

const skinX = (s: S, y: number) =>
  1.42 + 0.08 * Math.sin(y * 1.3) +
  s.bulge * 0.95 * gauss(y, -0.9, 0.55) +
  s.water * 0.12 * gauss(y, -0.9, 0.6) -
  s.groove * 0.28 * gauss(y, -1.72, 0.17) +
  0.55 * gauss(y, -3.0 - s.cheekDrop, 0.9);

const Skin: React.FC<{s: S}> = ({s}) => {
  if (s.skin <= 0.001) return null;
  const lidY = (y: number) => gauss(y, -0.6, 1.4); // thin eyelid skin around the eye socket
  const thick = (y: number) => lerp(0.05, 0.32, 1 - lidY(y)) * s.skin;
  return (
    <group position={[0.18 * (1 - s.skin), 0, 0]}>
      <Ribbon x={(y) => skinX(s, y) + 0.1} thick={thick} y0={-4.6} y1={2.4} color={C.skin} opacity={0.6} depth={2.7} seg={64} roughness={0.55} />
    </group>
  );
};

const Forehead: React.FC<{s: S}> = ({s}) =>
  s.forehead <= 0.01 ? null : (
    <mesh position={[1.62, 1.85, 0]} scale={[1, s.forehead, 1]}>
      <boxGeometry args={[0.46, 0.5, 2.7]} />
      <meshStandardMaterial color={C.skinDark} roughness={0.6} />
    </mesh>
  );

const Calendar: React.FC<{t: number}> = ({t}) => {
  const t0 = 13.0, t1 = 15.9;
  if (t < t0 || t > t1 + 0.6) return null;
  const sheets = [];
  for (let i = 0; i < 7; i++) {
    const a = t0 + i * 0.4;
    const k = clamp((t - a) / 1.0);
    if (k <= 0 || k >= 1) continue;
    sheets.push(
      <group key={i} position={[-1.6 + k * 3.6, 2.6 + k * 1.2 - i * 0.05, 1.6 - i * 0.12]} rotation={[0.3 * k, 0, 0.2 + k * 3.5]} scale={0.8 * Math.sin(Math.PI * k) + 0.2}>
        <mesh><boxGeometry args={[0.9, 1.1, 0.04]} /><meshStandardMaterial color="#fffaf0" roughness={0.9} /></mesh>
        <mesh position={[0, 0.42, 0.03]}><boxGeometry args={[0.9, 0.26, 0.03]} /><meshStandardMaterial color="#e5503c" roughness={0.7} /></mesh>
      </group>
    );
  }
  return <group>{sheets}</group>;
};

const Droplets: React.FC<{t: number}> = ({t}) => {
  const a = 36.0, b = 37.9;
  if (t < a || t > b + 1.4) return null;
  const drops = [];
  for (let i = 0; i < 9; i++) {
    const t0 = a + i * 0.16;
    const k = (t - t0) / 1.3;
    if (k <= 0 || k >= 1) continue;
    const x = 0.2 + ((i * 37) % 10) * 0.1;
    const y = lerp(3.6, -0.6, k * k);
    const s = 0.13 * (1 - ramp(k, 0.85, 1));
    drops.push(<mesh key={i} position={[x, y, ((i * 13) % 5) * 0.12 - 0.2]} scale={[0.8, 1.3, 0.8]}><sphereGeometry args={[s + 0.01, 14, 14]} /><meshStandardMaterial color={C.water} roughness={0.15} /></mesh>);
  }
  return <group>{drops}</group>;
};

const Salt: React.FC<{t: number}> = ({t}) => {
  const a = 37.5, b = 40.2;
  if (t < a - 0.2 || t > b + 0.3) return null;
  const inK = ramp(t, a - 0.2, a + 0.4) * (1 - ramp(t, b - 0.3, b + 0.3));
  const shake = Math.sin(t * 30) * 0.18 * ramp(t, a + 0.3, a + 0.6) * (1 - ramp(t, a + 1.6, a + 1.9));
  const grains = [];
  for (let i = 0; i < 14; i++) {
    const t0 = a + 0.5 + i * 0.1;
    const k = (t - t0) / 1.0;
    if (k <= 0 || k >= 1) continue;
    grains.push(<mesh key={i} position={[1.9 + ((i * 7) % 5) * 0.12 - 0.2, lerp(2.2, -0.5, k * k), ((i * 3) % 4) * 0.1]}><boxGeometry args={[0.06, 0.06, 0.06]} /><meshStandardMaterial color={C.salt} /></mesh>);
  }
  return (
    <group>
      <group position={[2.4, 3.1 + (1 - inK) * 1.5, 0.3]} rotation={[0, 0, 2.4 + shake]} scale={inK}>
        <mesh castShadow><cylinderGeometry args={[0.38, 0.38, 0.9, 24]} /><meshStandardMaterial color="#e8f3f7" roughness={0.1} transparent opacity={0.9} /></mesh>
        <mesh position={[0, 0.55, 0]}><cylinderGeometry args={[0.4, 0.4, 0.22, 24]} /><meshStandardMaterial color={C.cap} /></mesh>
      </group>
      {grains}
    </group>
  );
};

const Moon: React.FC<{t: number}> = ({t}) => {
  const k = ramp(t, 38.9, 39.8) * (1 - ramp(t, 41.0, 41.6));
  if (k <= 0.01) return null;
  const stars = [[-0.6, 3.2], [0.2, 4.0], [1.0, 3.4], [-1.2, 4.1]];
  return (
    <group position={[2.2, 3.2, -0.5]} scale={k}>
      <mesh rotation={[0, 0, 0.6]}><torusGeometry args={[0.55, 0.2, 16, 40, Math.PI * 1.45]} /><meshStandardMaterial color={C.moon} emissive={C.moon} emissiveIntensity={0.35} /></mesh>
      {stars.map((p, i) => (
        <mesh key={i} position={[p[0] - 1.6, p[1] - 3.2, 0]} scale={0.55 + 0.4 * Math.sin(t * 5 + i * 2)}><octahedronGeometry args={[0.1]} /><meshStandardMaterial color={C.moon} emissive={C.moon} emissiveIntensity={0.6} /></mesh>
      ))}
    </group>
  );
};

/* the maquette */
const Maquette: React.FC<{s: S; t: number}> = ({s, t}) => {
  const sway = -0.5 + 0.08 * Math.sin(t * 0.5);
  const endK = 1 - ramp(t, 48.4, 49.0);
  const sc = Math.max(endK, 0.0001);
  return (
    <group rotation={[0, sway, 0]} scale={sc}>
      <Socket s={s} />
      <Eye s={s} t={t} />
      <Fat s={s} t={t} />
      <Wall s={s} />
      <Cheek s={s} />
      <Groove s={s} />
      <Skin s={s} />
      <Forehead s={s} />
      <Calendar t={t} />
      <Droplets t={t} />
      <Salt t={t} />
      <Moon t={t} />
    </group>
  );
};

/* final reveal: a tired cartoon face */
const Head: React.FC<{t: number}> = ({t}) => {
  const k = pop(t, 48.5, 49.4);
  if (t < 48.45) return null;
  const bag = pop(t, 49.7, 50.3);
  const breathe = 1 + 0.012 * Math.sin(t * 2.2);
  const blink = (t % 2.6) / 2.6 > 0.94 ? 0.15 : 1;
  const eye = (x: number) => (
    <group position={[x, 0.55, 2.0]}>
      <mesh scale={[1, 0.72 * blink, 0.6]}><sphereGeometry args={[0.7, 32, 24]} /><meshStandardMaterial color={C.eyeW} roughness={0.35} /></mesh>
      <mesh position={[0, 0, 0.3]} scale={[1, blink, 1]}><sphereGeometry args={[0.26, 24, 18]} /><meshStandardMaterial color={C.iris} roughness={0.3} /></mesh>
      <mesh position={[0, 0, 0.5]} scale={[1, blink, 1]}><sphereGeometry args={[0.12, 16, 12]} /><meshStandardMaterial color={C.ink} /></mesh>
      {/* the bag */}
      <mesh position={[0, -0.78, 0.12]} scale={[bag * 1.15, bag * 0.5, bag * 0.9]}>
        <sphereGeometry args={[0.7, 32, 20]} />
        <meshStandardMaterial color="#d98f93" roughness={0.55} />
      </mesh>
      <mesh position={[0, -1.02, 0.1]} scale={[bag * 1.1, bag * 0.16, bag * 0.8]}>
        <sphereGeometry args={[0.7, 32, 16]} />
        <meshStandardMaterial color="#8d5f86" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.78, 0.2]} rotation={[0, 0, x < 0 ? 0.18 : -0.18]}><boxGeometry args={[0.85, 0.12, 0.12]} /><meshStandardMaterial color={C.ink} /></mesh>
    </group>
  );
  return (
    <group position={[0, 0, 0]} scale={k * breathe} rotation={[0, 0.2 * Math.sin(t * 0.7), 0]}>
      <mesh castShadow><sphereGeometry args={[2.6, 56, 40]} /><meshStandardMaterial color={C.skin} roughness={0.55} /></mesh>
      {eye(-0.95)}
      {eye(0.95)}
      <mesh position={[0, -0.45, 2.55]}><sphereGeometry args={[0.22, 20, 16]} /><meshStandardMaterial color={C.skinDark} roughness={0.5} /></mesh>
      <mesh position={[0, -1.5, 2.2]} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.42, 0.06, 10, 24, Math.PI * 0.8]} /><meshStandardMaterial color={C.ink} /></mesh>
    </group>
  );
};

const Backdrop: React.FC = () => {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#ffeccb'); gr.addColorStop(0.55, '#f6d9a6'); gr.addColorStop(1, '#eab97a');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t2 = new THREE.CanvasTexture(c); t2.colorSpace = THREE.SRGBColorSpace; return t2;
  }, []);
  return (
    <mesh position={[0.5, 0, -9]}>
      <planeGeometry args={[80, 60]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
};

const Scene: React.FC<{t: number}> = ({t}) => {
  const s = useMemo(() => stateAt(t), [t]);
  return (
    <>
      <color attach="background" args={[C.bg]} />
      <CamRig t={t} />
      <ambientLight intensity={0.85} color="#fff0dc" />
      <hemisphereLight args={['#fff4e0', '#e0a96c', 0.6]} />
      <directionalLight position={[5, 8, 7]} intensity={2.4} color="#ffd9a0" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} />
      <directionalLight position={[-6, 3, 6]} intensity={0.7} color="#cfe3ff" />
      {/* table */}
      <mesh position={[0.5, -5.9, 0]} receiveShadow>
        <boxGeometry args={[30, 0.6, 12]} />
        <meshStandardMaterial color={C.table} roughness={0.9} />
      </mesh>
      <Backdrop />
      <Maquette s={s} t={t} />
      <Head t={t} />
    </>
  );
};

export const Bolsas: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{backgroundColor: C.bg}}>
      <Audio src={staticFile('voice.wav')} />
      <ThreeCanvas width={width} height={height} shadows camera={{fov: 30, near: 0.1, far: 100, position: [0, 0, 17]}} gl={{antialias: true}}>
        <Scene t={t} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
