import { usePath } from './lib/router.js';
import { PB_URL, isMixedContent } from './lib/pb.js';
import Home from './pages/Home.jsx';
import ListPage from './pages/ListPage.jsx';

export default function App() {
  const path = usePath();
  const match = path.match(/^\/l\/([^/]+)\/?$/);

  return (
    <div className="shell">
      {!PB_URL && (
        <div className="banner">
          Falta la variable <code>PB_URL</code>. Añádela en <code>.env</code> o en las Environment
          Variables de Vercel y vuelve a desplegar.
        </div>
      )}
      {PB_URL && isMixedContent() && (
        <div className="banner">
          <code>PB_URL</code> usa <code>http://</code> y esta página va por <code>https://</code>: el
          navegador bloqueará la conexión. Publica PocketBase con HTTPS.
        </div>
      )}
      {match ? <ListPage key={match[1]} id={match[1].toLowerCase()} /> : <Home />}
    </div>
  );
}
