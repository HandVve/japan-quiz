import { useEffect, useState } from 'react';

/** 结果页的答对数字：从 0 滚动到目标值；关掉动效时直接显示结果 */
export function CountUpNumber({
  value,
  enabled,
  className,
}: {
  value: number;
  enabled: boolean;
  className?: string;
}) {
  const [shown, setShown] = useState(enabled ? 0 : value);

  useEffect(() => {
    if (!enabled) {
      setShown(value);
      return;
    }
    let raf = 0;
    const duration = 520;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(value * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setShown(value);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, enabled]);

  return <span className={className}>{shown}</span>;
}
