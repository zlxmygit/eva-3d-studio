import { create } from 'zustand';
import type { NodeId, RenderResult } from './types';
import { uid } from '../lib/util';
import type { CadDetail } from '../io/importCad';
import { loadRenderDefaults } from './renderDefaults';

/**
 * Ephemeral interface state, kept apart from the project document so that
 * selecting an object or opening a panel never lands in the undo history or in
 * a saved file.
 */

export type MoveMode = 'translate' | 'rotate';

export type ProjectTab = 'scene' | 'material' | 'environment' | 'lighting' | 'camera';

export interface Toast {
  id: string;
  kind: 'info' | 'warn' | 'error' | 'success';
  message: string;
  detail?: string;
}

export interface ToastRecord extends Toast {
  at: number;
}

export interface RenderProgress {
  active: boolean;
  sample: number;
  total: number;
  stage: string;
}

export interface Confirmation {
  title: string;
  body: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

export type ViewTool = 'select' | 'pan' | 'orbit' | 'zoom';

interface UIState {
  selectedNodeId: NodeId | null;
  groupNodeIds: NodeId[];
  selectedMaterialId: string | null;
  paintBrush: boolean;
  selectedLightId: string | null;
  expandedNodeIds: Record<NodeId, boolean>;

  projectTab: ProjectTab;
  leftOpen: boolean;
  rightOpen: boolean;
  renderWindowOpen: boolean;
  renderWindowPos: { x: number; y: number } | null;
  hotkeysOpen: boolean;

  showGrid: boolean;
  showLightHelpers: boolean;
  showHud: boolean;
  showFrame: boolean;
  lockAspect: boolean;

  busy: string | null;
  busyProgress: number | null;
  busyEstimate: { to: number; seconds: number } | null;
  contextLost: boolean;
  contextLostCount: number;
  contextLostNote: string | null;
  canvasEpoch: number;
  dragMaterialId: string | null;
  pickingFocus: boolean;
  aimingLight: boolean;
  pathPreview: boolean;
  pathPreviewSamples: number;
  pathPaused: boolean;
  setPathPaused: (paused: boolean) => void;
  dropActive: boolean;
  moveTool: boolean;
  viewTool: ViewTool;
  moveMode: MoveMode;

  renderProgress: RenderProgress;
  renders: RenderResult[];
  previewRenderId: string | null;

  toasts: Toast[];
  toastHistory: ToastRecord[];
  toastHistoryOpen: boolean;
  lastSavedAt: number | null;
  autosavedAt: number | null;
  unsaved: boolean;
  confirmation: Confirmation | null;
  cadImport: { fileName: string } | null;
  cadDetail: CadDetail;

  selectNode(id: NodeId | null): void;
  selectNodes(ids: NodeId[]): void;
  selectMaterial(id: string | null): void;
  deselectMaterial(): void;
  setPaintBrush(on: boolean): void;
  selectLight(id: string | null): void;
  toggleNodeExpanded(id: NodeId): void;
  setNodeExpanded(id: NodeId, expanded: boolean): void;
  expandAll(ids: NodeId[]): void;

  setProjectTab(tab: ProjectTab): void;
  toggleLeft(): void;
  toggleRight(): void;
  showProjectTab(tab: ProjectTab): void;
  setRenderWindowOpen(open: boolean): void;
  toggleRenderWindow(): void;
  setRenderWindowPos(pos: { x: number; y: number } | null): void;
  setHotkeysOpen(open: boolean): void;
  setShowGrid(show: boolean): void;
  setShowLightHelpers(show: boolean): void;
  setShowHud(show: boolean): void;
  setShowFrame(show: boolean): void;
  setLockAspect(lock: boolean): void;

  setBusy(message: string | null): void;
  setBusyProgress(progress: number | null, estimate?: { to: number; seconds: number } | null): void;
  setContextLost(lost: boolean, note?: string): void;
  rebuildCanvas(): void;
  setDragMaterial(id: string | null): void;
  setPickingFocus(picking: boolean): void;
  setAimingLight(placing: boolean): void;
  setPathPreview(on: boolean): void;
  setPathPreviewSamples(samples: number): void;
  setDropActive(active: boolean): void;
  setMoveTool(on: boolean): void;
  setViewTool(tool: ViewTool): void;
  setMoveMode(mode: MoveMode): void;

