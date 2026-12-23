'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/app/components/Navbar';
import AuthIntro from '@/app/components/AuthIntro';
import Icon from '@/app/components/Icon';
import Link from 'next/link';
import Footer from '@/app/components/Footer';
import styles from '../../styles/signup.module.css';

const Signup = () => {
  const router = useRouter();
  const [isMounted, setIsMounted] = useState(false);

  // Set isMounted to true when component mounts on client
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate form
    if (!firstName || !lastName || !email || !password || !confirmPassword) {
      setError('Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const requestBody = {
        name: `${firstName} ${lastName}`,
        username: email.split('@')[0] + Math.floor(Math.random() * 1000), // Generate a username
        email,
        password,
      };

      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      // Check if response is OK before trying to parse JSON
      if (!response.ok) {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const errorData = await response.json();
          setError(errorData.error || 'Registration failed. Please try again.');
        } else {
          setError('Account creation is temporarily unavailable. Please try again later.');
        }
        return;
      }

      // Parse JSON only if response is OK
      await response.json();

      setSuccess('Registration successful! Redirecting to login...');

      // Redirect to login page after a short delay
      setTimeout(() => {
        router.push('/auth/login');
      }, 2000);
    } catch (error) {
      setError('Unable to complete registration. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return <div className={styles.pageWrapper}><Navbar /><main className={styles.page}><AuthIntro /><form className={styles.signupForm} onSubmit={handleSubmit}>
    <div><span className="eyebrow">A fresh start</span><h1 className={styles.title}>Make yourself at home.</h1><p className={styles.subtitle}>Create an account for your workouts, notes and progress.</p></div>
    {error && <div className={styles.errorMessage} role="alert">{error}</div>}
    {success && <div className={styles.successMessage} role="status">{success}</div>}
    <div className={styles.nameFields}><div className={styles.field}><label htmlFor="first-name">First name</label><input id="first-name" autoComplete="given-name" placeholder="First name" className={styles.inputField} value={firstName} onChange={e => setFirstName(e.target.value)} required /></div><div className={styles.field}><label htmlFor="last-name">Last name</label><input id="last-name" autoComplete="family-name" placeholder="Last name" className={styles.inputField} value={lastName} onChange={e => setLastName(e.target.value)} required /></div></div>
    <div className={styles.field}><label htmlFor="signup-email">Email address</label><input id="signup-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" className={styles.inputField} value={email} onChange={e => setEmail(e.target.value)} required /></div>
    <div className={styles.field}><label htmlFor="signup-password">Password</label><div className={styles.passwordInput}><input id="signup-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 6 characters" className={styles.inputField} value={password} onChange={e => setPassword(e.target.value)} minLength={6} required /><button type="button" onClick={() => setShowPassword(value => !value)} className={styles.togglePassword} aria-label={showPassword ? 'Hide password' : 'Show password'}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={19} /></button></div></div>
    <div className={styles.field}><label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type="password" autoComplete="new-password" placeholder="Re-enter your password" className={styles.inputField} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required /></div>
    <button type="submit" className={styles.submitButton} disabled={isLoading}>{isLoading ? 'Creating your account...' : 'Create account'}{!isLoading && <Icon name="arrowRight" size={17} />}</button>
    <p className={styles.loginRedirect}>Already have an account? <Link href="/auth/login">Sign in</Link></p>
  </form></main><Footer /></div>;
};

export default Signup;
