import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Ejecuta un cambio de estado dentro de una View Transition (Chrome/Edge/Safari 18):
 * los elementos con `view-transition-name` se recolocan con animación.
 * En navegadores sin soporte, simplemente aplica el cambio.
 */
export function withTransition(update) {
  if (!document.startViewTransition || reduced() || document.hidden) {
    update();
    return;
  }
  document.startViewTransition(() => flushSync(update));
}

/** Número que "cuenta" hasta su nuevo valor (ease-out). */
export function useAnimatedNumber(value, duration = 600) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (reduced()) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = a + (value - a) * eased;
      setShown(v);
      from.current = v;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return shown;
}
