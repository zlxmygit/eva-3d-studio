import { useEffect, useReducer, useRef } from 'react';
import { useProject, DEFAULT_RENDER } from '../store/project';
import { useUI } from '../store/ui';
import { MAX_PIXELS, SAMPLE_PRESETS } from '../render/finalRender';
import { MAX_BOUNCES, PATH_SAMPLE_PRESETS } from '../render/pathTracedRender';
import { cancelRender, exportRender, runRender } from '../actions';
import { loadRenderDefaults, saveRenderDefaults } from '../store/renderDefaults';
import { formatDuration } from '../lib/util';
import type { RenderEngine, RenderSettings } from '../store/types';
import {
  Button,
  Field,
  Hint,
  IconButton,
  Segmented,
  Select,
  PresetButtons,
  Slider,
  Toggle,
  Tip,
} from './controls';
import { OutputSizeFields } from './panels/OutputSize';
import { PROJECT_WINDOW_WIDTH } from './ProjectWindow';
import { describeRenderI18n, formatTimeAgoI18n, tr, useLang } from '../lib/i18n';

const WIDTH = 520;
const MARGIN = 8;

function defaultPosition() {
  return {
    x: Math.max(MARGIN, window.innerWidth - PROJECT_WINDOW_WIDTH - WIDTH - 16),
    y: 84,
  };
}

function clamp(point: { x: number; y: number }) {
  return {
    x: Math.min(Math.max(MARGIN - WIDTH + 120, point.x), window.innerWidth - 120),
    y: Math.min(Math.max(0, point.y), Math.max(0, window.innerHeight - 40)),
  };
}

