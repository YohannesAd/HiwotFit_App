import Link from 'next/link';
import Icon from './Icon';
import styles from '@/app/styles/Brand.module.css';

export default function Brand({ href = '/' }) {
  return <Link href={href} className={styles.brand} aria-label="HiwotFit home"><span className={styles.mark}><Icon name="activity" size={23} /></span><span>Hiwot<span className={styles.accent}>Fit</span></span></Link>;
}
