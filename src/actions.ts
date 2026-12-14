import { registry } from './scene/registry';
import { rescueModelFiles } from './io/autosave';
import { selectIsEmpty, useProject } from './store/project';
import { useUI } from './store/ui';
import type { TextureSlot, Vec3 } from './store/types';
import {
  EXAMPLE_IMAGES,
  EXAMPLE_MODEL,
  EXAMPLE_LIQUID,
  EXAMPLE_ROTATION_Y,
  EXAMPLE_MATERIALS,
  fetchExampleImage,
  fetchExampleModel,
} from './scene/exampleModel';
import { libraryMaterialId } from './materials/presets';
import { dropNodeToFloor } from './scene/floorDrop';
import {
  IMAGE_ACCEPT,
  ImageImportError,
  importImageFile,
  importImageFromBytes,
} from './materials/imageStore';
import {
  ACCEPT_ATTRIBUTE,
  ImportError,
  formatFromName,
  importModelFromFiles,
  pickEntryFile,
} from './io/importModel';
import type { CadDetail } from './io/importCad';
import { currentLens } from './render/depthOfField';
import {
  ENVIRONMENT_ACCEPT,
  EnvironmentImportError,
  importEnvironmentFile,
} from './io/importEnvironment';
import {
  PROJECT_ACCEPT,
  BINARY_PROJECT_THRESHOLD,
  isBinaryProject,
  loadProjectFromBinary,
  projectToBinaryBlob,
  ProjectFileError,
  loadProjectFromText,
  projectFilename,
  projectToBlob,
  serializeProject,
} from './io/projectFile';
import { renderFinal } from './render/finalRender';
import { renderPathTraced } from './render/pathTracedRender';
import { RenderAborted, RenderContextLost, type RenderCheckpoint } from './render/renderErrors';
import {
  applyCameraState,
  applyViewDirection,
  fovBasis,
  frameAll,
  frameNode,
  frameNodes,
  hideForRender,
  isViewportReady,
  readCameraState,
  requestRedraw,
  targetDistance,
  viewport,
} from './scene/viewportApi';
import { downloadBlob, formatBytes, uid } from './lib/util';
import { worldToMm } from './render/depthOfField';
import { getLang, tr } from './lib/i18n';

const ui = () => useUI.getState();
const project = () => useProject.getState();

function pickFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.display = 'none';
    document.body.append(input);

    const finish = (files: File[]) => {
      input.remove();
      resolve(files);
    };

    input.addEventListener('change', () => finish([...(input.files ?? [])]));
    input.addEventListener('cancel', () => finish([]));
    input.click();
  });
}

function expandSingleChains(rootId: string) {
  const nodes = project().nodes;
  let id: string | undefined = rootId;
  while (id) {
    ui().setNodeExpanded(id, true);
    const children: string[] = nodes[id]?.childIds ?? [];
    id = children.length === 1 ? children[0] : undefined;
  }
}

export function selectAndReveal(nodeId: string | null) {
  ui().selectNode(nodeId);
  if (!nodeId) return;
  const nodes = project().nodes;
  let parent = nodes[nodeId]?.parentId;
  while (parent) {
    ui().setNodeExpanded(parent, true);
    parent = nodes[parent]?.parentId ?? null;
  }
}

let pendingCadFiles: File[] | null = null;

export function confirmCadImport(cadDetail: CadDetail) {
  const files = pendingCadFiles;
  pendingCadFiles = null;
  ui().setCadDetail(cadDetail);
  ui().closeCadImport();
  if (files) void importModelFiles(files, { cadDetail });
}

export function cancelCadImport() {
  pendingCadFiles = null;
  ui().closeCadImport();
}

