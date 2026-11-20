import { useProject } from '../../store/project';
import { ENV_RIGS, LIGHTING_PRESETS } from '../../scene/envPresets';
import { uploadEnvironment } from '../../actions';
import type { BackgroundMode } from '../../store/types';
import {
  Button,
  ColorField,
  Field,
  Hint,
  Section,
  Segmented,
  Select,
  Slider,
  Toggle,
} from '../controls';
import { Icon } from '../Icon';
import { STUDIO_PRESET_ZH, tr, useLang } from '../../lib/i18n';

const DEG = 180 / Math.PI;

export function EnvironmentPanel() {
  const lang = useLang();
  const isZh = lang === 'zh';

  const env = useProject((state) => state.environment);
  const updateEnvironment = useProject((state) => state.updateEnvironment);
  const applyLightingPreset = useProject((state) => state.applyLightingPreset);
  const shadowResolution = useProject((state) => state.render.shadowResolution);
  const updateRender = useProject((state) => state.updateRender);
  const usingHdri = env.source === 'custom';

  const choice = (
    key: string,
    active: boolean,
    onClick: () => void,
    swatch: React.ReactNode,
    name: string,
    hint: string,
  ) => (
    <button
      key={key}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-sm border p-1 text-left transition-colors ${
        active ? 'border-accent-dim bg-accent-wash' : 'border-transparent hover:border-line hover:bg-hover'
      }`}
    >
      {swatch}
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-ctl ${active ? 'text-accent' : 'text-ink'}`}>{name}</span>
        <span className="block text-label leading-snug text-ink-faint">{hint}</span>
      </span>
    </button>
  );

  return (
    <>
      <Section
        sectionKey="env-studio"
        title={tr('影棚环境方案', 'Studio', lang)}
        hint={tr(
          '一键套用完整的影棚环境反射、背景配色、地面阴影与灯光组合（支持 ⌘Z 撤销）。',
          'A studio sets the environment, background, ground shadow and studio lights together. Undo with ⌘Z.',
          lang,
        )}
      >
        <div className="flex flex-col gap-0.5">
          {LIGHTING_PRESETS.map((preset) => {
            const rig = ENV_RIGS[preset.id];
            const localized = isZh ? STUDIO_PRESET_ZH[preset.id] : null;
            return choice(
              preset.id,
              !usingHdri && env.presetId === preset.id,
              () => applyLightingPreset(preset.id),
              <span
                aria-hidden="true"
                className="h-8 w-10 shrink-0 rounded-sm border border-line"
                style={{ background: `linear-gradient(${rig.dome[0]}, ${rig.dome[1]})` }}
              />,
              localized?.name ?? preset.name,
              localized?.hint ?? preset.hint,
            );
          })}
          {env.customKey &&
            choice(
              'hdri',
              usingHdri,
              () => updateEnvironment({ source: 'custom' }),
              <span className="grid h-8 w-10 shrink-0 place-items-center rounded-sm border border-line bg-well text-ink-faint">
                <Icon name="image" />
              </span>,
              env.customName ?? tr('自定义 HDRI', 'HDRI file', lang),
              tr('使用您导入的 HDRI 环境贴图，保留当前影棚灯光配置。', 'Your HDRI file. Studio lights are kept as they are.', lang),
            )}
        </div>
        <div className="mt-2">
          <Button icon="import" onClick={() => void uploadEnvironment()}>
            {env.customKey
              ? tr('更换 HDRI 环境贴图…', 'Load another HDRI…', lang)
              : tr('导入本地 HDRI 环境…', 'Load HDRI file…', lang)}
          </Button>
          <Hint>
            {tr('支持 Radiance (.hdr) 与 OpenEXR (.exr) 高动态范围贴图。', 'Radiance (.hdr) and OpenEXR (.exr) are supported.', lang)}
          </Hint>
        </div>
      </Section>

      <Section sectionKey="env-adjust" title={tr('环境光调节', 'Adjust', lang)}>
        <Slider
          label={tr('环境亮度', 'Intensity', lang)}
          value={env.intensity}
          onChange={(intensity) => updateEnvironment({ intensity }, 'env-intensity')}
          min={0}
          max={4}
          step={0.05}
          defaultValue={1}
        />
        <Slider
          label={tr('环境旋转', 'Rotation', lang)}
          tip={tr('绕垂直轴旋转周围环境贴图，即时改变金属与玻璃表面的高光反射走向。', 'Turns the environment around the model, moving every reflection and highlight.', lang)}
          value={env.rotation * DEG}
          onChange={(degrees) => updateEnvironment({ rotation: degrees / DEG }, 'env-rotation')}
          min={0}
          max={360}
          step={0.1}
          decimals={1}
          suffix="°"
          defaultValue={0}
        />
        <Field
          label={tr('灯光跟随旋转', 'Lights follow', lang)}
          tip={tr('开启后影棚面光源将随环境一同旋转，保持整体光影结构；关闭则面光源位置保持静止。', 'Turn the studio lights with the environment so the lighting keeps its shape.', lang)}
        >
          <Toggle
            checked={env.lightsFollowRotation}
            onChange={(lightsFollowRotation) => updateEnvironment({ lightsFollowRotation })}
            label={tr('灯光跟随环境旋转', 'Lights follow rotation', lang)}
          />
        </Field>
        {!usingHdri && (
          <>
            <Slider
              label={tr('色温 (白平衡)', 'Temperature', lang)}
              tip={tr('调节影棚整体色温：数值越低偏暖黄，越高偏冷蓝，6500 K 为标准中性日光。', 'Colour temperature of studio light. Lower is warmer, higher is cooler. 6500 K is neutral daylight.', lang)}
              value={env.temperature}
              onChange={(temperature) => updateEnvironment({ temperature }, 'env-temperature')}
              min={2000}
              max={12000}
              step={100}
              decimals={0}
              suffix="K"
              defaultValue={6500}
            />
            <Field
              label={tr('环境贴图精度', 'Map detail', lang)}
              tip={tr('决定镜面金属与抛光材质采样环境光时的反射清晰度。', 'Size of the environment map. Higher values give sharper mirror reflections.', lang)}
            >
              <Select
                value={String(env.resolution)}
                onChange={(value) => updateEnvironment({ resolution: Number(value) })}
                options={[
                  { value: '512', label: tr('512 — 极速流畅', '512 — fastest', lang) },
                  { value: '1024', label: tr('1024 — 均衡推荐', '1024 — balanced', lang) },
                  { value: '2048', label: tr('2048 — 镜面极致锐利', '2048 — sharpest', lang) },
                ]}
              />
            </Field>
          </>
        )}
      </Section>

      <Section sectionKey="env-bg" title={tr('场景背景', 'Background', lang)}>
        <Field label={tr('显示模式', 'Show', lang)}>
          <Segmented<BackgroundMode>
            value={env.backgroundMode}
            onChange={(backgroundMode) => updateEnvironment({ backgroundMode })}
            options={[
              { value: 'gradient', label: tr('渐变', 'Gradient', lang) },
              { value: 'color', label: tr('纯色', 'Colour', lang) },
              { value: 'environment', label: tr('环境全景', 'Environment', lang) },
            ]}
          />
        </Field>

        {env.backgroundMode === 'gradient' && (
          <>
            <Field label={tr('顶部颜色', 'Top', lang)}>
              <ColorField
                value={env.backgroundTopColor}
                onChange={(backgroundTopColor) =>
                  updateEnvironment({ backgroundTopColor })
                }
              />
            </Field>
            <Field label={tr('底部颜色', 'Bottom', lang)}>
              <ColorField
                value={env.backgroundColor}
                onChange={(backgroundColor) => updateEnvironment({ backgroundColor })}
              />
            </Field>
          </>
        )}

        {env.backgroundMode === 'color' && (
          <Field label={tr('背景颜色', 'Colour', lang)}>
            <ColorField
              value={env.backgroundColor}
              onChange={(backgroundColor) => updateEnvironment({ backgroundColor })}
            />
          </Field>
        )}

        {env.backgroundMode === 'environment' && (
          <Hint>
            {tr(
              '直接将 360° 影棚或 HDRI 环境球作为背景呈现，旋转环境时背景会同步转动。',
              'Shows the environment itself behind the model. Rotation moves it with the lighting.',
              lang,
            )}
          </Hint>
        )}
      </Section>

      <Section sectionKey="env-ground" title={tr('地面材质与倒影', 'Ground', lang)}>
        <Field label={tr('启用地面', 'Ground plane', lang)}>
          <Toggle
            checked={env.groundEnabled}
            onChange={(groundEnabled) => updateEnvironment({ groundEnabled })}
            label={tr('启用地面', 'Ground plane', lang)}
          />
        </Field>
        {env.groundEnabled && (
          <>
            <Field label={tr('地面颜色', 'Colour', lang)}>
              <ColorField
                value={env.groundColor}
                onChange={(groundColor) => updateEnvironment({ groundColor })}
              />
            </Field>
            <Slider
              label={tr('地面粗糙度', 'Roughness', lang)}
              tip={tr('控制地面光泽度及倒影模糊程度。', 'Sharpens or smears both the environment on the floor and the product reflection.', lang)}
              value={env.groundRoughness}
              onChange={(groundRoughness) =>
                updateEnvironment({ groundRoughness }, 'ground-roughness')
              }
              defaultValue={0.28}
            />
            <Slider
              label={tr('地面金属度', 'Metallic', lang)}
              value={env.groundMetalness}
              onChange={(groundMetalness) =>
                updateEnvironment({ groundMetalness }, 'ground-metalness')
              }
              defaultValue={0}
            />
            <Slider
              label={tr('倒影强度', 'Reflection', lang)}
              tip={tr('产品在地面映出的镜像倒影强度；调至 0 可关闭光栅镜像以大幅提升帧率。', 'How strongly the product is mirrored in the floor. Zero disables the mirror pass.', lang)}
              value={env.groundReflection}
              onChange={(groundReflection) =>
                updateEnvironment({ groundReflection }, 'ground-reflection')
              }
              defaultValue={0.45}
            />
            <Slider
              label={tr('倒影衰减距离', 'Reflection fade', lang)}
              tip={tr('倒影延伸淡出的距离。', 'How far the reflection carries across the floor before it disappears.', lang)}
              value={env.groundReflectionFade}
              onChange={(groundReflectionFade) =>
                updateEnvironment({ groundReflectionFade }, 'ground-reflection-fade')
              }
              min={0.5}
              max={12}
              step={0.1}
              decimals={1}
              defaultValue={2.6}
              disabled={env.groundReflection <= 0}
            />
            {env.groundReflection > 0 && (
              <Hint>
                {tr(
                  '实时光栅视口下地面倒影会额外进行一次镜像渲染，复杂模型建议按需微调。',
                  'The reflection is a mirrored render of the scene, costing a second geometry pass per frame.',
                  lang,
                )}
              </Hint>
            )}
          </>
        )}
      </Section>

      <Section sectionKey="env-shadow" title={tr('地面接触阴影', 'Ground shadow', lang)}>
        <Field label={tr('启用阴影', 'Shadow', lang)}>
          <Toggle
            checked={env.shadowEnabled}
            onChange={(shadowEnabled) => updateEnvironment({ shadowEnabled })}
            label={tr('地面阴影', 'Ground shadow', lang)}
          />
        </Field>
        {env.shadowEnabled && (
          <>
            <Slider
              label={tr('阴影浓度', 'Strength', lang)}
              value={env.shadowOpacity}
              onChange={(shadowOpacity) =>
                updateEnvironment({ shadowOpacity }, 'shadow-opacity')
              }
              defaultValue={0.55}
            />
            <Slider
              label={tr('柔边模糊', 'Softness', lang)}
              value={env.shadowBlur}
              onChange={(shadowBlur) => updateEnvironment({ shadowBlur }, 'shadow-blur')}
              min={0}
              max={8}
              step={0.1}
              decimals={1}
              defaultValue={3}
            />
            <Slider
              label={tr('阴影范围', 'Area', lang)}
              tip={tr('接触影覆盖区域相对于模型底面积的倍数；若柔和阴影边缘被裁切请适当调大。', 'Shadow area as a multiple of the product footprint. Widen if soft shadows clip.', lang)}
              value={env.shadowSpread}
              onChange={(shadowSpread) =>
                updateEnvironment({ shadowSpread }, 'shadow-spread')
              }
              min={1.05}
              max={6}
              step={0.05}
              decimals={2}
              suffix="×"
              defaultValue={1.9}
            />
            <Field
              label={tr('阴影分辨率', 'Detail', lang)}
              tip={tr('地面阴影贴图的像素精细度。', 'Resolution of the ground shadow map, in the viewport and in renders.', lang)}
            >
              <Select
                value={String(shadowResolution)}
                onChange={(value) => updateRender({ shadowResolution: Number(value) })}
                options={[
                  { value: '512', label: '512' },
                  { value: '1024', label: '1024' },
                  { value: '2048', label: '2048' },
                ]}
              />
            </Field>
            <Hint>
              {tr(
                '底部柔软的物理接触影用于让产品牢牢“坐稳”在台面上；切换至「光线追踪」时会自动融合真实阴影。',
                'A soft contact shadow rendered from the ground up. Area lights illuminate without shadow maps.',
                lang,
              )}
            </Hint>
          </>
        )}
      </Section>
    </>
  );
}