export function RenderWindow() {
  const lang = useLang();
  const open = useUI((state) => state.renderWindowOpen);
  const pos = useUI((state) => state.renderWindowPos);
  const setPos = useUI((state) => state.setRenderWindowPos);
  const setOpen = useUI((state) => state.setRenderWindowOpen);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const showFrame = useUI((state) => state.showFrame);
  const setShowFrame = useUI((state) => state.setShowFrame);
  const [, onResize] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const settings = useProject((state) => state.render);
  const perspective = useProject((state) => state.camera.projection === 'perspective');
  const dofOn = useProject((state) => state.render.depthOfField) && perspective;
  const fStop = useProject((state) => state.render.fStop);
  const updateRender = useProject((state) => state.updateRender);

  const progress = useUI((state) => state.renderProgress);
  const renders = useUI((state) => state.renders);
  const previewId = useUI((state) => state.previewRenderId);
  const setPreview = useUI((state) => state.setPreviewRender);
  const removeRender = useUI((state) => state.removeRender);
  const clearRenders = useUI((state) => state.clearRenders);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const state = useUI.getState();
      if (event.key === 'Escape' && !state.previewRenderId && !state.renderProgress.active) {
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('[data-render-window="true"]')) {
          state.setRenderWindowOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const tracing = settings.engine === 'pathtrace';

  const saveDefaults = () => {
    const { showFrame: frame, lockAspect } = useUI.getState();
    const ok = saveRenderDefaults(settings, { showFrame: frame, lockAspect });
    useUI.getState().toast(
      ok ? 'info' : 'error',
      ok ? tr('已存为默认参数', 'Saved as default', lang) : tr('无法保存参数', 'Could not save', lang),
      ok
        ? tr('后续新建场景及下次打开都将自动套用此渲染设置。', 'New scenes and the next visit start from these render settings.', lang)
        : tr('当前浏览器隐私模式或存储权限限制了本地保存。', 'This browser would not store it (a private window, or storage blocked).', lang),
    );
  };

  const restoreDefaults = () => {
    const saved = loadRenderDefaults();
    const builtIn = {
      engine: DEFAULT_RENDER.engine,
      width: DEFAULT_RENDER.width,
      height: DEFAULT_RENDER.height,
      samples: DEFAULT_RENDER.samples,
      pathSamples: DEFAULT_RENDER.pathSamples,
      bounces: DEFAULT_RENDER.bounces,
      denoise: DEFAULT_RENDER.denoise,
      denoiseStrength: DEFAULT_RENDER.denoiseStrength,
      transparentBackground: DEFAULT_RENDER.transparentBackground,
    };
    updateRender({ ...builtIn, ...saved.render }, 'render-defaults');
    setShowFrame(saved.showFrame ?? true);
    useUI.getState().setLockAspect(saved.lockAspect ?? true);
    useUI.getState().toast('info', tr('已恢复默认渲染设置', 'Default render settings restored', lang));
  };

  const megapixels = (settings.width * settings.height) / 1_000_000;
  const tooBig = settings.width * settings.height > MAX_PIXELS;
  const at = clamp(pos ?? defaultPosition());

  const onTitlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    drag.current = { dx: event.clientX - at.x, dy: event.clientY - at.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onTitlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos(clamp({ x: event.clientX - drag.current.dx, y: event.clientY - drag.current.dy }));
  };
  const onTitlePointerUp = () => {
    drag.current = null;
  };

  return (
    <section
      role="dialog"
      aria-label={tr('渲染设置窗口', 'Render window', lang)}
      data-render-window="true"
      className="fixed z-60 flex flex-col overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl"
      style={{ left: at.x, top: at.y, width: WIDTH, maxHeight: 'calc(100vh - 104px)' }}
    >
      <div
        onPointerDown={onTitlePointerDown}
        onPointerMove={onTitlePointerMove}
        onPointerUp={onTitlePointerUp}
        onPointerCancel={onTitlePointerUp}
        className="flex h-9 shrink-0 cursor-grab touch-none items-center gap-2 border-b border-line px-2.5 active:cursor-grabbing"
      >
        <h2 className="text-title font-medium text-ink">{tr('高清渲染', 'Render', lang)}</h2>
        <span className="text-label text-ink-faint tabular-nums">
          {settings.width} × {settings.height} ·{' '}
          {tracing
            ? lang === 'zh'
              ? `${settings.pathSamples} 采样`
              : `${settings.pathSamples} sample${settings.pathSamples === 1 ? '' : 's'}`
            : lang === 'zh'
              ? `${settings.samples} 通道`
              : `${settings.samples} pass${settings.samples === 1 ? '' : 'es'}`}{' '}
          · {megapixels.toFixed(1)} MP
        </span>
        <div className="flex-1" />

        {progress.active ? (
          <>
            <span className="text-label text-ink-dim tabular-nums">{progress.stage}</span>
            <div className="h-[3px] w-20 overflow-hidden rounded-full bg-well">
              <div
                className="h-full bg-accent"
                style={{
                  width: `${progress.total > 0 ? (progress.sample / progress.total) * 100 : 0}%`,
                }}
              />
            </div>
            <Button icon="stop" onClick={cancelRender}>
              {tr('取消', 'Cancel', lang)}
            </Button>
          </>
        ) : (
          <Button
            tone="primary"
            icon="render"
            onClick={() => void runRender()}
            disabled={tooBig}
            label={tr('开始渲染成图', 'Render image', lang)}
            tip={tr('按设定分辨率开始高清渲染  ·  ⌘↵', 'Render at full resolution  ·  ⌘↵', lang)}
          >
            {tr('开始渲染', 'Render', lang)}
          </Button>
        )}
        <IconButton
          icon="close"
          tip={tr('关闭  ·  Esc', 'Close  ·  Esc', lang)}
          label={tr('关闭渲染窗口', 'Close render window', lang)}
          size={22}
          onClick={() => setOpen(false)}
        />
      </div>

      <div className="scroll-y min-h-0 flex-1">
        <div className="border-b border-line px-3 py-2.5">
          <p className="mb-2 text-label text-ink-dim">{tr('输出画幅', 'Output', lang)}</p>

          <OutputSizeFields />

          <Field
            label={tr('画幅参考框', 'Show frame', lang)}
            tip={tr(
              '在视口中标出最终成图的裁剪边界。两种引擎都会保留垂直视野，宽度随设定宽高比自适应。',
              'Outline in the viewport what the final image will contain. Both engines keep the camera’s vertical view and let the width follow the aspect ratio.',
              lang,
            )}
          >
            <Toggle
              checked={showFrame}
              onChange={setShowFrame}
              label={tr('显示画幅框', 'Show frame', lang)}
            />
          </Field>
          <div className="mb-3.5">
            <Hint>
              {tr(
                '在工作视口中预览实际输出裁切范围。',
                'Draws an outline in the viewport showing what the final image will contain.',
                lang,
              )}
            </Hint>
          </div>

          <Field
            label={tr('透明底输出', 'Transparent', lang)}
            tip={tr(
              '隐藏背景，将产品连同地面接触阴影一起输出为透明通道 PNG，方便直接合成电商详情页或白底图。',
              'Render the background as alpha, for placing the product on another backdrop. Renders are saved as PNG.',
              lang,
            )}
          >
            <Toggle
              checked={settings.transparentBackground}
              onChange={(transparentBackground) => updateRender({ transparentBackground })}
              label={tr('透明背景', 'Transparent background', lang)}
            />
          </Field>
        </div>

        <div className="border-b border-line px-3 py-2.5">
          <p className="mb-2 text-label text-ink-dim">{tr('渲染质量与引擎', 'Quality', lang)}</p>

          <div className="mb-2.5 flex items-center gap-1.5">
            <Segmented<RenderEngine>
              value={settings.engine}
              onChange={(engine) => updateRender({ engine })}
              options={[
                {
                  value: 'raster',
                  label: tr('光栅渲染 (极速)', 'Raster', lang),
                  tip: tr('极速出图。与实时视口同源的光照与反射算法，耗时仅需数秒。', 'Fast. Shades each surface once from the environment — the same as the viewport.', lang),
                },
                {
                  value: 'pathtrace',
                  label: tr('光线追踪 (摄影级)', 'Path traced', lang),
                  tip: tr('摄影级真实感。追踪光线多次反弹，呈现精准的玻璃折射、焦散、次表面散射与物理柔影。', 'Slow. Follows light as it bounces, which gives colour bleed, real soft shadows and true refraction.', lang),
                },
              ]}
            />
          </div>

          {tracing ? (
            <>
              <Slider
                label={tr('采样数 (Samples)', 'Samples', lang)}
                tip={tr('每像素追踪的光线数量。采样越高质量越细腻，噪点越少。', 'Rays traced per pixel. Noise falls as the square root of this, so halving the grain takes four times as many.', lang)}
                value={settings.pathSamples}
                onChange={(pathSamples) =>
                  updateRender(
                    { pathSamples: Math.round(pathSamples) },
                    'render-path-samples',
                  )
                }
                min={8}
                max={2048}
                step={8}
                decimals={0}
                defaultValue={128}
              />

              <PresetButtons
                label={tr('快捷采样预设', 'Path traced samples', lang)}
                values={PATH_SAMPLE_PRESETS}
                value={settings.pathSamples}
                onChange={(count) => updateRender({ pathSamples: count })}
              />

              <Slider
                label={tr('光线反弹次数', 'Bounces', lang)}
                tip={tr('单束光线最多经过表面反射/折射的次数。哑光材质 2 次即可，透明玻璃或抛光金属建议 5 次以上。', 'How many surfaces a ray may strike before it is given up on. Two is enough for a matte product; glass and polished metal need more.', lang)}
                value={settings.bounces}
                onChange={(bounces) =>
                  updateRender({ bounces: Math.round(bounces) }, 'render-bounces')
                }
                min={1}
                max={MAX_BOUNCES}
                step={1}
                decimals={0}
                defaultValue={5}
              />

              <Field
                label={tr('智能降噪', 'Denoise', lang)}
                tip={tr('抹平残余光追噪点。速度极快，但会略微柔化极致纹理；超高采样时建议关闭以保留锐度。', 'Smooths what grain is left. Fast, and it costs a little of the finest detail — turn it off for a very high sample count.', lang)}
              >
                <Toggle
                  checked={settings.denoise}
                  onChange={(denoise) => updateRender({ denoise })}
                  label={tr('智能降噪', 'Denoise', lang)}
                />
              </Field>

              {settings.denoise && (
                <div className="mb-2.5 flex items-center gap-1.5">
                  <Segmented<RenderSettings['denoiseStrength']>
                    value={settings.denoiseStrength}
                    onChange={(denoiseStrength) => updateRender({ denoiseStrength })}
                    options={[
                      { value: 'light', label: tr('轻度', 'Light', lang), tip: tr('保留最多微小细节，玻璃部分可能仍有极细微噪点。', 'Keeps the most fine detail; leaves some grain in glass.', lang) },
                      { value: 'medium', label: tr('适中', 'Medium', lang), tip: tr('有效抚平玻璃噪点同时保持主体轮廓锐利。', 'Removes most grain from glass and keeps edges sharp.', lang) },
                      { value: 'strong', label: tr('强力', 'Strong', lang), tip: tr('画面最平滑，细小边缘会略有柔化；追求极致玻璃通透感请增加采样数。', 'Smoothest result; softens fine edges a little.', lang) },
                    ]}
                  />
                </div>
              )}

              <div className="mt-2 border-t border-line pt-2">
                <Hint>
                  {tr(
                    '光线会在物体表面间真实反弹，自动产生环境遮蔽、色溢与真实玻璃折射，渲染耗时通常在数十秒至数分钟不等。',
                    'Light bounces between surfaces, so colour carries from one part to the next, corners darken on their own and glass refracts what is really behind it. Expect tens of seconds to minutes.',
                    lang,
                  )}
                </Hint>
                <Hint>
                  {dofOn
                    ? tr(`当前景深已开启 (f/${fStop.toFixed(1)})，可在「相机镜头」面板调整光圈与焦点。`, `Depth of field is on (f/${fStop.toFixed(1)}). Change it on the Camera tab.`, lang)
                    : tr('当前景深已关闭，可在「相机镜头」面板中开启。', 'Depth of field is off. Turn it on in the Camera tab.', lang)}
                </Hint>
              </div>
            </>
          ) : (
            <>
              <Slider
                label={tr('多重采样通道', 'Passes', lang)}
                tip={tr('通过亚像素抖动叠加多次渲染以获得高质量抗锯齿与柔和光学景深。', 'Each pass re-renders the frame with a sub-pixel offset and averages the result. More passes mean cleaner edges and smoother depth of field.', lang)}
                value={settings.samples}
                onChange={(samples) =>
                  updateRender({ samples: Math.round(samples) }, 'render-samples')
                }
                min={1}
                max={256}
                step={1}
                decimals={0}
                defaultValue={24}
              />

              <PresetButtons
                label={tr('光栅通道预设', 'Raster samples', lang)}
                values={SAMPLE_PRESETS}
                value={settings.samples}
                onChange={(count) => updateRender({ samples: count })}
              />

              <Hint>
                {dofOn
                  ? tr(`当前景深已开启 (f/${fStop.toFixed(1)})，可在「相机镜头」面板调整。`, `Depth of field is on (f/${fStop.toFixed(1)}). Change it on the Camera tab.`, lang)
                  : tr('当前景深已关闭，可在「相机镜头」面板中开启。', 'Depth of field is off. Turn it on in the Camera tab.', lang)}
              </Hint>

              <div className="mt-2 border-t border-line pt-2">
                <Hint>
                  {tr(
                    '使用与视口相同的高速光栅管线在目标分辨率下抗锯齿累加出图；若需真实折射与光线反弹，请切换为「光线追踪」。',
                    'The same renderer as the viewport, at output resolution and averaged over the passes above. Light does not bounce between surfaces — switch the engine for that.',
                    lang,
                  )}
                </Hint>
              </div>
            </>
          )}
        </div>

        <div className="border-b border-line px-3 py-2.5">
          <p className="mb-2 text-label text-ink-dim">{tr('个人默认配置', 'Defaults', lang)}</p>
          <div className="flex gap-1.5">
            <Button
              onClick={saveDefaults}
              tip={tr('将上方分辨率、透明底、引擎与采样参数存为本地浏览器默认配置。', 'Keep the output and quality settings above in this browser, for new scenes and the next visit.', lang)}
            >
              {tr('保存为默认', 'Save as default', lang)}
            </Button>
            <Button
              onClick={restoreDefaults}
              tip={tr('恢复已保存的默认渲染参数（若未保存则恢复系统初始设置）。', 'Set the output and quality settings back to the saved defaults, or to the built-in ones if none are saved.', lang)}
            >
              {tr('恢复默认', 'Restore default', lang)}
            </Button>
          </div>
        </div>

        <div className="border-b border-line px-3 py-2.5">
          <p className="mb-2 text-label text-ink-dim">{tr('视口实时光追上限', 'Viewport preview', lang)}</p>
          <Field
            label={tr('停止阈值', 'Stop at', lang)}
            tip={tr('开启视口实时光追预览时，累积到此采样数后自动暂停以节省显卡资源；旋转视角后会自动继续采样。', 'The path traced preview in the viewport adds samples until it reaches this count, then stops so the GPU can rest.', lang)}
          >
            <Select
              value={String(settings.previewSamples)}
              onChange={(value) => updateRender({ previewSamples: Number(value) })}
              options={[64, 128, 256, 512, 1024, 2048].map((n) => ({
                value: String(n),
                label: lang === 'zh' ? `${n} 次采样` : `${n} samples`,
              }))}
            />
          </Field>
        </div>

        <div className="px-3 py-2.5">
          <div className="mb-2 flex items-center gap-2">
            <p className="text-label text-ink-dim">{tr('成图历史记录', 'History', lang)}</p>
            <div className="flex-1" />
            {renders.length > 0 && (
              <IconButton
                icon="trash"
                tip={tr('清空全部历史成图', 'Clear render history', lang)}
                size={20}
                onClick={clearRenders}
              />
            )}
          </div>

          {renders.length === 0 ? (
            <Hint>
              {tr(
                '渲染完成的图片会暂存于当前标签页的列表中，请及时导出所需的 PNG 成图。',
                'Renders appear here. They are kept in this tab only — export the ones you want to keep.',
                lang,
              )}
            </Hint>
          ) : (
            <div className="scroll-y min-h-0 flex-1">
              <ul className="flex flex-wrap gap-1.5">
                {renders.map((render) => {
                  const active = previewId === render.id;
                  return (
                    <li key={render.id}>
                      <div
                        className={`group relative overflow-hidden rounded-md border ${
                          active ? 'border-accent-dim' : 'border-line'
                        }`}
                      >
                        <Tip
                          text={`${render.width}×${render.height} · ${describeRenderI18n(render.engine, render.samples, lang)} · ${formatDuration(render.durationMs)}`}
                        >
                          <button
                            type="button"
                            onClick={() => setPreview(render.id)}
                            className="block"
                          >
                            <img
                              src={render.url}
                              alt={tr(`成图 ${render.width}×${render.height}`, `Render at ${render.width} by ${render.height}`, lang)}
                              className="block h-[70px] w-auto max-w-[130px] object-contain"
                              style={{
                                background:
                                  'repeating-conic-gradient(#1c1f23 0% 25%, #15171a 0% 50%) 50%/10px 10px',
                              }}
                            />
                          </button>
                        </Tip>

                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-shell/85 px-1 py-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <span className="text-micro text-ink-faint tabular-nums">
                            {formatTimeAgoI18n(render.createdAt, lang)}
                          </span>
                          <span className="flex">
                            <IconButton
                              icon="export"
                              tip={tr('导出 PNG', 'Export PNG', lang)}
                              size={16}
                              onClick={() => void exportRender(render.id)}
                            />
                            <IconButton
                              icon="close"
                              tip={tr('删除', 'Discard', lang)}
                              size={16}
                              onClick={() => removeRender(render.id)}
                            />
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