export async function importModelFiles(
  files: File[],
  options: { cadDetail?: CadDetail } = {},
) {
  if (files.length === 0) return;
  const lang = getLang();

  if (options.cadDetail === undefined) {
    const entry = pickEntryFile(files);
    const format = entry ? formatFromName(entry.name) : null;
    if (entry && (format === 'step' || format === 'iges')) {
      pendingCadFiles = files;
      ui().askCadDetail(entry.name);
      return;
    }
  }

  ui().setBusy(
    tr(
      `正在读取 ${files.length > 1 ? `${files.length} 个文件` : files[0].name}…`,
      `Reading ${files.length > 1 ? `${files.length} files` : files[0].name}…`,
      lang,
    ),
  );
  registry.hold();
  try {
    const parsed = await importModelFromFiles(files, {
      cadDetail: options.cadDetail,
      onProgress: (stage, fraction, estimate) => {
        ui().setBusy(`${stage}…`);
        ui().setBusyProgress(fraction, estimate ?? null);
      },
    });
    ui().setBusy(tr('正在构建三维场景…', 'Preparing the scene…', lang));
    ui().setBusyProgress(0.75);
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    const rootId = project().addImportedModel(parsed);
    ui().selectNode(rootId);
    expandSingleChains(rootId);

    requestAnimationFrame(() => {
      const framing = frameAll();
      if (framing) project().updateCamera({ orthoZoom: framing.orthoZoom }, 'frame');
    });

    const detail = parsed.warnings.length > 0 ? parsed.warnings.join(' ') : undefined;
    ui().toast(
      parsed.warnings.length > 0 ? 'warn' : 'success',
      tr(`已导入 ${parsed.name}`, `Imported ${parsed.name}`, lang),
      detail,
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    ui().toast(
      'error',
      tr('模型导入失败', 'Import failed', lang),
      error instanceof ImportError ? error.message : detail,
    );
  } finally {
    registry.release();
    ui().setBusy(null);
  }
}

export async function importModel() {
  const files = await pickFiles(ACCEPT_ATTRIBUTE, true);
  await importModelFiles(files);
}

export function selectPartsUsingMaterial(materialId: string) {
  const lang = getLang();
  const ids = Object.values(project().nodes)
    .filter((node) => node.kind === 'mesh' && node.materialId === materialId)
    .map((node) => node.id);
  if (ids.length === 0) {
    ui().toast('info', tr('没有部件使用该材质', 'No parts use this material', lang));
    return;
  }
  ui().selectNodes(ids);
  for (const id of ids) {
    let parent = project().nodes[id]?.parentId;
    while (parent) {
      ui().setNodeExpanded(parent, true);
      parent = project().nodes[parent]?.parentId ?? null;
    }
  }
}

export async function addExampleModel() {
  const lang = getLang();
  let file: File;
  ui().setBusy(tr('正在加载示例玻璃瓶…', `Loading ${EXAMPLE_MODEL.name}…`, lang));
  try {
    file = await fetchExampleModel();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    ui().toast('error', tr('示例模型加载失败', 'Example model failed', lang), detail);
    ui().setBusy(null);
    return;
  }
  const before = new Set(project().modelOrder);
  await importModelFiles([file]);

  const modelId = project().modelOrder.find((id) => !before.has(id));
  if (!modelId) return;
  const rootId = project().models[modelId]?.rootNodeId;
  if (rootId) project().setNodeTransform(rootId, { rotation: [0, EXAMPLE_ROTATION_Y, 0] });
  for (const node of Object.values(project().nodes)) {
    if (node.modelId !== modelId || node.kind !== 'mesh') continue;
    const presetId = EXAMPLE_MATERIALS[node.name];
    const materialId = presetId ? libraryMaterialId(presetId) : null;
    if (materialId && project().materials[materialId]) {
      project().assignMaterial(node.id, materialId);
    }
    if (node.name === EXAMPLE_LIQUID.part) {
      const k = EXAMPLE_LIQUID.scale;
      project().setNodeTransform(node.id, {
        scale: [node.scale[0] * k, node.scale[1] * k, node.scale[2] * k],
      });
    }
  }
  for (const entry of EXAMPLE_IMAGES) {
    const materialId = libraryMaterialId(entry.preset);
    const material = project().materials[materialId];
    if (!material || material.maps?.[entry.slot]) continue;
    try {
      const { bytes, name } = await fetchExampleImage(entry.file);
      const ref = await importImageFromBytes(bytes, name);
      const latest = project().materials[materialId];
      if (!latest) continue;
      project().updateMaterial(
        materialId,
        { ...entry.patch, maps: { ...latest.maps, [entry.slot]: ref } },
        `example-image-${entry.file}`,
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      ui().toast('warn', tr('示例贴图加载失败', 'Example image failed', lang), detail);
    }
  }
}

export function removeModel(modelId: string) {
  const lang = getLang();
  const model = project().models[modelId];
  if (!model) return;

  ui().confirm({
    title: tr('移除模型', 'Remove model', lang),
    body: tr(
      `确定从场景中移除「${model.name}」及其所有零件吗？（支持 ⌘Z 撤销）`,
      `Remove "${model.name}" and all of its objects from the scene? This can be undone.`,
      lang,
    ),
    confirmLabel: tr('确认移除', 'Remove', lang),
    destructive: true,
    onConfirm: () => {
      const selected = ui().selectedNodeId;
      const selectedNode = selected ? project().nodes[selected] : null;
      project().removeModel(modelId);
      if (selectedNode?.modelId === modelId) ui().selectNode(null);
      ui().toast('info', tr(`已移除 ${model.name}`, `Removed ${model.name}`, lang));
    },
  });
}

export function dropSelectedToFloor() {
  const lang = getLang();
  const id = ui().selectedNodeId;
  if (!id) return;
  if (!dropNodeToFloor(id)) {
    ui().toast(
      'warn',
      tr('无法落地对齐', 'Nothing to drop', lang),
      tr('所选节点不包含可见几何体。', 'The selected part has no visible geometry.', lang),
    );
  }
}

export function deleteSelectedNode() {
  const lang = getLang();
  const id = ui().selectedNodeId;
  if (!id) return;
  const node = project().nodes[id];
  if (!node) return;

  const isModelRoot = project().models[node.modelId]?.rootNodeId === id;
  if (isModelRoot) {
    removeModel(node.modelId);
    return;
  }

  ui().confirm({
    title: tr('删除部件', 'Delete object', lang),
    body: tr(
      `确定删除「${node.name}」吗？（支持 ⌘Z 撤销）`,
      `Delete "${node.name}" from the scene? This can be undone.`,
      lang,
    ),
    confirmLabel: tr('确认删除', 'Delete', lang),
    destructive: true,
    onConfirm: () => {
      project().deleteNode(id);
      ui().selectNode(null);
    },
  });
}

export async function uploadEnvironment() {
  const lang = getLang();
  const [file] = await pickFiles(ENVIRONMENT_ACCEPT, false);
  if (!file) return;

  ui().setBusy(tr(`正在加载环境贴图 ${file.name}…`, `Loading ${file.name}…`, lang));
  try {
    const imported = await importEnvironmentFile(file);
    project().setCustomEnvironment(imported.key, imported.name);
    ui().toast(
      'success',
      tr(`已切换至环境 ${imported.name}`, `Environment set to ${imported.name}`, lang),
    );
  } catch (error) {
    const detail =
      error instanceof EnvironmentImportError || error instanceof Error
        ? error.message
        : String(error);
    ui().toast('error', tr('无法加载 HDRI 环境贴图', 'Could not load environment', lang), detail);
  } finally {
    ui().setBusy(null);
  }
}

export async function chooseMaterialImage(materialId: string, slot: TextureSlot) {
  const lang = getLang();
  const [file] = await pickFiles(IMAGE_ACCEPT, false);
  if (!file) return;

  ui().setBusy(tr(`正在加载贴图 ${file.name}…`, `Loading ${file.name}…`, lang));
  try {
    const ref = await importImageFile(file);
    const material = project().materials[materialId];
    if (!material) return;
    project().updateMaterial(
      materialId,
      { maps: { ...material.maps, [slot]: ref } },
      `material-${materialId}-image-${slot}`,
    );
  } catch (error) {
    const detail =
      error instanceof ImageImportError || error instanceof Error
        ? error.message
        : String(error);
    ui().toast('error', tr('无法加载贴图图片', 'Could not load image', lang), detail);
  } finally {
    ui().setBusy(null);
  }
}

export function clearMaterialImage(materialId: string, slot: TextureSlot) {
  const material = project().materials[materialId];
  if (!material?.maps?.[slot]) return;
  const { [slot]: _removed, ...rest } = material.maps;
  project().updateMaterial(materialId, { maps: rest }, `material-${materialId}-image-${slot}`);
}

export async function saveProject() {
  const lang = getLang();
  try {
    const unrecovered = await rescueModelFiles();
    const probe = serializeProject(false);
    const binary =
      probe.assets.reduce((sum, asset) => sum + asset.bytes.byteLength, 0) > BINARY_PROJECT_THRESHOLD;
    const { file, skipped: reported, assets } = binary ? probe : serializeProject();
    const hasData = (m: { id: string; bytes?: string }) =>
      binary ? assets.some((a) => a.kind === 'model' && a.key === m.id) : Boolean(m.bytes);
    const skipped = [
      ...new Set([
        ...reported,
        ...file.models.filter((m) => m.source === 'file' && !hasData(m)).map((m) => m.name),
      ]),
    ];

    const write = () => {
      const blob = binary ? projectToBinaryBlob(file, assets) : projectToBlob(file);
      downloadBlob(blob, projectFilename(file.name, binary));
      ui().markSaved();
      if (skipped.length > 0) {
        ui().toast(
          'warn',
          tr('部分模型资产未内嵌', 'Project saved without some assets', lang),
          tr(
            `${skipped.join('、')} 未能写入工程文件，请重新导入后再保存。`,
            `${skipped.join(', ')} could not be embedded. Reimport before saving again.`,
            lang,
          ),
        );
      } else {
        const parts = file.models
          .filter((m) => m.source === 'file')
          .map(
            (m) =>
              `${m.name} ${formatBytes(
                binary
                  ? (assets.find((x) => x.kind === 'model' && x.key === m.id)?.bytes.byteLength ?? 0)
                  : Math.round(((m.bytes?.length ?? 0) * 3) / 4),
              )}`,
          );
        ui().toast(
          'success',
          tr('工程文件已保存', 'Project saved', lang),
          `${formatBytes(blob.size)}${
            parts.length
              ? tr(` · 内嵌模型: ${parts.join('、')}`, ` · model data: ${parts.join(', ')}`, lang)
              : tr(' · 当前场景无模型', ' · no models in the scene', lang)
          }`,
        );
      }
    };

    if (skipped.length > 0) {
      ui().confirm({
        title: tr('缺少原始模型数据，仍要保存吗？', 'Save without the model data?', lang),
        body: tr(
          `未能找到 ${unrecovered.length > 0 ? unrecovered.join('、') : skipped.join('、')} 的原始模型字节数据，直接保存将只保留材质、灯光与机位配置。`,
          `The source data of ${unrecovered.length > 0 ? unrecovered.join(', ') : skipped.join(', ')} could not be found. Save anyway to keep materials, lights and camera?`,
          lang,
        ),
        confirmLabel: tr('仍要保存', 'Save anyway', lang),
        onConfirm: write,
      });
      return;
    }
    write();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    ui().toast('error', tr('无法保存工程文件', 'Could not save project', lang), detail);
  }
}

export async function openProject() {
  const lang = getLang();
  const [file] = await pickFiles(PROJECT_ACCEPT, false);
  if (!file) return;

  const proceed = async () => {
    ui().setBusy(tr(`正在打开 ${file.name}…`, `Opening ${file.name}…`, lang));
    registry.hold();
    try {
      const report = (await isBinaryProject(file))
        ? await loadProjectFromBinary(file)
        : await loadProjectFromText(await file.text());
      ui().markSaved(report.savedAt ?? Date.now());
      ui().selectNode(null);
      ui().selectLight(null);
      requestAnimationFrame(() => {
        const framing = frameAll();
        if (framing) project().updateCamera({ orthoZoom: framing.orthoZoom }, 'frame');
      });
      ui().toast(
        report.warnings.length > 0 ? 'warn' : 'success',
        tr(`已打开工程「${report.name}」`, `Opened ${report.name}`, lang),
        report.warnings.length > 0
          ? report.warnings.join(' ')
          : lang === 'zh'
            ? `共包含 ${report.models} 个模型`
            : `${report.models} model${report.models === 1 ? '' : 's'}`,
      );
    } catch (error) {
      const detail =
        error instanceof ProjectFileError || error instanceof Error
          ? error.message
          : String(error);
      ui().toast('error', tr('无法打开工程文件', 'Could not open project', lang), detail);
    } finally {
      registry.release();
      ui().setBusy(null);
    }
  };

  if (project().modelOrder.length > 0) {
    ui().confirm({
      title: tr('打开工程文件', 'Open project', lang),
      body: tr(
        '打开工程文件将替换当前场景内容，如有需要请先保存当前工作。',
        'Opening a project replaces the current scene. Save first if you want to keep it.',
        lang,
      ),
      confirmLabel: tr('继续打开', 'Open', lang),
      onConfirm: () => void proceed(),
    });
    return;
  }
  await proceed();
}

export function resetScene() {
  const lang = getLang();
  ui().confirm({
    title: tr('清空并重置场景', 'Reset scene', lang),
    body: tr(
      '移除全部模型，并将材质、灯光与相机重置为默认影棚配置？（支持 ⌘Z 撤销）',
      'Remove every model, restore the default materials, lighting and camera, and start over. This can be undone.',
      lang,
    ),
    confirmLabel: tr('确认重置', 'Reset scene', lang),
    destructive: true,
    onConfirm: () => {
      project().resetScene();
      ui().selectNode(null);
      ui().selectLight(null);
      ui().toast('info', tr('场景已重置', 'Scene reset', lang));
    },
  });
}

export function fitView() {
  const framing = frameAll();
  if (framing) project().updateCamera({ orthoZoom: framing.orthoZoom }, 'frame');
}

export function fitSelected() {
  const lang = getLang();
  const id = ui().selectedNodeId;
  if (!id) {
    fitView();
    return;
  }
  const group = ui().groupNodeIds;
  const framing = group.length > 1 ? frameNodes(group) : frameNode(id);
  if (framing) {
    project().updateCamera({ orthoZoom: framing.orthoZoom }, 'frame');
  } else {
    ui().toast(
      'info',
      tr('无法聚焦', 'Nothing to frame', lang),
      tr('选中部件没有可见网格几何体。', 'The selected object has no geometry.', lang),
    );
  }
}

export function applyView(direction: Vec3) {
  const framing = applyViewDirection(direction);
  if (framing) project().updateCamera({ orthoZoom: framing.orthoZoom }, 'frame');
}

function lensOfView(): NonNullable<import('./store/types').Viewpoint['lens']> {
  const { depthOfField, fStop, focusDistance } = project().render;
  return { depthOfField, fStop, focusDistance };
}

export function saveViewpoint() {
  const lang = getLang();
  const camera = project().camera;
  const state = readCameraState(camera.projection, camera.fov, camera.orthoZoom);
  if (!state) {
    ui().toast('error', tr('无法读取当前相机机位', 'Could not read the camera', lang));
    return;
  }
  const index = project().viewpoints.length + 1;
  const viewName = lang === 'zh' ? `机位 ${index}` : `View ${index}`;
  project().addViewpoint({ ...state, lens: lensOfView(), name: viewName });
  ui().toast('success', tr(`已保存「${viewName}」`, `Saved view ${index}`, lang));
}

export function overwriteViewpoint(id: string) {
  const lang = getLang();
  const view = project().viewpoints.find((entry) => entry.id === id);
  if (!view) return;
  ui().confirm({
    title: tr('覆盖已保存机位', 'Replace saved view', lang),
    body: tr(
      `确定用当前视角替换「${view.name}」吗？（可通过 ⌘Z 撤销）`,
      `Replace "${view.name}" with the view you see now?`,
      lang,
    ),
    confirmLabel: tr('确认覆盖', 'Replace', lang),
    destructive: true,
    onConfirm: () => {
      const camera = project().camera;
      const state = readCameraState(camera.projection, camera.fov, camera.orthoZoom);
      if (!state) {
        ui().toast('error', tr('无法读取相机机位', 'Could not read the camera', lang));
        return;
      }
      project().updateViewpoint(id, { ...state, lens: lensOfView() });
      ui().toast('success', tr(`已更新「${view.name}」`, `Updated ${view.name}`, lang));
    },
  });
}

export function restoreViewpoint(id: string) {
  const viewpoint = project().viewpoints.find((view) => view.id === id);
  if (!viewpoint) return;
  fovBasis.value = viewpoint.fov;
  project().updateCamera({
    projection: viewpoint.projection,
    fov: viewpoint.fov,
    orthoZoom: viewpoint.orthoZoom,
  });
  if (viewpoint.lens) project().updateRender(viewpoint.lens, 'restore-view-lens');
  requestAnimationFrame(() => applyCameraState(viewpoint.position, viewpoint.target));
}

let controller: AbortController | null = null;

function isRendering() {
  return controller !== null;
}

export function togglePathPreview() {
  const lang = getLang();
  const on = !ui().pathPreview;
  if (on && selectIsEmpty(project())) {
    ui().toast('info', tr('暂无可追踪的模型', 'Nothing to trace', lang), tr('请先导入模型或加载示例瓶。', 'Add a model first.', lang));
    return;
  }
  ui().setPathPreview(on);
  if (on) {
    ui().toast(
      'info',
      tr('实时光线追踪预览已开启', 'Path traced preview', lang),
      tr(
        '静止观察时画质会自动不断累积降噪；如需导出成图请点击右上角「渲染」。',
        'The viewport is now path traced and sharpens while you hold still. It is not a final render.',
        lang,
      ),
    );
  }
}

/** How many times one render may carry on after the graphics context is lost. */
const MAX_RENDER_RESUMES = 3;

/** Meshes in the live scene: a rebuilt canvas has its models back when this is. */
function liveMeshCount() {
  let count = 0;
  viewport.scene?.traverse((object) => {
    if ((object as { isMesh?: boolean }).isMesh) count += 1;
  });
  return count;
}

/**
 * After a lost graphics context the app rebuilds the canvas (`SceneRoot`).
 * Waits for that: a new, working context, the scene's meshes back, and a
 * moment for the environment and materials to be drawn into their buffers.
 */
async function waitForRebuiltView(epoch: number, meshes: number, signal: AbortSignal) {
  const started = performance.now();
  while (performance.now() - started < 45000) {
    if (signal.aborted) throw new RenderAborted('Render cancelled');
    const state = ui();
    const gl = viewport.gl;
    if (
      !state.contextLost &&
      state.canvasEpoch > epoch &&
      isViewportReady() &&
      gl &&
      !gl.getContext().isContextLost() &&
      liveMeshCount() >= meshes
    ) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

export async function runRender() {
  if (controller) return;
  const lang = getLang();

  const resumePreview = ui().pathPreview;
  if (resumePreview) {
    ui().setPathPreview(false);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  const settings = project().render;
  const camera = project().camera;
  const tracing = settings.engine === 'pathtrace';
  const total = tracing ? settings.pathSamples : settings.samples;
  controller = new AbortController();

  ui().setRenderProgress({
    active: true,
    sample: 0,
    total,
    stage: tr('正在初始化渲染器', 'Starting', lang),
  });

  const lens = currentLens();
  const onProgress = (sample: number, count: number, stage: string) =>
    ui().setRenderProgress({ active: true, sample, total: count, stage });

  const signal = controller.signal;
  /* A path traced render whose graphics context is lost carries on from its
     last checkpoint once the canvas has been rebuilt, rather than ending with
     an error; the camera survives the rebuild (`savedPose`). */
  const tracePath = async () => {
    let resume: RenderCheckpoint | null = null;
    for (let attempt = 0; ; attempt++) {
      const epoch = ui().canvasEpoch;
      const meshes = liveMeshCount();
      try {
        return await renderPathTraced({
          width: settings.width,
          height: settings.height,
          samples: settings.pathSamples - (resume?.samples ?? 0),
          bounces: settings.bounces,
          denoise: settings.denoise,
          denoiseStrength: settings.denoiseStrength,
          transparentBackground: settings.transparentBackground,
          orthoZoom: camera.orthoZoom,
          lens: lens ? { bokehSize: lens.bokehSize, focusDistance: lens.focusDistance } : null,
          signal,
          onProgress,
          resume,
          resumeCount: attempt,
        });
      } catch (error) {
        if (!(error instanceof RenderContextLost) || attempt >= MAX_RENDER_RESUMES) throw error;
        resume = error.checkpoint ?? resume;
        const kept = resume?.samples ?? 0;
        ui().setRenderProgress({
          active: true,
          sample: kept,
          total: settings.pathSamples,
          stage: tr('显卡已重置，等待视口自动恢复', 'Graphics reset, waiting for the view to come back', lang),
        });
        ui().toast(
          'warn',
          tr('渲染期间显卡已重置', 'Graphics reset during the render', lang),
          kept > 0
            ? tr(
                `视口恢复后将从第 ${kept} / ${settings.pathSamples} 采样继续渲染。`,
                `Carrying on from sample ${kept} of ${settings.pathSamples} once the view is back.`,
                lang,
              )
            : tr('视口恢复后将自动重新开始渲染。', 'Starting the render again once the view is back.', lang),
        );
        if (!(await waitForRebuiltView(epoch, meshes, signal))) throw error;
      }
    }
  };

  try {
    const output = tracing
      ? await tracePath()
      : await renderFinal({
          width: settings.width,
          height: settings.height,
          samples: settings.samples,
          aperture: lens?.apertureRadius ?? 0,
          focusDistance: lens?.focusDistance ?? targetDistance(),
          transparentBackground: settings.transparentBackground,
          orthoZoom: camera.orthoZoom,
          signal: controller.signal,
          onProgress,
        });

    ui().addRender({
      id: uid('render'),
      url: output.url,
      width: output.width,
      height: output.height,
      samples: output.samples,
      engine: settings.engine,
      createdAt: Date.now(),
      durationMs: output.durationMs,
    });
  } catch (error) {
    if (error instanceof RenderAborted) {
      ui().toast('info', tr('已取消渲染', 'Render cancelled', lang));
    } else {
      const detail =
        error instanceof Error
          ? error.message || `${error.name}`
          : error == null || error === ''
            ? tr('渲染器异常中断，请检查浏览器控制台。', 'The renderer stopped without giving a reason. See the browser console.', lang)
            : String(error);
      console.error('Render failed', error);
      ui().toast('error', tr('渲染失败', 'Render failed', lang), detail);
    }
  } finally {
    controller = null;
    ui().setRenderProgress({ active: false, sample: 0, total: 0, stage: '' });
    if (resumePreview) ui().setPathPreview(true);
  }
}

export function cancelRender() {
  controller?.abort();
}

export async function exportRender(id: string) {
  const lang = getLang();
  const render = ui().renders.find((item) => item.id === id);
  if (!render) return;
  try {
    const response = await fetch(render.url);
    const blob = await response.blob();
    const stamp = new Date(render.createdAt)
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    const name = projectFilename(project().name).replace(/\.(eva3d|rmproj)\.json$/, '');
    downloadBlob(blob, `${name}-${render.width}x${render.height}-${stamp}.png`);
  } catch {
    ui().toast('error', tr('无法导出 PNG 图片', 'Could not export the image', lang));
  }
}

export async function takeScreenshot() {
  const lang = getLang();
  const { gl, scene, camera } = viewport;
  if (!gl || !scene || !camera) {
    ui().toast('error', tr('3D 视口尚未就绪', 'The viewport is not ready yet', lang));
    return;
  }
  if (isRendering()) {
    ui().toast('info', tr('正在执行高清渲染，请稍候', 'A render is in progress', lang));
    return;
  }

  const restore = hideForRender();
  let blob: Blob | null = null;
  try {
    gl.render(scene, camera);
    blob = await new Promise<Blob | null>((resolve) =>
      gl.domElement.toBlob(resolve, 'image/png'),
    );
  } finally {
    restore();
    requestRedraw();
  }

  if (!blob) {
    ui().toast('error', tr('无法截取视口画面', 'Could not capture the viewport', lang));
    return;
  }
  const { width, height } = gl.domElement;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const name = projectFilename(project().name).replace(/\.(eva3d|rmproj)\.json$/, '');
  downloadBlob(blob, `${name}-screenshot-${width}x${height}-${stamp}.png`);
  ui().toast(
    'success',
    tr('视口快拍已保存', 'Screenshot saved', lang),
    tr('此为实时预览截图，如需全分辨率与透明背景请点击右上角「渲染」。', 'A capture of the real-time preview, not a final render.', lang),
  );
}

export function undo() {
  if (!useProject.getState().canUndo) return;
  project().undo();
  const selected = ui().selectedNodeId;
  if (selected && !project().nodes[selected]) ui().selectNode(null);
}

export function redo() {
  if (!useProject.getState().canRedo) return;
  project().redo();
  const selected = ui().selectedNodeId;
  if (selected && !project().nodes[selected]) ui().selectNode(null);
}

export function formatDepthMm(world: number): string {
  return `${Math.round(worldToMm(world))} mm`;
}
