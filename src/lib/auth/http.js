export { apiJson as authJson, apiError as authError } from '../api/http.js';
export { normalizeEmail } from '../email/address.js';

export function validPassword(value, minimum = 6) {
  return typeof value === 'string' && value.length >= minimum && Buffer.byteLength(value) <= 72;
}

export function publicUser(user) {
  return {
    id: user._id.toString(), email: user.email, name: user.name,
    username: user.username, profilePicture: user.profilePicture || '',
  };
}
