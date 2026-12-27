export interface Config {
  supabaseUrl: string;
  supabaseKey: string;
  /** Empty: the server that serves the page. */
  apiUrl: string;
}

/* The server fills the JSON block in index.html; on static hosting the build's environment does. */
function read(): Partial<Config> {
  try {
    return JSON.parse(document.getElementById('config')?.textContent || '{}') as Partial<Config>;
  } catch {
    return {};
  }
}
const filled = read();
const env = import.meta.env as Record<string, string | undefined>;
const trim = (url: string | undefined) => (url || '').replace(/\/+$/, '');

export const CONFIG: Config = {
  supabaseUrl: trim(filled.supabaseUrl || env.VITE_SUPABASE_URL),
  supabaseKey: filled.supabaseKey || env.VITE_SUPABASE_KEY || '',
  apiUrl: trim(filled.apiUrl || env.VITE_API_URL),
};
