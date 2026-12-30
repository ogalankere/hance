import './globals.css';
import { cookies } from 'next/headers';

export const metadata = { title: 'hance', description: 'Your creative team, in one place.', icons: { icon: '/icon.svg' } };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const t = (await cookies()).get('theme')?.value;
  return (
    <html lang="en" data-theme={t === 'light' || t === 'dark' ? t : undefined}>
      <body>{children}</body>
    </html>
  );
}
