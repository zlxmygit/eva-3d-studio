import { useProject } from '../../store/project';
import {
  cameraHeightRange,
  cameraOffsetReach,
  readCameraPose,
  setCameraHeight,
  setCameraRoll,
  setHeightOffset,
  setCameraDistance,
  cameraDistanceRange,
  targetDistance,
  viewport,
} from '../../scene/viewportApi';
import { useUI } from '../../store/ui';
import { mmToWorld, worldToMm } from '../../render/depthOfField';
import { overwriteViewpoint, restoreViewpoint, saveViewpoint } from '../../actions';
import { useEffect, useRef, useState } from 'react';
import { TONE_MAPPING_LABELS } from '../../scene/CameraRig';
import type { Projection, ToneMappingId } from '../../store/types';
import {
  Button,
  Field,
  Hint,
  IconButton,
  NumberInput,
  Section,
  Segmented,
  Select,
  Slider,
  Toggle,
} from '../controls';
import { TextField as S2TextField } from '@react-spectrum/s2';
import { TONE_MAPPING_ZH, tr, useLang } from '../../lib/i18n';

function useCameraPose(projection: string) {
  const [pose, setPose] = useState(readCameraPose);
  const refresh = () => setPose(readCameraPose());
  useEffect(() => {
    const controls = viewport.controls;
    const update = () => setPose(readCameraPose());
    update();
    controls?.addEventListener('change', update);
    return () => controls?.removeEventListener('change', update);
  }, [projection]);
  return { pose, refresh };
}

function MmSlider({
  label,
  tip,
  world,
  min,
  max,
  onChange,
}: {
  label: string;
  tip: string;
  world: number;
  min: number;
  max: number;
  onChange: (world: number) => void;
}) {
  const lo = worldToMm(Math.min(min, world));
  const hi = worldToMm(Math.max(max, world));
  const step = niceStep(hi - lo);
  return (
    <Slider
      label={label}
      tip={tip}
      value={worldToMm(world)}
      onChange={(mm) => onChange(mmToWorld(mm))}
      min={lo}
      max={hi}
      step={step}
      decimals={step < 1 ? 1 : 0}
      suffix="mm"
    />
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-3 last:mb-0">
      <div className="mb-1.5 text-label font-medium text-ink">{title}</div>
      {children}
    </div>
  );
}

function niceStep(span: number) {
  const raw = Math.max(span / 200, 1e-6);
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  return (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10) * power;
}

