import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectDataUrl, validateNoteMedia, validateProfilePicture, MAX_FILE_BYTES, MAX_PROFILE_BYTES } from '../src/lib/media/validation.js';
import { serializeNoteContent } from '../src/utils/noteContent.js';
import { backendFixture } from './helpers/backend.js';
import { request, userId, otherId } from './helpers/security.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/aqnHZ0AAAAASUVORK5CYII=';
const picture = (dataUrl = png, id = 'image_1') => serializeNoteContent([{ type: 'image', id, fileName: 'picture.png', dataUrl }]);
const file = dataUrl => ({ fileName: 'picture.png', fileType: 'image/png', fileSize: Buffer.from(dataUrl.split(',')[1], 'base64').length, fileData: dataUrl });
const legacyVideo = '[VIDEO:old:old.mp4:data:video/mp4;base64,AAAA]';
const oversized = size => 'data:image/png;base64,' + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(size - 8)]).toString('base64');

test('new media validates canonical Base64, supported MIME, signatures and decoded size', () => {
  assert.equal(inspectDataUrl(png).mime, 'image/png');
  assert.equal(inspectDataUrl(png).size, file(png).fileSize);
  for (const invalid of ['https://example.com/picture.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,aGVsbG8=', 'data:image/png;base64,AAAA=', 'data:image/png;base64,!!!!']) assert.throws(() => inspectDataUrl(invalid));
  assert.throws(() => inspectDataUrl(oversized(MAX_FILE_BYTES + 1)), /size limit/);
  assert.throws(() => validateProfilePicture(oversized(MAX_PROFILE_BYTES + 1)), /size limit/);
  assert.doesNotThrow(() => validateProfilePicture(''));
});

test('duplicate image copies across storage fields are rejected for new writes, with legacy copies retained', () => {
  const content = picture();
  const attachment = file(png);
  assert.throws(() => validateNoteMedia({ content, attachments: [attachment] }), /not both/);
  assert.doesNotThrow(() => validateNoteMedia({ content, attachments: [attachment] }, { content, attachments: [attachment] }));
  assert.doesNotThrow(() => validateNoteMedia({ content: content + picture(png, 'image_2'), attachments: [] }));
});

test('new attachments validate actual size/type and the total request budget', () => {
  const attachment = file(png);
  assert.doesNotThrow(() => validateNoteMedia({ content: 'Text', attachments: [attachment] }));
  for (const patch of [{ fileSize: attachment.fileSize + 1 }, { fileType: 'image/jpeg' }]) assert.throws(() => validateNoteMedia({ content: 'Text', attachments: [{ ...attachment, ...patch }] }));
  const big = file(oversized(MAX_FILE_BYTES));
  assert.throws(() => validateNoteMedia({ content: 'Text', attachments: [big, big] }), /4 MB total/);
});

test('legacy videos and unsupported attachments remain unchanged on owned-note edits', async () => {
  const f = backendFixture();
  const attachment = { _id: otherId, fileName: 'old.doc', fileType: 'application/msword', fileSize: 4, fileData: 'legacy-data' };
  f.repositories.Note.records.push({ _id: userId, userId, title: 'Old', content: legacyVideo, attachments: [attachment], tags: ['keep'], isArchived: false, updatedAt: new Date() });
  const { PUT, GET } = await f.loader.load('src/app/api/notes/[id]/route.js');
  const params = { params: Promise.resolve({ id: userId }) };
  assert.equal((await PUT(request({ title: 'Renamed', content: legacyVideo }), params)).status, 200);
  const reopened = await (await GET(null, params)).json();
  assert.equal(reopened.content, legacyVideo);
  assert.deepEqual(reopened.attachments, [attachment]);
  assert.deepEqual(reopened.tags, ['keep']);
  const collection = await f.loader.load('src/app/api/notes/route.js');
  assert.equal((await collection.POST(request({ title: 'New', content: legacyVideo }))).status, 400);
  assert.equal((await PUT(request({ title: 'Wrong owner', content: legacyVideo }), { params: Promise.resolve({ id: otherId }) })).status, 404);
});

