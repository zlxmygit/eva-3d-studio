import { useEffect } from 'react';
import { useUI, type Toast } from '../store/ui';
import { selectIsEmpty, useProject } from '../store/project';
import { cancelCadImport, cancelRender, confirmCadImport, exportRender } from '../actions';
import { Button, IconButton, Modal, Segmented } from './controls';
import type { CadDetail } from '../io/importCad';
import { Icon, type IconName } from './Icon';
import { formatDuration } from '../lib/util';
import { describeRenderI18n, tr, useLang } from '../lib/i18n';

const TOAST_STYLE: Record<string, { icon: IconName; ring: string; tint: string }> = {
  info: { icon: 'info', ring: 'border-line', tint: 'text-ink-dim' },
  success: { icon: 'check', ring: 'border-ok/40', tint: 'text-ok' },
  warn: { icon: 'alert', ring: 'border-accent-dim', tint: 'text-accent' },
  error: { icon: 'alert', ring: 'border-danger/50', tint: 'text-danger' },
};

export function Toasts() {
  const lang = useLang();
  const toasts = useUI((state) => state.toasts);
  const dismiss = useUI((state) => state.dismissToast);
  const history = useUI((state) => state.toastHistory);
  const open = useUI((state) => state.toastHistoryOpen);
  const setOpen = useUI((state) => state.setToastHistoryOpen);

  const renderToast = (toast: Toast, key: string, onClose?: () => void, at?: number) => {
    const style = TOAST_STYLE[toast.kind] ?? TOAST_STYLE.info;
    return (
      <div
        key={key}
        className={`pointer-events-auto flex gap-2.5 rounded-lg border bg-raised px-3 py-2.5 shadow-xl ${style.ring}`}
      >
        <span className={`mt-px shrink-0 ${style.tint}`}>
          <Icon name={style.icon} size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-ctl text-ink">{toast.message}</p>
          {toast.detail && (
            <p className="mt-0.5 text-label leading-snug text-ink-dim">{toast.detail}</p>
          )}
          {at !== undefined && (
            <p className="mt-0.5 text-label text-ink-faint tabular-nums">
              {new Date(at).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              })}
            </p>
          )}
        </div>
        {onClose && (
          <IconButton
            icon="close"
            size={18}
            tip={tr('关闭', 'Dismiss', lang)}
            onClick={onClose}
          />
        )}
      </div>
    );
  };

  return (
    <div
      aria-live="polite"
      data-testid="toasts"
      className="pointer-events-none absolute top-2.5 right-2.5 z-40 flex w-[300px] max-w-[calc(100%-20px)] flex-col items-end gap-1.5"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
    >
      <div className="pointer-events-auto rounded-lg border border-line bg-panel/85 p-1 backdrop-blur-sm">
        <IconButton
          icon="bell"
          size={24}
          active={open}
          tip={tr('历史通知 — 最近 10 条提示', 'Notification history — the last ten messages', lang)}
          onClick={() => setOpen(!open)}
        />
      </div>
      {open && (
        <div
          className="pointer-events-auto flex max-h-[60vh] w-full flex-col gap-1.5 overflow-y-auto rounded-xl border border-line bg-panel/95 p-2 shadow-xl"
          data-testid="toast-history"
        >
          {history.length === 0 ? (
            <p className="px-1 py-1 text-label text-ink-dim">
              {tr('暂无通知记录。', 'No notifications yet.', lang)}
            </p>
          ) : (
            [...history].reverse().map((toast) => renderToast(toast, `h-${toast.id}`, undefined, toast.at))
          )}
        </div>
      )}
      {!open && toasts.map((toast) => renderToast(toast, toast.id, () => dismiss(toast.id)))}
    </div>
  );
}

export function ConfirmDialog() {
  const lang = useLang();
  const confirmation = useUI((state) => state.confirmation);
  const close = useUI((state) => state.closeConfirmation);

  if (!confirmation) return null;

  const cancel = () => {
    confirmation.onCancel?.();
    close();
  };

  return (
    <Modal
      title={confirmation.title}
      onClose={cancel}
      footer={
        <>
          <Button onClick={cancel}>{tr('取消', 'Cancel', lang)}</Button>
          <Button
            tone={confirmation.destructive ? 'danger' : 'primary'}
            onClick={() => {
              confirmation.onConfirm();
              close();
            }}
          >
            {confirmation.confirmLabel}
          </Button>
        </>
      }
    >
      {confirmation.body}
    </Modal>
  );
}

