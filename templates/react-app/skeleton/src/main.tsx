import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from 'react-oidc-context';
import { App } from './App';
import { oidcSettings } from './auth';
import { loadConfig } from './config';
import './app.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root element missing from index.html');
const root = createRoot(container);

loadConfig()
  .then((config) => {
    root.render(
      <StrictMode>
        <AuthProvider {...oidcSettings(config)}>
          <App config={config} />
        </AuthProvider>
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    root.render(
      <p role="alert" className="error">
        Cannot start: {(error as Error).message}
      </p>,
    );
  });
