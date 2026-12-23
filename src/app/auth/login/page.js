'use client';
import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/app/context/AuthContext';
import Navbar from '@/app/components/Navbar';
import AuthIntro from '@/app/components/AuthIntro';
import Icon from '@/app/components/Icon';
import Link from 'next/link';
import Footer from '@/app/components/Footer';
import styles from '../../styles/login.module.css';

const LoginContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') || '/home';  // Default to home page
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!email || !password) {
      setError('Please enter both email and password');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      console.log('Attempting to sign in with:', { email });
      const result = await login(email, password);

      console.log('Sign in result:', result);

      if (!result.success) {
        setError(result.error || 'Invalid email or password');
      } else {
        console.log('Login successful, redirecting to:', result.redirectTo || callbackUrl);

        // Use Next.js router for redirection instead of window.location
        router.push(result.redirectTo || callbackUrl);
      }
    } catch (error) {
      console.error('Login error:', error);
      setError('An error occurred during login');
    } finally {
      setIsLoading(false);
    }
  };

  return <div className={styles.pageWrapper}><Navbar /><main className={styles.page}><AuthIntro /><form className={styles.loginForm} onSubmit={handleSubmit}>
    <div><span className="eyebrow">Your routine, continued</span><h1 className={styles.formTitle}>Welcome back.</h1><p className={styles.subtitle}>Sign in to pick up where you left off.</p></div>
    {error && <div className={styles.errorMessage} role="alert">{error}</div>}
    <div className={styles.field}><label htmlFor="login-email">Email address</label><input id="login-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" className={styles.inputField} value={email} onChange={e => setEmail(e.target.value)} required /></div>
    <div className={styles.field}><div className={styles.passwordLabel}><label htmlFor="login-password">Password</label><Link href="/auth/reset_password/email_input" className={styles.forgotLink}>Forgot password?</Link></div><div className={styles.passwordInput}><input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" className={styles.inputField} value={password} onChange={e => setPassword(e.target.value)} required /><button type="button" onClick={() => setShowPassword(value => !value)} className={styles.togglePassword} aria-label={showPassword ? 'Hide password' : 'Show password'}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={19} /></button></div></div>
    <button type="submit" className={styles.loginBtn} disabled={isLoading}>{isLoading ? 'Signing in...' : 'Sign in'}{!isLoading && <Icon name="arrowRight" size={17} />}</button>
    <p className={styles.signupText}>New to HiwotFit? <Link href="/auth/signup">Create an account</Link></p>
  </form></main><Footer /></div>;
};

const Login = () => {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <LoginContent />
    </Suspense>
  );
};

export default Login;
