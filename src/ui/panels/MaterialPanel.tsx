import { useMaterialUsage, useProject } from '../../store/project';
import { useUI } from '../../store/ui';
import { chooseMaterialImage, clearMaterialImage, selectPartsUsingMaterial } from '../../actions';
import type { MapProjection, MaterialDef, TextureSlot } from '../../store/types';
import { MaterialBadge } from '../MaterialLibrary';
import {
  Button,
  ColorField,
  EmptyNote,
  Field,
  Hint,
  IconButton,
  Section,
  Select,
  Slider,
  TextInput,
  Toggle,
} from '../controls';
import { displayMaterialName, tr, useLang } from '../../lib/i18n';

const DEG = 180 / Math.PI;

function ImageSlotRow({
  materialId,
  def,
  slot,
  label,
  tip,
}: {
  materialId: string;
  def: MaterialDef;
  slot: TextureSlot;
  label: string;
  tip: string;
}) {
  const lang = useLang();
  const ref = def.maps?.[slot];
  return (
    <Field label={label} tip={tip}>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <Button
          className="min-w-0 flex-1 justify-start overflow-hidden"
          tip={
            ref
              ? tr('替换当前贴图图片', 'Replace this image', lang)
              : tr('选择本地 PNG、JPEG 或 WebP 图片', 'Choose a PNG, JPEG or WebP image', lang)
          }
          label={tr(`${label}贴图`, `${label} image`, lang)}
          onClick={() => void chooseMaterialImage(materialId, slot)}
        >
          <span className="truncate">{ref ? ref.name : tr('选择图片…', 'Choose image…', lang)}</span>
        </Button>
        {ref && (
          <IconButton
            icon="trash"
            tip={tr(`移除${label}贴图`, `Remove the ${label.toLowerCase()} image`, lang)}
            onClick={() => clearMaterialImage(materialId, slot)}
          />
        )}
      </div>
    </Field>
  );
}

