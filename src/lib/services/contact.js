import { sendEmail } from '../email/sendEmail.js';

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

export async function sendContactMessage({ name, email, feedback }) {
    // Prepare email content
    const subject = `HiwotFit Contact Form: Message from ${name}`;
    
    const textContent = `
New contact form submission from HiwotFit App:

Name: ${name}
Email: ${email}
Timestamp: ${new Date().toLocaleString()}

Message:
${feedback}

---
This message was sent through the HiwotFit contact form.
You can reply directly to this email to respond to the user.
    `.trim();

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #e38e0f, #f4a261); padding: 20px; border-radius: 10px 10px 0 0;">
          <h2 style="color: white; margin: 0; text-align: center;">HiwotFit Contact Form</h2>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; border: 1px solid #e9ecef;">
          <h3 style="color: #333; margin-top: 0;">New Message Received</h3>
          
          <div style="background: white; padding: 15px; border-radius: 5px; margin: 15px 0;">
            <p style="margin: 5px 0;"><strong>From:</strong> ${escapeHtml(name)}</p>
            <p style="margin: 5px 0;"><strong>Email:</strong> <a href="mailto:${escapeHtml(email)}" style="color: #e38e0f;">${escapeHtml(email)}</a></p>
            <p style="margin: 5px 0;"><strong>Sent:</strong> ${new Date().toLocaleString()}</p>
          </div>
          
          <div style="background: white; padding: 15px; border-radius: 5px; margin: 15px 0;">
            <h4 style="color: #333; margin-top: 0;">Message:</h4>
            <p style="line-height: 1.6; color: #555; white-space: pre-wrap;">${escapeHtml(feedback)}</p>
          </div>
          
          <div style="background: #e3f2fd; padding: 10px; border-radius: 5px; margin-top: 20px;">
            <p style="margin: 0; font-size: 14px; color: #666;">
              💡 <strong>Tip:</strong> You can reply directly to this email to respond to ${escapeHtml(name)}.
            </p>
          </div>
        </div>
        
        <div style="background: #333; color: white; padding: 15px; border-radius: 0 0 10px 10px; text-align: center;">
          <p style="margin: 0; font-size: 12px;">
            This message was sent through the HiwotFit contact form.<br>
            <strong>HiwotFit</strong> - Transform Your Fitness Journey
          </p>
        </div>
      </div>
    `;


  return sendEmail({ to: 'hiowtfit@gmail.com', subject, text: textContent, html: htmlContent, replyTo: email });
}
