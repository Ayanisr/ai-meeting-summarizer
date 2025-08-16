require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const nodemailer = require('nodemailer');

const app = express();

// Enhanced CORS configuration
app.use(cors({
  origin: ['http://localhost', 'http://127.0.0.1'],
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}));

app.use(express.json({ limit: '3mb' }));

const PORT = process.env.PORT || 5000;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-3.5-turbo'; // Fixed model name

if (!OPENAI_KEY) {
  console.warn('Warning: OPENAI_API_KEY not set. Summarization will fail until you set it.');
}

// Test endpoint
app.get('/api/test', (req, res) => {
  res.json({ status: 'API is working' });
});

// Summarize endpoint
app.post('/api/summarize', async (req, res) => {
  try {
    const { transcript, prompt } = req.body;
    if (!transcript || !prompt) return res.status(400).json({ error: 'Transcript and prompt are required' });

    const systemMessage = {
      role: 'system',
      content: 'You are a helpful summarization assistant. Produce clear, concise, structured summaries.'
    };

    const userMessage = {
      role: 'user',
      content: `Instruction: ${prompt}\n\nTranscript:\n${transcript}`
    };

    const payload = {
      model: OPENAI_MODEL,
      messages: [systemMessage, userMessage],
      max_tokens: 800,
      temperature: 0.2
    };

    const response = await axios.post('https://api.openai.com/v1/chat/completions', payload, {
      headers: {
        'Authorization': `Bearer ${OPENAI_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    const aiText = response.data?.choices?.[0]?.message?.content;
    if (!aiText) return res.status(500).json({ error: 'No summary returned from AI' });

    res.json({ summary: aiText });
  } catch (err) {
    console.error('Summarization error:', err?.response?.data || err.message);
    res.status(500).json({ 
      error: 'Summarization failed',
      details: err.message 
    });
  }
});

// Email sending endpoint
app.post('/api/send', async (req, res) => {
  try {
    const { summary, recipients, subject } = req.body;
    if (!summary || !recipients) return res.status(400).json({ error: 'Summary and recipients are required' });

    // Basic email validation
    const emailList = recipients.split(',').map(e => e.trim());
    const invalidEmails = emailList.filter(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    if (invalidEmails.length > 0) {
      return res.status(400).json({ error: 'Invalid email addresses', invalidEmails });
    }

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: (process.env.SMTP_SECURE === 'true'),
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    const info = await transporter.sendMail({
      from: process.env.FROM_EMAIL,
      to: emailList,
      subject: subject || 'Meeting summary',
      text: summary.replace(/<[^>]*>?/gm, ''),
      html: `<pre style="font-family:inherit;white-space:pre-wrap">${summary}</pre>`
    });

    res.json({ ok: true, info });
  } catch (err) {
    console.error('Email error:', err.message);
    res.status(500).json({ 
      error: 'Email sending failed',
      details: err.message 
    });
  }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));