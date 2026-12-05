import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider } from 'react-router/dom';
import { getI18n } from './i18n';
import { createAppRouter } from './router';
import './styles/tokens.css';
import './styles/base.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element missing');

createRoot(container).render(
  <StrictMode>
    <I18nextProvider i18n={getI18n()}>
      <RouterProvider router={createAppRouter()} />
    </I18nextProvider>
  </StrictMode>,
);
