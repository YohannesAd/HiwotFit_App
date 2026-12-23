// Run: node --experimental-vm-modules --test tests/email-delivery.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

async function loadMailer({ env = {}, sendMail = async () => ({}), timers = {} } = {}) {
  const calls = { closed: 0, messages: [] };
  const context = createContext({
    process: { env },
    console: { error() {} },
    setTimeout: timers.setTimeout || setTimeout,
    clearTimeout: timers.clearTimeout || clearTimeout,
  });
  const mailerModule = new SourceTextModule(
    await readFile(new URL('../src/lib/email/sendEmail.js', import.meta.url), 'utf8'),
    { context },
  );
  await mailerModule.link(specifier => {
    assert.equal(specifier, 'nodemailer');
    return new SyntheticModule(['default'], function () {
      this.setExport('default', {
        createTransport(options) {
          calls.options = options;
          return {
            sendMail(message) { calls.messages.push(message); return sendMail(message); },
            close() { calls.closed++; },
          };
        },
      });
    }, { context });
  });
  await mailerModule.evaluate();
  return { sendEmail: mailerModule.namespace.sendEmail, calls };
}

const env = { EMAIL_USER: 'app@example.invalid', EMAIL_PASS: 'test-password' };
const message = { to: 'inbox@example.invalid', subject: 'Contact', text: 'Hello', replyTo: 'visitor@example.invalid' };

test('missing SMTP credentials never reports a delivered email', async () => {
  for (const config of [{}, { ...env, EMAIL_PASS: 'your-gmail-app-password-here' }]) {
    const { sendEmail, calls } = await loadMailer({ env: config });
    assert.equal(await sendEmail(message), false);
    assert.equal(calls.messages.length, 0);
  }
});

test('delivery uses one SMTP send, correct TLS mode and reply-to, then closes', async () => {
  for (const port of [587, 465]) {
    const { sendEmail, calls } = await loadMailer({ env: { ...env, EMAIL_PORT: String(port) } });
    assert.equal(await sendEmail(message), true);
    assert.equal(calls.messages.length, 1);
    assert.equal(calls.messages[0].replyTo, message.replyTo);
    assert.equal(calls.options.secure, port === 465);
    assert.equal(calls.options.connectionTimeout, 5000);
    assert.equal(calls.options.socketTimeout, 10000);
    assert.equal(calls.closed, 1);
  }
});

test('SMTP rejection returns failure and closes the connection', async () => {
  const { sendEmail, calls } = await loadMailer({
    env,
    sendMail: async () => { throw Object.assign(new Error('Authentication failed'), { code: 'EAUTH' }); },
  });
  assert.equal(await sendEmail(message), false);
  assert.equal(calls.closed, 1);
});

test('a stalled SMTP send ends at the deadline and closes its connection', async () => {
  let expire;
  let cleared = false;
  const { sendEmail, calls } = await loadMailer({
    env,
    sendMail: () => new Promise(() => {}),
    timers: {
      setTimeout(callback, milliseconds) {
        assert.equal(milliseconds, 15000);
        expire = callback;
        return 42;
      },
      clearTimeout(id) { assert.equal(id, 42); cleared = true; },
    },
  });
  const pending = sendEmail(message);
  expire();
  assert.equal(await pending, false);
  assert.equal(calls.closed, 1);
  assert.equal(cleared, true);
});
