import type { Bi } from './site';

export type Link = { href: string; label: Bi; nowrap?: boolean };

const IUCD: Link = { href: '/garbhnirodh-ke-saadhan/copper-t', label: { hi: 'IUCD/कॉपर-टी', en: 'IUCD/Copper T' }, nowrap: true };

export const METHODS: Link[] = [
  { href: '/garbhnirodh-ke-saadhan/antara', label: { hi: 'अंतरा', en: 'Antara' } },
  { href: '/garbhnirodh-ke-saadhan/chhaya', label: { hi: 'छाया', en: 'Chhaya' } },
  { href: '/garbhnirodh-ke-saadhan/mala-n', label: { hi: 'माला-एन', en: 'Mala-N' } },
  IUCD,
  { href: '/garbhnirodh-ke-saadhan/condom', label: { hi: 'कंडोम', en: 'Condom' } },
  { href: '/garbhnirodh-ke-saadhan/aapatkalin-goli', label: { hi: 'इमरजेंसी गोली', en: 'Emergency pill' } },
  { href: '/garbhnirodh-ke-saadhan/nasbandi', label: { hi: 'नसबंदी', en: 'Sterilisation' } },
];

export const GUIDES: Link[] = [
  { href: '/garbhnirodh-ke-saadhan/paramparik-tarike', label: { hi: 'सेफ़ डेज़ और पुल-आउट तरीका', en: 'Safe days and the pull-out method' } },
  { href: '/garbhnirodh-ke-saadhan/pareshani-ho-to', label: { hi: 'साइड इफ़ेक्ट हों तो', en: 'Side effects' } },
  { href: '/garbhnirodh-ke-saadhan/sathi-door-rehte-hon-to', label: { hi: 'पति बाहर रहते हों तो', en: 'When your husband lives away' } },
];

export const L = {
  home: { href: '/', label: { hi: 'मुख्य पेज', en: 'Home' } },
  first: { href: '/pehle-bachche-mein-deri', label: { hi: 'पहला बच्चा कब?', en: 'First baby' } },
  second: { href: '/bachchon-mein-antar', label: { hi: 'दूसरा बच्चा कब?', en: 'Second baby' } },
  delivery: { href: '/bachchon-mein-antar/delivery-ke-baad', label: { hi: 'डिलीवरी के बाद', en: 'After delivery' } },
  methods: { href: '/garbhnirodh-ke-saadhan', label: { hi: 'परिवार नियोजन के साधन', en: 'Methods' } },
  methodsLong: { href: '/garbhnirodh-ke-saadhan', label: { hi: 'परिवार नियोजन के साधन', en: 'Family planning methods' } },
  compare: { href: '/saadhan-tulna', label: { hi: 'साधनों की तुलना', en: 'Compare' } },
  compareLong: { href: '/saadhan-tulna', label: { hi: 'साधनों की तुलना', en: 'Compare methods' } },
  game: { href: '/sach-ya-suni-sunayi', label: { hi: 'सच या सुनी-सुनाई?', en: 'Myth or fact?' } },
  gameLong: { href: '/sach-ya-suni-sunayi', label: { hi: 'सच या सुनी-सुनाई?', en: 'Myth or fact quiz' } },
  blog: { href: '/blog', label: { hi: 'नए लेख', en: 'Articles' } },
  blogLong: { href: '/blog', label: { hi: 'नए लेख', en: 'Latest articles' } },
  myths: { href: '/sach-aur-mithak', label: { hi: 'भ्रम और सच', en: 'Myths and facts' } },
  faq: { href: '/sawal-jawab', label: { hi: 'सवाल-जवाब', en: 'FAQs' } },
  couples: { href: '/saath-milkar-faisla', label: { hi: 'पति-पत्नी के लिए', en: 'For couples' } },
  helpline: { href: '/sakhi-helpline', label: { hi: 'सखी हेल्पलाइन', en: 'Sakhi Helpline' } },
  privacy: { href: '/privacy-policy', label: { hi: 'गोपनीयता नीति', en: 'Privacy policy' } },
} satisfies Record<string, Link>;

/** Mobile menu, numbered */
export const MOBILE: Link[] = [L.home, L.first, L.second, L.delivery, L.methodsLong, L.compareLong, L.gameLong, L.blogLong];

export const FOOTER_COLS: { head: Bi; links: Link[] }[] = [
  { head: { hi: 'विषय', en: 'TOPICS' }, links: [L.home, L.first, L.second, L.delivery, L.couples] },
  { head: { hi: 'साधन', en: 'METHODS' }, links: [{ ...L.methodsLong, label: { hi: 'परिवार नियोजन के साधन', en: 'Family planning methods' } }, ...METHODS] },
  { head: { hi: 'उपयोगी जानकारी', en: 'GUIDES' }, links: GUIDES },
  { head: { hi: 'टूल और मदद', en: 'TOOLS AND HELP' }, links: [L.compareLong, L.gameLong, L.myths, L.faq, L.blogLong, L.helpline, L.privacy] },
];

/** top-level item is "current" on its own page and on every page under it */
export const isSection = (route: string, href: string) =>
  href === '/' ? route === '/' : route === href || route.startsWith(href + '/');
