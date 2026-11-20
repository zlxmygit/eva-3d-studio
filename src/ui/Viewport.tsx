import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { SceneRoot } from '../scene/SceneRoot';
import { pickDepthAt, pickNodeAt, pickSurfaceAt } from '../scene/viewportApi';
import { lightForSpot } from '../scene/lightPlacement';
import { worldToMm } from '../render/depthOfField';
import { selectIsEmpty, useProject } from '../store/project';
import { useUI } from '../store/ui';
import { Hud } from './Hud';
import {
  addExampleModel,
  selectAndReveal,
  fitSelected,
  fitView,
  importModel,
  togglePathPreview,
  importModelFiles,
  saveProject,
} from '../actions';
import { Button, IconButton, Tip } from './controls';
import { Toasts } from './Overlays';
import { ViewCube } from './ViewCube';
import { Icon } from './Icon';
import { SUPPORTED_EXTENSIONS } from '../io/importModel';
import { getLang, tr, useLang, type Lang } from '../lib/i18n';

function OutputFrame({
  size,
  width,
  height,
}: {
  size: { width: number; height: number };
  width: number;
  height: number;
}) {
  if (size.width === 0 || size.height === 0 || width === 0 || height === 0) return null;
  const frameWidth = size.height * (width / height);
  if (frameWidth >= size.width - 1) return null;
  const band = (size.width - frameWidth) / 2;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true" data-testid="output-frame">
      <div className="absolute inset-y-0 left-0 bg-shell/60" style={{ width: band }} />
      <div className="absolute inset-y-0 right-0 bg-shell/60" style={{ width: band }} />
      <div
        className="absolute inset-y-0 border-x border-line-strong"
        style={{ left: band, width: frameWidth }}
      />
    </div>
  );
}

class CanvasBoundary extends Component<
  { children: ReactNode; onRetry: () => void; lang: Lang },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('The 3D view could not start', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { lang } = this.props;
    return (
      <div className="absolute inset-0 grid place-items-center bg-shell p-6">
        <div className="max-w-[360px] rounded-xl border border-danger/40 bg-panel p-5 text-center">
          <span className="mx-auto mb-2 grid size-7 place-items-center rounded-full border border-danger/40 text-danger">
            <Icon name="alert" />
          </span>
          <h2 className="text-title font-medium text-ink">
            {tr('无法初始化 3D 视口', 'The 3D view could not start', lang)}
          </h2>
          <p className="mt-1 text-ctl leading-relaxed text-ink-dim">
            {tr(
              '浏览器未能分配 WebGL 图形上下文，通常发生于显卡驱动重置之后。请彻底重启浏览器后重新加载，并确保浏览器硬件加速已开启。',
              'The browser would not give this page a graphics context. That usually follows a GPU reset: quit the browser completely, open it again and reload.',
              lang,
            )}
          </p>
          <div className="mt-3 flex justify-center gap-1.5">
            <Button
              tone="primary"
              onClick={() => {
                this.setState({ failed: false });
                this.props.onRetry();
              }}
            >
              {tr('重试', 'Try again', lang)}
            </Button>
          </div>
        </div>
      </div>
    );
  }
}

const CLICK_SLOP = 5;

const VIEW_TOOL_CURSOR = {
  select: '',
  pan: 'cursor-grab',
  orbit: 'cursor-move',
  zoom: 'cursor-zoom-in',
} as const;

