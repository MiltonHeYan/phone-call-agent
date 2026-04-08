# 📞 Phone Call Agent

> An AI-powered phone agent that calls restaurants (or any business) on your behalf, powered by Claude + Twilio.

**Language / 语言 / 言語 / 언어 / Idioma:**
[English](README.md) · [中文](README.zh.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md)

---

## How It Works

```
You tell Claude  →  Claude calls the restaurant via Twilio
                           ↓
              Restaurant picks up
                           ↓
         Claude generates a natural response
                           ↓
         Twilio reads it aloud (TTS: Polly.Zhiyu / Polly.Joanna)
                           ↓
         Restaurant replies  →  Twilio transcribes speech
                           ↓
              Loop until task is complete
                           ↓
         Claude hangs up and returns a summary
```

## Prerequisites

- [Node.js](https://nodejs.org) 18+
- [Twilio account](https://console.twilio.com) with a purchased phone number
- [Anthropic API key](https://console.anthropic.com)
- [ngrok](https://ngrok.com) (for local development — Twilio needs a public webhook URL)

## Setup

```bash
git clone https://github.com/your-username/phone-call-agent
cd phone-call-agent
npm install
cp .env.example .env
```

Edit `.env` and fill in your credentials:

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1xxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxx
SERVER_URL=https://your-ngrok-url.ngrok-free.app
API_TOKEN=                          # generate one (see below)
```

**Generate a secure API token:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Start ngrok** (in a separate terminal):
```bash
ngrok http 3000
# Copy the https URL into SERVER_URL in your .env
```

**Start the server:**
```bash
npm start
```

## Usage

### Claude Code skill

Install the skill by copying `call-restaurant.md` to `~/.claude/skills/`, then in any Claude Code session:

```
/call-restaurant
```

Claude will ask for the restaurant's phone number and your task, then handle the entire call.

### REST API

**Initiate a call:**
```bash
curl -X POST http://localhost:3000/call \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_TOKEN" \
  -d '{
    "restaurantPhone": "+8613812345678",
    "task": "Reserve a table for 2 at 7pm tonight, name: Zhang",
    "language": "zh-CN"
  }'
```

**Poll call status:**
```bash
curl http://localhost:3000/call/<sessionId> \
  -H "Authorization: Bearer $API_TOKEN"
```

**List all calls:**
```bash
curl http://localhost:3000/calls \
  -H "Authorization: Bearer $API_TOKEN"
```

### Response format

```json
{
  "status": "completed",
  "transcript": [
    { "speaker": "agent",      "text": "Hello, I'd like to reserve a table for 2 at 7pm tonight." },
    { "speaker": "restaurant", "text": "Sure, what name please?" },
    { "speaker": "agent",      "text": "Zhang. And a callback number is 138xxxx." }
  ],
  "summary": "Reservation confirmed for 2 people at 7pm under the name Zhang.",
  "startTime": "2026-04-08T12:00:00.000Z"
}
```

## Configuration

| Variable | Required | Default | Description |
|---|---|---|---|
| `TWILIO_ACCOUNT_SID` | Yes | — | Twilio Account SID |
| `TWILIO_AUTH_TOKEN` | Yes | — | Twilio Auth Token |
| `TWILIO_PHONE_NUMBER` | Yes | — | Your Twilio phone number (E.164) |
| `ANTHROPIC_API_KEY` | Yes | — | Anthropic API key |
| `SERVER_URL` | Yes | — | Public URL for Twilio webhooks |
| `API_TOKEN` | No | — | Bearer token for REST API (recommended) |
| `TWILIO_VALIDATE_WEBHOOKS` | No | `true` | Set to `false` only for unit tests |
| `PORT` | No | `3000` | Server port |

## Language Support

| Language | TTS Voice | STT Code |
|---|---|---|
| Chinese (Mandarin) | `Polly.Zhiyu` | `cmn-Hans-CN` |
| English | `Polly.Joanna-Neural` | `en-US` |

Pass `"language": "zh-CN"` or `"language": "en-US"` in the request body. The agent will also auto-switch language based on how the restaurant responds.

## Security

- **Twilio webhook validation** — All `/twiml/*` requests are verified using HMAC-SHA1 signature (`X-Twilio-Signature`). Requests with missing or invalid signatures are rejected with 403.
- **API authentication** — REST endpoints require `Authorization: Bearer <token>`. Set `API_TOKEN` in your environment.
- **Session isolation** — Each call has its own session ID; sessions are not enumerable without auth.

> **Note:** Sessions are stored in memory and are lost on server restart. For production use, replace the `sessions` Map with Redis or a database.

## License

MIT
