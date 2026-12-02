import { useCallback, useEffect, useState } from 'react';
import { pb, LISTS, ITEMS, itemsOptions, parseListRef, friendlyError } from '../lib/pb.js';
import { getRecent, rememberList, forgetList } from '../lib/recent.js';
import { navigate } from '../lib/router.js';
import { useAnimatedNumber, withTransition } from '../lib/motion.js';
import Sheet from '../components/Sheet.jsx';
import { IconPlus, IconLink, IconChevron, IconClose } from '../components/Icons.jsx';

const STATS_LIMIT = 20;

export default function Home() {
  const [recent, setRecent] = useState(getRecent);
  const [stats, setStats] = useState({}); // id -> { total, done }
  const [sheet, setSheet] = useState(null); // 'create' | 'open' | null
  const [editing, setEditing] = useState(false);
  const closeSheet = useCallback(() => setSheet(null), []);

  // Progreso de cada lista + título actualizado (y limpieza de listas borradas)
  useEffect(() => {
    let alive = true;
    recent.slice(0, STATS_LIMIT).forEach(async ({ id }) => {
      try {
        const [list, items] = await Promise.all([
          pb.collection(LISTS).getOne(id),
          pb.collection(ITEMS).getFullList(itemsOptions(id)),
        ]);
        if (!alive) return;
        rememberList({ id, title: list.title, keepOrder: true });
        setStats((s) => ({ ...s, [id]: { total: items.length, done: items.filter((i) => i.done).length, title: list.title } }));
      } catch (err) {
        if (alive && err?.status === 404) {
          forgetList(id);
          setRecent(getRecent());
        }
      }
    });
    return () => {
      alive = false;
    };
    // solo al entrar en la pantalla
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pending = Object.values(stats).reduce((acc, s) => acc + (s.total - s.done), 0);
  const shownPending = Math.round(useAnimatedNumber(pending));

  function remove(id) {
    withTransition(() => {
      forgetList(id);
      const next = getRecent();
      setRecent(next);
      if (next.length === 0) setEditing(false);
    });
  }

  return (
    <div className="page">
      <header className="bar">
        <span className="wordmark">Listly</span>
        <div className="bar-actions">
          {recent.length > 0 && (
            <button className="pill ghost" onClick={() => setEditing((e) => !e)}>
              {editing ? 'Listo' : 'Editar'}
            </button>
          )}
          <button className="pill ghost" onClick={() => setSheet('open')}>
            <IconLink width={18} height={18} /> Abrir
          </button>
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow">Pendiente en tus listas</p>
        <h1 className="display tabular">{shownPending}</h1>
        <p className="sub">
          {recent.length === 0
            ? 'Crea una lista y compártela con un enlace.'
            : `${recent.length} lista${recent.length === 1 ? '' : 's'} en este dispositivo`}
        </p>
      </section>

      {recent.length === 0 ? (
        <div className="empty-state">
          <p>Sin cuentas ni contraseñas. Quien tenga el enlace puede verla y editarla en tiempo real.</p>
        </div>
      ) : (
        <ul className="rows">
          {recent.map((l, i) => {
            const s = stats[l.id];
            const title = s?.title || l.title || 'Sin título';
            return (
              <li
                key={l.id}
                className="row enter"
                style={{ viewTransitionName: `list-${l.id}`, animationDelay: `${Math.min(i, 8) * 40}ms` }}
              >
                <a
                  className="row-link"
                  href={`/l/${l.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    if (!editing) navigate(`/l/${l.id}`);
                  }}
                >
                  <Ring total={s?.total ?? 0} done={s?.done ?? 0} loading={!s} />
                  <span className="row-main">
                    <span className="row-title">{title}</span>
                    <span className="row-sub">
                      {s ? (s.total === 0 ? 'Vacía' : `${s.done} de ${s.total} hechos`) : '—'}
                      <span className="dot">·</span>
                      {timeAgo(l.visitedAt)}
                    </span>
                  </span>
                  {!editing && <IconChevron className="row-chevron" />}
                </a>
                {editing && (
                  <button
                    className="icon-btn remove"
                    onClick={() => remove(l.id)}
                    aria-label={`Quitar ${title} de este dispositivo`}
                    title="Quitar de este dispositivo (no borra la lista)"
                  >
                    <IconClose width={18} height={18} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && <p className="hint">Quitar una lista aquí solo la olvida en este dispositivo; no la borra.</p>}

      <div className="dock">
        <button className="pill primary lg" onClick={() => setSheet('create')}>
          <IconPlus /> Nueva lista
        </button>
      </div>

      <Sheet open={sheet === 'create'} title="Nueva lista" onClose={closeSheet}>
        <CreateForm />
      </Sheet>
      <Sheet open={sheet === 'open'} title="Abrir una lista" onClose={closeSheet}>
        <OpenForm />
      </Sheet>
    </div>
  );
}

function CreateForm() {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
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

  return (
    <form onSubmit={submit} className="sheet-form">
      <input
        className="field"
        placeholder="Compra del finde, regalos, tareas…"
        value={title}
        maxLength={120}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
      />
      {error && <p className="error">{error}</p>}
      <button className="pill primary lg block" disabled={busy || !title.trim()}>
        {busy ? 'Creando…' : 'Crear lista'}
      </button>
    </form>
  );
}

function OpenForm() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  function submit(e) {
    e.preventDefault();
    const id = parseListRef(code);
    if (!id) return setError('Pega el enlace completo o el código de 15 caracteres.');
    navigate(`/l/${id}`);
  }

  return (
    <form onSubmit={submit} className="sheet-form">
      <input
        className="field"
        placeholder="Enlace o código de la lista"
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          setError('');
        }}
        autoFocus
      />
      {error && <p className="error">{error}</p>}
      <button className="pill primary lg block" disabled={!code.trim()}>Abrir</button>
    </form>
  );
}

/** Anillo de progreso al estilo "rendimiento" */
function Ring({ total, done, loading }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  const pct = total ? done / total : 0;
  const complete = total > 0 && done === total;
  return (
    <span className={`ring ${complete ? 'is-complete' : ''} ${loading ? 'is-loading' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 40 40" width="40" height="40">
        <circle cx="20" cy="20" r={r} className="ring-track" />
        <circle
          cx="20"
          cy="20"
          r={r}
          className="ring-value"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      <span className="ring-label tabular">{loading ? '' : total ? Math.round(pct * 100) : '·'}</span>
    </span>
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