export function Viewport() {
  const lang = useLang();
  const host = useRef<HTMLDivElement>(null);
  const pressed = useRef<{ x: number; y: number } | null>(null);
  const [dragDepth, setDragDepth] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const isEmpty = useProject(selectIsEmpty);
  const showGrid = useUI((state) => state.showGrid);
  const setShowGrid = useUI((state) => state.setShowGrid);
  const showHud = useUI((state) => state.showHud);
  const setShowHud = useUI((state) => state.setShowHud);
  const showLightHelpers = useUI((state) => state.showLightHelpers);
  const setShowLightHelpers = useUI((state) => state.setShowLightHelpers);
  const selectedNodeId = useUI((state) => state.selectedNodeId);
  const busy = useUI((state) => state.busy);
  const busyProgress = useUI((state) => state.busyProgress);
  const busyEstimate = useUI((state) => state.busyEstimate);
  const contextLost = useUI((state) => state.contextLost);
  const contextLostNote = useUI((state) => state.contextLostNote);
  const canvasEpoch = useUI((state) => state.canvasEpoch);

  const showFrame = useUI((state) => state.showFrame);
  const pickingFocus = useUI((state) => state.pickingFocus);
  const aimingLight = useUI((state) => state.aimingLight);
  const viewTool = useUI((state) => state.viewTool);
  const paintBrush = useUI((state) => state.paintBrush);
  const pathPreview = useUI((state) => state.pathPreview);
  const pathSamples = useUI((state) => state.pathPreviewSamples);
  const pathPaused = useUI((state) => state.pathPaused);
  const setPathPaused = useUI((state) => state.setPathPaused);
  const previewLimit = useProject((state) => state.render.previewSamples);
  const outputWidth = useProject((state) => state.render.width);
  const outputHeight = useProject((state) => state.render.height);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const toNdc = useCallback((clientX: number, clientY: number) => {
    const rect = host.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -(((clientY - rect.top) / rect.height) * 2 - 1),
    };
  }, []);

  const onPointerDown = (event: React.PointerEvent) => {
    pressed.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const curLang = getLang();
    const ndc = toNdc(event.clientX, event.clientY);
    const ui = useUI.getState();

    const draggedMaterial = ui.dragMaterialId;
    if (draggedMaterial) {
      ui.setDragMaterial(null);
      const nodeId = ndc ? pickNodeAt(ndc.x, ndc.y) : null;
      if (!nodeId) {
        ui.toast(
          'info',
          tr('未命中物体', 'Nothing there', curLang),
          tr('请将材质球拖拽至三维模型表面以应用。', 'Drop a material onto an object to apply it.', curLang),
        );
        return;
      }
      const node = useProject.getState().nodes[nodeId];
      if (node?.kind === 'mesh') {
        useProject.getState().assignMaterial(nodeId, draggedMaterial);
        selectAndReveal(nodeId);
      } else if (node) {
        useProject.getState().assignMaterialToModel(node.modelId, draggedMaterial);
      }
      return;
    }

    const start = pressed.current;
    pressed.current = null;
    if (!start || !ndc) return;
    const moved =
      Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y);
    if (moved > CLICK_SLOP) return;

    if (ui.pickingFocus) {
      const depth = pickDepthAt(ndc.x, ndc.y);
      if (depth === null) {
        ui.toast(
          'info',
          tr('未命中模型', 'Nothing there', curLang),
          tr('请点击模型表面以设定景深对焦点。', 'Click on the model to focus on it.', curLang),
        );
        return;
      }
      ui.setPickingFocus(false);
      useProject.getState().updateRender({ focusDistance: depth }, 'render-focus');
      ui.toast(
        'success',
        tr('焦点已设定', 'Focal point set', curLang),
        tr(
          `距离相机 ${Math.round(worldToMm(depth))} mm。`,
          `${Math.round(worldToMm(depth))} mm from the camera.`,
          curLang,
        ),
      );
      return;
    }

    if (ui.aimingLight) {
      const surface = pickSurfaceAt(ndc.x, ndc.y);
      if (!surface) {
        ui.toast(
          'info',
          tr('未命中模型', 'Nothing there', curLang),
          tr('请点击模型表面以自动定位光源照射该区域。', 'Click on the model to place a light that lights that spot.', curLang),
        );
        return;
      }
      ui.setAimingLight(false);
      const lights = useProject.getState().lights;
      const id = ui.selectedLightId ?? lights[0]?.id;
      if (!id) return;
      useProject.getState().updateLight(id, lightForSpot(surface.point, surface.normal), `light-${id}-aim-spot`);
      ui.toast(
        'success',
        tr('灯光已瞄准该位置', 'Light aimed', curLang),
        tr('光源已沿法线方向就位，可继续在右侧微调亮度与尺寸。', 'It now lights the spot you clicked. Fine-tune it with the sliders below.', curLang),
      );
      return;
    }

    if (ui.viewTool !== 'select') return;

    if (ui.paintBrush && ui.selectedMaterialId) {
      const nodeId = pickNodeAt(ndc.x, ndc.y);
      const node = nodeId ? useProject.getState().nodes[nodeId] : null;
      if (node?.kind === 'mesh') {
        useProject.getState().assignMaterial(node.id, ui.selectedMaterialId);
      } else if (node) {
        useProject.getState().assignMaterialToModel(node.modelId, ui.selectedMaterialId);
      }
      return;
    }

    const hit = pickNodeAt(ndc.x, ndc.y);
    if (!hit) ui.deselectMaterial();
    selectAndReveal(hit);
  };

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragDepth(0);
    const files = [...(event.dataTransfer?.files ?? [])];
    if (files.length > 0) void importModelFiles(files);
  };

  return (
    <div
      ref={host}
      className={`relative min-h-0 min-w-0 flex-1 bg-shell ${
        pickingFocus || aimingLight ? 'cursor-crosshair' : paintBrush && viewTool === 'select' ? 'cursor-cell' : VIEW_TOOL_CURSOR[viewTool]
      }`}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onDragEnter={(event) => {
        event.preventDefault();
        setDragDepth((depth) => depth + 1);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={() => setDragDepth((depth) => Math.max(0, depth - 1))}
      onDrop={onDrop}
    >
      <CanvasBoundary lang={lang} onRetry={() => useUI.getState().rebuildCanvas()}>
        <Canvas
          key={canvasEpoch}
          frameloop="demand"
          dpr={[1, 2]}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
          }}
          resize={{ scroll: false }}
        >
          <SceneRoot />
        </Canvas>
      </CanvasBoundary>

      {showFrame && <OutputFrame size={size} width={outputWidth} height={outputHeight} />}
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
        <Hud viewWidth={size.width} viewHeight={size.height} />
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5">
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-line bg-panel/85 p-1 backdrop-blur-sm">
          <IconButton
            size={30}
            iconSize={18}
            icon="frame"
            tip={tr('适配全部  ·  A', 'Fit all  ·  A', lang)}
            onClick={fitView}
          />
          <IconButton
            size={30}
            iconSize={18}
            icon="target"
            tip={tr('聚焦选中部件  ·  F', 'Frame selected  ·  F', lang)}
            onClick={fitSelected}
            disabled={!selectedNodeId}
          />
          <span className="mx-0.5 h-4 w-px bg-line" />
          <IconButton
            size={30}
            iconSize={18}
            icon="grid"
            tip={tr('地面参考网格  ·  G', 'Grid  ·  G', lang)}
            active={showGrid}
            onClick={() => setShowGrid(!showGrid)}
          />
          <IconButton
            size={30}
            iconSize={18}
            icon="light"
            tip={tr('显示灯光线框  ·  H', 'Show light positions  ·  H', lang)}
            active={showLightHelpers}
            onClick={() => setShowLightHelpers(!showLightHelpers)}
          />
          <IconButton
            size={30}
            iconSize={18}
            icon="info"
            tip={tr('场景与相机参数 HUD', 'Heads-up display — scene and output facts', lang)}
            active={showHud}
            onClick={() => setShowHud(!showHud)}
          />
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <ViewCube />
          <div className="flex items-center gap-1.5">
            {pathPreview && (
              <div
                className="rounded-lg border border-accent-dim bg-panel/85 px-2.5 py-1 text-label text-accent backdrop-blur-sm"
                data-testid="path-preview-label"
              >
                {pathSamples < 0
                  ? tr('实时光追预览 · 正在准备场景…', 'Path traced preview · preparing the scene…', lang)
                  : lang === 'zh'
                    ? `实时光追预览 · ${pathSamples} / ${previewLimit} 采样${pathSamples >= previewLimit ? ' · 已完成' : pathPaused ? ' · 已暂停' : ''}`
                    : `Path traced preview · ${pathSamples} / ${previewLimit} samples${pathSamples >= previewLimit ? ' · done' : pathPaused ? ' · paused' : ''}`}
              </div>
            )}
            {pathPreview && pathSamples >= 0 && pathSamples < previewLimit && (
              <div className="pointer-events-auto rounded-lg border border-line bg-panel/85 p-1 backdrop-blur-sm">
                <IconButton
                  size={30}
                  iconSize={18}
                  icon={pathPaused ? 'play' : 'pause'}
                  tip={
                    pathPaused
                      ? tr('继续采样降噪', 'Resume tracing', lang)
                      : tr('暂停采样 — 保留当前画面', 'Pause tracing — keep the picture as it is', lang)
                  }
                  onClick={() => setPathPaused(!pathPaused)}
                />
              </div>
            )}
            <div className="pointer-events-auto rounded-lg border border-line bg-panel/85 p-1 backdrop-blur-sm">
              <IconButton
                size={30}
                iconSize={18}
                icon="rays"
                tip={
                  pathPreview
                    ? tr('实时光追预览已开启 — 点击切回快速光栅预览', 'Path traced preview is on — switch back to the fast viewport', lang)
                    : tr('开启实时光线追踪预览（模拟真实折射、软阴影与漫反射）', 'Path traced preview — trace the viewport instead of rasterising it', lang)
                }
                active={pathPreview}
                onClick={togglePathPreview}
              />
            </div>
          </div>
        </div>
      </div>

      <Toasts />

      {dragDepth > 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-shell/70 ring-2 ring-accent ring-inset">
          <div className="flex flex-col items-center gap-2 text-ink">
            <Icon name="import" size={24} />
            <p className="text-title">{tr('松开鼠标即可导入模型', 'Drop to import', lang)}</p>
            <p className="text-label text-ink-dim">
              {SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`).join('  ')}
            </p>
          </div>
        </div>
      )}

      {isEmpty && dragDepth === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
          <div className="pointer-events-auto w-full max-w-[356px] rounded-xl border border-line bg-panel/92 p-5 backdrop-blur-sm">
            {busy ? (
              <div role="status" data-testid="import-progress">
                <div className="flex items-baseline gap-2">
                  <h2 className="min-w-0 flex-1 truncate text-title font-medium text-ink">{busy}</h2>
                  {busyProgress !== null && !busyEstimate && (
                    <span className="shrink-0 text-label text-ink-dim tabular-nums">
                      {Math.round(busyProgress * 100)} %
                    </span>
                  )}
                </div>
                <ImportBar progress={busyProgress} estimate={busyEstimate} />
                <p className="mt-2 text-label text-ink-faint">
                  {tr(
                    '大型工程或高精度 CAD 文件解析需要数秒，全程在本地浏览器完成。',
                    'A large model can take a moment to read and prepare.',
                    lang,
                  )}
                </p>
              </div>
            ) : (
              <>
                <h2 className="text-title font-medium text-ink">
                  {tr('当前画布为空', 'The scene is empty', lang)}
                </h2>
                <p className="mt-1 text-ctl leading-relaxed text-ink-dim">
                  {tr(
                    '将 GLB、STEP、IGES、OBJ、STL 或 3MF 模型拖入视口即可开始渲染，或点击加载内置示例玻璃瓶体验材质与光追效果。',
                    'Drag a model onto the viewport, or load the example bottle to start setting up materials and lighting.',
                    lang,
                  )}
                </p>

                <div className="mt-3 flex gap-1.5">
                  <Button tone="primary" icon="import" onClick={() => void importModel()}>
                    {tr('导入 3D 模型', 'Import model', lang)}
                  </Button>
                  <Button onClick={() => void addExampleModel()}>
                    {tr('示例玻璃瓶', 'Example bottle', lang)}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 grid place-items-center bg-shell/92">
          <div className="max-w-[360px] rounded-xl border border-danger/40 bg-panel p-5 text-center">
            <Tip text={tr('GPU 释放了 WebGL 上下文', 'The GPU dropped the WebGL context', lang)}>
              <span className="mx-auto mb-2 grid size-7 place-items-center rounded-full border border-danger/40 text-danger">
                <Icon name="alert" />
              </span>
            </Tip>
            <h2 className="text-title font-medium text-ink">
              {tr('图形渲染上下文丢失', 'Graphics context lost', lang)}
            </h2>
            <p className="mt-1 text-ctl leading-relaxed text-ink-dim">
              {tr(
                '浏览器回收了 WebGL 显存，通常由驱动重置或分辨率过大引起。场景数据仍保留在内存中，请先点击「恢复视口」或先保存工程。',
                'The browser released the GPU context, usually after a driver reset or because too many contexts were open. Your scene is still in memory: try Restore view first.',
                lang,
              )}
            </p>
            {contextLostNote && (
              <p className="mt-1.5 text-label text-ink-faint">{contextLostNote}</p>
            )}
            <div className="mt-3 flex justify-center gap-1.5">
              <Button onClick={() => void saveProject()} icon="save">
                {tr('保存工程', 'Save project', lang)}
              </Button>
              <Button
                tone="primary"
                onClick={() => {
                  useUI.getState().setContextLost(false);
                  useUI.getState().rebuildCanvas();
                }}
              >
                {tr('恢复视口', 'Restore view', lang)}
              </Button>
              <Button onClick={() => window.location.reload()}>
                {tr('刷新页面', 'Reload', lang)}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ImportBar({
  progress,
  estimate,
}: {
  progress: number | null;
  estimate: { to: number; seconds: number } | null;
}) {
  const fill = useRef<HTMLDivElement>(null);
  const start = progress ?? 0;

  useEffect(() => {
    const element = fill.current;
    if (!element || !estimate || typeof element.animate !== 'function') return;
    const animation = element.animate(
      [{ transform: `scaleX(${Math.max(start, 0.03)})` }, { transform: `scaleX(${estimate.to})` }],
      { duration: estimate.seconds * 1000, easing: 'cubic-bezier(0.15, 0.7, 0.3, 1)', fill: 'forwards' },
    );
    return () => animation.cancel();
  }, [estimate, start]);

  return (
    <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-well">
      <div
        ref={fill}
        className="h-full origin-left rounded-full bg-accent transition-transform duration-300"
        style={{
          width: '100%',
          transform: progress === null ? undefined : `scaleX(${Math.max(progress, 0.03)})`,
        }}
      />
    </div>
  );
}
