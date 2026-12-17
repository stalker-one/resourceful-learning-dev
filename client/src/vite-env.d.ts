/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOCK_API?: string;
  readonly VITE_APP_API_URL?: string;
  readonly VITE_APP_DEV_API_URL?: string;
  readonly VITE_USE_REMOTE_API?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.jsx' {
  import type { ComponentType } from 'react';
  const Component: ComponentType;
  export default Component;
}