export function MaterialPanel() {
  const lang = useLang();
  const isZh = lang === 'zh';

  const selectedNodeId = useUI((state) => state.selectedNodeId);
  const selectedMaterialId = useUI((state) => state.selectedMaterialId);

  const nodeMaterialId = useProject((state) =>
    selectedNodeId ? (state.nodes[selectedNodeId]?.materialId ?? null) : null,
  );
  const nodeIsMeshWithOriginal = useProject((state) => {
    if (!selectedNodeId) return false;
    const node = state.nodes[selectedNodeId];
    return node?.kind === 'mesh' && node.materialId === null;
  });

  const editingId = nodeMaterialId ?? selectedMaterialId;
  const def = useProject((state) => (editingId ? state.materials[editingId] : null));

  const updateMaterial = useProject((state) => state.updateMaterial);
  const renameMaterial = useProject((state) => state.renameMaterial);
  const duplicateMaterial = useProject((state) => state.duplicateMaterial);
  const resetMaterial = useProject((state) => state.resetMaterial);
  const deleteMaterial = useProject((state) => state.deleteMaterial);
  const selectMaterial = useUI((state) => state.selectMaterial);
  const paintBrush = useUI((state) => state.paintBrush);
  const setPaintBrush = useUI((state) => state.setPaintBrush);
  const usage = useMaterialUsage();

  if (nodeIsMeshWithOriginal && !selectedMaterialId) {
    return (
      <EmptyNote>
        {tr(
          '该部件当前使用的是模型自带原始材质。请在左侧材质库任选一款材质球应用，以解锁完整 PBR 参数编辑。',
          'This object uses the material that came with the file. Pick one from the library to edit it here.',
          lang,
        )}
      </EmptyNote>
    );
  }

  if (!def || !editingId) {
    return (
      <EmptyNote>
        {tr(
          '当前未选中材质。请在左侧材质库中选择预设，或在视口中选中已绑定材质库的部件。',
          'No material selected. Choose one in the Materials window, or select an object that has one assigned.',
          lang,
        )}
      </EmptyNote>
    );
  }

  const set = (patch: Parameters<typeof updateMaterial>[1], label?: string) =>
    updateMaterial(editingId, patch, label);

  const transmissive = def.transmission > 0;

  const imageSlots: { slot: TextureSlot; label: string; tip: string }[] = [
    {
      slot: 'map',
      label: tr('颜色/标签', 'Colour', lang),
      tip: tr(
        '贴图会与基础颜色相乘叠加，因此贴品牌 Logo 或瓶身标签时建议将基础颜色保持纯白 (#ffffff)。',
        'Painted onto the base colour: a label, a logo, a pattern. Keep base colour white to see the image as it is.',
        lang,
      ),
    },
    {
      slot: 'bumpMap',
      label: tr('凹凸纹理', 'Bump', lang),
      tip: tr(
        '灰度高度图：亮部凸起、暗部凹陷，无需增加模型面数即可呈现磨砂粒、皮纹或浮雕感。',
        'A greyscale height image. Light areas read as raised and dark as recessed.',
        lang,
      ),
    },
    {
      slot: 'roughnessMap',
      label: tr('粗糙度图', 'Roughness', lang),
      tip: tr(
        '灰度图控制表面不同区域的哑光/亮面分布，与下方粗糙度滑块相乘。',
        'A greyscale image that varies roughness across the surface. It multiplies the Roughness value.',
        lang,
      ),
    },
    {
      slot: 'normalMap',
      label: tr('法线贴图', 'Normal', lang),
      tip: tr(
        '蓝紫色切线空间法线贴图，用于呈现精细的表面立体凹凸微结构。',
        'A tangent-space normal map for baked surface relief detail.',
        lang,
      ),
    },
  ];

  const projections: { value: MapProjection; label: string }[] = [
    { value: 'auto', label: tr('自动 (跟随模型 UV)', 'Auto', lang) },
    { value: 'front', label: tr('正面平面投影', 'Front', lang) },
    { value: 'side', label: tr('侧面平面投影', 'Side', lang) },
    { value: 'top', label: tr('顶部平面投影', 'Top', lang) },
    { value: 'cylinder', label: tr('环绕圆柱贴合', 'Around (cylinder)', lang) },
  ];

  return (
    <>
      <div className="flex items-center gap-2 border-b border-line px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <MaterialBadge def={def} />
        </div>
        <IconButton
          icon="brush"
          active={paintBrush}
          tone={paintBrush ? 'primary' : 'ghost'}
          tip={
            paintBrush
              ? tr('材质刷已启用：在视口中连续点击部件即可刷上当前材质；再点此按钮或按 Esc 退出', 'Paint brush on: click parts in the view to give them this material. Click here or press Esc to stop.', lang)
              : tr('材质刷 — 启用后在视口连续点击零件即可批量上色', 'Paint brush: then click parts in the view to give them this material', lang)
          }
          onClick={() => {
            if (!paintBrush) {
              selectMaterial(editingId);
              useUI.getState().selectNode(null);
            }
            setPaintBrush(!paintBrush);
          }}
        />
      </div>

      <Section sectionKey="mat-base" title={tr('基础外观', 'Material', lang)}>
        <Field label={tr('材质名称', 'Name', lang)}>
          <TextInput
            label={tr('材质名称', 'Material name', lang)}
            value={displayMaterialName(def, lang)}
            onChange={(name) => renameMaterial(editingId, name)}
          />
        </Field>
        <Field label={tr('基础颜色', 'Base colour', lang)}>
          <ColorField
            value={def.color}
            onChange={(color) => set({ color }, `material-${editingId}-color`)}
          />
        </Field>
      </Section>

      <Section sectionKey="mat-surface" title={tr('表面质感', 'Surface', lang)}>
        <Slider
          label={tr('金属度', 'Metallic', lang)}
          tip={tr('0 为塑料/烤漆等非金属；1 为纯金属，颜色几乎全部来自环境反射。', '0 is a dielectric such as plastic or paint; 1 is bare metal.', lang)}
          value={def.metalness}
          onChange={(metalness) => set({ metalness }, `material-${editingId}-metalness`)}
          defaultValue={0}
        />
        <Slider
          label={tr('粗糙度', 'Roughness', lang)}
          tip={tr('决定高光与反射的模糊程度：0 近似镜面，1 为完全漫反射哑光。', 'How wide the reflection spreads. Low is mirror-like, high is matte.', lang)}
          value={def.roughness}
          onChange={(roughness) => set({ roughness }, `material-${editingId}-roughness`)}
          defaultValue={0.5}
        />
        <Slider
          label={tr('环境反射强度', 'Reflection', lang)}
          tip={tr('控制该材质吸收影棚环境光的强弱倍率。', 'Scales how strongly this material picks up the environment.', lang)}
          value={def.envMapIntensity}
          onChange={(envMapIntensity) =>
            set({ envMapIntensity }, `material-${editingId}-env`)
          }
          min={0}
          max={3}
          step={0.05}
          defaultValue={1}
        />
      </Section>

      <Section
        key={`images-${editingId}`}
        sectionKey="mat-images"
        title={tr('贴图与标签映射', 'Images', lang)}
        hint={tr('支持导入品牌标签彩图，以及凹凸、粗糙度和法线贴图来表现细腻纹理。', 'Colour images for labels and logos, and bump, roughness or normal maps for surface detail.', lang)}
      >
        {imageSlots.map((entry) => (
          <ImageSlotRow key={entry.slot} materialId={editingId} def={def} {...entry} />
        ))}
        {Object.keys(def.maps ?? {}).length > 0 && (
          <>
            {def.maps.bumpMap && (
              <Slider
                label={tr('凹凸强度', 'Bump strength', lang)}
                value={def.bumpScale}
                onChange={(bumpScale) => set({ bumpScale }, `material-${editingId}-bump`)}
                min={0}
                max={20}
                step={0.05}
                defaultValue={1}
              />
            )}
            {def.maps.normalMap && (
              <Slider
                label={tr('法线强度', 'Normal strength', lang)}
                value={def.normalScale}
                onChange={(normalScale) => set({ normalScale }, `material-${editingId}-nscale`)}
                min={0}
                max={3}
                step={0.05}
                defaultValue={1}
              />
            )}
            <Field
              label={tr('投影方式', 'Projection', lang)}
              tip={tr(
                '贴图映射到模型表面的方式：自动模式优先使用模型自带 UV；无 UV 的 CAD 模型可选圆柱或正/侧/顶面直接投影贴标。',
                "How the image meets the part. Auto uses the model's own UV coordinates when present and projects from the front otherwise.",
                lang,
              )}
            >
              <Select<MapProjection>
                value={def.mapProjection}
                onChange={(mapProjection) => set({ mapProjection }, `material-${editingId}-proj`)}
                options={projections}
              />
            </Field>
            <Field
              label={tr('仅正面显示', 'Front side only', lang)}
              tip={tr(
                '启用后贴图仅贴在朝向投影面的一侧（例如瓶标正面），背面与侧边保持纯净底色。需搭配平面或圆柱投影使用。',
                'Show the images only on faces facing the projection, leaving the back and edges plain.',
                lang,
              )}
            >
              <Toggle
                checked={def.mapSingleSided}
                onChange={(mapSingleSided) =>
                  set({ mapSingleSided }, `material-${editingId}-single`)
                }
                label={tr('仅正面显示', 'Front side only', lang)}
              />
            </Field>
            <Slider
              label={tr('水平重复 X', 'Repeat X', lang)}
              tip={tr('1 表示完整铺满一次，增大数值可平铺重复纹理。', '1 fits the image across the part exactly; higher tiles it.', lang)}
              value={def.mapRepeat[0]}
              onChange={(x) => set({ mapRepeat: [x, def.mapRepeat[1]] }, `material-${editingId}-rx`)}
              min={0.1}
              max={10}
              step={0.05}
              defaultValue={1}
            />
            <Slider
              label={tr('垂直重复 Y', 'Repeat Y', lang)}
              value={def.mapRepeat[1]}
              onChange={(y) => set({ mapRepeat: [def.mapRepeat[0], y] }, `material-${editingId}-ry`)}
              min={0.1}
              max={10}
              step={0.05}
              defaultValue={1}
            />
            <Slider
              label={tr('水平偏移 X', 'Offset X', lang)}
              value={def.mapOffset[0]}
              onChange={(x) => set({ mapOffset: [x, def.mapOffset[1]] }, `material-${editingId}-ox`)}
              min={-1}
              max={1}
              step={0.005}
              decimals={3}
              defaultValue={0}
            />
            <Slider
              label={tr('垂直偏移 Y', 'Offset Y', lang)}
              value={def.mapOffset[1]}
              onChange={(y) => set({ mapOffset: [def.mapOffset[0], y] }, `material-${editingId}-oy`)}
              min={-1}
              max={1}
              step={0.005}
              decimals={3}
              defaultValue={0}
            />
            <Slider
              label={tr('贴图旋转', 'Rotation', lang)}
              value={def.mapRotation}
              onChange={(mapRotation) => set({ mapRotation }, `material-${editingId}-rot`)}
              min={-180}
              max={180}
              step={0.1}
              decimals={1}
              suffix="°"
              defaultValue={0}
            />
            <Hint>
              {tr(
                '修改将同步生效于所有使用该材质的零件；若要单独调整某零件贴图，请先点击下方「创建副本」。',
                'Edits apply to every object using this material. Duplicate it first to vary a single part.',
                lang,
              )}
            </Hint>
          </>
        )}
      </Section>

      <Section key={`coat-${editingId}`} sectionKey="mat-coating" title={tr('清漆与拉丝工艺', 'Coating', lang)}>
        <Slider
          label={tr('清漆层', 'Clearcoat', lang)}
          tip={tr('在底漆表面额外覆上一层透明高光清漆，适合汽车金属漆、釉面陶瓷或亮光包装盒。', 'A thin glossy layer over the surface, as on car paint or glazed ceramic.', lang)}
          value={def.clearcoat}
          onChange={(clearcoat) => set({ clearcoat }, `material-${editingId}-clearcoat`)}
          defaultValue={0}
        />
        <Slider
          label={tr('清漆粗糙度', 'Coat roughness', lang)}
          value={def.clearcoatRoughness}
          onChange={(clearcoatRoughness) =>
            set({ clearcoatRoughness }, `material-${editingId}-ccr`)
          }
          disabled={def.clearcoat === 0}
          defaultValue={0.05}
        />
        <Slider
          label={tr('各向异性拉丝', 'Anisotropy', lang)}
          tip={tr('沿单一方向拉伸金属高光，真实还原拉丝铝合金或 CNC 机加工金属质感。', 'Stretches reflections in one direction, like brushed or machined metal.', lang)}
          value={def.anisotropy}
          onChange={(anisotropy) => set({ anisotropy }, `material-${editingId}-aniso`)}
          defaultValue={0}
        />
        <Slider
          label={tr('拉丝方向角', 'Brush angle', lang)}
          value={def.anisotropyRotation * DEG}
          onChange={(degrees) =>
            set(
              { anisotropyRotation: degrees / DEG },
              `material-${editingId}-aniso-rot`,
            )
          }
          min={0}
          max={180}
          step={0.1}
          decimals={1}
          suffix="°"
          disabled={def.anisotropy === 0}
        />
      </Section>

      <Section key={`transparency-${editingId}`} sectionKey="mat-trans" title={tr('透明与折射', 'Transparency', lang)}>
        <Slider
          label={tr('透射率', 'Transmission', lang)}
          tip={tr('光线穿透物体并发生真实物理折射，调至 1 即可制作透明玻璃、亚克力或水晶。', 'Light passing through the material with refraction. This is what makes glass.', lang)}
          value={def.transmission}
          onChange={(transmission) =>
            set({ transmission }, `material-${editingId}-transmission`)
          }
          defaultValue={0}
        />
        <Slider
          label={tr('不透明度', 'Opacity', lang)}
          value={def.opacity}
          onChange={(opacity) => set({ opacity }, `material-${editingId}-opacity`)}
          disabled={transmissive}
          defaultValue={1}
          note={
            transmissive
              ? tr('透射率大于 0 时将采用物理折射渲染，不透明度滑块自动禁用，请使用下方「光学厚度」。', 'Blended opacity is unavailable while transmission is above zero — use thickness instead.', lang)
              : undefined
          }
        />
        <Slider
          label={tr('折射率 (IOR)', 'Refraction', lang)}
          tip={tr('常见参考：水 1.33，玻璃 1.50 ~ 1.52，高折水晶 1.70，钻石 2.40。', 'Index of refraction. Glass is ~1.5, water 1.33, diamond 2.4.', lang)}
          value={def.ior}
          onChange={(ior) => set({ ior }, `material-${editingId}-ior`)}
          min={1}
          max={2.5}
          step={0.01}
          disabled={!transmissive}
          defaultValue={1.5}
        />
        <Slider
          label={tr('光学厚度', 'Thickness', lang)}
          tip={tr('光线在透明体内部穿梭的距离，数值越大折射弯折与体积染色越明显。', 'How far light travels inside the material. Larger values bend and tint more.', lang)}
          value={def.thickness}
          onChange={(thickness) => set({ thickness }, `material-${editingId}-thickness`)}
          min={0}
          max={5}
          step={0.05}
          disabled={!transmissive}
          defaultValue={0.5}
        />
      </Section>

      <Section
        key={`sheen-${editingId}`}
        sectionKey="mat-sheen"
        title={tr('织物绒面光泽', 'Sheen', lang)}
        hint={tr('模拟天鹅绒、布料或类肤硅胶边缘柔和的绒毛漫反射光晕。', 'A soft edge glow, as on fabric and rubber.', lang)}
      >
        <Slider
          label={tr('绒面光泽强度', 'Sheen', lang)}
          value={def.sheen}
          onChange={(sheen) => set({ sheen }, `material-${editingId}-sheen`)}
          defaultValue={0}
        />
        <Slider
          label={tr('绒毛粗糙度', 'Sheen roughness', lang)}
          value={def.sheenRoughness}
          onChange={(sheenRoughness) =>
            set({ sheenRoughness }, `material-${editingId}-sheen-r`)
          }
          disabled={def.sheen === 0}
          defaultValue={0.4}
        />
        <Field label={tr('光泽色调', 'Sheen colour', lang)}>
          <ColorField
            value={def.sheenColor}
            onChange={(sheenColor) => set({ sheenColor })}
            disabled={def.sheen === 0}
          />
        </Field>
      </Section>

      <Section
        key={`sss-${editingId}`}
        sectionKey="mat-sss"
        title={tr('次表面散射 (SSS)', 'Subsurface scattering', lang)}
        hint={tr(
          '光线渗入物体内部散射后透出，适合表现翡翠、玉石、大理石、香薰蜡烛、牛奶乳液及肌肤质感。仅在光线追踪模式下可见效果，且模型需为闭合实体。',
          'Light enters and scatters inside before coming out: wax, skin, marble, milk, jade. Path traced views only.',
          lang,
        )}
      >
        <Slider
          label={tr('散射半径', 'Scatter radius', lang)}
          value={def.sssRadius}
          onChange={(sssRadius) => set({ sssRadius }, `material-${editingId}-sss`)}
          max={1}
          step={0.01}
          decimals={2}
          defaultValue={0}
        />
      </Section>

      <Section
        key={`emission-${editingId}`}
        sectionKey="mat-emission"
        title={tr('自发光', 'Emission', lang)}
        hint={tr(
          '让材质本身作为光源发亮；在光线追踪模式下还可真实照亮周围物体。',
          'Light given off by the surface. In path traced views it also lights the scene around it.',
          lang,
        )}
      >
        <Slider
          label={tr('发光强度', 'Intensity', lang)}
          value={def.emissiveIntensity}
          onChange={(emissiveIntensity) =>
            set({ emissiveIntensity }, `material-${editingId}-emission`)
          }
          max={20}
          step={0.1}
          decimals={1}
          defaultValue={0}
        />
        <Field label={tr('发光颜色', 'Emission colour', lang)}>
          <ColorField
            value={def.emissive}
            onChange={(emissive) => set({ emissive })}
            disabled={def.emissiveIntensity === 0}
          />
        </Field>
      </Section>

      <Section sectionKey="mat-shading" title={tr('着色模式', 'Shading', lang)}>
        <Field
          label={tr('双面渲染', 'Double-sided', lang)}
          tip={tr('同时渲染网格正反两面，适合开放薄壳模型及绝大多数玻璃器皿。', 'Render back faces too. Needed for open shells and for most glass.', lang)}
        >
          <Toggle
            checked={def.doubleSided}
            onChange={(doubleSided) => set({ doubleSided })}
            label={tr('双面渲染', 'Double-sided', lang)}
          />
        </Field>
        <Field
          label={tr('硬边平面着色', 'Flat shading', lang)}
          tip={tr('不做平滑法线插值，直接展现每个三角面的折面棱角。', 'Shade each triangle flat, showing the facets.', lang)}
        >
          <Toggle
            checked={def.flatShading}
            onChange={(flatShading) => set({ flatShading })}
            label={tr('平面着色', 'Flat shading', lang)}
          />
        </Field>
      </Section>

      <div className="px-2.5 pt-2.5 text-label text-ink-dim">
        {(usage[editingId] ?? 0) === 0
          ? tr('当前场景尚无部件使用此材质', 'Not used on any part', lang)
          : isZh
            ? `已应用于 ${usage[editingId]} 个部件`
            : `Used on ${usage[editingId]} ${usage[editingId] === 1 ? 'part' : 'parts'}`}
      </div>
      <div className="flex flex-wrap gap-1.5 p-2.5">
        <Button
          icon="cube"
          disabled={(usage[editingId] ?? 0) === 0}
          onClick={() => selectPartsUsingMaterial(editingId)}
          tip={tr('在场景中批量选中所有应用了此材质的部件', 'Select every part that uses this material', lang)}
        >
          {tr('选中关联部件', 'Select parts', lang)}
        </Button>
        <Button
          icon="copy"
          onClick={() => {
            const id = duplicateMaterial(editingId);
            if (id) selectMaterial(id);
          }}
        >
          {tr('创建副本', 'Duplicate', lang)}
        </Button>
        <Button
          icon="reset"
          onClick={() => resetMaterial(editingId)}
          tip={
            def.presetId
              ? tr('恢复此预设材质的出厂默认参数', 'Restore this material to its library values', lang)
              : tr('恢复为默认灰模参数', 'Restore the default material values', lang)
          }
        >
          {tr('重置', 'Reset', lang)}
        </Button>
        {!def.builtIn && (
          <Button
            tone="danger"
            icon="trash"
            onClick={() => {
              deleteMaterial(editingId);
              selectMaterial(null);
            }}
          >
            {tr('删除', 'Delete', lang)}
          </Button>
        )}
      </div>

      {def.builtIn && (
        <div className="px-2.5 pb-3">
          <Hint>
            {tr(
              '当前为内置预设材质，改动会同步影响使用该预设的全部零件；如需为个别零件定制不同颜色或贴图，请点击「创建副本」。',
              'A library material. Edits apply to every object using it; duplicate it first to vary a single object.',
              lang,
            )}
          </Hint>
        </div>
      )}
    </>
  );
}
