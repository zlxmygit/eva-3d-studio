import { useProject } from '../../store/project';
import { useUI } from '../../store/ui';
import {
  Button,
  ColorField,
  Field,
  Hint,
  IconButton,
  Section,
  Slider,
  TextInput,
} from '../controls';
import { Icon } from '../Icon';
import { displayLightName, tr, useLang } from '../../lib/i18n';

function setAxis(position: [number, number, number], axis: 0 | 1 | 2, value: number) {
  const next = [...position] as [number, number, number];
  next[axis] = value;
  return next;
}

export function LightPanel() {
  const lang = useLang();
  const lights = useProject((state) => state.lights);
  const addLight = useProject((state) => state.addLight);
  const updateLight = useProject((state) => state.updateLight);
  const duplicateLight = useProject((state) => state.duplicateLight);
  const removeLight = useProject((state) => state.removeLight);

  const selectedLightId = useUI((state) => state.selectedLightId);
  const selectLight = useUI((state) => state.selectLight);
  const aimingLight = useUI((state) => state.aimingLight);
  const setAimingLight = useUI((state) => state.setAimingLight);
  const hasModel = useProject((state) => state.modelOrder.length > 0);

  const togglePlacing = () => {
    if (!aimingLight && !hasModel) {
      useUI.getState().toast(
        'info',
        tr('请先导入模型', 'No model yet', lang),
        tr('场景中有模型后，才可使用点击瞄准打光功能。', 'Import a model first, then click it to aim the light.', lang),
      );
      return;
    }
    setAimingLight(!aimingLight);
  };
  const placeTip = aimingLight
    ? tr('请在画布模型上点击目标高光点  ·  再次点击此处取消', 'Click the model to aim the light  ·  click here to cancel', lang)
    : tr('点击模型表面任意一点  ·  自动移动此光源照亮该局部高光', 'Click a spot on the model  ·  the light moves to light that spot', lang);

  const selected = lights.find((light) => light.id === selectedLightId) ?? lights[0];

  return (
    <>
      <Section
        sectionKey="lights-list"
        title={tr('影棚面光源', 'Studio lights', lang)}
        actions={
          lights.length > 0 ? (
            <IconButton
              icon="plus"
              tip={tr('新增一盏面光源', 'Add an area light', lang)}
              size={22}
              onClick={() => selectLight(addLight())}
            />
          ) : undefined
        }
      >
        {lights.length === 0 ? (
          <>
            <Hint>
              {tr(
                '当前无独立面光源，场景完全由环境贴图照明。可点击下方添加柔光灯板来塑造特定高光条，或在「环境与地面」面板选用预设布光方案。',
                'No studio lights. The environment is lighting the scene on its own. Add a light to shape highlights, or pick a studio on the Environment tab.',
                lang,
              )}
            </Hint>
            <div className="mt-2">
              <Button icon="plus" onClick={() => selectLight(addLight())}>
                {tr('添加面光源', 'Add area light', lang)}
              </Button>
            </div>
          </>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {lights.map((light) => {
              const active = selected?.id === light.id;
              return (
                <li key={light.id}>
                  <div
                    className={`group flex h-[24px] items-center gap-1.5 rounded-sm px-1.5 ${
                      active ? 'bg-accent-wash' : 'hover:bg-hover'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateLight(light.id, { enabled: !light.enabled })
                      }
                      aria-label={light.enabled ? tr('关闭灯光', 'Turn off', lang) : tr('开启灯光', 'Turn on', lang)}
                      className={`grid size-[16px] shrink-0 place-items-center ${
                        light.enabled ? 'text-accent' : 'text-ink-faint'
                      }`}
                    >
                      <Icon name="light" size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => selectLight(light.id)}
                      className={`min-w-0 flex-1 truncate text-left text-ctl ${
                        light.enabled ? 'text-ink' : 'text-ink-faint'
                      }`}
                    >
                      {displayLightName(light.name, lang)}
                    </button>
                    <span className="shrink-0 text-label text-ink-faint tabular-nums">
                      {light.intensity.toFixed(1)}
                    </span>
                    <span
                      className="size-[10px] shrink-0 rounded-full border border-line"
                      style={{ background: light.color }}
                      aria-hidden="true"
                    />
                    <IconButton
                      icon="trash"
                      tip={tr('删除灯光', 'Remove', lang)}
                      size={18}
                      onClick={() => {
                        removeLight(light.id);
                        if (selectedLightId === light.id) selectLight(null);
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {lights.length > 0 && (
          <Hint>
            {tr(
              '可点击视口左下角灯泡图标或按 H 键显示光源空间位置线框。',
              'Show where the lights sit with the light button under the viewport, or H.',
              lang,
            )}
          </Hint>
        )}
      </Section>

      {selected && (
        <>
          <Section sectionKey="light-props" title={displayLightName(selected.name, lang)}>
            <Field label={tr('灯光名称', 'Name', lang)}>
              <TextInput
                label={tr('灯光名称', 'Light name', lang)}
                value={displayLightName(selected.name, lang)}
                onChange={(name) => updateLight(selected.id, { name })}
              />
            </Field>
            <Field label={tr('灯光色温/颜色', 'Colour', lang)}>
              <ColorField
                value={selected.color}
                onChange={(color) => updateLight(selected.id, { color })}
              />
            </Field>
            <Slider
              label={tr('发光亮度', 'Intensity', lang)}
              value={selected.intensity}
              onChange={(intensity) =>
                updateLight(selected.id, { intensity }, `light-${selected.id}-intensity`)
              }
              min={0}
              max={40}
              step={0.1}
              decimals={1}
              defaultValue={5}
            />
          </Section>

          <Section sectionKey="light-place" title={tr('灯板尺寸与机位', 'Size and placement', lang)}>
            <Slider
              label={tr('灯板宽度', 'Width', lang)}
              tip={tr('面积越大的柔光灯板在瓶身或金属上形成的高光带越柔和宽阔。', 'A larger source gives softer, broader highlights.', lang)}
              value={selected.width}
              onChange={(width) =>
                updateLight(selected.id, { width }, `light-${selected.id}-width`)
              }
              min={0.05}
              max={12}
              step={0.05}
              defaultValue={2}
            />
            <Slider
              label={tr('灯板高度', 'Height', lang)}
              value={selected.height}
              onChange={(height) =>
                updateLight(selected.id, { height }, `light-${selected.id}-height`)
              }
              min={0.05}
              max={12}
              step={0.05}
              defaultValue={2}
            />
            <Slider
              label={tr('位置 X (左右)', 'Position X', lang)}
              tip={tr('以场景中心为原点的左右 (X)、上下 (Y) 与前后 (Z) 坐标。', 'Left–right (X), up–down (Y) and towards–away (Z), in studio units.', lang)}
              value={selected.position[0]}
              onChange={(v) =>
                updateLight(
                  selected.id,
                  { position: setAxis(selected.position, 0, v) },
                  `light-${selected.id}-position`,
                )
              }
              min={-10}
              max={10}
              step={0.05}
            />
            <Slider
              label={tr('位置 Y (高度)', 'Position Y', lang)}
              value={selected.position[1]}
              onChange={(v) =>
                updateLight(
                  selected.id,
                  { position: setAxis(selected.position, 1, v) },
                  `light-${selected.id}-position`,
                )
              }
              min={-2}
              max={10}
              step={0.05}
            />
            <Slider
              label={tr('位置 Z (前后)', 'Position Z', lang)}
              value={selected.position[2]}
              onChange={(v) =>
                updateLight(
                  selected.id,
                  { position: setAxis(selected.position, 2, v) },
                  `light-${selected.id}-position`,
                )
              }
              min={-10}
              max={10}
              step={0.05}
            />
            <Slider
              label={tr('瞄准高度', 'Aim height', lang)}
              tip={tr('灯板朝向模型中心竖轴的高度位置。拖动此项将重置先前在模型上点选的局部瞄准点。', 'The height on the model axis that the light points at.', lang)}
              value={selected.aimHeight}
              onChange={(aimHeight) =>
                updateLight(selected.id, { aimHeight, aimPoint: undefined }, `light-${selected.id}-aim`)
              }
              min={-2}
              max={4}
              step={0.05}
              defaultValue={0.35}
            />

            <div className="mt-2.5 flex gap-1.5">
              <Button icon="target" active={aimingLight} tip={placeTip} onClick={togglePlacing}>
                {tr('点选高光位置', 'Aim light', lang)}
              </Button>
              <Button
                icon="copy"
                onClick={() => {
                  const id = duplicateLight(selected.id);
                  if (id) selectLight(id);
                }}
              >
                {tr('复制灯光', 'Duplicate', lang)}
              </Button>
            </div>
          </Section>

          <div className="px-2.5 py-3">
            <Hint>
              {tr(
                '矩形面光源能拉出电商摄影棚特有的修长软边高光带；在光线追踪模式下它还会贡献真实柔影与漫反射补光。',
                'Area lights give the long soft highlights that read as studio lighting.',
                lang,
              )}
            </Hint>
          </div>
        </>
      )}
    </>
  );
}
