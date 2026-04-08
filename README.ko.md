# 📞 전화 대행 에이전트

> Claude + Twilio 기반의 AI 전화 에이전트. 식당이나 기타 업체에 대신 전화를 걸어 드립니다.

**Language / 语言 / 言語 / 언어 / Idioma:**
[English](README.md) · [中文](README.zh.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md)

---

## 작동 방식

```
사용자가 지시  →  Claude가 Twilio를 통해 식당에 전화
                           ↓
              식당이 전화를 받음
                           ↓
         Claude가 자연스러운 응답 생성
                           ↓
         Twilio가 음성으로 읽어줌 (TTS: Polly.Zhiyu / Polly.Joanna)
                           ↓
         식당 응답  →  Twilio가 음성을 텍스트로 변환
                           ↓
              작업 완료까지 반복
                           ↓
         Claude가 전화를 끊고 통화 요약 반환
```

## 사전 요구 사항

- [Node.js](https://nodejs.org) 18+
- [Twilio 계정](https://console.twilio.com)（전화번호 구매 필요）
- [Anthropic API 키](https://console.anthropic.com)
- [ngrok](https://ngrok.com)（로컬 개발용 — Twilio는 공개 Webhook URL 필요）

## 설치 및 설정

```bash
git clone https://github.com/your-username/phone-call-agent
cd phone-call-agent
npm install
cp .env.example .env
```

`.env` 파일을 편집하여 인증 정보 입력：

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1xxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxx
SERVER_URL=https://your-ngrok-url.ngrok-free.app
API_TOKEN=                          # 아래 방법으로 생성
```

**안전한 API 토큰 생성：**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**ngrok 실행**（별도 터미널에서）：
```bash
ngrok http 3000
# 생성된 https URL을 .env의 SERVER_URL에 입력
```

**서버 시작：**
```bash
npm start
```

## 사용 방법

### Claude Code 스킬

`call-restaurant.md`를 `~/.claude/skills/`에 복사한 후 Claude Code 세션에서：

```
/call-restaurant
```

Claude가 전화번호와 작업 내용을 확인하고 전체 통화를 자동으로 처리합니다.

### REST API

**전화 발신：**
```bash
curl -X POST http://localhost:3000/call \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_TOKEN" \
  -d '{
    "restaurantPhone": "+8613812345678",
    "task": "오늘 저녁 7시에 2명 예약하고 싶어요. 이름은 김민준",
    "language": "zh-CN"
  }'
```

**통화 상태 조회：**
```bash
curl http://localhost:3000/call/<sessionId> \
  -H "Authorization: Bearer $API_TOKEN"
```

**전체 통화 목록：**
```bash
curl http://localhost:3000/calls \
  -H "Authorization: Bearer $API_TOKEN"
```

### 응답 형식

```json
{
  "status": "completed",
  "transcript": [
    { "speaker": "agent",      "text": "안녕하세요, 오늘 저녁 7시에 2명 예약하고 싶은데요." },
    { "speaker": "restaurant", "text": "네, 성함을 말씀해 주시겠어요?" },
    { "speaker": "agent",      "text": "김민준이고요, 연락처는 010-xxxx-xxxx입니다." }
  ],
  "summary": "오늘 저녁 7시 2인, 김민준 이름으로 예약 완료되었습니다.",
  "startTime": "2026-04-08T12:00:00.000Z"
}
```

## 환경 변수 설정

| 변수 | 필수 | 기본값 | 설명 |
|---|---|---|---|
| `TWILIO_ACCOUNT_SID` | 예 | — | Twilio 계정 SID |
| `TWILIO_AUTH_TOKEN` | 예 | — | Twilio 인증 토큰 |
| `TWILIO_PHONE_NUMBER` | 예 | — | Twilio 전화번호 (E.164 형식) |
| `ANTHROPIC_API_KEY` | 예 | — | Anthropic API 키 |
| `SERVER_URL` | 예 | — | Twilio Webhook 공개 URL |
| `API_TOKEN` | 아니오 | — | REST API 인증 토큰 (권장) |
| `TWILIO_VALIDATE_WEBHOOKS` | 아니오 | `true` | 단위 테스트 시에만 `false` 설정 |
| `PORT` | 아니오 | `3000` | 서버 포트 |

## 언어 지원

| 언어 | TTS 음성 | STT 언어 코드 |
|---|---|---|
| 중국어 (표준어) | `Polly.Zhiyu` | `cmn-Hans-CN` |
| 영어 | `Polly.Joanna-Neural` | `en-US` |

요청 본문에 `"language": "zh-CN"` 또는 `"language": "en-US"`를 전달하세요. 상대방의 언어에 따라 자동으로 전환되기도 합니다.

## 보안

- **Twilio Webhook 서명 검증** — `/twiml/*`의 모든 요청은 HMAC-SHA1로 `X-Twilio-Signature` 헤더를 검증하며, 유효하지 않은 요청은 403을 반환합니다.
- **API 인증** — REST 엔드포인트는 `Authorization: Bearer <token>`이 필요하며 `API_TOKEN` 환경 변수로 설정합니다.
- **세션 격리** — 각 통화는 고유한 세션 ID를 가지며, 인증 없이는 열거할 수 없습니다.

> **참고:** 세션은 메모리에 저장되므로 서버 재시작 시 사라집니다. 프로덕션 환경에서는 `sessions` Map을 Redis 또는 데이터베이스로 교체하세요.

## 라이선스

MIT
