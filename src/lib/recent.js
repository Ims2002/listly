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

export function rememberList({ id, title }) {
  const rest = getRecent().filter((l) => l.id !== id);
  save([{ id, title, visitedAt: Date.now() }, ...rest]);
}

export function forgetList(id) {
  save(getRecent().filter((l) => l.id !== id));
}
