/** Stylesheets, font preloads, and Google Tag Manager shared by both language layouts */
export default function SiteHead() {
  return (
    <>
      <link rel="preload" href="/assets/fonts/mukta-devanagari-400-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      <link rel="preload" href="/assets/fonts/mukta-devanagari-800-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      <link rel="stylesheet" href="/assets/css/fonts.css" />
      <link rel="stylesheet" href="/assets/css/vikalp.css" />
      <link rel="stylesheet" href="/assets/css/consent.css" />
      <link rel="stylesheet" href="/assets/css/site-fixes.css" />
      <script
        dangerouslySetInnerHTML={{
          __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
window.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});`,
        }}
      />
      <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-PWBP66V3" />
    </>
  );
}
