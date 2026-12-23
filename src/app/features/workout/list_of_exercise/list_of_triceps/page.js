'use client';
import React from 'react';
import ExerciseCard from '@/app/components/ExerciseCard';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import styles from '@/app/styles/List_of_all_exercise.module.css'; // shared CSS

const tricepsExercises = [
  {
    title: 'Cable Triceps Push Down',
    embedUrl: 'https://www.youtube.com/embed/6Fzep104f0s?si=aW_GJjkKZGTLvKWu',
    path: '/features/workout/list_of_exercise/list_of_triceps/cable_triceps_pushdown',
  },
  {
    title: 'Rope Overhead Triceps Extension',
    embedUrl: 'https://www.youtube.com/embed/kqidUIf1eJE?si=5rO9-2VthUUCpJ1Q',
    path: '/features/workout/list_of_exercise/list_of_triceps/rope_overhead_extension',
  },
  {
    title: 'Dip',
    embedUrl: 'https://www.youtube.com/embed/4LA1kF7yCGo?si=bKjYDMieroizHLX',
    path: '/features/workout/list_of_exercise/list_of_triceps/dip',
  },
  {
    title: 'Machine Triceps Push Down',
    embedUrl: 'https://www.youtube.com/embed/OChuGyCSC7U?si=5mu5U7uOb1uNLkyM',
    path: '/features/workout/list_of_exercise/list_of_triceps/machine_triceps_pushdown',
  },
];

const TricepsExerciseList = () => {
  return (
    <div className={styles.pageWrapper}>
      <Navbar />
      <main className={styles.pageContent}>
        <h1 className={styles.title}>Triceps Exercises</h1>
        <div className={styles.grid}>
          {tricepsExercises.map(exercise => (
            <ExerciseCard key={exercise.path || exercise.embedUrl} exercise={exercise} />
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default TricepsExerciseList;
