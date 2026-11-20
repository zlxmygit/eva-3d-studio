import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMaterialUsage, useProject } from '../store/project';
import { useUI } from '../store/ui';
import { swatchFor } from '../materials/swatchRenderer';
import { MATERIAL_GROUPS, materialGroupOf } from '../materials/presets';
import type { MaterialDef } from '../store/types';
import { Section, Tip } from './controls';
import { Icon } from './Icon';
import { displayMaterialName, MATERIAL_GROUP_ZH, tr, useLang } from '../lib/i18n';

function Swatch({ def, size = 34 }: { def: MaterialDef; size?: number }) {
  const url = swatchFor(def);
  if (url) {
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full"
        style={{ width: size, height: size }}
        draggable={false}
      />
    );
  }
  return (
    <span
      className="shrink-0 rounded-full border border-line"
      style={{ width: size, height: size, background: def.color }}
    />
  );
}

function DragGhost({ def }: { def: MaterialDef }) {
  const lang = useLang();
  const [point, setPoint] = useState({ x: -100, y: -100 });

  useEffect(() => {
    const onMove = (event: PointerEvent) =>
      setPoint({ x: event.clientX, y: event.clientY });
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  return createPortal(
    <div
      className="pointer-events-none fixed z-100 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-lg border border-accent-dim bg-raised px-2 py-1.5 shadow-xl"
      style={{ left: point.x, top: point.y }}
    >
      <Swatch def={def} size={18} />
      <span className="text-label text-ink">{displayMaterialName(def, lang)}</span>
    </div>,
    document.body,
  );
}

export function MaterialLibrary() {
  const lang = useLang();
  const isZh = lang === 'zh';

  const materialOrder = useProject((state) => state.materialOrder);
  const materials = useProject((state) => state.materials);
  const usage = useMaterialUsage();

  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const seenMaterials = useRef<Set<string> | null>(null);
  useEffect(() => {
    const used = Object.keys(usage).filter((id) => usage[id] > 0);
    const seen = seenMaterials.current;
    if (seen) {
      const fresh = used.filter((id) => !seen.has(id));
      if (fresh.length > 0) {
        setOpenFolders((previous) => {
          const next = { ...previous };
          for (const id of fresh) {
            next[materialGroupOf(materials[id]?.presetId ?? null) ?? 'other'] = true;
          }
          return next;
        });
      }
    }
    seenMaterials.current = new Set(used);
  }, [usage, materials]);

  const pickedMaterialId = useUI((state) => state.selectedMaterialId);
  const selectedNodeId = useUI((state) => state.selectedNodeId);
  const partMaterialId = useProject((state) =>
    selectedNodeId ? (state.nodes[selectedNodeId]?.materialId ?? null) : null,
  );
  const selectedMaterialId = partMaterialId ?? pickedMaterialId;
  const dragMaterialId = useUI((state) => state.dragMaterialId);
  const selectMaterial = useUI((state) => state.selectMaterial);
  const setDragMaterial = useUI((state) => state.setDragMaterial);

  const assignMaterial = useProject((state) => state.assignMaterial);
  const assignMaterialToModel = useProject((state) => state.assignMaterialToModel);

  useEffect(() => {
    if (!selectedNodeId || !partMaterialId) return;
    const group = materialGroupOf(materials[partMaterialId]?.presetId ?? null) ?? 'other';
    setOpenFolders((previous) => (previous[group] ? previous : { ...previous, [group]: true }));
    const frame = requestAnimationFrame(() =>
      document
        .querySelector(`[data-material-id="${partMaterialId}"]`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId, partMaterialId]);

  useEffect(() => {
    if (!dragMaterialId) return;
    const end = () => window.setTimeout(() => setDragMaterial(null), 0);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [dragMaterialId, setDragMaterial]);

  const apply = (materialId: string) => {
    const node = selectedNodeId ? useProject.getState().nodes[selectedNodeId] : null;
    if (!node) return;
    if (node.kind === 'mesh') assignMaterial(node.id, materialId);
    else assignMaterialToModel(node.modelId, materialId);
  };

  const dragged = dragMaterialId ? materials[dragMaterialId] : null;

  const folders = [
    ...MATERIAL_GROUPS.map((group) => ({
      id: group.id as string,
      name: isZh ? (MATERIAL_GROUP_ZH[group.id] ?? group.name) : group.name,
      ids: [] as string[],
    })),
    { id: 'other', name: isZh ? MATERIAL_GROUP_ZH.other : 'Other', ids: [] as string[] },
  ];
  for (const id of materialOrder) {
    const def = materials[id];
    if (!def) continue;
    const groupId = materialGroupOf(def.presetId) ?? 'other';
    folders.find((folder) => folder.id === groupId)?.ids.push(id);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="scroll-y min-h-0 flex-1"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('button, [data-material-id]')) return;
          useUI.getState().deselectMaterial();
          useUI.getState().selectNode(null);
        }}
      >
        {folders
          .filter(
            (folder) =>
              folder.ids.length > 0 &&
              (folder.id !== 'example-bottle' || folder.ids.some((id) => usage[id] > 0)),
          )
          .map((folder) => (
            <Section
              key={folder.id}
              sectionKey={`mat-folder-${folder.id}`}
              title={`${folder.name} · ${folder.ids.length}`}
              open={openFolders[folder.id] ?? false}
              onOpenChange={(open) =>
                setOpenFolders((previous) => ({ ...previous, [folder.id]: open }))
              }
            >
              <ul className="-mx-1 grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1.5">
                {folder.ids.map((id) => {
                  const def = materials[id];
                  const isSelected = selectedMaterialId === id;
                  const label = displayMaterialName(def, lang);

                  return (
                    <li key={id} data-material-id={id}>
                      <Tip
                        text={
                          isZh
                            ? `${label}\n点击应用到当前选中部件，或直接拖拽到视口中的模型表面。`
                            : `${label}\nChange material properties, or drag the material onto an object.`
                        }
                      >
                        <button
                          type="button"
                          onClick={() => {
                            selectMaterial(id);
                            apply(id);
                          }}
                          onPointerDown={(event) => {
                            if (event.button !== 0) return;
                            selectMaterial(id);
                            setDragMaterial(id);
                          }}
                          className={`flex w-full flex-col items-center gap-1.5 rounded-lg px-1 pt-2 pb-1.5 transition-colors ${
                            isSelected
                              ? 'bg-accent-wash ring-2 ring-accent ring-inset'
                              : 'hover:bg-hover'
                          }`}
                        >
                          <Swatch def={def} size={40} />
                          <span
                            className={`line-clamp-2 w-full text-center text-label leading-tight hyphens-auto ${
                              isSelected ? 'text-accent' : 'text-ink-dim'
                            }`}
                          >
                            {label}
                          </span>
                        </button>
                      </Tip>
                    </li>
                  );
                })}
              </ul>
            </Section>
          ))}

        <p className="p-2.5 text-label leading-snug text-ink-faint">
          {tr(
            '点击材质球即可应用至选中部件，或直接拖拽至模型表面；点击空白处取消选中。',
            'Click to apply to the selection, or drag onto an object. Click here to let go.',
            lang,
          )}
        </p>
      </div>

      {dragged && <DragGhost def={dragged} />}
    </div>
  );
}

export { Swatch as MaterialSwatch };

export function MaterialBadge({ def }: { def: MaterialDef }) {
  const lang = useLang();
  return (
    <span className="flex items-center gap-2">
      <Swatch def={def} size={26} />
      <span className="min-w-0 truncate text-ctl text-ink">
        {displayMaterialName(def, lang)}
      </span>
      {def.builtIn && (
        <Tip
          text={tr(
            '材质库预设：可自由调节参数，也支持随时重置为初始物理参数。',
            'Library material. Editable, and resettable to its original values.',
            lang,
          )}
        >
          <span className="shrink-0 text-ink-faint">
            <Icon name="info" size={12} />
          </span>
        </Tip>
      )}
    </span>
  );
}
