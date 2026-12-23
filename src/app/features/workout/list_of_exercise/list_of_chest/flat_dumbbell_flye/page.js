'use client';

import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import FavoriteButton from '@/app/components/FavoriteButton';
import YouTubePlayer from '@/app/components/YouTubePlayer';
import styles from '@/app/styles/Each_exercise.module.css';

const exercise = {
  id: 'flat_dumbbell_flye',
  title: 'Flat Dumbbell Flye',
  category: 'chest',
  path: '/features/workout/list_of_exercise/list_of_chest/flat_dumbbell_flye',
  embedUrl: 'https://www.youtube.com/embed/BhlL-esnitU?si=fzEeh1tMTHF8zZsW',
};

export default function FlatDumbbellFlyePage() {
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
            The flat dumbbell flye targets the chest by bringing your arms together
            in an arc while lying on a flat bench.
          </p>
          <div className={styles.details}>
            <p><strong>Muscle Focus:</strong> Chest</p>
            <p><strong>Instructions:</strong></p>
            <ul>
              <li>Lie on a flat bench with your feet supported and hold the dumbbells above your chest.</li>
              <li>Keep a slight bend in your elbows as you lower your arms out to the sides.</li>
              <li>Move through a comfortable range of motion without forcing a deep stretch.</li>
              <li>Bring the dumbbells back together over your chest in a controlled arc.</li>
            </ul>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
