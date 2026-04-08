require('dotenv').config();
const express = require('express');
const twilio = require('twilio');
const Anthropic = require('@anthropic-ai/sdk');

const app = express();
app.set('trust proxy', 1); // Required for correct URL reconstruction behind ngrok/proxies
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

// In-memory session store — sessions are lost on restart.
// For production, replace with Redis or a database.
const sessions = new Map();

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

function getTTSVoice(language) {
  return language === 'zh-CN' ? 'Polly.Zhiyu' : 'Polly.Joanna-Neural';
}

function getSTTLanguage(language) {
  return language === 'zh-CN' ? 'cmn-Hans-CN' : 'en-US';
}

// ─── SECURITY MIDDLEWARE ───────────────────────────────────────────────────────

/**
 * Validates that incoming requests to /twiml/* actually come from Twilio,
 * using the X-Twilio-Signature header and HMAC-SHA1 verification.
 * Set TWILIO_VALIDATE_WEBHOOKS=false to skip during local unit tests.
 */
function validateTwilioWebhook(req, res, next) {
  if (process.env.TWILIO_VALIDATE_WEBHOOKS === 'false') return next();

  const signature = req.headers['x-twilio-signature'];
  if (!signature) {
    console.warn('[security] Missing X-Twilio-Signature header');
    return res.status(403).send('Forbidden');
  }

  const url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
  const isValid = twilio.validateRequest(
    process.env.TWILIO_AUTH_TOKEN,
    signature,
    url,
    req.body
  );

  if (!isValid) {
    console.warn(`[security] Invalid Twilio signature — url: ${url}`);
    return res.status(403).send('Forbidden');
  }

  next();
}

/**
 * Protects the REST API with a Bearer token.
 * Set API_TOKEN in .env. Leave unset to run without auth (not recommended in production).
 */
