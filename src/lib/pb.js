import PocketBase from 'pocketbase';

export const PB_URL = import.meta.env.VITE_PB_URL || '';
export const LISTS = import.meta.env.VITE_PB_LISTS_COLLECTION || 'listly_lists';
export const ITEMS = import.meta.env.VITE_PB_ITEMS_COLLECTION || 'listly_items';

export const pb = new PocketBase(PB_URL || 'http://127.0.0.1:8090');
// Varias peticiones iguales en paralelo (p. ej. StrictMode) no deben cancelarse entre sí.
pb.autoCancellation(false);

// El id del registro de PocketBase (15 caracteres aleatorios) ES el código de la lista.
// Quien tiene el enlace puede ver y editar; nadie puede listar todas las listas.
const ID_RE = /^[a-z0-9]{15}$/;

export function isListId(value) {
  return ID_RE.test(value);
}

/** Acepta un código suelto o un enlace completo (…/l/<id>) y devuelve el id o null. */
export function parseListRef(input) {
  const raw = (input || '').trim();
  if (!raw) return null;
  const fromUrl = raw.match(/\/l\/([a-z0-9]{15})/i);
  const candidate = (fromUrl ? fromUrl[1] : raw).toLowerCase();
  return isListId(candidate) ? candidate : null;
}

/**
 * Opciones para leer los items de una lista.
 * `query.list` viaja como ?list=<id> y la regla de la colección
 * (`list = @request.query.list`) impide leer items de otras listas.
 */
export function itemsOptions(listId) {
  return {
    filter: pb.filter('list = {:id}', { id: listId }),
    query: { list: listId },
  };
}

export function friendlyError(err) {
  if (!PB_URL) return 'Falta configurar VITE_PB_URL.';
  if (err?.status === 404) return 'Esta lista no existe o se ha borrado.';
  if (err?.status === 0 || err?.isAbort) return 'No se puede conectar con el servidor.';
  if (err?.status === 400) return 'Datos no válidos.';
  if (err?.status === 403) return 'El servidor ha rechazado la operación (revisa las reglas de la colección).';
  return err?.message || 'Algo ha fallado.';
}
