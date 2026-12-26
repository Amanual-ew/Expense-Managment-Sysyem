import type { ReactNode } from "react";

interface CardProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function Card({ title, description, actions, children, className = "", bodyClassName = "" }: CardProps) {
  return (
    <section className={`overflow-hidden rounded-xl border border-navy-100 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-navy-100 px-5 py-3.5">
          <div>
            {title && <h2 className="text-sm font-semibold text-navy-900">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-navy-500">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={`p-5 ${bodyClassName}`}>{children}</div>
    </section>
  );
}
