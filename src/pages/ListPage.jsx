import { useEffect, useMemo, useRef, useState } from 'react';
import { pb, LISTS, ITEMS, isListId, itemsOptions, friendlyError } from '../lib/pb.js';
import { rememberList, forgetList } from '../lib/recent.js';
import { navigate, shareUrl } from '../lib/router.js';

function upsert(items, rec) {
  const i = items.findIndex((x) => x.id === rec.id);
  if (i === -1) return [...items, rec];
  const copy = items.slice();
  copy[i] = { ...copy[i], ...rec };
  return copy;
}

export default function ListPage({ id }) {
  const [list, setList] = useState(null);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error | gone
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [draft, setDraft] = useState('');
  const [title, setTitle] = useState('');
  const addRef = useRef(null);

  // Carga inicial + tiempo real
  useEffect(() => {
    if (!isListId(id)) {
      setStatus('gone');
      return;
    }
    let alive = true;
    const unsubs = [];

    (async () => {
      try {
        const [l, its] = await Promise.all([
          pb.collection(LISTS).getOne(id),
          pb.collection(ITEMS).getFullList({ ...itemsOptions(id), sort: 'created' }),
        ]);
        if (!alive) return;
        setList(l);
        setTitle(l.title);
        setItems(its);
        setStatus('ready');
        rememberList({ id: l.id, title: l.title });

        unsubs.push(
          pb.collection(LISTS).subscribe(id, (e) => {
            if (e.action === 'delete') setStatus('gone');
            else {
              setList(e.record);
              setTitle((t) => (document.activeElement?.id === 'list-title' ? t : e.record.title));
              rememberList({ id: e.record.id, title: e.record.title });
            }
          }),
          pb.collection(ITEMS).subscribe(
            '*',
            (e) => {
              if (e.record.list !== id) return;
              setItems((prev) =>
                e.action === 'delete' ? prev.filter((x) => x.id !== e.record.id) : upsert(prev, e.record)
              );
            },
            itemsOptions(id)
          )
        );
      } catch (err) {
        if (!alive) return;
        if (err?.status === 404) setStatus('gone');
        else {
          setError(friendlyError(err));
          setStatus('error');
        }
      }
    })();

    return () => {
      alive = false;
      unsubs.forEach((p) => p.then((fn) => fn()).catch(() => {}));
    };
  }, [id]);

  useEffect(() => {
    if (status === 'gone') forgetList(id);
  }, [status, id]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const { pending, done } = useMemo(() => {
    const sorted = items.slice().sort((a, b) => (a.created < b.created ? -1 : 1));
    return { pending: sorted.filter((i) => !i.done), done: sorted.filter((i) => i.done) };
  }, [items]);

  async function run(fn, rollback) {
    try {
      await fn();
    } catch (err) {
      rollback?.();
      setToast(friendlyError(err));
    }
  }

  async function addItem(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    addRef.current?.focus();
    await run(async () => {
      const rec = await pb.collection(ITEMS).create({ list: id, text, done: false });
      setItems((prev) => upsert(prev, rec));
    }, () => setDraft(text));
  }

  function toggle(item) {
    const next = !item.done;
    setItems((prev) => upsert(prev, { id: item.id, done: next }));
    run(
      () => pb.collection(ITEMS).update(item.id, { done: next }),
      () => setItems((prev) => upsert(prev, { id: item.id, done: item.done }))
    );
  }

  function rename(item, text) {
    const clean = text.trim();
    if (!clean || clean === item.text) return;
    setItems((prev) => upsert(prev, { id: item.id, text: clean }));
    run(
      () => pb.collection(ITEMS).update(item.id, { text: clean }),
      () => setItems((prev) => upsert(prev, { id: item.id, text: item.text }))
    );
  }

  function remove(item) {
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    run(
      () => pb.collection(ITEMS).delete(item.id),
      () => setItems((prev) => upsert(prev, item))
    );
  }

  function clearDone() {
    const toDelete = done;
    setItems((prev) => prev.filter((x) => !x.done));
    run(
      () => Promise.all(toDelete.map((i) => pb.collection(ITEMS).delete(i.id))),
      () => setItems((prev) => toDelete.reduce(upsert, prev))
    );
  }

  function saveTitle() {
    const clean = title.trim();
    if (!clean) return setTitle(list.title);
    if (clean === list.title) return;
    const old = list.title;
    setList((l) => ({ ...l, title: clean }));
    rememberList({ id, title: clean });
    run(
      () => pb.collection(LISTS).update(id, { title: clean }),
      () => {
        setList((l) => ({ ...l, title: old }));
        setTitle(old);
      }
    );
  }

  async function share() {
    const url = shareUrl(id);
    try {
      if (navigator.share) {
        await navigator.share({ title: list.title, text: `Lista: ${list.title}`, url });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setToast('Enlace copiado');
    } catch {
      window.prompt('Copia el enlace:', url);
    }
  }

  async function deleteList() {
    if (!window.confirm(`¿Borrar "${list.title}" para todo el mundo? No se puede deshacer.`)) return;
    try {
      await pb.collection(LISTS).delete(id);
      forgetList(id);
      navigate('/', { replace: true });
    } catch (err) {
      setToast(friendlyError(err));
    }
  }

  if (status === 'loading') return <p className="muted center">Cargando lista…</p>;

  if (status === 'gone') {
    return (
      <div className="card center stack">
        <h2>Esta lista no existe</h2>
        <p className="muted">Puede que el enlace esté mal copiado o que alguien la haya borrado.</p>
        <button className="btn primary" onClick={() => navigate('/')}>Volver al inicio</button>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="card center stack">
        <h2>No se ha podido cargar</h2>
        <p className="error">{error}</p>
        <button className="btn" onClick={() => window.location.reload()}>Reintentar</button>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="list-head">
        <input
          id="list-title"
          className="title-input"
          value={title}
          maxLength={120}
          aria-label="Título de la lista"
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <div className="head-actions">
          <button className="btn primary" onClick={share}>Compartir</button>
        </div>
      </div>
      <p className="muted small">
        {pending.length} pendiente{pending.length === 1 ? '' : 's'}
        {done.length > 0 && ` · ${done.length} hecho${done.length === 1 ? '' : 's'}`}
        <span className="live" title="Los cambios de otras personas aparecen al momento">● en directo</span>
      </p>

      <form className="add-row" onSubmit={addItem}>
        <input
          ref={addRef}
          className="input"
          placeholder="Añadir elemento…"
          value={draft}
          maxLength={300}
          onChange={(e) => setDraft(e.target.value)}
          autoFocus
        />
        <button className="btn primary" disabled={!draft.trim()} aria-label="Añadir">+</button>
      </form>

      {items.length === 0 && <p className="empty">Lista vacía. Añade el primer elemento arriba.</p>}

      <ul className="items">
        {pending.map((item) => (
          <Item key={item.id} item={item} onToggle={toggle} onRename={rename} onRemove={remove} />
        ))}
      </ul>

      {done.length > 0 && (
        <section>
          <div className="done-head">
            <h2 className="section-title">Hechos</h2>
            <button className="link-btn" onClick={clearDone}>Borrar hechos</button>
          </div>
          <ul className="items done">
            {done.map((item) => (
              <Item key={item.id} item={item} onToggle={toggle} onRename={rename} onRemove={remove} />
            ))}
          </ul>
        </section>
      )}

      <div className="danger-zone">
        <span className="muted small">Código: <code>{id}</code></span>
        <button className="link-btn danger" onClick={deleteList}>Borrar lista</button>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function Item({ item, onToggle, onRename, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(item.text);

  useEffect(() => {
    if (!editing) setValue(item.text);
  }, [item.text, editing]);

  function commit() {
    setEditing(false);
    onRename(item, value);
  }

  return (
    <li className="item">
      <button
        className={`check ${item.done ? 'on' : ''}`}
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.done ? 'Marcar como pendiente' : 'Marcar como hecho'}
        onClick={() => onToggle(item)}
      />
      {editing ? (
        <input
          className="item-edit"
          value={value}
          maxLength={300}
          autoFocus
          onChange={(e) => setValue(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setValue(item.text);
              setEditing(false);
            }
          }}
        />
      ) : (
        <span className="item-text" onClick={() => setEditing(true)} title="Toca para editar">
          {item.text}
        </span>
      )}
      <button className="icon-btn" aria-label={`Borrar ${item.text}`} onClick={() => onRemove(item)}>
        ×
      </button>
    </li>
  );
}
