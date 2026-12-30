import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Noto_Sans_Tamil, Space_Grotesk } from 'next/font/google';
import { withBasePath } from '@/lib/paths';
import './globals.css';

const notoSansTamil = Noto_Sans_Tamil({
  subsets: ['tamil', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-tamil',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
  variable: '--font-display',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'திருமந்திரம் · Thirumanthiram Reading Instrument',
  description:
    'திருமூலர் அருளிய 3,047 திருமந்திரப் பாடல்கள் (பாயிரம் மற்றும் தந்திரம் 1–9). Precision Tamil reading cockpit with provenance, grammar audit, and instant Tamil/Tanglish search.',
  keywords: [
    'திருமந்திரம்',
    'திருமூலர்',
    'Thirumanthiram',
    'Thirumoolar',
    'Tenth Thirumurai',
    'பத்தாம் திருமுறை',
    'Tamil literature',
  ],
  manifest: withBasePath('/manifest.webmanifest'),
  openGraph: {
    title: 'திருமந்திரம் · Thirumanthiram Reading Instrument',
    description:
      'All 3,047 canonical Tamil verses of Thirumanthiram with source provenance, grammar audit overlays, and Tamil/Tanglish search.',
    type: 'website',
    locale: 'ta_IN',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#06080f' },
    { media: '(prefers-color-scheme: light)', color: '#f7f8fb' },
  ],
};

// Static pre-hydration script prevents flash of wrong theme/font scale with zero user input
const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('tm-prefs-v1');if(!raw)return;var p=JSON.parse(raw);var t={dark:1,light:1,abyss:1,paper:1};var s={S:1,M:1,L:1,XL:1};var l={normal:1,airy:1};var r=document.documentElement;if(p&&t[p.theme])r.setAttribute('data-theme',p.theme);if(p&&s[p.fontScale])r.setAttribute('data-font-scale',p.fontScale);if(p&&l[p.lineSpacing])r.setAttribute('data-line-spacing',p.lineSpacing);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ta"
      data-theme="dark"
      data-font-scale="M"
      data-line-spacing="normal"
      suppressHydrationWarning
      className={`${notoSansTamil.variable} ${spaceGrotesk.variable} ${jetBrainsMono.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body>
        <div className="tm-paper-grain" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
