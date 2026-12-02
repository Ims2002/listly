import { useEffect, useMemo, useRef, useState } from 'react';
import { pb, LISTS, ITEMS, isListId, itemsOptions, friendlyError } from '../lib/pb.js';
import { rememberList, forgetList } from '../lib/recent.js';
import { navigate, shareUrl } from '../lib/router.js';
import { withTransition, useAnimatedNumber } from '../lib/motion.js';
import { IconBack, IconShare, IconPlus, IconCheck, IconClose } from '../components/Icons.jsx';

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
  const itemsRef = useRef(items);
  itemsRef.current = items;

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
              const prev = itemsRef.current.find((x) => x.id === e.record.id);
              const apply = () =>
                setItems((cur) =>
                  e.action === 'delete' ? cur.filter((x) => x.id !== e.record.id) : upsert(cur, e.record)
                );
              // Solo animamos cambios que mueven filas (no el eco de nuestros propios cambios)
              const moves =
                (e.action === 'create' && !prev) ||
                (e.action === 'delete' && prev) ||
                (e.action === 'update' && prev && prev.done !== e.record.done);
              moves ? withTransition(apply) : apply();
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

  const total = items.length;
  const pct = total ? (done.length / total) * 100 : 0;
  const shownPct = useAnimatedNumber(pct);
  const complete = total > 0 && done.length === total;

  async function run(fn, rollback) {
    try {
      await fn();
    } catch (err) {
      rollback && withTransition(rollback);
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
      withTransition(() => setItems((prev) => upsert(prev, rec)));
    }, () => setDraft(text));
  }

  function toggle(item) {
    const next = !item.done;
    navigator.vibrate?.(8);
    withTransition(() => setItems((prev) => upsert(prev, { id: item.id, done: next })));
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
    withTransition(() => setItems((prev) => prev.filter((x) => x.id !== item.id)));
    run(
      () => pb.collection(ITEMS).delete(item.id),
      () => setItems((prev) => upsert(prev, item))
    );
  }

  function clearDone() {
    const toDelete = done;
    withTransition(() => setItems((prev) => prev.filter((x) => !x.done)));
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

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(id);
      setToast('Código copiado');
    } catch {
      /* sin portapapeles */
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

  const back = (
    <button className="icon-btn round" onClick={() => navigate('/')} aria-label="Volver a mis listas">
      <IconBack />
    </button>
  );

  if (status === 'loading') {
    return (
      <div className="page">
        <header className="bar">{back}</header>
        <div className="skeleton">
          <span className="sk sk-title" />
          <span className="sk sk-num" />
          <span className="sk sk-row" />
          <span className="sk sk-row" />
          <span className="sk sk-row" />
        </div>
      </div>
    );
  }

  if (status === 'gone' || status === 'error') {
    return (
      <div className="page">
        <header className="bar">{back}</header>
        <section className="hero">
          <p className="eyebrow">{status === 'gone' ? 'Enlace no válido' : 'Sin conexión'}</p>
          <h1 className="headline">
            {status === 'gone' ? 'Esta lista no existe' : 'No se ha podido cargar'}
          </h1>
          <p className="sub">
            {status === 'gone'
              ? 'Puede que el enlace esté mal copiado o que alguien la haya borrado.'
              : error}
          </p>
        </section>
        <div className="dock">
          {status === 'gone' ? (
            <button className="pill primary lg" onClick={() => navigate('/')}>Ir a mis listas</button>
          ) : (
            <button className="pill primary lg" onClick={() => window.location.reload()}>Reintentar</button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page has-composer">
      <header className="bar">
        {back}
        <button className="pill ghost" onClick={share}>
          <IconShare width={18} height={18} /> Compartir
        </button>
      </header>

      <section className="hero">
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
        <div className="progress-figure">
          <span className={`display tabular ${complete ? 'positive' : ''}`}>
            {Math.round(shownPct)}
            <span className="unit">%</span>
          </span>
          <span className="sub">
            {total === 0
              ? 'Lista vacía'
              : complete
                ? '¡Todo hecho!'
                : `${done.length} de ${total} hechos · ${pending.length} pendiente${pending.length === 1 ? '' : 's'}`}
          </span>
        </div>
        <div className="bar-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <span className={`bar-fill ${complete ? 'positive' : ''}`} style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
        <p className="live"><span className="live-dot" /> En directo</p>
      </section>

      {total === 0 && (
        <div className="empty-state">
          <p>Añade el primer elemento abajo. Todos los que tengan el enlace verán los cambios al momento.</p>
        </div>
      )}

      {pending.length > 0 && (
        <ul className="rows items">
          {pending.map((item) => (
            <Item key={item.id} item={item} onToggle={toggle} onRename={rename} onRemove={remove} />
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <section className="done-block">
          <div className="section-head">
            <h2>
              Hechos <span className="count tabular">{done.length}</span>
            </h2>
            <button className="text-btn" onClick={clearDone}>Borrar hechos</button>
          </div>
          <ul className="rows items is-done">
            {done.map((item) => (
              <Item key={item.id} item={item} onToggle={toggle} onRename={rename} onRemove={remove} />
            ))}
          </ul>
        </section>
      )}

      <footer className="list-footer">
        <button className="text-btn mono" onClick={copyCode} title="Copiar código">
          {id}
        </button>
        <button className="text-btn danger" onClick={deleteList}>Borrar lista</button>
      </footer>

      <form className="composer" onSubmit={addItem}>
        <input
          ref={addRef}
          className="field"
          placeholder="Añadir elemento"
          value={draft}
          maxLength={300}
          onChange={(e) => setDraft(e.target.value)}
          enterKeyHint="done"
          aria-label="Nuevo elemento"
        />
        <button className="fab" disabled={!draft.trim()} aria-label="Añadir">
          <IconPlus />
        </button>
      </form>

      {toast && (
        <div className="toast" role="status" key={toast}>
          {toast}
        </div>
      )}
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
    <li className="row item enter" style={{ viewTransitionName: `item-${item.id}` }}>
      <button
        className={`check ${item.done ? 'on' : ''}`}
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.done ? `Marcar "${item.text}" como pendiente` : `Marcar "${item.text}" como hecho`}
        onClick={() => onToggle(item)}
      >
        <IconCheck width={14} height={14} />
      </button>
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
      <button className="icon-btn remove" aria-label={`Borrar ${item.text}`} onClick={() => onRemove(item)}>
        <IconClose width={18} height={18} />
      </button>
    </li>
  );
}