function requireAuth(req, res, next) {
  const token = process.env.API_TOKEN;
  if (!token) return next(); // No token configured → open access (dev convenience)

  const auth = req.headers.authorization;
  if (!auth || auth !== `Bearer ${token}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// Apply Twilio validation to all webhook routes
app.use('/twiml', validateTwilioWebhook);

// ─── REST API ──────────────────────────────────────────────────────────────────

// POST /call  Initiate an outbound call
app.post('/call', requireAuth, async (req, res) => {
  const { restaurantPhone, task, context, language = 'zh-CN' } = req.body;

  if (!restaurantPhone || !task) {
    return res.status(400).json({ error: 'restaurantPhone and task are required' });
  }

  const sessionId = generateId();
  sessions.set(sessionId, {
    task,
    context: context || '',
    language,
    history: [],
    transcript: [],
    status: 'calling',
    startTime: new Date().toISOString(),
  });

  try {
    const call = await twilioClient.calls.create({
      to: restaurantPhone,
      from: process.env.TWILIO_PHONE_NUMBER,
      url: `${process.env.SERVER_URL}/twiml/answer?sid=${sessionId}`,
      statusCallback: `${process.env.SERVER_URL}/twiml/status?sid=${sessionId}`,
      statusCallbackEvent: ['answered', 'completed'],
    });

    sessions.get(sessionId).callSid = call.sid;
    console.log(`[${sessionId}] Call initiated → ${restaurantPhone} | SID: ${call.sid}`);
    res.json({ sessionId, callSid: call.sid, status: 'calling' });
  } catch (err) {
    sessions.delete(sessionId);
    console.error('Failed to initiate call:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /call/:sessionId  Poll status + transcript
app.get('/call/:sessionId', requireAuth, (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  res.json({
    status: session.status,
    transcript: session.transcript,
    summary: session.summary || null,
    startTime: session.startTime,
  });
});

// GET /calls  List all sessions
app.get('/calls', requireAuth, (req, res) => {
  const list = [...sessions.entries()].map(([id, s]) => ({
    sessionId: id,
    task: s.task,
    status: s.status,
    startTime: s.startTime,
    summary: s.summary || null,
  }));
  res.json(list.reverse());
});

// ─── TWIML WEBHOOKS ────────────────────────────────────────────────────────────

// Called when restaurant picks up
app.post('/twiml/answer', async (req, res) => {
  const sessionId = req.query.sid;
  const session = sessions.get(sessionId);
  const twiml = new twilio.twiml.VoiceResponse();

  if (!session) {
    twiml.say('System error. Goodbye.');
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }

  session.status = 'in-progress';
  console.log(`[${sessionId}] Call answered, generating opening...`);

  const { text, endCall } = await getAgentResponse(session, null);
  session.transcript.push({ speaker: 'agent', text });

  if (endCall) {
    twiml.say({ voice: getTTSVoice(session.language) }, text);
    twiml.hangup();
    session.status = 'completed';
    generateSummary(session);
  } else {
    const gather = twiml.gather({
      input: 'speech',
      timeout: 8,
      speechTimeout: 'auto',
      action: `/twiml/gather?sid=${sessionId}`,
      method: 'POST',
      language: getSTTLanguage(session.language),
    });
    gather.say({ voice: getTTSVoice(session.language) }, text);
    twiml.redirect({ method: 'POST' }, `/twiml/gather?sid=${sessionId}&noSpeech=1`);
  }

  res.type('text/xml').send(twiml.toString());
});

// Called after each speech turn
app.post('/twiml/gather', async (req, res) => {
  const sessionId = req.query.sid;
  const session = sessions.get(sessionId);
  const twiml = new twilio.twiml.VoiceResponse();

  if (!session) {
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }

  const speechResult = req.body.SpeechResult;
  const noSpeech = req.query.noSpeech === '1';

  if (speechResult) {
    session.transcript.push({ speaker: 'restaurant', text: speechResult });
    console.log(`[${sessionId}] Restaurant: ${speechResult}`);
  }

  const { text, endCall } = await getAgentResponse(session, noSpeech ? null : speechResult);
  session.transcript.push({ speaker: 'agent', text });
  console.log(`[${sessionId}] Agent: ${text}${endCall ? ' [END]' : ''}`);

  if (endCall) {
    twiml.say({ voice: getTTSVoice(session.language) }, text);
    twiml.hangup();
    session.status = 'completed';
    generateSummary(session);
  } else {
    const gather = twiml.gather({
      input: 'speech',
      timeout: 8,
      speechTimeout: 'auto',
      action: `/twiml/gather?sid=${sessionId}`,
      method: 'POST',
      language: getSTTLanguage(session.language),
    });
    gather.say({ voice: getTTSVoice(session.language) }, text);
    twiml.redirect({ method: 'POST' }, `/twiml/gather?sid=${sessionId}&noSpeech=1`);
  }

  res.type('text/xml').send(twiml.toString());
});

// Twilio call status webhook
app.post('/twiml/status', (req, res) => {
  const sessionId = req.query.sid;
  const session = sessions.get(sessionId);
  if (session && req.body.CallStatus === 'completed' && session.status !== 'completed') {
    session.status = 'completed';
    if (!session.summary) generateSummary(session);
    console.log(`[${sessionId}] Call completed`);
  }
  res.sendStatus(200);
});

// ─── CLAUDE LOGIC ──────────────────────────────────────────────────────────────

async function getAgentResponse(session, restaurantSpeech) {
  const isOpening = session.history.length === 0;

  const systemPrompt = `你是一个专业的AI电话代理，代替用户给餐厅打电话完成指定任务。

任务: ${session.task}
${session.context ? `补充信息: ${session.context}` : ''}

行为准则:
- 每次回应保持简洁（1-3句话），符合电话对话习惯
- 礼貌、专业、自然
- 专注于完成任务，不要偏离主题
- 任务完成、或对方无法完成任务时，在回应末尾加 [结束通话]
- 根据对方语言自动切换（中文或英文）
- 除非被直接追问，不主动透露是AI`;

  const messages = [...session.history];

  if (isOpening) {
    messages.push({ role: 'user', content: '电话已接通，请开始对话。' });
  } else if (restaurantSpeech) {
    messages.push({ role: 'user', content: `餐厅说: "${restaurantSpeech}"` });
  } else {
    messages.push({ role: 'user', content: '对方没有回应或听不清楚，请礼貌地重复或结束通话。' });
  }

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 200,
    system: systemPrompt,
    messages,
  });

  const raw = response.content[0].text;
  const endCall = /\[结束通话\]|\[END_CALL\]/i.test(raw);
  const text = raw.replace(/\[结束通话\]|\[END_CALL\]/gi, '').trim();

  session.history = messages;
  session.history.push({ role: 'assistant', content: text });

  return { text, endCall };
}

async function generateSummary(session) {
  try {
    const lines = session.transcript
      .map(t => `${t.speaker === 'agent' ? 'AI' : '餐厅'}: ${t.text}`)
      .join('\n');

    const response = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 200,
      messages: [{
        role: 'user',
        content: `请用2-3句话总结这次电话的结果。\n任务: ${session.task}\n\n通话记录:\n${lines}`,
      }],
    });
    session.summary = response.content[0].text;
    console.log(`[summary] ${session.summary}`);
  } catch {
    session.summary = '通话已完成。';
  }
}

// ─── START ─────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`📞 电话代理服务器已启动: http://localhost:${PORT}`);
  console.log(`   POST /call          发起通话`);
  console.log(`   GET  /call/:id      查询通话状态`);
  console.log(`   GET  /calls         所有通话记录`);
  if (!process.env.API_TOKEN) {
    console.warn('⚠️  API_TOKEN 未设置，REST API 无需认证（仅适合本地开发）');
  }
  if (process.env.TWILIO_VALIDATE_WEBHOOKS === 'false') {
    console.warn('⚠️  Twilio Webhook 签名验证已关闭');
  }
});
