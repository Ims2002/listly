import { useEffect, useState } from 'react';

// Router mínimo: "/" (inicio) y "/l/<id>" (lista). Vercel reescribe todo a index.html.
export function navigate(path, { replace = false } = {}) {
  if (replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return path;
}

export function shareUrl(id) {
  return `${window.location.origin}/l/${id}`;
}
