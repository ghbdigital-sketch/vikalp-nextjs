import type { MetadataRoute } from 'next';
import { PAGES } from '@/lib/content';
import { listPosts } from '@/lib/cms/model';
import { SITE_URL, localize } from '@/lib/site';

/** Built-in pages + published CMS articles, Hindi and English, with language alternates.
 *  Publishing an article refreshes this file (revalidatePath('/sitemap.xml')). */
export default function sitemap(): MetadataRoute.Sitemap {
  const entry = (route: string, priority: number, lastModified?: string) => {
    const hi = SITE_URL + (route === '/' ? '/' : route);
    const en = SITE_URL + localize(route, 'en');
    const languages = { 'hi-IN': hi, 'en-IN': en };
    return [
      { url: hi, changeFrequency: 'monthly' as const, priority, alternates: { languages }, ...(lastModified ? { lastModified } : {}) },
      { url: en, changeFrequency: 'monthly' as const, priority: Math.max(0.1, priority - 0.2), alternates: { languages }, ...(lastModified ? { lastModified } : {}) },
    ];
  };
  return [
    ...PAGES.flatMap((p) => entry(p.route, p.route === '/' ? 1 : p.tool ? 0.8 : 0.7)),
    ...listPosts('live').flatMap((p) => entry('/blog/' + p.slug, 0.6, p.date)),
  ];
}
