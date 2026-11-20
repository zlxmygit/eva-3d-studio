import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@react-spectrum/s2/page.css';
import '@fontsource-variable/source-sans-3';
import './index.css';
import { Provider } from '@react-spectrum/s2';
import App from './App';
import { useLang } from './lib/i18n';

function RootApp() {
  const lang = useLang();
  return (
    <Provider
      colorScheme="dark"
      locale={lang === 'zh' ? 'zh-CN' : 'en-US'}
      UNSAFE_style={{ height: '100%' }}
    >
      <App />
    </Provider>
  );
}

const host = document.getElementById('root');
if (!host) throw new Error('Root element missing from index.html');

createRoot(host).render(
  <StrictMode>
    <RootApp />
  </StrictMode>,
);
