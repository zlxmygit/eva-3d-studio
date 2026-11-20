import { useUI } from '../store/ui';
import { VIEW_PRESETS } from '../scene/viewportApi';
import { Button, Modal } from './controls';
import { SOURCE_REPO_URL, tr, useLang, VIEW_PRESET_ZH } from '../lib/i18n';

function Table({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section>
      <h3 className="mb-1 text-label text-ink-faint">{title}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rows.map(([keys, action]) => (
          <div key={keys + action} className="contents">
            <dt className="font-mono text-label whitespace-nowrap text-ink">{keys}</dt>
            <dd className="text-ctl text-ink-dim">{action}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function HotkeysDialog() {
  const lang = useLang();
  const isZh = lang === 'zh';
  const open = useUI((state) => state.hotkeysOpen);
  const setOpen = useUI((state) => state.setHotkeysOpen);
  if (!open) return null;

  const general: [string, string][] = isZh
    ? [
        ['⌘ I', '导入模型文件'],
        ['⌘ O', '打开工程文件'],
        ['⌘ S', '保存工程文件'],
        ['⌘ Z  /  ⇧ ⌘ Z', '撤销  /  重做'],
        ['⌘ ↵', '立即开始高清渲染'],
        ['⇧ L', '跳转至灯光面板'],
        ['Delete', '删除选中部件'],
        ['Esc', '取消选中，或关闭预览窗口'],
        ['K', '打开此快捷键指南'],
      ]
    : [
        ['⌘ I', 'Import a model'],
        ['⌘ O', 'Open a project'],
        ['⌘ S', 'Save the project'],
        ['⌘ Z  /  ⇧ ⌘ Z', 'Undo  /  redo'],
        ['⌘ ↵', 'Render the image'],
        ['⇧ L', 'Lighting tab'],
        ['Delete', 'Delete the selection'],
        ['Esc', 'Deselect, or close the render view'],
        ['K', 'This list'],
      ];

  const view: [string, string][] = [
    ['A', tr('适配居中全部模型', 'Fit everything in view', lang)],
    ['F', tr('聚焦居中选中部件', 'Frame the selection', lang)],
    ['G', tr('显示 / 隐藏地面网格', 'Toggle the grid', lang)],
    ['H', tr('显示 / 隐藏灯光位置线框', 'Toggle light positions', lang)],
    ...VIEW_PRESETS.map<[string, string]>((preset) => [
      preset.shortcut,
      isZh ? `${VIEW_PRESET_ZH[preset.id] ?? preset.label}视角` : `${preset.label} view`,
    ]),
  ];

  return (
    <Modal
      title={tr('快捷键总览', 'Hotkeys overview', lang)}
      size="M"
      onClose={() => setOpen(false)}
      footer={<Button onClick={() => setOpen(false)}>{tr('关闭', 'Close', lang)}</Button>}
    >
      <div className="flex flex-col gap-3">
        <Table title={tr('常规操作', 'General', lang)} rows={general} />
        <Table title={tr('视口与相机', 'Viewport', lang)} rows={view} />
        <p className="text-label text-ink-faint">
          {tr(
            'Windows 与 Linux 下请用 Ctrl 替代 ⌘。鼠标左键旋转视角，右键平移画布，滚轮缩放景别。',
            'Ctrl replaces ⌘ on Windows and Linux. Orbit with the left mouse button, pan with the right, zoom with the wheel.',
            lang,
          )}
        </p>
        <p className="border-t border-line pt-2 text-micro text-ink-faint">
          EVA 3D Studio · AGPL-3.0 ·{' '}
          <a
            href={SOURCE_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-ink-dim"
          >
            {tr('开放源码仓库', 'Source code', lang)}
          </a>
        </p>
      </div>
    </Modal>
  );
}
