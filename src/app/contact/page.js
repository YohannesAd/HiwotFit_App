'use client';
import { useState } from 'react';
import styles from '../styles/Contact.module.css';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';

const Contact = () => {
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    feedback: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState(''); // 'success' or 'error'

  // Handle form input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setMessage('');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
        signal: controller.signal,
      });

      const data = await response.json();

      if (response.ok) {
        setMessage(data.message || 'Thank you! Your message has been sent.');
        setMessageType('success');
        // Reset form
        setFormData({
          name: '',
          email: '',
          feedback: ''
        });
      } else {
        setMessage(data.error || 'We could not send your message. Please try again or email hiowtfit@gmail.com.');
        setMessageType('error');
      }
    } catch (error) {
      setMessage(error.name === 'AbortError'
        ? 'Sending took too long, so we could not confirm delivery. Your text is still here. You can also email hiowtfit@gmail.com.'
        : 'We could not send your message. Your text is still here. Please try again or email hiowtfit@gmail.com.');
      setMessageType('error');
    } finally {
      clearTimeout(timeout);
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <Navbar />
      <main className={styles.contactContainer}>
        <span className="eyebrow">We're listening</span>
        <h1 className={styles.contactTitle}>Let's talk.</h1>
        <p className={styles.contactText}>
          A question, an idea or something we could do better? We'd like to hear it.
          You can also reach us at <a href="mailto:hiowtfit@gmail.com">hiowtfit@gmail.com</a>.
        </p>
        <div className={styles.formCard}>
          {message && (
            <div
              className={messageType === 'success' ? styles.successMessage : styles.errorMessage}
              role={messageType === 'success' ? 'status' : 'alert'}
            >
              {message}
            </div>
          )}
          {/* Autofill extensions may add fdprocessedid before hydration. Allow extra attributes only on these controls. */}
          <form className={styles.contactForm} onSubmit={handleSubmit} aria-busy={isSubmitting}>
            <div>
              <label htmlFor="contact-name">Your name</label>
              <input
                id="contact-name"
                type="text"
                className={styles.inputField}
                placeholder="Name"
                name="name"
                autoComplete="name"
                value={formData.name}
                onChange={handleInputChange}
                maxLength={100}
                required
                disabled={isSubmitting}
                suppressHydrationWarning
              />
            </div>
            <div>
              <label htmlFor="contact-email">Email address</label>
              <input
                id="contact-email"
                type="email"
                className={styles.inputField}
                placeholder="you@example.com"
                name="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleInputChange}
                required
                disabled={isSubmitting}
                suppressHydrationWarning
              />
            </div>
            <div>
              <label htmlFor="contact-feedback">What's on your mind?</label>
              <textarea
                id="contact-feedback"
                className={styles.textArea}
                placeholder="Share your question or feedback..."
                name="feedback"
                value={formData.feedback}
                onChange={handleInputChange}
                maxLength={2000}
                required
                disabled={isSubmitting}
                suppressHydrationWarning
              />
            </div>
            <button type="submit" className={styles.submitButton} disabled={isSubmitting} suppressHydrationWarning>
              {isSubmitting ? 'Sending...' : 'Send message'}
            </button>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Contact;