  setRenderProgress(progress: Partial<RenderProgress>): void;
  addRender(result: RenderResult): void;
  removeRender(id: string): void;
  clearRenders(): void;
  setPreviewRender(id: string | null): void;

  toast(kind: Toast['kind'], message: string, detail?: string): void;
  dismissToast(id: string): void;
  setToastHistoryOpen(open: boolean): void;
  markSaved(at?: number): void;
  markAutosaved(): void;
  markUnsaved(): void;
  confirm(confirmation: Confirmation): void;
  closeConfirmation(): void;
  askCadDetail(fileName: string): void;
  setCadDetail(detail: CadDetail): void;
  closeCadImport(): void;
}

const MAX_RENDERS = 12;

export const useUI = create<UIState>((set, get) => ({
  selectedNodeId: null,
  groupNodeIds: [],
  selectedMaterialId: null,
  paintBrush: false,
  selectedLightId: null,
  expandedNodeIds: {},

  projectTab: 'scene',
  leftOpen: true,
  rightOpen: true,
  renderWindowOpen: false,
  renderWindowPos: null,
  hotkeysOpen: false,

  showGrid: true,
  showLightHelpers: false,
  showHud: true,
  showFrame: loadRenderDefaults().showFrame ?? true,
  lockAspect: loadRenderDefaults().lockAspect ?? true,

  busy: null,
  busyProgress: null,
  busyEstimate: null,
  contextLost: false,
  contextLostCount: 0,
  contextLostNote: null,
  canvasEpoch: 0,
  dragMaterialId: null,
  pickingFocus: false,
  aimingLight: false,
  pathPreview: false,
  pathPreviewSamples: 0,
  pathPaused: false,
  dropActive: false,
  moveTool: false,
  viewTool: 'select',
  moveMode: 'translate',

  renderProgress: { active: false, sample: 0, total: 0, stage: '' },
  renders: [],
  previewRenderId: null,

  toasts: [],
  toastHistory: [],
  toastHistoryOpen: false,
  lastSavedAt: null,
  autosavedAt: null,
  unsaved: false,
  confirmation: null,
  cadImport: null,
  cadDetail: 'standard',

  selectNode(id) {
    set(id ? { selectedNodeId: id, groupNodeIds: [], paintBrush: false } : { selectedNodeId: id, groupNodeIds: [] });
    if (id && get().projectTab === 'lighting') set({ projectTab: 'material' });
  },
  selectNodes(ids) {
    set({ selectedNodeId: ids[0] ?? null, groupNodeIds: ids.length > 1 ? ids : [] });
  },
  selectMaterial(id) {
    set({ selectedMaterialId: id, projectTab: 'material', rightOpen: true });
  },
  deselectMaterial() {
    set({ selectedMaterialId: null, paintBrush: false });
  },
  setPaintBrush(on) {
    set({ paintBrush: on });
  },
  selectLight(id) {
    set(id ? { selectedLightId: id, projectTab: 'lighting', paintBrush: false } : { selectedLightId: id });
  },
  toggleNodeExpanded(id) {
    set({
      expandedNodeIds: {
        ...get().expandedNodeIds,
        [id]: !(get().expandedNodeIds[id] ?? false),
      },
    });
  },
  setNodeExpanded(id, expanded) {
    set({ expandedNodeIds: { ...get().expandedNodeIds, [id]: expanded } });
  },
  expandAll(ids) {
    const next = { ...get().expandedNodeIds };
    for (const id of ids) next[id] = true;
    set({ expandedNodeIds: next });
  },

  setProjectTab(projectTab) {
    set(
      projectTab === 'material'
        ? { projectTab, aimingLight: false }
        : { projectTab, paintBrush: false, aimingLight: projectTab === 'lighting' && get().aimingLight },
    );
  },
  showProjectTab(projectTab) {
    set(
      projectTab === 'material'
        ? { projectTab, rightOpen: true, aimingLight: false }
        : { projectTab, rightOpen: true, paintBrush: false, aimingLight: projectTab === 'lighting' && get().aimingLight },
    );
  },
  setRenderWindowOpen(renderWindowOpen) {
    set({ renderWindowOpen });
  },
  toggleRenderWindow() {
    set({ renderWindowOpen: !get().renderWindowOpen });
  },
  setRenderWindowPos(renderWindowPos) {
    set({ renderWindowPos });
  },
  setHotkeysOpen(hotkeysOpen) {
    set({ hotkeysOpen });
  },
  toggleLeft() {
    set({ leftOpen: !get().leftOpen });
  },
  toggleRight() {
    set({ rightOpen: !get().rightOpen });
  },
  setShowGrid(showGrid) {
    set({ showGrid });
  },
  setShowLightHelpers(showLightHelpers) {
    set({ showLightHelpers });
  },
  setShowHud(showHud) {
    set({ showHud });
  },
  setShowFrame(showFrame) {
    set({ showFrame });
  },
  setLockAspect(lockAspect) {
    set({ lockAspect });
  },

  setBusy(busy) {
    set({ busy, busyProgress: null, busyEstimate: null });
  },
  setBusyProgress(busyProgress, busyEstimate = null) {
    set({ busyProgress, busyEstimate });
  },
  rebuildCanvas() {
    set({ canvasEpoch: get().canvasEpoch + 1 });
  },
  setContextLost(contextLost, note) {
    set((state) => ({
      contextLost,
      contextLostNote: contextLost ? (note ?? null) : null,
      contextLostCount: contextLost ? state.contextLostCount + 1 : state.contextLostCount,
    }));
  },
  setDragMaterial(dragMaterialId) {
    set({ dragMaterialId });
  },
  setPathPreview(pathPreview) {
    set({ pathPreview, pathPreviewSamples: pathPreview ? -1 : 0, pathPaused: false });
  },
  setPathPaused(pathPaused) {
    set({ pathPaused });
  },
  setPathPreviewSamples(pathPreviewSamples) {
    set({ pathPreviewSamples });
  },
  setAimingLight(aimingLight) {
    set({ aimingLight });
  },
  setPickingFocus(pickingFocus) {
    set({ pickingFocus });
  },
  setDropActive(dropActive) {
    set({ dropActive });
  },
  setMoveTool(moveTool) {
    set({ moveTool });
  },
  setViewTool(viewTool) {
    set({ viewTool });
  },
  setMoveMode(moveMode) {
    set({ moveMode });
  },

  setRenderProgress(progress) {
    set({ renderProgress: { ...get().renderProgress, ...progress } });
  },
  addRender(result) {
    const renders = [result, ...get().renders];
    const dropped = renders.splice(MAX_RENDERS);
    for (const old of dropped) URL.revokeObjectURL(old.url);
    set({ renders, previewRenderId: result.id, renderWindowOpen: true });
  },
  removeRender(id) {
    const target = get().renders.find((render) => render.id === id);
    if (target) URL.revokeObjectURL(target.url);
    set({
      renders: get().renders.filter((render) => render.id !== id),
      previewRenderId: get().previewRenderId === id ? null : get().previewRenderId,
    });
  },
  clearRenders() {
    for (const render of get().renders) URL.revokeObjectURL(render.url);
    set({ renders: [], previewRenderId: null });
  },
  setPreviewRender(previewRenderId) {
    set({ previewRenderId });
  },

  toast(kind, message, detail) {
    const id = uid('toast');
    const toast = { id, kind, message, detail };
    set({
      toasts: [...get().toasts, toast],
      toastHistory: [...get().toastHistory, { ...toast, at: Date.now() }].slice(-10),
    });
    const linger = kind === 'error' ? 20000 : kind === 'warn' ? 14000 : 8000;
    setTimeout(() => get().dismissToast(id), linger);
  },
  setToastHistoryOpen(toastHistoryOpen) {
    set({ toastHistoryOpen });
  },
  markSaved(at = Date.now()) {
    set({ lastSavedAt: at, unsaved: false });
  },
  markAutosaved() {
    set({ autosavedAt: Date.now() });
  },
  markUnsaved() {
    if (!get().unsaved) set({ unsaved: true });
  },
  dismissToast(id) {
    set({ toasts: get().toasts.filter((toast) => toast.id !== id) });
  },
  confirm(confirmation) {
    set({ confirmation });
  },
  closeConfirmation() {
    set({ confirmation: null });
  },
  askCadDetail(fileName) {
    set({ cadImport: { fileName } });
  },
  setCadDetail(detail) {
    set({ cadDetail: detail });
  },
  closeCadImport() {
    set({ cadImport: null });
  },
}));
