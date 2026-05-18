import express from 'express';
import { sendContactNotification } from '../lib/emailService.js';
import { contactLimiter } from '../middleware/rateLimiter.js';
import logger from '../lib/logger.js';

const router = express.Router();

router.post('/', contactLimiter, async (req, res) => {
  const { name, company, email, phone, message, productInterest } = req.body;
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'name, email, and message are required' });
  }

  // Email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address' });
  }

  // Input length limits
  if (name.length > 200) {
    return res.status(400).json({ error: 'Name must be 200 characters or fewer' });
  }
  if (message.length > 5000) {
    return res.status(400).json({ error: 'Message must be 5000 characters or fewer' });
  }

  try {
    await sendContactNotification({ name, company, email, phone, message, productInterest });
    res.json({ message: 'Enquiry received. We will be in touch shortly.' });
  } catch (err) {
    logger.error({ err }, 'Contact form error');
    res.status(500).json({ error: 'Failed to send enquiry. Please try again.' });
  }
});

export default router;
