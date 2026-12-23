'use client';
import React from 'react';
import ExerciseCard from '@/app/components/ExerciseCard';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import styles from '@/app/styles/List_of_all_exercise.module.css'; // shared CSS

const legExercises = [
  {
    title: 'Dumbbell Stiff Legged Deadlift',
    embedUrl: 'https://www.youtube.com/embed/cYKYGwcg0U8?si=yXRUNtrMdsX5yd8l',
    path: '/features/workout/list_of_exercise/list_of_leg/dumbbell_stiff_leg_deadlift',
  },
  {
    title: 'Lying Leg Curl',
    embedUrl: 'https://www.youtube.com/embed/n5WDXD_mpVY?si=J-92C9UT_A2CNTl8',
    path: '/features/workout/list_of_exercise/list_of_leg/lying_leg_curl',
  },
  {
    title: 'Leg Extension',
    embedUrl: 'https://www.youtube.com/embed/m0FOpMEgero?si=Ab6RLx9zeGNlipwE',
    path: '/features/workout/list_of_exercise/list_of_leg/leg_extension',
  },
  {
    title: 'High Bar Squat',
    embedUrl: 'https://www.youtube.com/embed/i7J5h7BJ07g?si=K-6WnLuR67HxgqQA',
    path: '/features/workout/list_of_exercise/list_of_leg/high_bar_squat',
  },
];

const LegExerciseList = () => {
  return (
    <div className={styles.pageWrapper}>
      <Navbar />
      <main className={styles.pageContent}>
        <h1 className={styles.title}>Leg Exercises</h1>
        <div className={styles.grid}>
          {legExercises.map(exercise => (
            <ExerciseCard key={exercise.path || exercise.embedUrl} exercise={exercise} />
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default LegExerciseList;
