import { useEffect, useRef, useState } from 'react';
import { Matrix4, Quaternion } from 'three';
import { applyView } from '../actions';
import { VIEW_PRESETS, viewport } from '../scene/viewportApi';
import type { Vec3 } from '../store/types';
import { Tip } from './controls';
import { useLang, VIEW_PRESET_ZH } from '../lib/i18n';

const SIZE = 136;
const EDGE = 68;
const HALF = EDGE / 2;
const PERSPECTIVE = 420;

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const FACES = [
  { id: 'front', n: [0, 0, 1] as Vec3, up: [0, 1, 0] as Vec3 },
  { id: 'right', n: [1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3 },
  { id: 'back', n: [0, 0, -1] as Vec3, up: [0, 1, 0] as Vec3 },
  { id: 'left', n: [-1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3 },
  { id: 'top', n: [0, 1, 0] as Vec3, up: [0, 0, -1] as Vec3 },
  { id: 'bottom', n: [0, -1, 0] as Vec3, up: [0, 0, 1] as Vec3 },
].map((face) => {
  const right = cross(face.up, face.n);
  const cells = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const across = col - 1;
      const rise = 1 - row;
      const direction: Vec3 = [
        face.n[0] + right[0] * across + face.up[0] * rise,
        face.n[1] + right[1] * across + face.up[1] * rise,
        face.n[2] + right[2] * across + face.up[2] * rise,
      ];
      cells.push({ across, rise, direction });
    }
  }
  return {
    ...face,
    right,
    preset: VIEW_PRESETS.find((preset) => preset.id === face.id)!,
    cells,
  };
});

function viewName([x, y, z]: Vec3, lang: 'zh' | 'en') {
  if (lang === 'zh') {
    const parts = [
      y > 0 ? '顶' : y < 0 ? '底' : '',
      z > 0 ? '前' : z < 0 ? '后' : '',
      x < 0 ? '左' : x > 0 ? '右' : '',
    ].filter(Boolean);
    return `${parts.join('')}视角`;
  }
  const parts = [
    y > 0 ? 'Top' : y < 0 ? 'Bottom' : '',
    z > 0 ? 'Front' : z < 0 ? 'Back' : '',
    x < 0 ? 'Left' : x > 0 ? 'Right' : '',
  ].filter(Boolean);
  return `${parts.join(' ')} view`;
}

function goTo(direction: Vec3, face: (typeof FACES)[number], middle: boolean) {
  applyView(middle ? face.preset.direction : direction);
}

export function ViewCube() {
  const lang = useLang();
  const isZh = lang === 'zh';
  const [hover, setHover] = useState<string | null>(null);
  const faceEls = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let frame = 0;
    const last = [NaN, NaN, NaN, NaN];
    const inverse = new Quaternion();
    const rotation = new Matrix4();

    const tick = () => {
      frame = requestAnimationFrame(tick);
      const camera = viewport.camera;
      if (!camera) return;
      const q = camera.quaternion;
      if (q.x === last[0] && q.y === last[1] && q.z === last[2] && q.w === last[3]) return;
      last[0] = q.x;
      last[1] = q.y;
      last[2] = q.z;
      last[3] = q.w;

      inverse.copy(q).invert();
      rotation.makeRotationFromQuaternion(inverse);
      const e = rotation.elements;

      const toScreen = (v: Vec3): Vec3 => [
        e[0] * v[0] + e[4] * v[1] + e[8] * v[2],
        -(e[1] * v[0] + e[5] * v[1] + e[9] * v[2]),
        e[2] * v[0] + e[6] * v[1] + e[10] * v[2],
      ];

      FACES.forEach((face, i) => {
        const el = faceEls.current[i];
        if (!el) return;
        const r = toScreen(face.right);
        const d = toScreen([-face.up[0], -face.up[1], -face.up[2]]);
        const n = toScreen(face.n);
        el.style.transform =
          `matrix3d(${r[0]},${r[1]},${r[2]},0,${d[0]},${d[1]},${d[2]},0,` +
          `${n[0]},${n[1]},${n[2]},0,${n[0] * HALF},${n[1] * HALF},${n[2] * HALF},1)`;
      });
    };

    tick();
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className="pointer-events-auto relative select-none"
      style={{ width: SIZE, height: SIZE, perspective: PERSPECTIVE }}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      data-testid="view-cube"
    >
      <div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
        {FACES.map((face, i) => (
          <div
            key={face.id}
            ref={(el) => {
              faceEls.current[i] = el;
            }}
            className="absolute grid border border-ink-dim/70 bg-panel/70"
            style={{
              width: EDGE,
              height: EDGE,
              left: (SIZE - EDGE) / 2,
              top: (SIZE - EDGE) / 2,
              gridTemplateColumns: '0.22fr 0.56fr 0.22fr',
              gridTemplateRows: '0.22fr 0.56fr 0.22fr',
              backfaceVisibility: 'hidden',
            }}
          >
            {face.cells.map((cell) => {
              const middle = cell.across === 0 && cell.rise === 0;
              const shortcut = middle ? face.preset.shortcut : null;
              const key = cell.direction.join(',');
              const vName = viewName(cell.direction, lang);
              return (
                <Tip
                  key={`${cell.across}${cell.rise}`}
                  text={`${vName}${shortcut ? `  ·  ${shortcut}` : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => goTo(cell.direction, face, middle)}
                    onPointerEnter={() => setHover(key)}
                    onPointerLeave={() => setHover((current) => (current === key ? null : current))}
                    aria-label={vName}
                    className={`grid place-items-center uppercase ${
                      hover === key ? 'bg-accent/55' : ''
                    } ${middle ? 'font-semibold tracking-wide' : ''} ${
                      middle && hover === key ? 'text-ink' : 'text-ink-dim'
                    }`}
                    style={{ fontSize: 11 }}
                  >
                    {middle ? (isZh ? (VIEW_PRESET_ZH[face.id] ?? face.preset.label) : face.preset.label) : ''}
                  </button>
                </Tip>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
