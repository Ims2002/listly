import { useEffect, useState } from 'react';
import Sheet from './Sheet.jsx';
import { copyText } from '../lib/clipboard.js';
import { shareUrl } from '../lib/router.js';
import { IconCopy, IconCheck, IconShare } from './Icons.jsx';

/** Hoja "Compartir": enlace y código, cada uno con su botón de copiar. */
export default function ShareSheet({ open, onClose, id, title, onToast }) {
  const url = shareUrl(id);
  const canShare = typeof navigator.share === 'function';

  async function nativeShare() {
    try {
      await navigator.share({ title, text: `Lista: ${title}`, url });
      onClose();
    } catch {
      /* cancelado por el usuario */
    }
  }

  return (
    <Sheet open={open} title="Compartir lista" onClose={onClose}>
      <p className="sheet-intro">Quien tenga el enlace o el código puede ver y editar «{title}».</p>

      <CopyRow label="Enlace" value={url} display={url.replace(/^https?:\/\//, '')} onToast={onToast} />
      <CopyRow label="Código" value={id} display={id} mono onToast={onToast} />

      {canShare && (
        <button className="pill primary lg block share-native" onClick={nativeShare}>
          <IconShare width={20} height={20} /> Compartir con…
        </button>
      )}
    </Sheet>
  );
}

function CopyRow({ label, value, display, mono, onToast }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    const ok = await copyText(value);
    if (ok) {
      setCopied(true); // el propio botón confirma la copia
      navigator.vibrate?.(8);
    } else {
      onToast?.('No se ha podido copiar');
    }
  }

  return (
    <div className="copy-row">
      <div className="copy-text">
        <span className="copy-label">{label}</span>
        <span className={`copy-value ${mono ? 'mono' : ''}`} title={value}>{display}</span>
      </div>
      <button
        className={`pill ${copied ? 'is-copied' : 'ghost'}`}
        onClick={copy}
        aria-label={`Copiar ${label.toLowerCase()}`}
      >
        {copied ? <IconCheck width={16} height={16} /> : <IconCopy width={16} height={16} />}
        {copied ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  );
}