test('new upload validation cannot be bypassed with an existing-looking attachment ID', async () => {
  const f = backendFixture();
  f.repositories.Note.records.push({ _id: userId, userId, content: 'Text', attachments: [], isArchived: false });
  const { PUT } = await f.loader.load('src/app/api/notes/[id]/route.js');
  const response = await PUT(request({ title: 'Note', content: 'Text', attachments: [{ ...file(png), _id: otherId, fileData: 'data:image/png;base64,AAAA' }] }), { params: Promise.resolve({ id: userId }) });
  assert.equal(response.status, 400);
  assert.equal(f.repositories.Note.records[0].attachments.length, 0);
});

test('a note changed between legacy validation and update returns a conflict', async () => {
  const f = backendFixture();
  f.repositories.Note.records.push({ _id: userId, userId, title: 'Before', content: 'Text', attachments: [], isArchived: false, updatedAt: new Date('2026-01-01') });
  const update = f.repositories.Note.findOneAndUpdate;
  f.repositories.Note.findOneAndUpdate = (...args) => {
    f.repositories.Note.records[0].updatedAt = new Date('2026-01-02');
    return update(...args);
  };
  const { PUT } = await f.loader.load('src/app/api/notes/[id]/route.js');
  assert.equal((await PUT(request({ title: 'Edit', content: 'Text' }), { params: Promise.resolve({ id: userId }) })).status, 409);
  assert.equal(f.repositories.Note.records[0].title, 'Before');
});

test('profile validation accepts valid images and unchanged legacy pictures, rejecting new unsupported data', async () => {
  const f = backendFixture();
  const legacy = 'data:image/svg+xml;base64,PHN2Zz4=';
  f.repositories.User.records[0].profilePicture = legacy;
  const { PUT } = await f.loader.load('src/app/api/auth/profile/route.js');
  assert.equal((await PUT(request({ name: 'Updated', profilePicture: legacy }))).status, 200);
  assert.equal(f.repositories.User.records[0].profilePicture, legacy);
  assert.equal((await PUT(request({ profilePicture: legacy + 'x' }))).status, 400);
  assert.equal((await PUT(request({ profilePicture: png }))).status, 200);
  assert.equal((await PUT(request({ profilePicture: '' }))).status, 200);
});


test('legacy profile retention cannot overwrite a concurrently changed picture', async () => {
  const f = backendFixture();
  const legacy = 'data:image/svg+xml;base64,PHN2Zz4=';
  f.repositories.User.records[0].profilePicture = legacy;
  const update = f.repositories.User.findOneAndUpdate;
  f.repositories.User.findOneAndUpdate = (...args) => {
    f.repositories.User.records[0].profilePicture = png;
    return update(...args);
  };
  const { PUT } = await f.loader.load('src/app/api/auth/profile/route.js');
  assert.equal((await PUT(request({ name: 'Edit', profilePicture: legacy }))).status, 409);
  assert.equal(f.repositories.User.records[0].profilePicture, png);
});

test('the existing note version prevents lost updates even within the same millisecond', async () => {
  const f = backendFixture();
  f.repositories.Note.records.push({ _id: userId, userId, title: 'Before', content: 'Text', attachments: [], isArchived: false, updatedAt: new Date('2026-01-01'), __v: 0 });
  const update = f.repositories.Note.findOneAndUpdate;
  f.repositories.Note.findOneAndUpdate = (...args) => {
    f.repositories.Note.records[0].__v = 1;
    f.repositories.Note.records[0].content = 'Concurrent edit';
    return update(...args);
  };
  const { PUT } = await f.loader.load('src/app/api/notes/[id]/route.js');
  assert.equal((await PUT(request({ title: 'Edit', content: 'Text' }), { params: Promise.resolve({ id: userId }) })).status, 409);
  assert.equal(f.repositories.Note.records[0].content, 'Concurrent edit');
});
