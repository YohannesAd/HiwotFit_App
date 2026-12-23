'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/app/context/AuthContext';
import Brand from './Brand';
import Icon from './Icon';
import styles from '@/app/styles/Navbar.module.css';
const links = [
  ['/home', 'Home', 'home'], ['/features/workout', 'Workouts', 'dumbbell'],
  ['/features/calories', 'Calories', 'leaf'], ['/notes', 'Notes', 'note'], ['/workout-history', 'History', 'chart'],
];
const destinations = { '/features/workout': '/features/workout/list_of_muscle', '/features/calories': '/features/calories/personal_information_box' };
export default function Navbar({ publicNavigation = false }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const authPage = pathname.startsWith('/auth');
  const isPublic = publicNavigation || (!user && ['/about', '/contact', '/privacy'].includes(pathname));
  useEffect(() => {
    if (!isOpen) return;
    const close = event => { if (!menuRef.current?.contains(event.target)) setIsOpen(false); };
    const escape = event => { if (event.key === 'Escape') setIsOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [isOpen]);
  return <header className={styles.header}><div className={styles.inner}>
    <Brand href={user ? '/home' : '/'} />
    {!authPage && <nav className={styles.nav + (isPublic ? ' ' + styles.publicNav : '')} aria-label="Main navigation">
      {isPublic ? <><Link href="/#features" className={styles.link}>What you can do</Link><Link href="/#how-it-works" className={styles.link}>How it works</Link><Link href="/features/workout/list_of_muscle" className={styles.link}>Explore workouts</Link></> : links.map(([href, label, icon]) => <Link key={href} href={destinations[href] || (href === '/home' && !user ? '/' : href)} className={styles.link + (pathname.startsWith(href) ? ' ' + styles.active : '')} aria-current={pathname.startsWith(href) ? 'page' : undefined}><Icon name={icon} size={17} />{label}</Link>)}
    </nav>}
    <div className={styles.controls}>
      {authPage ? <Link href="/" className={styles.homeLink}>Back to home <Icon name="arrowRight" size={16} /></Link> : user ? <>
        {pathname !== '/home' && <button type="button" className={styles.backButton} onClick={() => router.back()} aria-label="Go back"><Icon name="arrowLeft" size={19} /></button>}
        <div className={styles.userMenu} ref={menuRef}>
          <button type="button" className={styles.profileButton} onClick={() => setIsOpen(value => !value)} aria-label="Account menu" aria-expanded={isOpen} aria-controls="account-menu"><span className={styles.avatar}>{user.profilePicture ? <Image src={user.profilePicture} alt="" fill unoptimized sizes="36px" className={styles.photo} /> : (user.name || user.email || 'U').charAt(0).toUpperCase()}</span><Icon name="chevronDown" size={15} /></button>
          {isOpen && <div className={styles.dropdown} id="account-menu"><div className={styles.menuHeading}><strong>{user.name || 'Your account'}</strong><span>{user.email}</span></div>{[['/profile', 'Your profile', 'user'], ['/favorites', 'Saved exercises', 'heart'], ['/workout-history', 'Workout history', 'clock'], ['/dashboard', 'Saved calorie plans', 'leaf']].map(([href,label,icon]) => <Link key={href} href={href} onClick={() => setIsOpen(false)}><Icon name={icon} size={17} />{label}</Link>)}<button type="button" onClick={async () => { setIsOpen(false); await logout(); }}><Icon name="logout" size={17} />Sign out</button></div>}
        </div>
      </> : <><Link href="/auth/login" className={styles.signIn}>Sign in</Link>{isPublic && <Link href="/auth/signup" className={styles.getStarted}>Get started <Icon name="arrowRight" size={16} /></Link>}</>}
    </div>
  </div></header>;
}
