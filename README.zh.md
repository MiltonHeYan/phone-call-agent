# 📞 电话代理 Agent

> 由 Claude + Twilio 驱动的 AI 电话代理，代替你给餐厅（或任何商家）打电话。

**Language / 语言 / 言語 / 언어 / Idioma:**
[English](README.md) · [中文](README.zh.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md)

---

## 工作原理

```
你告诉 Claude  →  Claude 通过 Twilio 拨打餐厅电话
                           ↓
              餐厅接听
                           ↓
         Claude 生成自然的对话回应
                           ↓
         Twilio 将回应转为语音播放（TTS：Polly.Zhiyu / Polly.Joanna）
                           ↓
         餐厅回应  →  Twilio 语音识别转文字
                           ↓
              循环直到任务完成
                           ↓
         Claude 挂断电话并返回通话摘要
```

## 前置要求

- [Node.js](https://nodejs.org) 18+
- [Twilio 账号](https://console.twilio.com)，并购买一个电话号码
- [Anthropic API Key](https://console.anthropic.com)
- [ngrok](https://ngrok.com)（本地开发用，Twilio 需要公网 Webhook 地址）

## 安装配置

```bash
git clone https://github.com/your-username/phone-call-agent
cd phone-call-agent
npm install
cp .env.example .env
```

编辑 `.env` 填入你的凭据：

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1xxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxx
SERVER_URL=https://your-ngrok-url.ngrok-free.app
API_TOKEN=                          # 见下方生成方法
```

**生成安全的 API Token：**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**启动 ngrok**（另开一个终端）：
```bash
ngrok http 3000
# 将生成的 https URL 填入 .env 的 SERVER_URL
```

**启动服务器：**
```bash
npm start
```

## 使用方式

### Claude Code Skill

将 `call-restaurant.md` 复制到 `~/.claude/skills/`，然后在任意 Claude Code 会话中输入：

```
/call-restaurant
```

Claude 会询问餐厅电话和任务描述，然后自动完成整个通话。

### REST API 直接调用

**发起通话：**
```bash
curl -X POST http://localhost:3000/call \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_TOKEN" \
  -d '{
    "restaurantPhone": "+8613812345678",
    "task": "预订今晚7点2人位，姓张，联系电话138xxxx",
    "language": "zh-CN"
  }'
```

**查询通话状态：**
```bash
curl http://localhost:3000/call/<sessionId> \
  -H "Authorization: Bearer $API_TOKEN"
```

**查看所有通话记录：**
```bash
curl http://localhost:3000/calls \
  -H "Authorization: Bearer $API_TOKEN"
```

### 返回数据格式

```json
{
  "status": "completed",
  "transcript": [
    { "speaker": "agent",      "text": "您好，我想预订今晚七点两个人的位置。" },
    { "speaker": "restaurant", "text": "好的，请问贵姓？" },
    { "speaker": "agent",      "text": "姓张，联系电话 138xxxx。" }
  ],
  "summary": "预订成功，今晚七点两人位，姓张。",
  "startTime": "2026-04-08T12:00:00.000Z"
}
```

## 配置说明

| 变量 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `TWILIO_ACCOUNT_SID` | 是 | — | Twilio 账号 SID |
| `TWILIO_AUTH_TOKEN` | 是 | — | Twilio Auth Token |
| `TWILIO_PHONE_NUMBER` | 是 | — | 你的 Twilio 电话号码（E.164 格式） |
| `ANTHROPIC_API_KEY` | 是 | — | Anthropic API Key |
| `SERVER_URL` | 是 | — | Twilio Webhook 回调的公网地址 |
| `API_TOKEN` | 否 | — | REST API 认证 Token（推荐设置） |
| `TWILIO_VALIDATE_WEBHOOKS` | 否 | `true` | 仅单元测试时设为 `false` |
| `PORT` | 否 | `3000` | 服务端口 |

## 语言支持

| 语言 | TTS 语音 | STT 语言代码 |
|---|---|---|
| 中文（普通话） | `Polly.Zhiyu` | `cmn-Hans-CN` |
| 英语 | `Polly.Joanna-Neural` | `en-US` |

请求体中传入 `"language": "zh-CN"` 或 `"language": "en-US"`。代理也会根据餐厅的语言自动切换。

## 安全机制

- **Twilio Webhook 签名验证** — 所有 `/twiml/*` 请求通过 HMAC-SHA1 验证 `X-Twilio-Signature` 头，非法请求返回 403。
- **API 认证** — REST 接口需要 `Authorization: Bearer <token>`，通过 `API_TOKEN` 环境变量配置。
- **Session 隔离** — 每次通话有独立的 Session ID，未认证时无法枚举。

> **注意：** Session 存储在内存中，服务器重启后清空。生产环境请将 `sessions` Map 替换为 Redis 或数据库。

## 许可证

MIT
