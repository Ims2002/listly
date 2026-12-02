import { usePath, navigate } from './lib/router.js';
import { PB_URL } from './lib/pb.js';
import Home from './pages/Home.jsx';
import ListPage from './pages/ListPage.jsx';

export default function App() {
  const path = usePath();
  const match = path.match(/^\/l\/([^/]+)\/?$/);

  return (
    <div className="shell">
      <header className="topbar">
        <a
          className="brand"
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
        >
          <span className="brand-mark" aria-hidden="true" />
          Listly
        </a>
      </header>

      {!PB_URL && (
        <div className="banner">
          Falta la variable <code>VITE_PB_URL</code>. Añádela en <code>.env</code> (local) o en
          las Environment Variables del proyecto en Vercel.
        </div>
      )}

      <main>{match ? <ListPage key={match[1]} id={match[1].toLowerCase()} /> : <Home />}</main>
    </div>
  );
}
