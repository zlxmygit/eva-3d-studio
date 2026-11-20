import { useProject, useSceneStats } from '../store/project';
import { useUI } from '../store/ui';
import { formatCount } from '../lib/util';
import { focalLengthMm } from '../render/depthOfField';
import { tr, useLang } from '../lib/i18n';

export function Hud({
  viewWidth,
  viewHeight,
}: {
  viewWidth: number;
  viewHeight: number;
}) {
  const lang = useLang();
  const isZh = lang === 'zh';
  const show = useUI((state) => state.showHud);
  const stats = useSceneStats();
  const camera = useProject((state) => state.camera);
  const render = useProject((state) => state.render);
  const rendering = useUI((state) => state.renderProgress.active);
  const pathPreview = useUI((state) => state.pathPreview);

  if (!show) return null;

  const outputAspect = render.width / render.height;
  const wider = viewHeight > 0 && viewHeight * outputAspect > viewWidth + 1;

  const rows: [string, string][] = [
    [
      tr('预览', 'Preview', lang),
      pathPreview
        ? tr('实时 · 光线追踪', 'Real-time · path traced', lang)
        : tr('实时 · 光栅渲染', 'Real-time · raster', lang),
    ],
    [
      tr('几何体', 'Geometry', lang),
      isZh
        ? `${formatCount(stats.triangles)} 三角面 · ${formatCount(stats.meshes)} 个部件`
        : `${formatCount(stats.triangles)} triangles · ${formatCount(stats.meshes)} objects`,
    ],
    [
      tr('相机', 'Camera', lang),
      camera.projection === 'perspective'
        ? isZh
          ? `透视 · ${Math.round(focalLengthMm(camera.fov))} mm（35mm 等效）`
          : `Perspective · ${Math.round(focalLengthMm(camera.fov))} mm (35 mm equiv.)`
        : tr('正交', 'Orthographic', lang),
    ],
    [tr('输出尺寸', 'Output', lang), `${render.width} × ${render.height}`],
  ];

  return (
    <div
      aria-label={tr('视口参数面板', 'Heads-up display', lang)}
      className="pointer-events-none rounded-lg border border-line bg-panel/80 px-2.5 py-2 backdrop-blur-sm"
    >
      <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-micro leading-tight">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-faint">{label}</dt>
            <dd className="text-ink-dim tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {wider && (
        <p className="mt-1 max-w-[210px] text-micro leading-snug text-ink-faint">
          {tr(
            '设定输出画幅比当前视口更宽，最终出图两侧将包含更多视野。',
            'The output is wider than this view; the render shows more at the sides.',
            lang,
          )}
        </p>
      )}
      {rendering && (
        <p className="mt-1 text-micro text-accent">
          {tr('正在渲染…', 'Rendering…', lang)}
        </p>
      )}
    </div>
  );
}
