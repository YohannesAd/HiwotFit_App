import Link from 'next/link';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import styles from '@/app/styles/Privacy.module.css';
export default function Privacy() { return <div className={styles.pageWrapper}><Navbar /><main className={styles.privacyContainer}><span className="eyebrow">Your information matters</span><h1 className={styles.privacyTitle}>Privacy policy</h1><div className={styles.content}><p className={styles.privacyText}>We value your privacy. Read our Privacy Policy to learn how we collect, use, and protect your information.</p><p className={styles.privacyText}>Have a question about your information or your account? <Link href="/contact">Get in touch with us.</Link></p></div></main><Footer /></div>; }
