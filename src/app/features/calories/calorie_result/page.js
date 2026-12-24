'use client';
import React, { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAuth } from '@/app/context/AuthContext';
import { calculateCalories } from '@/lib/calories/calculate';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import styles from '@/app/styles/calorie_calculation_result.module.css';
import { Pie } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';

ChartJS.register(ArcElement, Tooltip, Legend);

const CalorieResultContent = () => {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const age = parseInt(params.get('age'));
  const gender = params.get('gender');
  const weightUnit = params.get('weightUnit');
  const heightUnit = params.get('heightUnit');
  const activity = params.get('activity');
  const goal = params.get('goal');
  let computed;
  try {
    computed = calculateCalories({ age, gender, weight: Number(params.get('weight')), weightUnit,
      height: Number(params.get('height')), heightUnit, activity, goal });
  } catch {
    // Reuse the existing calculation-error view without changing the design.
    computed = { calorieNeed: NaN };
  }
  const { calorieNeed, maintenanceCalories, activityCalories, bmr, tdee, protein, carbs, fat, deficitInfo } = computed;

  // Ensure all values are valid numbers
  if (isNaN(calorieNeed) || isNaN(maintenanceCalories) || isNaN(activityCalories) ||
      isNaN(bmr) || isNaN(tdee) || isNaN(protein) || isNaN(carbs) || isNaN(fat)) {
    console.error('Invalid calculation values detected');
    return (
      <div className={styles.pageWrapper}>
        <Navbar />
        <main className={styles.pageContent}>
          <div className={styles.resultBox}>
            <h2>Calculation Error</h2>
            <p>There was an error with the calculation. Please go back and try again.</p>
            <button className={styles.newButton} onClick={() => window.history.back()}>
              Go Back
            </button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const pieData = {
    labels: ['Protein', 'Carbs', 'Fat'],
    datasets: [{
      data: [protein, carbs, fat],
      backgroundColor: ['#528569', '#e7b36b', '#7d9dac'],
      borderWidth: 0,
    }],
  };

  // Function to save calculation to database
  const handleSave = async () => {
    if (!user) {
      // Redirect to login if not logged in
      router.push('/auth/login?callbackUrl=' + encodeURIComponent(window.location.href));
      return;
    }

    setIsSaving(true);
    setSaveMessage('');

    try {
      const response = await fetch('/api/calories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalInfo: {
            age,
            weight: parseFloat(params.get('weight')),
            weightUnit,
            height: parseFloat(params.get('height')),
            heightUnit,
            gender,
            activity,
            goal,
          },
          results: {
            calorieNeed: calorieNeed || 0,
            maintenanceCalories: maintenanceCalories || 0,
            activityCalories: activityCalories || 0,
            bmr: Math.round(bmr) || 0,
            tdee: Math.round(tdee) || 0,
            protein: protein || 0,
            carbs: carbs || 0,
            fat: fat || 0,
            deficitInfo: deficitInfo || '',
            // Include legacy field for backward compatibility
            calorieBurn: activityCalories || 0,
          },
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSaveMessage('Calculation saved successfully!');
        // Redirect to home page after a short delay to show the success message
        setTimeout(() => router.push('/home'), 1500);
      } else {
        console.error('Save failed:', data);
        let errorMessage = data.error || 'Failed to save';
        if (data.details) {
          errorMessage += ` - ${data.details}`;
        }
        if (data.validationErrors) {
          console.error('Validation errors:', data.validationErrors);
          errorMessage += ' (Check console for details)';
        }
        setSaveMessage(`Error: ${errorMessage}`);
      }
    } catch (error) {
      setSaveMessage('Error saving calculation. Please try again.');
      console.error('Save error:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <Navbar />
      <main className={styles.pageContent}>
        <div className={styles.resultBox}>
          <div className={styles.headerRow}>
            <h2>Your daily calorie plan</h2>
            <div>
              <button className={styles.newButton} onClick={() => window.history.back()}>Back</button>
              <button className={styles.newButton} onClick={() => router.push('/')}>Home</button>
            </div>
          </div>

          <div className={styles.calorieInfo}>
            <p><strong>Daily Calorie Target:</strong> {calorieNeed} calories</p>
            <p><strong>Maintenance Calories:</strong> {maintenanceCalories} calories</p>
            <p><strong>Activity Calories:</strong> {activityCalories} calories</p>
            <p className={styles.goalInfo}>
              <strong>Goal:</strong> {goal.charAt(0).toUpperCase() + goal.slice(1)} ({deficitInfo})
            </p>
          </div>

          <div className={styles.macroBreakdown}>
            <div>
              <h3>Your daily macros</h3>
              <p><span className={styles.protein}>Protein:</span> {protein}g ({Math.round((protein * 4 / calorieNeed) * 100)}%)</p>
              <p><span className={styles.carbs}>Carbs:</span> {carbs}g ({Math.round((carbs * 4 / calorieNeed) * 100)}%)</p>
              <p><span className={styles.fat}>Fat:</span> {fat}g ({Math.round((fat * 9 / calorieNeed) * 100)}%)</p>
              <p className={styles.description}>
                These estimates provide a starting point for your <strong>{goal}</strong> goal. You can revisit your plan as your routine changes.
              </p>
            </div>
            <div className={styles.pieChart}>
              <Pie data={pieData} />
            </div>
          </div>

          {saveMessage && (
            <p className={styles.saveMessage}>{saveMessage}</p>
          )}

          <button
            className={styles.saveButton}
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : 'Save this plan'}
          </button>
        </div>
      </main>
      <Footer />
    </div>
  );
};

const CalorieResultPage = () => {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <CalorieResultContent />
    </Suspense>
  );
};

export default CalorieResultPage;
