import type { MaterialDef, TextureSlot } from '../store/types';

export const EXAMPLE_MODEL = {
  id: 'examplebottle',
  name: 'Example bottle',
  hint: 'GLB · mesh',
  fileName: 'examplebottle.glb',
  url: `${import.meta.env.BASE_URL}models/examplebottle.glb`,
} as const;

export const EXAMPLE_MATERIALS: Record<string, string> = {
  Bottle: 'bottle-glass',
  Label: 'label-paper',
  'Back label': 'back-label-paper',
  Whiskey: 'amber-liquid',
  'Cork shank': 'cork',
  Cap: 'bottle-cap',
};

export const EXAMPLE_IMAGES: {
  preset: string;
  slot: TextureSlot;
  file: string;
  patch: Partial<MaterialDef>;
}[] = [
  {
    preset: 'label-paper',
    slot: 'map',
    file: 'eva-label.jpg',
    patch: { mapProjection: 'cylinder', mapSingleSided: true },
  },
  {
    preset: 'back-label-paper',
    slot: 'map',
    file: 'eva-back-label.jpg',
    patch: { mapProjection: 'cylinder', mapSingleSided: true },
  },
  {
    preset: 'cork',
    slot: 'bumpMap',
    file: 'cork-bump.png',
    patch: { mapProjection: 'cylinder', mapRepeat: [4, 2], bumpScale: 3 },
  },
];

export async function fetchExampleImage(file: string): Promise<{ bytes: ArrayBuffer; name: string }> {
  const response = await fetch(`${import.meta.env.BASE_URL}textures/${file}`, {
    cache: 'no-cache',
  });
  if (!response.ok) throw new Error(`${file} could not be loaded (HTTP ${response.status}).`);
  return { bytes: await response.arrayBuffer(), name: file };
}

export const EXAMPLE_LIQUID = { part: 'Whiskey', scale: 1.005 } as const;

export async function fetchExampleModel(): Promise<File> {
  const response = await fetch(EXAMPLE_MODEL.url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`The example model could not be loaded (HTTP ${response.status}).`);
  }
  return new File([await response.arrayBuffer()], EXAMPLE_MODEL.fileName);
}

export const EXAMPLE_ROTATION_Y = -Math.PI / 4;
