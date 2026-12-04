'use client';
import { usePathname } from 'next/navigation';
import type { CurrentUser } from '@/lib/session';

const ROLE_LABEL = { editor: 'Editor', publisher: 'Publisher', admin: 'Admin' } as const;

export default function AdminNav({ user }: { user: CurrentUser }) {
  const p = usePathname();
  const on = (href: string) => (href === '/admin' ? p === '/admin' || p.startsWith('/admin/content') : p.startsWith(href)) ? 'on' : '';
  const links: [string, string][] = [
    ['/admin', 'Content'],
    ['/admin/analytics', 'Analytics'],
    ['/admin/benchmark', 'Game benchmark'],
    ['/admin/activity', 'Activity'],
    ...(user.role === 'admin' ? [['/admin/users', 'Users'] as [string, string]] : []),
  ];
  return (
    <div className="top">
      <a href="/admin"><img src="/assets/img/vikalp-logo.png" alt="Vikalp admin" /></a>
      <nav>
        {links.map(([h, l]) => <a key={h} href={h} className={on(h)}>{l}</a>)}
        <a href="/" target="_blank" rel="noopener">View site ↗</a>
      </nav>
      <a href="/admin/account" className={'who ' + on('/admin/account')} title="Your account">
        {user.name} <em>{ROLE_LABEL[user.role]}</em>
      </a>
      <form action="/api/admin/logout" method="post"><button type="submit">Sign out</button></form>
    </div>
  );
}