export function CadDetailDialog() {
  const lang = useLang();
  const isZh = lang === 'zh';
  const pending = useUI((state) => state.cadImport);
  const detail = useUI((state) => state.cadDetail);
  const setDetail = useUI((state) => state.setCadDetail);

  if (!pending) return null;

  const text = isZh
    ? detail === 'standard'
      ? {
          use: '适合绝大多数产品浏览、装配体及哑光/亮面外观预览，兼顾导入速度与流畅度。',
          cost: '对于大曲率镜面镀铬或高折玻璃件，近景光追下表面高光可能略带轻微棱面折线感。',
        }
      : {
          use: '推荐用于玻璃瓶身、电镀铬件等高反光曲面材质，以及特写级电商主图精修渲染。',
          cost: '相比标准精度三角面数与解析耗时约提升 3 倍，超大装配体可能会占用较多显存并使视口变慢。',
        }
    : detail === 'standard'
      ? {
          use: 'Right for most work: viewing, assemblies, matte and glossy parts, and renders where the surface is not a mirror.',
          cost: 'Curved glass or chrome in a path-traced render can show faint facets as wavy or crinkled reflections.',
        }
      : {
          use: 'Choose it for glass, chrome and other mirror-like curved surfaces in a path-traced render, and for close-up product shots.',
          cost: 'Roughly 3× the triangles and import time. Expect a slower import, heavier viewport and longer path-tracer start-up.',
        };

  return (
    <Modal
      title={tr('导入 CAD 实体模型', 'Import CAD model', lang)}
      onClose={cancelCadImport}
      footer={
        <>
          <Button onClick={cancelCadImport}>{tr('取消', 'Cancel', lang)}</Button>
          <Button tone="primary" onClick={() => confirmCadImport(detail)}>
            {tr('确认导入', 'Import', lang)}
          </Button>
        </>
      }
    >
      <p className="mb-2">
        <span className="text-ink">{pending.fileName}</span>{' '}
        {tr(
          '为工业参数化 CAD 文件，导入时需在本地将其曲面离散为三角网格。请选择网格细分精度：',
          'is a CAD file, so its surfaces are cut into triangles on import. How finely is up to you.',
          lang,
        )}
      </p>
      <div className="mb-2.5 flex items-center gap-1.5">
        <Segmented<CadDetail>
          value={detail}
          onChange={setDetail}
          options={[
            { value: 'standard', label: tr('标准精度', 'Standard', lang) },
            { value: 'fine', label: tr('高精细度', 'Fine', lang) },
          ]}
        />
      </div>
      <p className="mb-1.5">
        <span className="text-ink">{tr('适用场景：', 'When: ', lang)}</span>
        {text.use}
      </p>
      <p className="mb-1.5">
        <span className="text-ink">
          {detail === 'fine'
            ? tr('性能开销：', 'Downsides: ', lang)
            : tr('精度限制：', 'Limit: ', lang)}
        </span>
        {text.cost}
      </p>
      <p className="text-ink-faint">
        {tr(
          '仅对当前导入模型生效，如需调整可重新导入该文件。',
          'Chosen per model. To change it later, import the file again.',
          lang,
        )}
      </p>
    </Modal>
  );
}

export function BusyBar() {
  const busy = useUI((state) => state.busy);
  const isEmpty = useProject(selectIsEmpty);
  if (!busy || isEmpty) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-3 left-1/2 z-80 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-raised px-3 py-1.5 shadow-xl"
    >
      <span className="size-2 animate-pulse rounded-full bg-accent" />
      <span className="text-label text-ink">{busy}</span>
    </div>
  );
}

export function RenderPreview() {
  const lang = useLang();
  const previewId = useUI((state) => state.previewRenderId);
  const render = useUI(
    (state) => state.renders.find((item) => item.id === previewId) ?? null,
  );
  const close = useUI((state) => state.setPreviewRender);

  useEffect(() => {
    if (!render) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [render, close]);

  if (!render) return null;

  return (
    <div
      className="fixed inset-0 z-85 flex flex-col bg-shell/95"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close(null);
      }}
    >
      <div className="flex h-9 shrink-0 items-center gap-3 border-b border-line px-3">
        <p className="text-title text-ink">
          {render.engine === 'pathtrace'
            ? tr('光线追踪渲染结果', 'Path-traced render', lang)
            : tr('渲染结果预览', 'Render', lang)}
        </p>
        <p className="text-label text-ink-faint tabular-nums">
          {render.width} × {render.height} ·{' '}
          {describeRenderI18n(render.engine, render.samples, lang)} ·{' '}
          {formatDuration(render.durationMs)}
        </p>
        <div className="flex-1" />
        <Button icon="export" onClick={() => void exportRender(render.id)}>
          {tr('导出 PNG', 'Export PNG', lang)}
        </Button>
        <IconButton
          icon="close"
          tip={tr('关闭  ·  Esc', 'Close  ·  Esc', lang)}
          onClick={() => close(null)}
        />
      </div>

      <div
        className="grid min-h-0 flex-1 place-items-center overflow-auto p-4"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) close(null);
        }}
      >
        <img
          src={render.url}
          alt={tr(`渲染输出 ${render.width}×${render.height}`, `Render at ${render.width} by ${render.height}`, lang)}
          className="max-h-full max-w-full object-contain"
          style={{
            background:
              'repeating-conic-gradient(#1c1f23 0% 25%, #15171a 0% 50%) 50%/16px 16px',
          }}
        />
      </div>
    </div>
  );
}

export function RenderProgress() {
  const lang = useLang();
  const progress = useUI((state) => state.renderProgress);

  useEffect(() => {
    if (!progress.active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelRender();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [progress.active]);

  if (!progress.active) return null;

  const fraction = progress.total > 0 ? progress.sample / progress.total : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('正在渲染', 'Rendering', lang)}
      className="fixed inset-0 z-95 grid place-items-center bg-shell p-4"
    >
      <div className="w-full max-w-[380px] rounded-xl border border-line bg-panel p-5 shadow-xl">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-title text-ink">{tr('正在渲染成图', 'Rendering', lang)}</p>
          <p className="text-ctl text-ink-dim tabular-nums">
            {progress.total > 0 ? `${Math.round(fraction * 100)}%` : ''}
          </p>
        </div>
        <p className="mt-0.5 text-label text-ink-faint">{progress.stage}</p>
        <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-well">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-150"
            style={{ width: `${fraction * 100}%` }}
          />
        </div>
        <div className="mt-3.5 flex items-center justify-between">
          <p className="text-label text-ink-faint">
            {tr('按 Esc 可随时中止', 'Esc cancels', lang)}
          </p>
          <Button icon="stop" onClick={cancelRender}>
            {tr('取消渲染', 'Cancel', lang)}
          </Button>
        </div>
      </div>
    </div>
  );
}
