import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { readJson, text } from '@/lib/api/validation';
import { normalizeEmail } from '@/lib/email/address';
import { sendContactMessage } from '@/lib/services/contact';

export async function POST(request) {
  try {
    const body = await readJson(request);
    const name = text(body.name, 'name', { min: 1, max: 100 });
    const feedback = text(body.feedback, 'feedback', { min: 1, max: 2000 });
    const email = normalizeEmail(body.email);
    if (!email) throw new ApiError(400, 'Please enter a valid email address');
    if (!await sendContactMessage({ name, email, feedback })) {
      throw new ApiError(503, 'We could not confirm delivery. Your message is still in the form. Please try again later or email hiowtfit@gmail.com directly.');
    }
    return apiJson({ success: true, message: 'Thank you for your feedback! Your message has been sent successfully.' });
  } catch (error) { return apiError(error, 'An error occurred while sending your message. Please try again later.'); }
}
