'use client';
import { useState } from 'react';

export default function ThemeToggle({ initial }: { initial: string }) {
  const [t, setT] = useState(initial || 'auto');
  function set(next: string) {
    setT(next);
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    if (next === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', next);
  }
  return (
    <div className="seg" role="group" aria-label="Theme">
      {['auto', 'light', 'dark'].map((x) => (
        <button key={x} type="button" className={t === x ? 'on' : ''} onClick={() => set(x)}>
          {x[0].toUpperCase() + x.slice(1)}
        </button>
      ))}
    </div>
  );
}
