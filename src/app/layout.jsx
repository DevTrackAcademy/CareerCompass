import { THEME_SCRIPT } from '@/src/lib/theme';
import './globals.css';

const title = 'Career Compass — Find Your Engineering Path | DevTrack Academy';
const description =
  'Free career discovery platform by DevTrack Academy helping students uncover their engineering domain.';

export const metadata = {
  title,
  description,
  openGraph: { title, description, type: 'website' },
};

export default function RootLayout({ children }) {
  return (
    // The script below may add a class before React starts.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700;800&family=Space+Mono:wght@400;700&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
        />
      </head>
      <body className="bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body antialiased selection:bg-light-primary selection:text-light-on-primary">
        {children}
      </body>
    </html>
  );
}
