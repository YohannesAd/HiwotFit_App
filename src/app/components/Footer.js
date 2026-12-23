import Link from 'next/link';
import Brand from './Brand';
import styles from '@/app/styles/Footer.module.css';
export default function Footer() {
  return <footer className={styles.footer}><div className={styles.inner}><div><Brand /><p>A little progress. An everyday practice.</p></div><nav aria-label="Footer navigation"><Link href="/about">About</Link><Link href="/contact">Contact</Link><Link href="/privacy">Privacy</Link></nav><span className={styles.copyright}>&copy; {new Date().getFullYear()} HiwotFit</span></div></footer>;
}
