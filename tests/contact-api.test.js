// Run: node --experimental-vm-modules --test tests/contact-api.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import { NextResponse } from 'next/server.js';

async function loadContact(delivered) {
  const messages = [];
  const route = new SourceTextModule(await readFile(new URL('../src/app/api/contact/route.js', import.meta.url), 'utf8'));
  await route.link(specifier => {
    const dependency = specifier === 'next/server'
      ? { NextResponse }
      : { sendEmail: async message => { messages.push(message); return delivered; } };
    return new SyntheticModule(Object.keys(dependency), function () {
      for (const [key, value] of Object.entries(dependency)) this.setExport(key, value);
    });
  });
  await route.evaluate();
  return { POST: route.namespace.POST, messages };
}

const body = { name: 'Visitor', email: 'visitor@example.invalid', feedback: 'A question about workouts.' };
const request = data => ({ json: async () => data });

test('contact acknowledges delivery only after SMTP accepts the message', async () => {
  const { POST, messages } = await loadContact(true);
  const response = await POST(request(body));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).success, true);
  assert.equal(messages[0].replyTo, body.email);
});

test('failed contact delivery returns a recoverable service error', async () => {
  const { POST } = await loadContact(false);
  const response = await POST(request(body));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /could not confirm delivery/i);
});

test('invalid contact submissions do not attempt email delivery', async () => {
  const { POST, messages } = await loadContact(true);
  for (const invalid of [{ ...body, name: '' }, { ...body, email: 'invalid' }, { ...body, feedback: 'x'.repeat(2001) }]) {
    assert.equal((await POST(request(invalid))).status, 400);
  }
  assert.equal(messages.length, 0);
});
