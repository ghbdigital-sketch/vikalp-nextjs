import type { ReactNode } from 'react';
import SiteHead from '@/components/Head';
import { rootMetadata, rootViewport } from '@/lib/rootMeta';

export const metadata = rootMetadata;
export const viewport = rootViewport;

export default function EnglishRoot({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><SiteHead /></head>
      <body className="L-en" suppressHydrationWarning>{children}</body>
    </html>
  );
}
