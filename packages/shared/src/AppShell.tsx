import type { ReactNode } from 'react';
import { VersionFooter } from './VersionFooter';

interface AppShellProps {
  app: string;
  title: string;
  headerClass: string;
  nav: ReactNode;
  children: ReactNode;
}

export function AppShell({ app, title, headerClass, nav, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800 antialiased">
      <header className={`text-white shadow-md ${headerClass}`}>
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <nav className="flex gap-1 text-sm font-medium [&_a]:rounded-full [&_a]:px-4 [&_a]:py-1.5 [&_a]:text-white/80 [&_a]:transition [&_a:hover]:bg-white/10 [&_a:hover]:text-white [&_a[aria-current=page]]:bg-white/20 [&_a[aria-current=page]]:text-white">
            {nav}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">{children}</main>
      <VersionFooter app={app} />
    </div>
  );
}
