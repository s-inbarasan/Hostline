import { useEffect, useMemo, useState } from 'react';
import { SERVICE_ICONS } from '../config/services';
import { useTheme } from '../theme/ThemeContext';

interface ServiceIconProps {
  name: string;
  size?: number;
  className?: string;
  title?: string;
}

export function ServiceIcon({ name, size = 20, className = '', title }: ServiceIconProps) {
  const { resolved } = useTheme();
  const meta = SERVICE_ICONS[name];

  const candidates = useMemo(() => {
    if (!meta) return [];
    const primary = resolved === 'dark' ? meta.darkUrl : meta.lightUrl;
    const alt = resolved === 'dark' ? meta.lightUrl : meta.darkUrl;
    const list = [primary, alt, ...(meta.fallbackUrls ?? [])];
    return Array.from(new Set(list));
  }, [meta, resolved]);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [name, resolved]);

  if (!meta || attempt >= candidates.length) {
    const label = title ?? meta?.label ?? name;
    const monogram = meta?.monogram ?? name.slice(0, 2).toUpperCase();
    const bg = meta?.accentBg ?? '#374151';
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        style={{ width: size, height: size, backgroundColor: bg }}
        className={`inline-flex shrink-0 items-center justify-center rounded-[5px] font-mono text-[9px] font-semibold leading-none text-white select-none ${className}`}
      >
        {monogram}
      </span>
    );
  }

  return (
    <img
      src={candidates[attempt]}
      alt={title ?? meta.label}
      title={title ?? meta.label}
      width={size}
      height={size}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setAttempt((prev) => prev + 1)}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain ${className}`}
    />
  );
}
