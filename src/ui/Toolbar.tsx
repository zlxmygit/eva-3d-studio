import { useState } from 'react';
import { useProject } from '../store/project';
import { useUI } from '../store/ui';
import {
  importModel,
  openProject,
  redo,
  resetScene,
  saveProject,
  takeScreenshot,
  undo,
} from '../actions';
import { Button, IconButton, Tip } from './controls';
import { setLang, tr, useLang } from '../lib/i18n';

const clock = (ms: number, lang: 'zh' | 'en') =>
  new Date(ms).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

export function Toolbar() {
  const lang = useLang();
  const isZh = lang === 'zh';

  const name = useProject((state) => state.name);
  const setProjectName = useProject((state) => state.setProjectName);
  const canUndo = useProject((state) => state.canUndo);
  const canRedo = useProject((state) => state.canRedo);

  const leftOpen = useUI((state) => state.leftOpen);
  const rightOpen = useUI((state) => state.rightOpen);
  const renderWindowOpen = useUI((state) => state.renderWindowOpen);
  const toggleLeft = useUI((state) => state.toggleLeft);
  const toggleRight = useUI((state) => state.toggleRight);
  const toggleRenderWindow = useUI((state) => state.toggleRenderWindow);
  const setHotkeysOpen = useUI((state) => state.setHotkeysOpen);
  const viewTool = useUI((state) => state.viewTool);
  const setViewTool = useUI((state) => state.setViewTool);
  const rendering = useUI((state) => state.renderProgress.active);
  const lastSavedAt = useUI((state) => state.lastSavedAt);
  const autosavedAt = useUI((state) => state.autosavedAt);
  const unsaved = useUI((state) => state.unsaved);
  const hasModels = useProject((state) => state.modelOrder.length > 0);

  const [draft, setDraft] = useState<string | null>(null);
  const displayName = draft ?? (name === 'Untitled' && isZh ? '未命名项目' : name);

  return (
    <header className="flex h-11 shrink-0 items-center gap-1.5 border-b border-line bg-panel pl-3.5 pr-3">
      {/* EVAOO Logo + EVA 3D Studio Title (no click dialog, no version badge) */}
      <div className="flex shrink-0 items-center gap-2 pr-2 select-none">
        <img
          src={`${import.meta.env.BASE_URL}logo.webp`}
          alt="EVA 3D Studio"
          width={24}
          height={24}
          className="h-6 w-6 shrink-0 object-contain"
        />
        <span className="text-[14px] font-bold tracking-tight text-ink whitespace-nowrap">
          EVA 3D Studio
        </span>
      </div>

      <span className="mx-1.5 h-5 w-px bg-line" />

      <input
        value={displayName}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => {
          setDraft(null);
          const next = event.target.value.trim();
          const currentShown = name === 'Untitled' && isZh ? '未命名项目' : name;
          if (next && next !== currentShown && next !== name) {
            setProjectName(next);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
          if (event.key === 'Escape') {
            setDraft(null);
            (event.target as HTMLInputElement).blur();
          }
        }}
        aria-label={tr('项目名称', 'Project name', lang)}
        className="h-[28px] w-[148px] rounded-md border border-transparent bg-transparent px-2 text-ctl text-ink hover:border-line focus:border-line focus:bg-well"
      />

      <Tip
        text={
          (lastSavedAt
            ? tr(`已于 ${clock(lastSavedAt, lang)} 保存为工程文件。`, `Saved to a file at ${clock(lastSavedAt, lang)}.`, lang)
            : tr('尚未保存为工程文件。', 'Not saved to a file yet.', lang)) +
          (unsaved && hasModels
            ? tr(' 自上次保存后有新修改。', ' There are changes since.', lang)
            : '') +
          (autosavedAt
            ? tr(` 浏览器本地自动备份于 ${clock(autosavedAt, lang)}。`, ` Automatic backup in this browser at ${clock(autosavedAt, lang)}.`, lang)
            : '')
        }
      >
        <span
          className="flex shrink-0 items-center gap-1 text-label whitespace-nowrap text-ink-dim tabular-nums"
          data-testid="saved-at"
        >
          {unsaved && hasModels && <span className="size-1.5 rounded-full bg-accent" />}
          {lastSavedAt
            ? tr(`已存 ${clock(lastSavedAt, lang)}`, `Saved ${clock(lastSavedAt, lang)}`, lang)
            : tr('未保存', 'Not saved', lang)}
        </span>
      </Tip>

      <span className="mx-0.5 h-5 w-px bg-line" />

      <IconButton
        icon="plus"
        onClick={resetScene}
        tip={tr('新建场景 — 清空全部模型并恢复默认设置', 'New scene — remove everything and start over', lang)}
        label={tr('新建场景', 'New scene', lang)}
      />
      <IconButton
        icon="open"
        onClick={() => void openProject()}
        tip={tr('打开工程文件  ·  ⌘O', 'Open project  ·  ⌘O', lang)}
        label={tr('打开工程', 'Open project', lang)}
      />
      <IconButton
        icon="save"
        onClick={() => void saveProject()}
        tip={tr('保存工程文件  ·  ⌘S', 'Save project  ·  ⌘S', lang)}
        label={tr('保存工程', 'Save project', lang)}
      />

      <span className="mx-0.5 h-5 w-px bg-line" />

      <IconButton
        icon="undo"
        onClick={undo}
        disabled={!canUndo}
        tip={tr('撤销  ·  ⌘Z', 'Undo  ·  ⌘Z', lang)}
        label={tr('撤销', 'Undo', lang)}
      />
      <IconButton
        icon="redo"
        onClick={redo}
        disabled={!canRedo}
        tip={tr('重做  ·  ⇧⌘Z', 'Redo  ·  ⇧⌘Z', lang)}
        label={tr('重做', 'Redo', lang)}
      />

      <span className="mx-0.5 h-5 w-px bg-line" />

      <IconButton
        icon="select"
        active={viewTool === 'select'}
        onClick={() => setViewTool('select')}
        label={tr('选择工具', 'Select tool', lang)}
        tip={tr(
          '选择 — 单击选中部件；左键拖拽旋转视角，Shift+拖拽或右键平移，滚轮缩放',
          'Select — click a part to select it. Drag to orbit, Shift+drag or right click to pan, scroll to zoom',
          lang,
        )}
      />
      <IconButton
        icon="pan"
        active={viewTool === 'pan'}
        onClick={() => setViewTool(viewTool === 'pan' ? 'select' : 'pan')}
        label={tr('平移视图', 'Pan tool', lang)}
        tip={tr(
          '平移 — 左键拖拽平移视角（选择模式下可按住 Shift+左键或直接右键平移）',
          'Pan — drag to slide the view. With Select: Shift + left mouse button, or right mouse button',
          lang,
        )}
      />
      <IconButton
        icon="orbit"
        active={viewTool === 'orbit'}
        onClick={() => setViewTool(viewTool === 'orbit' ? 'select' : 'orbit')}
        label={tr('旋转视图', 'Orbit tool', lang)}
        tip={tr(
          '旋转 — 围绕模型旋转观察视角（选择模式下直接左键拖拽即可）',
          'Orbit — drag to turn the view around the model. With Select: left mouse button drag',
          lang,
        )}
      />
      <IconButton
        icon="zoom"
        active={viewTool === 'zoom'}
        onClick={() => setViewTool(viewTool === 'zoom' ? 'select' : 'zoom')}
        label={tr('缩放视图', 'Zoom tool', lang)}
        tip={tr(
          '缩放 — 上下拖拽拉近或推远镜头（选择模式下可用鼠标滚轮或双指缩放）',
          'Zoom — drag up or down to move closer or further. With Select: scroll wheel or middle mouse drag',
          lang,
        )}
      />

      <div className="flex-1" />

      <Button
        icon="import"
        onClick={() => void importModel()}
        tip={tr('导入 3D/CAD 模型  ·  ⌘I', 'Import a model  ·  ⌘I', lang)}
      >
        {tr('导入', 'Import', lang)}
      </Button>
      <Button
        icon="material"
        active={leftOpen}
        onClick={toggleLeft}
        label={tr('材质库', 'Materials', lang)}
        tip={tr('材质库 — 选中部件后点击应用，或直接拖拽至模型表面', 'Materials — click to apply to the selection, or drag onto an object', lang)}
      >
        {tr('材质', 'Materials', lang)}
      </Button>
      <Button
        icon="project"
        active={rightOpen}
        onClick={toggleRight}
        label={tr('属性面板', 'Project', lang)}
        tip={tr('属性与布光 — 场景树、材质参数、影棚环境、灯光与相机', 'Project — scene, material, environment, lighting, camera', lang)}
      >
        {tr('属性', 'Project', lang)}
      </Button>
      <Button
        tone={rendering ? 'default' : 'primary'}
        icon="render"
        active={renderWindowOpen}
        onClick={toggleRenderWindow}
        label={tr('渲染窗口', 'Render window', lang)}
        tip={tr('打开高清渲染窗口：设置分辨率、光线追踪采样与透明背景', 'Open the Render window: output, quality and history', lang)}
      >
        {tr('渲染', 'Render', lang)}
      </Button>
      <IconButton
        icon="screenshot"
        onClick={() => void takeScreenshot()}
        disabled={rendering}
        tip={tr('视口快拍 — 直接保存当前实时预览画面为 PNG', 'Screenshot — save the real-time preview as a PNG (not a final render)', lang)}
        label={tr('视口快拍', 'Screenshot', lang)}
      />

      <span className="mx-0.5 h-5 w-px bg-line" />

      <Tip text={tr('切换语言 (中 / EN)', 'Switch language (中文 / EN)', lang)}>
        <button
          type="button"
          onClick={() => setLang(isZh ? 'en' : 'zh')}
          aria-label={tr('切换语言', 'Switch language', lang)}
          className="flex h-[26px] items-center rounded-md border border-line bg-well px-2 text-label font-medium text-ink-dim transition-colors hover:border-line-strong hover:text-ink"
        >
          {isZh ? 'EN' : '中文'}
        </button>
      </Tip>

      <IconButton
        icon="keyboard"
        onClick={() => setHotkeysOpen(true)}
        tip={tr('快捷键总览  ·  K', 'Hotkeys overview  ·  K', lang)}
        label={tr('快捷键总览', 'Hotkeys overview', lang)}
      />
    </header>
  );
}
