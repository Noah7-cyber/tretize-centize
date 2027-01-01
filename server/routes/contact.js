// server/routes/contact.js
import express from 'express';
import { buildTransport, getFromAddress } from '../services/mailer.js';

const router = express.Router();

const MAIN_INBOX = process.env.MAIN_INBOX || 'inbox@example.com';
const DO_SEND = String(process.env.MAIL_SEND || 'true').toLowerCase() === 'true';

router.post('/', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!name || !email || !subject || !message) {
      return res.status(400).json({ ok: false, message: 'Please fill in all required fields.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, message: 'Please enter a valid email address.' });
    }
    if (name.length > 120 || subject.length > 200 || message.length > 5000) {
      return res.status(400).json({ ok: false, message: 'One or more fields are too long.' });
    }

    const text = [
      `Name: ${name}`,
      `Email: ${email}`,
      `Subject: ${subject}`,
      '',
      message,
    ].join('\n');

    if (DO_SEND) {
      const transporter = buildTransport();
      await transporter.sendMail({
        from: getFromAddress(),
        to: MAIN_INBOX,
        replyTo: email,
        subject: `[Website Contact] ${subject}`,
        text,
      });
    } else {
      console.log('[MAIL disabled] Contact message:', { name, email, subject });
    }

    return res.json({ ok: true, message: 'Your message has been sent. We will reply shortly.' });
  } catch (err) {
    console.error('contact POST failed:', err?.response || err);
    return res.status(500).json({
      ok: false,
      message: 'Unable to send message right now. Please try again or email us directly.',
    });
  }
});

export default router;
