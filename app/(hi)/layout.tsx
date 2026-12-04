import type { ReactNode } from 'react';
import SiteHead from '@/components/Head';
import { rootMetadata, rootViewport } from '@/lib/rootMeta';

export const metadata = rootMetadata;
export const viewport = rootViewport;

export default function HindiRoot({ children }: { children: ReactNode }) {
  return (
    <html lang="hi" suppressHydrationWarning>
      <head><SiteHead /></head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
