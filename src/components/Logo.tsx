interface LogoProps {
  className?: string;
}

export function Logo({ className = '' }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="7"
          className="fill-violet/15 stroke-violet dark:fill-violet/20 dark:stroke-electric"
          strokeWidth="1.5"
        />
        <path
          d="M9.5 14.2V11.6C9.5 9.06 11.51 7 14 7C16.49 7 18.5 9.06 18.5 11.6V14.2"
          className="stroke-ink"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <rect
          x="8.25"
          y="13.5"
          width="11.5"
          height="7.5"
          rx="2.5"
          className="fill-violet dark:fill-electric"
        />
        <circle cx="14" cy="17.25" r="1.2" className="fill-white dark:fill-canvas" />
      </svg>
      <span className="font-display text-[15px] font-bold tracking-[0.06em] text-ink whitespace-nowrap shrink-0">
        PRIVATECHAT
      </span>
    </span>
  );
}
