import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Vite solo expone al navegador las variables con prefijo VITE_. Como en Vercel
// se usan sin prefijo (PB_URL, ...), las inyectamos aquí UNA A UNA y de forma
// explícita, para que nunca acabe en el bundle nada más (p. ej. PB_ADMIN_PASSWORD).
// Se acepta también el nombre antiguo con VITE_ por compatibilidad.
const PUBLIC_VARS = ['PB_URL', 'PB_LISTS_COLLECTION', 'PB_ITEMS_COLLECTION'];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ''); // .env* + process.env (Vercel)
  const define = {};
  for (const key of PUBLIC_VARS) {
    define[`__${key}__`] = JSON.stringify(env[key] ?? env[`VITE_${key}`] ?? '');
  }
  return {
    plugins: [react()],
    define,
    // --host: accesible desde otros dispositivos de la red local (p. ej. el móvil)
    server: { host: true, port: 5173 },
    preview: { host: true, port: 4173 },
  };
});
