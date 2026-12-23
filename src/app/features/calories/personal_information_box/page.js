'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Icon from '@/app/components/Icon';
import Link from 'next/link';
import styles from '@/app/styles/PersonalForm.module.css';

const PersonalInfoForm = () => {
  const router = useRouter();

  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [weightUnit, setWeightUnit] = useState('kg');
  const [height, setHeight] = useState('');
  const [heightUnit, setHeightUnit] = useState('cm');
  const [feet, setFeet] = useState('');
  const [inches, setInches] = useState('');
  const [gender, setGender] = useState('');
  const [activity, setActivity] = useState('');
  const [goal, setGoal] = useState('');

  // Get activity level description based on selected value
  const getActivityDescription = () => {
    switch(activity) {
      case 'sedentary':
        return "Little or no exercise, desk job";
      case 'light':
        return "Light exercise or sports 1-3 days/week";
      case 'moderate':
        return "Moderate exercise or sports 3-5 days/week";
      case 'very_active':
        return "Hard exercise or sports 6-7 days/week";
      case 'extremely_active':
        return "Hard daily exercise or sports and physical job or twice daily training";
      default:
        return "";
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    // Calculate height in the appropriate unit
    let finalHeight = height;
    let finalHeightUnit = heightUnit;

    if (heightUnit === 'ft/in') {
      // Convert feet and inches to total inches
      const totalInches = (parseInt(feet) * 12) + parseInt(inches || 0);
      finalHeight = totalInches;
      finalHeightUnit = 'inch'; // Use inches for the calculation
    }

    const params = new URLSearchParams({
      age,
      weight,
      weightUnit,
      height: finalHeight,
      heightUnit: finalHeightUnit,
      gender,
      activity,
      goal,
    });

    router.push(`/features/calories/calorie_result?${params.toString()}`);
  };

  return <div className={styles.pageWrapper}><Navbar /><main className={styles.page}>
    <div className={styles.header}><div><span className="eyebrow">Everyday nutrition</span><h1 className={styles.formTitle}>Your calorie planner</h1><p className={styles.formSubtitle}>Find a starting point that fits your body, activity and goals.</p></div><Link href="/dashboard" className={styles.savedLink}>Saved plans <Icon name="arrowRight" size={16} /></Link></div>
    <div className={styles.formLayout}><div className={styles.formContainer}><form onSubmit={handleSubmit} className={styles.form}>
      <div className={styles.sectionLabel}><span>01</span>Your everyday basics</div>
      <div className={styles.formRow}><div className={styles.field}><label htmlFor="calorie-age">Age</label><input id="calorie-age" type="number" min="1" placeholder="Years" value={age} onChange={e => setAge(e.target.value)} className={styles.input} required /></div><div className={styles.field}><label htmlFor="calorie-sex">Sex for calculation</label><select id="calorie-sex" value={gender} onChange={e => setGender(e.target.value)} className={styles.dropdown} required><option value="">Select an option</option><option value="male">Male</option><option value="female">Female</option></select></div></div>
      <div className={styles.formRow}><div className={styles.field}><label htmlFor="calorie-weight">Weight</label><div className={styles.inputGroup}><input id="calorie-weight" type="number" min="0.1" step="0.1" placeholder="Weight" value={weight} onChange={e => setWeight(e.target.value)} className={styles.input} required /><select aria-label="Weight unit" value={weightUnit} onChange={e => setWeightUnit(e.target.value)} className={styles.unitSelect}><option value="kg">kg</option><option value="lb">lb</option></select></div></div>
      <div className={styles.field}><label htmlFor={heightUnit === 'ft/in' ? 'calorie-feet' : 'calorie-height'}>Height</label><div className={styles.inputGroup}>{heightUnit !== 'ft/in' ? <input id="calorie-height" type="number" min="1" step="0.1" placeholder="Height" value={height} onChange={e => setHeight(e.target.value)} className={styles.input} required /> : <div className={styles.feetInchInputs}><input id="calorie-feet" type="number" min="0" aria-label="Height in feet" placeholder="Feet" value={feet} onChange={e => setFeet(e.target.value)} className={styles.feetInput} required /><input type="number" min="0" max="11" aria-label="Additional inches" placeholder="Inches" value={inches} onChange={e => setInches(e.target.value)} className={styles.inchesInput} /></div>}<select aria-label="Height unit" value={heightUnit} onChange={e => { setHeightUnit(e.target.value); if (e.target.value === 'ft/in') setHeight(''); else { setFeet(''); setInches(''); } }} className={styles.unitSelect}><option value="cm">cm</option><option value="ft/in">ft/in</option></select></div></div></div>
      <div className={styles.sectionLabel}><span>02</span>Your usual activity</div><div className={styles.field}><label htmlFor="calorie-activity">How active is your week?</label><select id="calorie-activity" value={activity} onChange={e => setActivity(e.target.value)} className={styles.dropdown} required><option value="">Choose your activity level</option><option value="sedentary">Mostly sitting</option><option value="light">Lightly active</option><option value="moderate">Moderately active</option><option value="very_active">Very active</option><option value="extremely_active">Extremely active</option></select>{activity && <p className={styles.tooltipText}>{getActivityDescription()}</p>}</div>
      <div className={styles.sectionLabel}><span>03</span>What are you working toward?</div><fieldset className={styles.goalSection}><legend className="sr-only">Your weight goal</legend><div className={styles.goalOptions}>{[['cut','Lose weight'],['maintain','Maintain weight'],['bulk','Gain weight']].map(([value,label]) => <label key={value}><input type="radio" name="goal" value={value} checked={goal === value} onChange={() => setGoal(value)} required /><span>{label}</span></label>)}</div></fieldset>
      <button type="submit" className={styles.nextBtn}>See my calorie plan <Icon name="arrowRight" size={18} /></button>
    </form></div><aside className={styles.aside}><span className={styles.asideIcon}><Icon name="leaf" size={28} /></span><h2>A little more clarity.<br />A little more balance.</h2><p>Your plan will bring together a daily calorie estimate and a simple breakdown of your macronutrients.</p><div className={styles.includes}>{['Daily calorie estimate','Protein, carbohydrate and fat targets','A plan you can save and revisit'].map(text => <div key={text}><Icon name="check" size={17} />{text}</div>)}</div><p className={styles.asideNote}>Use your estimate as a starting point. Your routine and needs can change over time.</p></aside></div>
  </main><Footer /></div>;
};

export default PersonalInfoForm;
