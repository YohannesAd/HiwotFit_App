import Link from 'next/link';
import YouTubePlayer from '@/app/components/YouTubePlayer';
import styles from '@/app/styles/List_of_all_exercise.module.css';

export default function ExerciseCard({ exercise }) {
  return (
    <article className={styles.card}>
      <YouTubePlayer src={exercise.embedUrl} title={exercise.title} />
      <h2 className={styles.label}>
        {exercise.path ? (
          <Link href={exercise.path} className={styles.exerciseLink}>
            {exercise.title}
            <span className={styles.linkHint}>View instructions <span aria-hidden="true">→</span></span>
          </Link>
        ) : exercise.title}
      </h2>
    </article>
  );
}
