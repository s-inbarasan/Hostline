import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface BackButtonProps {
  fallbackTo?: string;
  label?: string;
  className?: string;
}

export function BackButton({
  fallbackTo = '/',
  label = 'Back',
  className = '',
}: BackButtonProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={label || 'Go back'}
      className={`hl-btn-secondary hl-btn-sm group ${!label ? '!px-2.5 !gap-0' : ''} ${className}`}
    >
      <ArrowLeft
        className="h-3.5 w-3.5 text-ink-muted transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:text-ink"
        strokeWidth={1.75}
      />
      {label ? <span>{label}</span> : null}
    </button>
  );
}
