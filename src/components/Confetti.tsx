import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

const COLORS = ['#C95232', '#E0A458', '#2E8B6B', '#5BA7E8', '#F2C14E', '#D98CA8'];

/** 结算页全对时的轻量纸屑（纯 CSS 动画，几十个 DOM 节点，2.4 秒后自动卸载） */
export function Confetti({ count = 26 }: { count?: number }) {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setGone(true), 2400);
    return () => window.clearTimeout(t);
  }, []);

  if (gone) return null;

  const pieces = Array.from({ length: count }, (_, i) => ({
    left: (i * 37 + 11) % 100,
    delay: (i % 8) * 45,
    duration: 1100 + ((i * 73) % 600),
    drift: ((i % 7) - 3) * 28 + (i % 2 ? 12 : -12),
    width: 5 + (i % 4) * 2,
    height: 10 + (i % 3) * 4,
    color: COLORS[i % COLORS.length],
  }));

  return createPortal(
    <div className="confetti-layer" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          style={
            {
              left: `${p.left}%`,
              width: p.width,
              height: p.height,
              background: p.color,
              animationDelay: `${p.delay}ms`,
              animationDuration: `${p.duration}ms`,
              '--drift': `${p.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>,
    document.body,
  );
}
