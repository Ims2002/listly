import { useState } from 'react';
import { pb, LISTS, parseListRef, friendlyError } from '../lib/pb.js';
import { getRecent, rememberList, forgetList } from '../lib/recent.js';
import { navigate } from '../lib/router.js';

export default function Home() {
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [codeError, setCodeError] = useState('');
  const [recent, setRecent] = useState(getRecent);

  async function createList(e) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    setBusy(true);
    setError('');
    try {
      const rec = await pb.collection(LISTS).create({ title: clean });
      rememberList({ id: rec.id, title: rec.title });
      navigate(`/l/${rec.id}`);
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  }

  function openByCode(e) {
    e.preventDefault();
    const id = parseListRef(code);
    if (!id) {
      setCodeError('Pega el enlace completo o el código de 15 caracteres.');
      return;
    }
    navigate(`/l/${id}`);
  }

  function remove(id) {
    forgetList(id);
    setRecent(getRecent());
  }

  return (
    <div className="stack">
      <section className="hero">
        <h1>Listas que se comparten con un enlace.</h1>
        <p className="muted">Sin cuentas ni contraseñas. Quien tenga el enlace puede verla y editarla.</p>
      </section>

      <form className="card create" onSubmit={createList}>
        <label htmlFor="new-title" className="label">Nueva lista</label>
        <div className="row">
          <input
            id="new-title"
            className="input"
            placeholder="Compra del finde, regalos, tareas…"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
          <button className="btn primary" disabled={busy || !title.trim()}>
            {busy ? 'Creando…' : 'Crear'}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </form>

      <form className="card" onSubmit={openByCode}>
        <label htmlFor="open-code" className="label">¿Te han pasado una lista?</label>
        <div className="row">
          <input
            id="open-code"
            className="input"
            placeholder="Pega el enlace o el código"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setCodeError('');
            }}
          />
          <button className="btn" disabled={!code.trim()}>Abrir</button>
        </div>
        {codeError && <p className="error">{codeError}</p>}
      </form>

      <section>
        <h2 className="section-title">Mis listas <span className="muted small">(en este dispositivo)</span></h2>
        {recent.length === 0 ? (
          <p className="empty">Aún no has creado ni abierto ninguna lista.</p>
        ) : (
          <ul className="recent">
            {recent.map((l) => (
              <li key={l.id}>
                <a
                  href={`/l/${l.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/l/${l.id}`);
                  }}
                >
                  <span className="recent-title">{l.title || 'Sin título'}</span>
                  <span className="muted small">{timeAgo(l.visitedAt)}</span>
                </a>
                <button
                  className="icon-btn"
                  title="Quitar de mis listas (no la borra)"
                  aria-label={`Quitar ${l.title} de mis listas`}
                  onClick={() => remove(l.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function timeAgo(ts) {
  if (!ts) return '';
  const diff = Math.round((Date.now() - ts) / 60000);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (diff < 60) return rtf.format(-diff, 'minute');
  if (diff < 60 * 24) return rtf.format(-Math.round(diff / 60), 'hour');
  return rtf.format(-Math.round(diff / 1440), 'day');
}
