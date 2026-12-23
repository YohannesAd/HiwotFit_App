import Icon from './Icon';
import styles from '@/app/styles/Auth.module.css';

export default function AuthIntro() {
  return <aside className={styles.intro}><span className={styles.eyebrow}>A little better, every day</span><h2>Small steps.<br /><span>Stronger you.</span></h2><p>Your workouts, nutrition and notes, brought together in one simple space.</p><div className={styles.benefits}>{[['dumbbell', 'Find the movement you enjoy'], ['leaf', 'Understand your daily calorie needs'], ['note', 'Keep your progress close']].map(([icon, label]) => <div key={icon}><span><Icon name={icon} /></span>{label}</div>)}</div><div className={styles.introNote}><Icon name="activity" size={28} /><p>Progress at your pace.<br /><strong>We’re here for the everyday.</strong></p></div></aside>;
}
