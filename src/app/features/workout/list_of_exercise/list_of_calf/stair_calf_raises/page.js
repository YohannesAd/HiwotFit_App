'use client';

import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import FavoriteButton from '@/app/components/FavoriteButton';
import YouTubePlayer from '@/app/components/YouTubePlayer';
import styles from '@/app/styles/Each_exercise.module.css';

const exercise = {
  id: 'stair_calf_raises',
  title: 'Stair Calf Raises',
  category: 'calf',
  path: '/features/workout/list_of_exercise/list_of_calf/stair_calf_raises',
  embedUrl: 'https://www.youtube.com/embed/__qfDhdByMY?si=HjV-ixkbqReeUcjD',
};

export default function StairCalfRaisesPage() {
  return (
    <div className={styles.pageWrapper}>
      <Navbar />
      <main className={styles.page}>
        <div className={styles.videoSection}>
          <YouTubePlayer src={exercise.embedUrl} title={exercise.title} />
        </div>
        <div className={styles.infoSection}>
          <div className={styles.titleRow}>
            <h2 className={styles.title}>{exercise.title}</h2>
            <FavoriteButton exercise={exercise} />
          </div>
          <p className={styles.description}>
            Stair calf raises work the calves by raising and lowering your heels
            while the balls of your feet rest on a step.
          </p>
          <div className={styles.details}>
            <p><strong>Muscle Focus:</strong> Calves</p>
            <p><strong>Instructions:</strong></p>
            <ul>
              <li>Stand with the balls of your feet on a stable step and hold a railing for balance.</li>
              <li>Raise your heels slowly, keeping your movement controlled.</li>
              <li>Lower your heels through a comfortable range of motion.</li>
              <li>Avoid bouncing and keep support within reach throughout the exercise.</li>
            </ul>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