export function CameraPanel() {
  const lang = useLang();
  const isZh = lang === 'zh';

  const camera = useProject((state) => state.camera);
  const viewpoints = useProject((state) => state.viewpoints);
  const updateCamera = useProject((state) => state.updateCamera);
  const render = useProject((state) => state.render);
  const updateRender = useProject((state) => state.updateRender);
  const pickingFocus = useUI((state) => state.pickingFocus);
  const setPickingFocus = useUI((state) => state.setPickingFocus);
  const perspective = camera.projection === 'perspective';
  const { pose, refresh } = useCameraPose(camera.projection);
  const heightRange = cameraHeightRange();
  const distanceRange = cameraDistanceRange();
  const reach = cameraOffsetReach();
  const focusWorld = render.focusDistance > 0 ? render.focusDistance : targetDistance();
  const removeViewpoint = useProject((state) => state.removeViewpoint);
  const renameViewpoint = useProject((state) => state.renameViewpoint);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const cancelRename = useRef(false);

  const firstModel = useProject((state) => {
    const id = state.modelOrder[0];
    return id ? state.models[id] : undefined;
  });
  const unitHint =
    firstModel?.format === 'obj'
      ? tr('OBJ 文件不含物理尺寸单位，景深默认按毫米计算。', 'OBJ files carry no unit; millimetres assumed.', lang)
      : firstModel?.format === 'stl'
        ? tr('STL 文件不含物理尺寸单位，景深默认按毫米计算。', 'STL files carry no unit; millimetres assumed.', lang)
        : null;

  return (
    <>
      <Section sectionKey="cam-lens" title={tr('镜头类型与焦距', 'Lens', lang)}>
        <Field label={tr('投影模式', 'Projection', lang)}>
          <Segmented<Projection>
            value={camera.projection}
            onChange={(projection) => updateCamera({ projection })}
            options={[
              { value: 'perspective', label: tr('透视相机', 'Perspective', lang) },
              { value: 'orthographic', label: tr('正交相机', 'Orthographic', lang) },
            ]}
          />
        </Field>

        {camera.projection === 'perspective' ? (
          <Slider
            label={tr('视场角 (FOV)', 'Field of view', lang)}
            tip={tr(
              '长焦端（较小的 FOV 角度）能压缩透视畸变，通常让商品显得更端正高级。',
              'A long lens (low value) flattens perspective, which usually flatters a product.',
              lang,
            )}
            value={camera.fov}
            onChange={(fov) => updateCamera({ fov }, 'camera-fov')}
            min={8}
            max={90}
            step={0.1}
            decimals={1}
            suffix="°"
            defaultValue={35}
          />
        ) : (
          <Slider
            label={tr('正交视框高度', 'Frame height', lang)}
            tip={tr('正交模式下画面垂直方向涵盖的场景尺度。', 'How much of the scene fits vertically, in scene units.', lang)}
            value={camera.orthoZoom}
            onChange={(orthoZoom) => updateCamera({ orthoZoom }, 'camera-zoom')}
            min={0.2}
            max={20}
            step={0.05}
            defaultValue={2.6}
          />
        )}
      </Section>

      <Section sectionKey="cam-pos" title={tr('机位微调', 'Position', lang)}>
        <Group title={tr('高度与构图平移', 'Height', lang)}>
          <MmSlider
            label={tr('机位高度 (锁定目标)', 'Camera height (aim fixed)', lang)}
            tip={tr('仅上下升降相机高度，镜头始终锁死看向物体中心，产生仰视或俯视倾角。', 'How high the camera sits above the floor while keeping the same aim point.', lang)}
            world={pose.height}
            min={heightRange.min}
            max={heightRange.max}
            onChange={(world) => {
              setCameraHeight(world);
              refresh();
            }}
          />
          <MmSlider
            label={tr('整体垂直升降', 'Shift view', lang)}
            tip={tr('相机与目标点同步上下平行移动，不改变俯仰角度。', 'Lifts the camera and aim target together without tilting.', lang)}
            world={pose.heightOffset}
            min={-reach}
            max={reach}
            onChange={(world) => {
              setHeightOffset(world);
              refresh();
            }}
          />
        </Group>

        {perspective && (
          <Group title={tr('物距推拉', 'Distance', lang)}>
            <MmSlider
              label={tr('与主体距离', 'Distance from subject', lang)}
              tip={tr('沿视线方向前后推拉相机。若希望画面大小不变仅变透视，请使用上方视场角 (FOV)。', 'Moves the camera towards or away from the aim point.', lang)}
              world={pose.distance}
              min={distanceRange.min}
              max={distanceRange.max}
              onChange={(world) => {
                setCameraDistance(world);
                refresh();
              }}
            />
          </Group>
        )}

        <Group title={tr('水平滚转', 'Roll', lang)}>
          <Slider
            label={tr('横滚角度', 'Roll', lang)}
            tip={tr('绕镜头光轴旋转画面以倾斜地平线；点击右下方视图立方体可一键回正。', 'Turns the camera about its line of sight. View cube views level it again.', lang)}
            value={pose.roll}
            onChange={(degrees) => {
              setCameraRoll(degrees);
              refresh();
            }}
            min={-45}
            max={45}
            step={0.5}
            decimals={1}
            suffix="°"
            defaultValue={0}
          />
        </Group>
      </Section>

      <Section sectionKey="cam-exp" title={tr('曝光与色调映射', 'Exposure', lang)}>
        <Slider
          label={tr('全局曝光', 'Exposure', lang)}
          tip={tr('在色调映射之前调节整体画面亮度，视口与渲染成图共享此参数。', 'Overall brightness, applied before tone mapping.', lang)}
          value={camera.exposure}
          onChange={(exposure) => updateCamera({ exposure }, 'camera-exposure')}
          min={0.05}
          max={4}
          step={0.05}
          defaultValue={1}
        />
        <Field
          label={tr('色调映射', 'Tone mapping', lang)}
          tip={tr(
            '决定高动态亮部如何压缩至屏幕色彩空间。产品级静物推荐 Khronos 中性保真（色彩不漂移），电影氛围推荐 AgX 或 ACES。',
            'How high dynamic range is compressed. Khronos Neutral preserves product paint colours; AgX and ACES feel cinematic.',
            lang,
          )}
        >
          <Select<ToneMappingId>
            value={camera.toneMapping}
            onChange={(toneMapping) => updateCamera({ toneMapping })}
            options={TONE_MAPPING_LABELS.map((entry) => ({
              value: entry.id,
              label: isZh ? (TONE_MAPPING_ZH[entry.id] ?? entry.label) : entry.label,
            }))}
          />
        </Field>
        <Hint>
          {tr(
            '白平衡冷暖调节请前往「环境与地面」面板的色温滑块。',
            'White balance is the Temperature slider on the Environment tab.',
            lang,
          )}
        </Hint>
      </Section>

      <Section sectionKey="cam-dof" title={tr('光学景深 (DOF)', 'Depth of field', lang)}>
        <Field
          label={tr('开启景深', 'Depth of field', lang)}
          tip={tr('模拟真实相机大光圈虚化焦外景物（仅在最终出图渲染时生效，工作视口保持全清晰）。', 'Blurs whatever lies in front of or behind the focal plane in final renders.', lang)}
        >
          <Toggle
            checked={render.depthOfField && perspective}
            disabled={!perspective}
            onChange={(depthOfField) => {
              updateRender(
                depthOfField && render.focusDistance === 0
                  ? { depthOfField, focusDistance: targetDistance() }
                  : { depthOfField },
                'render-dof',
              );
              if (!depthOfField) setPickingFocus(false);
            }}
            label={tr('开启景深', 'Depth of field', lang)}
          />
        </Field>
        {!perspective && (
          <Hint>{tr('景深虚化仅支持透视相机模式。', 'Depth of field needs the perspective camera.', lang)}</Hint>
        )}

        {render.depthOfField && perspective && (
          <>
            <Field
              label={tr('对焦距离', 'Focus distance', lang)}
              tip={tr('点击左侧瞄准图标后，直接在画布产品上点选最想合焦清晰的部位。', 'Distance from camera to focal plane. Use target button then click the model.', lang)}
            >
              <IconButton
                icon="target"
                size={22}
                active={pickingFocus}
                tip={
                  pickingFocus
                    ? tr('请点击视口模型表面合焦  ·  再点此处取消', 'Click a part in the view  ·  click here to cancel', lang)
                    : tr('点选对焦点  ·  点击后去画布中点选清晰主体', 'Select Focal Point  ·  then click a part in the view', lang)
                }
                onClick={() => setPickingFocus(!pickingFocus)}
              />
              <NumberInput
                value={worldToMm(focusWorld)}
                onChange={(mm) =>
                  updateRender({ focusDistance: mmToWorld(Math.max(mm, 1)) }, 'render-focus')
                }
                min={1}
                step={1}
                decimals={0}
                width={70}
                suffix="mm"
              />
            </Field>
            {pickingFocus && (
              <Hint>{tr('请在左侧 3D 画布中点击想要合焦清晰的模型部位。', 'Click the part that should be sharp.', lang)}</Hint>
            )}
            <Slider
              label={tr('光圈值 (F-stop)', 'F-stop', lang)}
              tip={tr('虚拟光圈值：数值越小（如 f/1.8）背景虚化越强；数值越大景深越深全貌越清晰。', 'Virtual aperture. Lower gives shallower focus and more blur.', lang)}
              value={render.fStop}
              onChange={(fStop) => updateRender({ fStop }, 'render-fstop')}
              min={1}
              max={22}
              step={0.1}
              decimals={1}
              defaultValue={2.8}
            />
            {unitHint && <Hint>{unitHint}</Hint>}
          </>
        )}
      </Section>

      <Section sectionKey="cam-views" title={tr('收藏机位视角', 'Saved viewpoints', lang)}>
        {viewpoints.length === 0 ? (
          <Hint>
            {tr(
              '可将满意的构图角度保存为机位预设，方便随时一键切回；已保存机位会随工程文件一并存储。',
              'Save a view to come back to it later. Saved views travel with the project file.',
              lang,
            )}
          </Hint>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {viewpoints.map((view) => (
              <li
                key={view.id}
                className="group flex h-[24px] items-center gap-1 rounded-sm px-1.5 hover:bg-hover"
              >
                {renamingId === view.id ? (
                  <S2TextField
                    aria-label={tr('机位名称', 'View name', lang)}
                    size="S"
                    autoFocus
                    defaultValue={view.name}
                    onFocus={(event) => (event.target as HTMLInputElement).select()}
                    onBlur={(event) => {
                      const next = (event.target as HTMLInputElement).value.trim();
                      if (next && !cancelRename.current) renameViewpoint(view.id, next);
                      cancelRename.current = false;
                      setRenamingId(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
                      if (event.key === 'Escape') {
                        event.stopPropagation();
                        cancelRename.current = true;
                        (event.target as HTMLInputElement).blur();
                      }
                    }}
                    UNSAFE_style={{ flex: 1, minWidth: 0 }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => restoreViewpoint(view.id)}
                    className="min-w-0 flex-1 truncate text-left text-ctl text-ink"
                  >
                    {view.name}
                  </button>
                )}
                <IconButton
                  icon="save"
                  tip={tr('用当前视角覆盖此机位', 'Replace this saved view with the view you see now', lang)}
                  size={18}
                  onClick={() => overwriteViewpoint(view.id)}
                />
                <IconButton
                  icon="pencil"
                  tip={tr('重命名', 'Rename this view', lang)}
                  size={18}
                  onClick={() => setRenamingId(view.id)}
                />
                <IconButton
                  icon="trash"
                  tip={tr('删除机位', 'Delete', lang)}
                  size={18}
                  onClick={() => removeViewpoint(view.id)}
                />
              </li>
            ))}
          </ul>
        )}
        <Button
          tone="primary"
          icon="plus"
          className="mt-2 w-full justify-center"
          tip={tr('保存当前视口机位与焦距景深参数', 'Save the current view as a new viewpoint', lang)}
          onClick={saveViewpoint}
        >
          {tr('保存当前机位', 'Save current view', lang)}
        </Button>
      </Section>
    </>
  );
}
