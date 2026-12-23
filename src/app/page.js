'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/app/context/AuthContext';
import LandingNavbar from './components/LandingNavbar';
import Footer from './components/Footer';
import Icon from './components/Icon';
import YouTubePlayer from './components/YouTubePlayer';
import styles from './styles/LandingPage.module.css';
const features = [
  { icon: 'dumbbell', title: 'Find your movement', text: 'Explore exercises by muscle group, watch demonstrations and save the ones you enjoy.', href: '/features/workout/list_of_muscle', link: 'Explore workouts' },
  { icon: 'leaf', title: 'Plan your everyday fuel', text: 'Estimate your daily calorie needs and get a clear breakdown of protein, carbs and fats.', href: '/features/calories/personal_information_box', link: 'Plan your calories' },
  { icon: 'note', title: 'Keep a little perspective', text: 'Bring your workout ideas, photos and personal reflections together in your own fitness notes.', href: '/notes', link: 'Meet your notebook' },
  { icon: 'chart', title: 'See your effort add up', text: 'Log your sessions, revisit your workout history and keep track of the progress you make.', href: '/home', link: 'Start tracking' },
];
export default function LandingPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && user) router.replace('/home'); }, [loading, user, router]);
  return <div className={styles.landingPage}>
    <a href="#main-content" className="skip-link">Skip to main content</a>
    <LandingNavbar />
    <main id="main-content">
      <section className={styles.hero}>
        <div className={styles.heroCopy}><span className="eyebrow">Your everyday fitness companion</span><h1>Your fitness routine.<br /><span>All in one place.</span></h1><p>Move with confidence. Understand your nutrition. Keep track of what matters. HiwotFit brings your workouts, calorie planning and fitness notes into one simple space.</p><div className={styles.heroActions}><Link href="/auth/signup" className="button">Start your routine <Icon name="arrowRight" size={18} /></Link><Link href="/features/workout/list_of_muscle" className="buttonSecondary">Explore workouts</Link></div><div className={styles.heroFootnote}><span><Icon name="check" size={16} />Easy to get started</span><span><Icon name="check" size={16} />Progress at your pace</span></div></div>
        <div className={styles.heroVisual}><div className={styles.workoutPreview}><div className={styles.previewHeading}><span><span className={styles.liveDot} />A good place to start</span><Icon name="dumbbell" size={20} /></div><YouTubePlayer src="https://www.youtube.com/embed/5CECBjd7HLQ" title="Incline Dumbbell Press" /><div className={styles.previewInfo}><div><span>EXERCISE SPOTLIGHT</span><h2>Incline Dumbbell Press</h2><p>Upper body · Dumbbells · Video guide</p></div><Link href="/features/workout/list_of_exercise/list_of_chest/incline_dumbel_press" aria-label="View Incline Dumbbell Press instructions"><Icon name="arrowRight" /></Link></div></div><div className={styles.visualNote}><span><Icon name="leaf" size={20} /></span><div><strong>A little more balance.</strong><p>Movement, nutrition and reflection.</p></div></div></div>
      </section>
      <section id="features" className={styles.features}><div className={styles.sectionHeading}><span className="eyebrow">Less switching. More doing.</span><h2>Everything for your everyday.</h2><p>Simple tools that work together, so you can focus on building a routine that feels right for you.</p></div><div className={styles.featuresGrid}>{features.map(feature => <article className={styles.feature} key={feature.icon}><span className={styles.featureIcon}><Icon name={feature.icon} size={26} /></span><h3>{feature.title}</h3><p>{feature.text}</p><Link href={feature.href}>{feature.link}<Icon name="arrowRight" size={16} /></Link></article>)}</div></section>
      <section id="how-it-works" className={styles.howItWorks}><div className={styles.sectionHeading}><span className="eyebrow">Keep it simple</span><h2>A routine starts with one small step.</h2></div><div className={styles.steps}>{[['01', 'Make yourself at home', 'Create your account and give your fitness routine a place of its own.'], ['02', 'Choose your next step', 'Find an exercise, plan your calories or capture an idea in your notes.'], ['03', 'Come back to your progress', 'Log what you do, save what works and build on it at your own pace.']].map(([number,title,text]) => <article key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></article>)}</div></section>
      <section className={styles.cta}><div><span className={styles.ctaEyebrow}>Make room for yourself</span><h2>A routine to come back to.</h2><p>You don’t need a perfect plan. Just a place to begin.</p></div><Link href="/auth/signup" className={styles.ctaButton}>Create your account <Icon name="arrowRight" size={19} /></Link></section>
    </main><Footer />
  </div>;
}
