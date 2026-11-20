import { useState } from 'react';
import { Button } from './controls';
import { tr, useLang } from '../lib/i18n';

function looksLikeMobile() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
  const phoneUa = /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
  return phoneUa || (coarse && noHover) || window.innerWidth < 700;
}

export function DesktopNotice() {
  const lang = useLang();
  const [show, setShow] = useState(looksLikeMobile);
  if (!show) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="desktop-notice-title"
      className="fixed inset-0 z-200 grid place-items-center bg-shell p-6"
    >
      <div className="flex max-w-[360px] flex-col gap-3 text-ctl leading-snug text-ink">
        <h1 id="desktop-notice-title" className="text-[15px] font-medium">
          {tr('建议使用桌面端浏览器访问 EVA 3D Studio', 'EVA 3D Studio works best on a desktop browser', lang)}
        </h1>
        <p className="text-ink-dim">
          {tr(
            '实时光线追踪渲染与大型 CAD/3D 模型解析依赖桌面级显卡显存与键鼠精准控制，在手机端可能会遇到内存不足或触控操作受限的情况。',
            'Real-time GPU path tracing and large CAD imports are designed for a mouse, large screen, and desktop graphics card; mobile devices may run out of memory on heavy scenes.',
            lang,
          )}
        </p>
        <p className="text-ink-dim">
          {tr(
            '建议在电脑端使用最新版 Chrome、Edge 或 Safari 打开以获得最佳画质体验。',
            'Open this page on a computer with recent Chrome, Edge, Firefox, or Safari for the full experience.',
            lang,
          )}
        </p>
        <div>
          <Button onClick={() => setShow(false)}>
            {tr('仍要继续访问', 'Continue anyway', lang)}
          </Button>
        </div>
      </div>
    </div>
  );
}
