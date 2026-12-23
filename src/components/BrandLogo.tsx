import { BRAND } from '../config/brand';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function BrandLogo({ size = 'md', showWordmark = true, className = '' }: BrandLogoProps) {
  const dim = size === 'sm' ? 20 : size === 'lg' ? 32 : 24;
  const textClass =
    size === 'sm' ? 'text-sm font-semibold' : size === 'lg' ? 'text-xl font-bold' : 'text-[17px] font-bold';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" className="fill-[#181B20] dark:fill-[#F3F4F6]" />
        <path d="M16 18H24V22H20V42H24V46H16V18Z" fill="#3B82F6" />
        <rect x="27" y="23" width="21" height="5" className="fill-[#F3F4F6] dark:fill-[#181B20]" />
        <rect x="27" y="36" width="21" height="5" className="fill-[#F3F4F6] dark:fill-[#181B20]" />
      </svg>
      {showWordmark && (
        <span className={`font-display tracking-tight text-ink ${textClass}`}>{BRAND.name}</span>
      )}
    </span>
  );
}
