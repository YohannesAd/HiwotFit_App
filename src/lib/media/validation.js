import { createHash } from 'node:crypto';
import { parseNoteContent, MAX_NOTE_CONTENT_BYTES } from '../../utils/noteContent.js';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_PROFILE_BYTES = 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];
export const ATTACHMENT_TYPES = [...IMAGE_TYPES, 'application/pdf', 'text/plain'];

// These are format signatures, not an image decoder or malware scanner.
function matchesFormat(bytes, mime) {
  if (mime === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'image/gif') return ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6));
  if (mime === 'image/webp') return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (mime === 'image/avif') return bytes.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(bytes.toString('ascii', 8, 64));
  if (mime === 'application/pdf') return bytes.toString('ascii', 0, 5) === '%PDF-';
  if (mime === 'text/plain') {
    try { return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
    catch { return false; }
  }
  return false;
}

export function inspectDataUrl(value, allowedTypes = IMAGE_TYPES, maxBytes = MAX_FILE_BYTES) {
  if (typeof value !== 'string') throw new Error('A Base64 data URL is required');
  if (value.length > Math.ceil(maxBytes / 3) * 4 + 256) throw new Error('File exceeds the size limit');
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match || !allowedTypes.includes(match[1].toLowerCase())) throw new Error('Unsupported file type or invalid Base64 data');
  if (match[2].length > Math.ceil(maxBytes / 3) * 4) throw new Error('File exceeds the size limit');
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.toString('base64') !== match[2]) throw new Error('Invalid Base64 data');
  if (bytes.length > maxBytes) throw new Error('File exceeds the size limit');
  const mime = match[1].toLowerCase();
  if (!matchesFormat(bytes, mime)) throw new Error('File contents do not match the supported type');
  return { mime, size: bytes.length, fingerprint: createHash('sha256').update(bytes).digest('hex') };
}

export function validateProfilePicture(value) {
  if (value === '') return; // Existing picture-removal behavior.
  inspectDataUrl(value, IMAGE_TYPES, MAX_PROFILE_BYTES);
}

function attachmentKey(item) {
  return JSON.stringify([String(item._id || ''), item.fileName, item.fileType, item.fileSize, item.fileData]);
}

export function validateNoteMedia(note, previous) {
  const previousParts = parseNoteContent(previous?.content || '');
  const unchanged = new Set(previousParts.filter(part => part.raw).map(part => part.raw));
  const oldAttachments = new Set((previous?.attachments || []).map(attachmentKey));
  const inline = new Set();
  const inlineUrls = new Set();
  for (const part of parseNoteContent(note.content)) {
    if (part.type === 'text') continue;
    inlineUrls.add(part.dataUrl);
    try { inline.add(inspectDataUrl(part.dataUrl).fingerprint); }
    catch (error) {
      // Legacy videos, unsupported formats and oversized images can be retained
      // only when this exact token already belongs to the owned note.
      if (!unchanged.has(part.raw)) throw error;
    }
  }
  for (const attachment of note.attachments || []) {
    if (oldAttachments.has(attachmentKey(attachment))) continue;
    const file = inspectDataUrl(attachment.fileData, ATTACHMENT_TYPES);
    if (file.mime !== attachment.fileType.toLowerCase() || file.size !== attachment.fileSize) throw new Error('Attachment type or size does not match its data');
    if (inlineUrls.has(attachment.fileData) || inline.has(file.fingerprint)) throw new Error('A picture must be stored in content or attachments, not both');
  }
  if (Buffer.byteLength(JSON.stringify(note)) > MAX_NOTE_CONTENT_BYTES) throw new Error('Note and attachments exceed the 4 MB total limit');
}
