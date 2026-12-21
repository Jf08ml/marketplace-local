import type { ReactNode } from 'react';

/** Marco común de las pantallas de cuenta: una columna, cómoda desde 360 px. */
export function AuthCard({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <h1 className="text-2xl font-bold text-balance">{title}</h1>
      {intro && <p className="mt-2 text-muted">{intro}</p>}
      <div className="mt-6 grid gap-5">{children}</div>
    </div>
  );
}
