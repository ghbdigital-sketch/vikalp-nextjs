import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** NEXT_PUBLIC_NOINDEX=1 (staging) blocks all crawling; production allows everything except admin/api. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.NEXT_PUBLIC_NOINDEX === '1') return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] }],
    sitemap: SITE_URL + '/sitemap.xml',
  };
}
