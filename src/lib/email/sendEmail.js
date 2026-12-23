import nodemailer from 'nodemailer';

/** Send an email, returning false if SMTP is unavailable or unconfigured. */
export async function sendEmail({ to, subject, text, html, replyTo }) {
  const emailUser = process.env.EMAIL_USER;
  const emailPass = process.env.EMAIL_PASS;

  if (!emailUser || !emailPass || emailPass === 'your-gmail-app-password-here') {
    console.error('Email is not configured. Set EMAIL_USER and EMAIL_PASS in the server environment.');
    return false;
  }

  let transporter;
  let timeout;

  try {
    const port = Number(process.env.EMAIL_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      // A single pooled connection can be closed if the delivery deadline expires.
      pool: true,
      maxConnections: 1,
      maxMessages: 1,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      dnsTimeout: 5000,
      auth: { user: emailUser, pass: emailPass },
    });

    // sendMail already connects and authenticates; a separate verify doubles that work.
    await Promise.race([
      transporter.sendMail({
        from: '"HiwotFit App" <' + emailUser + '>',
        to,
        replyTo,
        subject,
        text,
        html,
      }),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          const error = new Error('Email delivery timed out');
          error.code = 'ETIMEDOUT';
          reject(error);
        }, 15000);
      }),
    ]);

    return true;
  } catch (error) {
    // Do not log message contents, credentials or the SMTP authentication response.
    console.error('Email delivery failed:', error.code || 'UNKNOWN');
    return false;
  } finally {
    clearTimeout(timeout);
    transporter?.close();
  }
}
