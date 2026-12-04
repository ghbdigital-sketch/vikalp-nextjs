import type { Metadata, Viewport } from 'next';
import { SITE_URL } from './site';

export const rootMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  icons: { icon: '/assets/img/favicon-w.png' },
  formatDetection: { telephone: false },
};

export const rootViewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#e0116b',
};
