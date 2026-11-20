import { useUI, type ProjectTab } from '../store/ui';
import { Icon, type IconName } from './Icon';
import { Tip } from './controls';
import { SceneTree } from './SceneTree';
import { CameraPanel } from './panels/CameraPanel';
import { EnvironmentPanel } from './panels/EnvironmentPanel';
import { LightingPanel } from './panels/LightingPanel';
import { MaterialPanel } from './panels/MaterialPanel';
import { ObjectPanel } from './panels/ObjectPanel';
import { tr, useLang } from '../lib/i18n';

export const PROJECT_WINDOW_WIDTH = 336;

export const PROJECT_TABS: {
  id: ProjectTab;
  labelEn: string;
  labelZh: string;
  icon: IconName;
  tipEn: string;
  tipZh: string;
}[] = [
  {
    id: 'scene',
    labelEn: 'Scene',
    labelZh: '场景与对象',
    icon: 'cube',
    tipEn: 'Scene tree and the selected object',
    tipZh: '场景层级树与选中对象变换属性',
  },
  {
    id: 'material',
    labelEn: 'Material',
    labelZh: '材质参数',
    icon: 'material',
    tipEn: 'Material of the selection',
    tipZh: '调节选中部件的 PBR 与贴图参数',
  },
  {
    id: 'environment',
    labelEn: 'Environment',
    labelZh: '环境与地面',
    icon: 'globe',
    tipEn: 'Studio or HDRI, background, ground, shadow',
    tipZh: '影棚环境预设、自定义 HDRI、背景与地面反射阴影',
  },
  {
    id: 'lighting',
    labelEn: 'Lighting',
    labelZh: '影棚灯光',
    icon: 'light',
    tipEn: 'Studio lights',
    tipZh: '编辑面光源位置、亮度、色温与照射焦点',
  },
  {
    id: 'camera',
    labelEn: 'Camera',
    labelZh: '相机镜头',
    icon: 'camera',
    tipEn: 'Lens, exposure, depth of field, views',
    tipZh: '焦距、正交/透视、曝光色调映射、景深与机位管理',
  },
];

export function ProjectWindow() {
  const lang = useLang();
  const isZh = lang === 'zh';
  const tab = useUI((state) => state.projectTab);
  const setTab = useUI((state) => state.setProjectTab);
  const current = PROJECT_TABS.find((entry) => entry.id === tab) ?? PROJECT_TABS[0];

  return (
    <aside
      aria-label={tr('属性面板', 'Project', lang)}
      style={{ width: PROJECT_WINDOW_WIDTH }}
      className="flex shrink-0 flex-col border-l border-line bg-panel"
    >
      <div
        role="tablist"
        aria-label={tr('属性面板选项卡', 'Project', lang)}
        className="flex h-8 shrink-0 items-stretch border-b border-line"
      >
        {PROJECT_TABS.map((entry) => {
          const active = tab === entry.id;
          const label = isZh ? entry.labelZh : entry.labelEn;
          const tip = isZh ? entry.tipZh : entry.tipEn;
          return (
            <Tip key={entry.id} text={tip}>
              <button
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={label}
                onClick={() => setTab(entry.id)}
                className={`relative grid flex-1 place-items-center transition-colors ${
                  active ? 'text-accent' : 'text-ink-faint hover:text-ink'
                }`}
              >
                <Icon name={entry.icon} />
                {active && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent" />}
              </button>
            </Tip>
          );
        })}
      </div>

      <div className="flex h-6 shrink-0 items-center border-b border-line px-2.5 text-label text-ink-faint">
        {tr('属性', 'Project', lang)} <span className="mx-1">›</span>
        <span className="text-ink-dim">{isZh ? current.labelZh : current.labelEn}</span>
      </div>

      <div className="min-h-0 flex-1">
        {tab === 'scene' && (
          <div className="flex h-full flex-col">
            <div className="flex min-h-[150px] basis-[46%] flex-col border-b border-line">
              <SceneTree />
            </div>
            <div className="scroll-y min-h-0 flex-1">
              <ObjectPanel />
            </div>
          </div>
        )}
        {tab !== 'scene' && (
          <div className="scroll-y h-full">
            {tab === 'material' && <MaterialPanel />}
            {tab === 'environment' && <EnvironmentPanel />}
            {tab === 'lighting' && <LightingPanel />}
            {tab === 'camera' && <CameraPanel />}
          </div>
        )}
      </div>
    </aside>
  );
}
