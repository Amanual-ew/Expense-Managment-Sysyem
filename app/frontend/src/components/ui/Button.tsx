import { useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md";

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children: ReactNode;
}

const variants: Record<Variant, string> = {
  primary: "bg-navy-900 text-white hover:bg-navy-800 focus-visible:ring-navy-400",
  secondary: "bg-teal-600 text-white hover:bg-teal-700 focus-visible:ring-teal-300",
  danger: "bg-danger text-white hover:bg-red-700 focus-visible:ring-red-300",
  ghost: "bg-transparent text-navy-700 hover:bg-navy-100 focus-visible:ring-navy-300",
};

const sizes: Record<Size, string> = {
  sm: "px-2.5 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
};

export function Button({ variant = "primary", size = "md", loading = false, disabled, onClick, children, className = "", ...props }: ButtonProps) {
  const [requestLoading, setRequestLoading] = useState(false);
  const requestInProgress = useRef(false);
  const isLoading = loading || requestLoading;

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (disabled || isLoading || requestInProgress.current) return;

    const result = onClick?.(event);
    if (result && typeof (result as Promise<unknown>).then === "function") {
      requestInProgress.current = true;
      setRequestLoading(true);
      Promise.resolve(result).then(
        () => {
          requestInProgress.current = false;
          setRequestLoading(false);
        },
        () => {
          requestInProgress.current = false;
          setRequestLoading(false);
        },
      );
    }
  }

  return (
    <button
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      onClick={handleClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {isLoading && <Spinner className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}
