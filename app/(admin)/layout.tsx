import type { ReactNode } from 'react';

export const metadata = { title: 'Vikalp admin', robots: { index: false, follow: false } };

export default function AdminRoot({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/assets/css/fonts.css" />
        <link rel="stylesheet" href="/assets/css/admin.css" />
        <link rel="icon" href="/assets/img/favicon-w.png" />
      </head>
      <body>{children}</body>
    </html>
  );
}
