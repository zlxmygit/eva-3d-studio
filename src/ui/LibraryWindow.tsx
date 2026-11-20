import { MaterialLibrary } from './MaterialLibrary';
import { PanelTitle } from './controls';
import { tr, useLang } from '../lib/i18n';

export function LibraryWindow() {
  const lang = useLang();
  const title = tr('材质库', 'Materials', lang);
  return (
    <aside
      aria-label={title}
      className="flex w-[272px] shrink-0 flex-col border-r border-line bg-panel"
    >
      <PanelTitle>{title}</PanelTitle>
      <MaterialLibrary />
    </aside>
  );
}
