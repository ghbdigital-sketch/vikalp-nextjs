import { RoutePage, routeMetadata } from '@/components/routes';
import { staticParams } from '@/lib/content';

type Props = { params: Promise<{ slug?: string[] }> };

// Built-in pages are pre-rendered; CMS articles render on first request. Publishing in the
// admin revalidates the affected URLs, so edits appear without a rebuild.
export const dynamicParams = true;
export const generateStaticParams = staticParams;

export async function generateMetadata({ params }: Props) {
  return routeMetadata('en', (await params).slug);
}

export default async function Page({ params }: Props) {
  return <RoutePage lang="en" slug={(await params).slug} />;
}
