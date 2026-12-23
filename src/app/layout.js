import './styles/globals.css';
import { Providers } from './providers';
import { Inter, Manrope } from 'next/font/google';
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const manrope = Manrope({ subsets: ['latin'], display: 'swap', variable: '--font-manrope' });
export const metadata = { title: 'HiwotFit - Your everyday fitness companion', description: 'Find exercise videos, plan your daily calories, track workouts and keep fitness notes in one simple space.' };
export default function RootLayout({ children }) {
  return <html lang="en" className={inter.variable + ' ' + manrope.variable} suppressHydrationWarning><body><Providers>{children}</Providers></body></html>;
}
