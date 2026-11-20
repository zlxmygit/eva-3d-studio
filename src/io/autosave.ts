import { useProject } from '../store/project';
import { useUI } from '../store/ui';
import { frameAll } from '../scene/viewportApi';
import { registry } from '../scene/registry';
import { getLang, tr } from '../lib/i18n';
import {
  loadProjectFile,
  serializeProject,
  type ProjectAsset,
  type ProjectFile,
} from './projectFile';

const DB_NAME = 'eva3d-autosave';
const STORE = 'kv';
const STATE_KEY = 'state';
const DELAY_MS = 5000;

interface AutosaveRecord {
  savedAt: number;
  name: string;
  models: number;
  file: ProjectFile;
  assets: string[];
}

const assetId = (asset: Pick<ProjectAsset, 'kind' | 'key'>) => `asset:${asset.kind}:${asset.key}`;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

const read = <T>(key: string) => run<T | undefined>('readonly', (store) => store.get(key));
const write = (key: string, value: unknown) => run('readwrite', (store) => store.put(value, key));
const remove = (key: string) => run('readwrite', (store) => store.delete(key));
const allKeys = () => run<IDBValidKey[]>('readonly', (store) => store.getAllKeys());

let armed = false;
let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let failed = false;
const stored = new Set<string>();

async function saveNow() {
  if (!armed || failed) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  const lang = getLang();
  try {
    const state = useProject.getState();
    if (state.modelOrder.length === 0) {
      await clearAutosave();
      return;
    }
    const { file, assets } = serializeProject(false);
    const wanted = new Set<string>();
    for (const asset of assets) {
      const id = assetId(asset);
      wanted.add(id);
      if (!stored.has(id)) {
        await write(id, asset.bytes);
        stored.add(id);
      }
    }
    const record: AutosaveRecord = {
      savedAt: Date.now(),
      name: state.name,
      models: state.modelOrder.length,
      file,
      assets: [...wanted],
    };
    await write(STATE_KEY, record);
    for (const key of await allKeys()) {
      if (typeof key === 'string' && key.startsWith('asset:') && !wanted.has(key)) {
        await remove(key);
        stored.delete(key);
      }
    }
    useUI.getState().markAutosaved();
  } catch (error) {
    failed = true;
    console.warn('Autosave stopped', error);
    useUI
      .getState()
      .toast(
        'warn',
        tr('自动备份不可用', 'Autosave is not available', lang),
        tr(
          '当前浏览器阻止了本地自动备份，建议手动保存工程文件以防数据丢失。',
          'This browser would not keep a backup. Save the project to a file.',
          lang,
        ),
      );
  } finally {
    running = false;
    if (again) {
      again = false;
      schedule();
    }
  }
}

function schedule() {
  if (!armed || failed) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void saveNow();
  }, DELAY_MS);
}

export async function rescueModelFiles(): Promise<string[]> {
  const problems: string[] = [];
  const state = useProject.getState();
  for (const id of state.modelOrder) {
    const model = state.models[id];
    if (!model || model.source !== 'file') continue;
    const have = registry.getFile(model.fileKey);
    if (have && have.bytes.byteLength > 0) continue;
    const why = have ? 'empty in memory' : 'missing from memory';
    try {
      const bytes = await read<ArrayBuffer>(assetId({ kind: 'model', key: model.id }));
      if (bytes && bytes.byteLength > 0 && model.fileKey && model.fileName && model.format) {
        registry.putFile(model.fileKey, { bytes, name: model.fileName, format: model.format });
        continue;
      }
      problems.push(`${model.name} (${why})`);
    } catch {
      problems.push(`${model.name} (${why})`);
    }
  }
  return problems;
}

export async function clearAutosave() {
  try {
    for (const key of await allKeys()) await remove(String(key));
    stored.clear();
  } catch {
    /* nothing to clear */
  }
}

async function restoreAutosave(record: AutosaveRecord) {
  const lang = getLang();
  const ui = useUI.getState();
  ui.setBusy(tr('正在恢复上次未保存的工程…', 'Restoring the backup…', lang));
  registry.hold();
  try {
    const assets = new Map<string, ArrayBuffer>();
    for (const id of record.assets) {
      const bytes = await read<ArrayBuffer>(id);
      if (bytes) {
        assets.set(id.split(':').slice(2).join(':'), bytes);
        stored.add(id);
      }
    }
    const report = await loadProjectFile(record.file, assets);
    ui.selectNode(null);
    ui.selectLight(null);
    requestAnimationFrame(() => {
      const framing = frameAll();
      if (framing) useProject.getState().updateCamera({ orthoZoom: framing.orthoZoom }, 'frame');
    });
    ui.toast(
      report.warnings.length > 0 ? 'warn' : 'success',
      tr(`已恢复工程「${report.name}」`, `Restored ${report.name}`, lang),
      report.warnings.length > 0
        ? report.warnings.join(' ')
        : tr('已从浏览器本地自动备份恢复，请记得保存工程文件。', 'From the automatic backup. Save the project to a file to keep it.', lang),
    );
    useUI.setState({ unsaved: true });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    ui.toast('error', tr('无法恢复自动备份', 'Could not restore the backup', lang), detail);
  } finally {
    registry.release();
    ui.setBusy(null);
  }
}

const formatWhen = (ms: number, lang: 'zh' | 'en') =>
  new Date(ms).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

const CONTENT_KEYS = [
  'nodes',
  'models',
  'modelOrder',
  'materials',
  'materialOrder',
  'lights',
  'environment',
  'camera',
  'viewpoints',
  'render',
  'name',
] as const;

export function startAutosave() {
  const unsubscribe = useProject.subscribe((state, previous) => {
    if (CONTENT_KEYS.every((key) => state[key] === previous[key])) return;
    useUI.getState().markUnsaved();
    schedule();
  });

  const flush = () => {
    if (document.visibilityState === 'hidden' && timer) {
      clearTimeout(timer);
      timer = null;
      void saveNow();
    }
  };
  document.addEventListener('visibilitychange', flush);

  const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
    if (useUI.getState().unsaved && useProject.getState().modelOrder.length > 0) {
      event.preventDefault();
      event.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', warnBeforeLeaving);

  let stopped = false;
  void (async () => {
    let record: AutosaveRecord | undefined;
    try {
      record = await read<AutosaveRecord>(STATE_KEY);
    } catch {
      failed = true;
      return;
    }
    if (stopped) return;
    if (!record || record.models === 0 || useProject.getState().modelOrder.length > 0) {
      armed = true;
      return;
    }
    const found = record;
    const lang = getLang();
    useUI.getState().confirm({
      title: tr('恢复上次未保存的工作会话？', 'Restore the previous session?', lang),
      body: tr(
        `检测到浏览器本地保存了「${found.name}」在 ${formatWhen(found.savedAt, lang)} 的自动备份（尚未导出为文件）。是否立即恢复？点取消将丢弃该备份。`,
        `EVA 3D Studio kept an automatic backup of "${found.name}" from ${formatWhen(found.savedAt, lang)}, which was not saved to a file. Restore it? Cancel discards the backup.`,
        lang,
      ),
      confirmLabel: tr('恢复会话', 'Restore', lang),
      onConfirm: () => {
        armed = true;
        void restoreAutosave(found);
      },
      onCancel: () => {
        armed = true;
        void clearAutosave();
      },
    });
  })();

  return () => {
    stopped = true;
    unsubscribe();
    document.removeEventListener('visibilitychange', flush);
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    if (timer) clearTimeout(timer);
  };
}
