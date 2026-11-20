import { useProject } from '../../store/project';
import { useUI } from '../../store/ui';
import {
  MAX_DIMENSION,
  MAX_PIXELS,
  RESOLUTION_PRESETS,
} from '../../render/finalRender';
import { clamp } from '../../lib/util';
import { Field, IconButton, NumberInput, Select } from '../controls';
import { tr, useLang } from '../../lib/i18n';

export const ASPECTS: { label: string; w: number; h: number }[] = [
  { label: '1 : 1', w: 1, h: 1 },
  { label: '4 : 3', w: 4, h: 3 },
  { label: '3 : 2', w: 3, h: 2 },
  { label: '16 : 9', w: 16, h: 9 },
  { label: '21 : 9', w: 21, h: 9 },
  { label: '4 : 5', w: 4, h: 5 },
  { label: '9 : 16', w: 9, h: 16 },
];

const MIN_DIMENSION = 16;
const clampDimension = (value: number) =>
  clamp(Math.round(value), MIN_DIMENSION, MAX_DIMENSION);

export function matchingAspect(width: number, height: number) {
  return ASPECTS.find((entry) => Math.abs(width * entry.h - height * entry.w) <= entry.w);
}

export function OutputSizeFields() {
  const lang = useLang();
  const width = useProject((state) => state.render.width);
  const height = useProject((state) => state.render.height);
  const updateRender = useProject((state) => state.updateRender);
  const lock = useUI((state) => state.lockAspect);
  const setLock = useUI((state) => state.setLockAspect);

  const setWidth = (next: number) => {
    const w = clampDimension(next);
    updateRender(
      lock ? { width: w, height: clampDimension((w * height) / width) } : { width: w },
      'render-width',
    );
  };
  const setHeight = (next: number) => {
    const h = clampDimension(next);
    updateRender(
      lock ? { height: h, width: clampDimension((h * width) / height) } : { height: h },
      'render-height',
    );
  };

  const matchingPreset = RESOLUTION_PRESETS.find(
    (preset) => preset.width === width && preset.height === height,
  );
  const aspect = matchingAspect(width, height);
  const tooBig = width * height > MAX_PIXELS;

  return (
    <>
      <Field label={tr('分辨率', 'Size', lang)}>
        <NumberInput
          value={width}
          onChange={setWidth}
          label={tr('宽度', 'Width', lang)}
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          step={16}
          decimals={0}
          width={58}
        />
        <IconButton
          icon={lock ? 'lock' : 'unlock'}
          active={lock}
          size={22}
          tip={
            lock
              ? tr('比例已锁定 — 修改一边将等比缩放另一边', 'Aspect ratio locked — editing one side moves the other', lang)
              : tr('自由宽高比', 'Aspect ratio free', lang)
          }
          label={tr('锁定宽高比', 'Lock aspect ratio', lang)}
          onClick={() => setLock(!lock)}
        />
        <NumberInput
          value={height}
          onChange={setHeight}
          label={tr('高度', 'Height', lang)}
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          step={16}
          decimals={0}
          width={58}
        />
      </Field>

      <Field label={tr('常用尺寸', 'Preset', lang)}>
        <Select
          label={tr('常用尺寸', 'Preset', lang)}
          value={matchingPreset?.label ?? 'custom'}
          onChange={(label) => {
            const preset = RESOLUTION_PRESETS.find((p) => p.label === label);
            if (preset) updateRender({ width: preset.width, height: preset.height });
          }}
          options={[
            ...(matchingPreset ? [] : [{ value: 'custom', label: tr('自定义', 'Custom', lang) }]),
            ...RESOLUTION_PRESETS.map((preset) => ({
              value: preset.label,
              label: preset.label,
            })),
          ]}
        />
      </Field>

      <Field
        label={tr('画幅比例', 'Aspect', lang)}
        tip={tr('保持宽度不变，自动计算对应比例的高度。', 'Keeps the width and changes the height to the chosen ratio.', lang)}
      >
        <Select
          label={tr('画幅比例', 'Aspect', lang)}
          value={aspect?.label ?? 'custom'}
          onChange={(label) => {
            const entry = ASPECTS.find((a) => a.label === label);
            if (entry) {
              updateRender(
                { height: clampDimension((width * entry.h) / entry.w) },
                'render-height',
              );
            }
          }}
          options={[
            ...(aspect ? [] : [{ value: 'custom', label: tr('自定义', 'Custom', lang) }]),
            ...ASPECTS.map((entry) => ({ value: entry.label, label: entry.label })),
          ]}
        />
      </Field>

      {tooBig && (
        <p className="mt-1 text-label text-danger">
          {tr(
            `已超过 ${(MAX_PIXELS / 1_000_000).toFixed(0)} MP 像素上限，请适当缩小宽高尺寸。`,
            `Above the ${(MAX_PIXELS / 1_000_000).toFixed(0)} MP limit. Reduce the size.`,
            lang,
          )}
        </p>
      )}
    </>
  );
}
