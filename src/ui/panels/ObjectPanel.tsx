import { useNodePath, useProject } from '../../store/project';
import { useUI } from '../../store/ui';
import { deleteSelectedNode, dropSelectedToFloor } from '../../actions';
import {
  Button,
  EmptyNote,
  Field,
  Hint,
  Section,
  Segmented,
  TextInput,
  Vector3Field,
} from '../controls';
import { formatCount } from '../../lib/util';
import { displayMaterialName, tr, useLang } from '../../lib/i18n';

const DEG = 180 / Math.PI;

export function ObjectPanel() {
  const lang = useLang();
  const isZh = lang === 'zh';

  const selectedNodeId = useUI((state) => state.selectedNodeId);
  const moveTool = useUI((state) => state.moveTool);
  const moveMode = useUI((state) => state.moveMode);
  const setMoveTool = useUI((state) => state.setMoveTool);
  const setMoveMode = useUI((state) => state.setMoveMode);
  const node = useProject((state) =>
    selectedNodeId ? state.nodes[selectedNodeId] : null,
  );
  const path = useNodePath(selectedNodeId);
  const materials = useProject((state) => state.materials);
  const hasOriginal = useProject((state) =>
    selectedNodeId ? state.models[node?.modelId ?? '']?.source === 'file' : false,
  );

  const renameNode = useProject((state) => state.renameNode);
  const setNodeTransform = useProject((state) => state.setNodeTransform);
  const assignMaterial = useProject((state) => state.assignMaterial);
  const assignMaterialToModel = useProject((state) => state.assignMaterialToModel);

  if (!node || !selectedNodeId) {
    return (
      <EmptyNote>
        {tr(
          '当前未选中任何部件。请在 3D 视口或上方大纲树中点击部件，以查看其空间变换与材质绑定。',
          'Nothing selected. Click an object in the viewport or the hierarchy to see its transform and material.',
          lang,
        )}
      </EmptyNote>
    );
  }

  const materialDef = node.materialId ? (materials[node.materialId] ?? null) : null;
  const materialName = materialDef ? displayMaterialName(materialDef, lang) : null;

  return (
    <>
      <Section sectionKey="obj-info" title={tr('部件信息', 'Object', lang)}>
        <Field label={tr('名称', 'Name', lang)}>
          <TextInput
            label={tr('部件名称', 'Object name', lang)}
            value={node.name}
            onChange={(name) => renameNode(selectedNodeId, name)}
          />
        </Field>

        {path.length > 1 && (
          <Field
            label={tr('所属层级', 'In', lang)}
            tip={tr('该部件在导入模型文件中的父级路径', "Where this object sits in the file's hierarchy", lang)}
          >
            <span className="min-w-0 flex-1 truncate text-label text-ink-faint">
              {path
                .slice(0, -1)
                .map((ancestor) => ancestor.name)
                .join(' / ')}
            </span>
          </Field>
        )}

        <Field label={tr('类型', 'Type', lang)}>
          <span className="text-label text-ink-faint">
            {node.kind === 'group'
              ? isZh
                ? `装配组 · ${node.childIds.length} 个子项`
                : `Group · ${node.childIds.length} child${node.childIds.length === 1 ? '' : 'ren'}`
              : isZh
                ? `网格体 · ${formatCount(node.triangles ?? 0)} 三角面`
                : `Mesh · ${formatCount(node.triangles ?? 0)} triangles`}
          </span>
        </Field>

        {node.kind === 'mesh' && (
          <Field label={tr('当前材质', 'Material', lang)}>
            <span className="min-w-0 flex-1 truncate text-label text-ink-dim">
              {materialName ?? tr('随文件原始材质', 'From the file', lang)}
            </span>
          </Field>
        )}
        {hasOriginal && (node.kind === 'group' || node.materialId !== null) && (
          <div className="mt-1.5">
            <Button
              icon="reset"
              onClick={() =>
                node.kind === 'mesh'
                  ? assignMaterial(selectedNodeId, null)
                  : assignMaterialToModel(node.modelId, null)
              }
              tip={tr('还原为模型文件自带的原始材质及贴图', 'Go back to the material that came with the file, including any textures', lang)}
            >
              {node.kind === 'mesh'
                ? tr('恢复文件原始材质', "Use the file's material", lang)
                : tr('恢复全部原始材质', "Use the file's materials", lang)}
            </Button>
          </div>
        )}
        <Hint>
          {node.kind === 'mesh'
            ? tr(
                '在左侧材质库中点击或拖拽材质球即可替换当前部件表面材质。',
                'Apply a material by clicking it in the Materials window, or drag it onto the object.',
                lang,
              )
            : tr(
                '点击左侧材质库中的材质球会批量应用到当前装配组内的全部零件。',
                'Clicking a material in the Materials window applies it to every part of this group.',
                lang,
              )}
        </Hint>
      </Section>

      <Section sectionKey="obj-transform" title={tr('空间变换', 'Transform', lang)}>
        <div className="mb-2 flex items-center gap-1.5">
          <Button
            icon="move"
            active={moveTool}
            onClick={() => setMoveTool(!moveTool)}
            tip={tr(
              '在视口中显示三轴操作手柄，直接拖拽移动或旋转选中部件',
              'Show a handle in the viewport to move or turn the selected part by dragging it',
              lang,
            )}
          >
            {tr('三轴坐标柄', 'Move tool', lang)}
          </Button>
          {moveTool && (
            <Segmented
              value={moveMode}
              onChange={setMoveMode}
              options={[
                {
                  value: 'translate',
                  label: tr('移动', 'Move', lang),
                  tip: tr('拖拽箭头或平面平移物体', 'Drag an arrow or plane to slide the part', lang),
                },
                {
                  value: 'rotate',
                  label: tr('旋转', 'Turn', lang),
                  tip: tr('拖拽圆环绕轴旋转（按住 Shift 以 45° 步进吸附）', 'Drag a ring to turn the part around that axis. Hold Shift to turn in 45° steps', lang),
                },
              ]}
            />
          )}
        </div>
        <Field label={tr('位置', 'Position', lang)}>
          <Vector3Field
            value={node.position}
            onChange={(position) => setNodeTransform(selectedNodeId, { position })}
            step={0.01}
          />
        </Field>
        <Field
          label={tr('旋转角度', 'Rotation', lang)}
          tip={tr('角度制 (°)，按 XYZ 欧拉序应用', 'Degrees, applied in XYZ order', lang)}
        >
          <Vector3Field
            value={[
              node.rotation[0] * DEG,
              node.rotation[1] * DEG,
              node.rotation[2] * DEG,
            ]}
            decimals={1}
            step={1}
            onChange={(next) =>
              setNodeTransform(selectedNodeId, {
                rotation: [next[0] / DEG, next[1] / DEG, next[2] / DEG],
              })
            }
          />
        </Field>
        <Field label={tr('缩放比例', 'Scale', lang)}>
          <Vector3Field
            value={node.scale}
            onChange={(scale) => setNodeTransform(selectedNodeId, { scale })}
            step={0.01}
          />
        </Field>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Button
            onClick={() =>
              setNodeTransform(selectedNodeId, {
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
              })
            }
            icon="reset"
          >
            {tr('归零', 'Reset', lang)}
          </Button>
          <Button
            onClick={dropSelectedToFloor}
            tip={tr(
              '沿垂直方向自动对齐，使模型按当前姿态刚好贴合地面上方 0.1 mm',
              'Move the part straight down or up so its lowest point rests 0.1 mm above the floor',
              lang,
            )}
          >
            {tr('落地对齐', 'Drop to floor', lang)}
          </Button>
          <Button
            tone="danger"
            icon="trash"
            onClick={deleteSelectedNode}
            tip={tr('删除该部件  ·  Delete（可用 ⌘Z 撤销）', 'Delete this object  ·  Delete. Undo with ⌘Z.', lang)}
          >
            {tr('删除', 'Delete', lang)}
          </Button>
        </div>
      </Section>
    </>
  );
}
