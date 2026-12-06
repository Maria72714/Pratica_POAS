import React from 'react';

/** Container padrão das páginas autenticadas. */
export default function PageShell({ children, className = '' }) {
  return (
    <div className={`flex-1 min-h-full bg-transparent ${className}`}>
      <div className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-7 space-y-5 sm:space-y-6">{children}</div>
    </div>
  );
}
