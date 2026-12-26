interface WindowsMarkProps {
  size?: number;
  className?: string;
}

export function WindowsMark({ size = 14, className = '' }: WindowsMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M1 2.5L7.4 1.6V7.5H1V2.5ZM8.5 1.45L15 0.5V7.5H8.5V1.45ZM1 8.5H7.4V14.4L1 13.5V8.5ZM8.5 8.5H15V15.5L8.5 14.55V8.5Z" />
    </svg>
  );
}
