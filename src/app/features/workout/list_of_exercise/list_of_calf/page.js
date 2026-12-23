'use client';
import React from 'react';
import ExerciseCard from '@/app/components/ExerciseCard';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import styles from '@/app/styles/List_of_all_exercise.module.css';

const calfExercises = [
  {
    title: 'Machine Calf Raises',
    embedUrl: 'https://www.youtube.com/embed/N3awlEyTY98?si=yDUaHxMYzIVNc_uE',
    path: '/features/workout/list_of_exercise/list_of_calf/machine_calf_raises',
  },
  {
    title: 'Leg press Calf Raises',
    embedUrl: 'https://www.youtube.com/embed/KxEYX_cuesM?si=-Ti47dfXIGp_ghqp',
    path: '/features/workout/list_of_exercise/list_of_calf/leg_press_calf_raises',
  },
  {
    title: 'Smith Machine Calf Raises',
    embedUrl: 'https://www.youtube.com/embed/hh5516HCu4k?si=qweoKwfdk9awBseb',
    path: '/features/workout/list_of_exercise/list_of_calf/smith_machine_calf_raises',
  },
  {
    title: 'Stair Calf Raises',
    embedUrl: 'https://www.youtube.com/embed/__qfDhdByMY?si=HjV-ixkbqReeUcjD',
    path: '/features/workout/list_of_exercise/list_of_calf/stair_calf_raises',
  },

];

const CalfExerciseList = () => {
  return (
    <div className={styles.pageWrapper}>
      <Navbar />
      <main className={styles.pageContent}>
        <h1 className={styles.title}>Calf Exercises</h1>
        <div className={styles.grid}>
          {calfExercises.map(exercise => (
            <ExerciseCard key={exercise.path || exercise.embedUrl} exercise={exercise} />
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default CalfExerciseList;
