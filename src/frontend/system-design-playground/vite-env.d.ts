/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  /** Public site origin used for canonical / Open Graph URLs, e.g. https://syslab.tedu.com.vn */
  readonly VITE_PUBLIC_SITE_URL: string;
  readonly GEMINI_API_KEY: string;
  // Add more env variables here as needed
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
