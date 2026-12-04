/** Stylesheets and font preloads shared by both language layouts */
export default function SiteHead() {
  return (
    <>
      <link rel="preload" href="/assets/fonts/mukta-devanagari-400-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      <link rel="preload" href="/assets/fonts/mukta-devanagari-800-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      <link rel="stylesheet" href="/assets/css/fonts.css" />
      <link rel="stylesheet" href="/assets/css/vikalp.css" />
      <link rel="stylesheet" href="/assets/css/consent.css" />
      <link rel="stylesheet" href="/assets/css/site-fixes.css" />
    </>
  );
}
