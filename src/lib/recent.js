// "Mis listas" sin login: recordamos en este navegador las listas creadas o abiertas.
const KEY = 'listly:recent';
const MAX = 50;

export function getRecent() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* almacenamiento no disponible: no pasa nada */
  }
}

/** Guarda/actualiza una lista. Con keepOrder solo refresca el título sin moverla arriba. */
export function rememberList({ id, title, keepOrder = false }) {
  const all = getRecent();
  if (keepOrder) {
    const i = all.findIndex((l) => l.id === id);
    if (i !== -1) {
      if (all[i].title !== title) {
        all[i] = { ...all[i], title };
        save(all);
      }
      return;
    }
  }
  const rest = all.filter((l) => l.id !== id);
  save([{ id, title, visitedAt: Date.now() }, ...rest]);
}

export function forgetList(id) {
  save(getRecent().filter((l) => l.id !== id));
}
