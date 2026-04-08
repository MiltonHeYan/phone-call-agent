# 📞 電話代行エージェント

> Claude + Twilio を活用した AI 電話エージェント。レストランやその他の店舗への電話をあなたの代わりに行います。

**Language / 语言 / 言語 / 언어 / Idioma:**
[English](README.md) · [中文](README.zh.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md)

---

## 仕組み

```
あなたが指示  →  Claude が Twilio 経由でレストランに電話
                           ↓
              レストランが電話を取る
                           ↓
         Claude が自然な返答を生成
                           ↓
         Twilio が音声で読み上げる（TTS: Polly.Zhiyu / Polly.Joanna）
                           ↓
         レストランの返答  →  Twilio が音声をテキスト変換
                           ↓
              タスク完了まで繰り返す
                           ↓
         Claude が電話を切り、通話サマリーを返す
```

## 必要条件

- [Node.js](https://nodejs.org) 18+
- [Twilio アカウント](https://console.twilio.com)（電話番号の購入が必要）
- [Anthropic API キー](https://console.anthropic.com)
- [ngrok](https://ngrok.com)（ローカル開発用 — Twilio はパブリック Webhook URL が必要）

## セットアップ

```bash
git clone https://github.com/your-username/phone-call-agent
cd phone-call-agent
npm install
cp .env.example .env
```

`.env` を編集して認証情報を入力：

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1xxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxx
SERVER_URL=https://your-ngrok-url.ngrok-free.app
API_TOKEN=                          # 下記の方法で生成
```

**安全な API トークンを生成：**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**ngrok を起動**（別ターミナルで）：
```bash
ngrok http 3000
# 生成された https URL を .env の SERVER_URL に設定
```

**サーバーを起動：**
```bash
npm start
```

## 使い方

### Claude Code スキル

`call-restaurant.md` を `~/.claude/skills/` にコピーし、Claude Code セッションで：

```
/call-restaurant
```

Claude が電話番号とタスク内容を確認し、通話全体を自動処理します。

### REST API

**電話を発信：**
```bash
curl -X POST http://localhost:3000/call \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_TOKEN" \
  -d '{
    "restaurantPhone": "+8613812345678",
    "task": "今夜7時に2名で予約したい。名前は田中",
    "language": "zh-CN"
  }'
```

**通話状態を確認：**
```bash
curl http://localhost:3000/call/<sessionId> \
  -H "Authorization: Bearer $API_TOKEN"
```

**通話履歴一覧：**
```bash
curl http://localhost:3000/calls \
  -H "Authorization: Bearer $API_TOKEN"
```

### レスポンス形式

```json
{
  "status": "completed",
  "transcript": [
    { "speaker": "agent",      "text": "こんにちは、今夜7時に2名で予約をお願いしたいのですが。" },
    { "speaker": "restaurant", "text": "かしこまりました。お名前をお聞かせください。" },
    { "speaker": "agent",      "text": "田中と申します。連絡先は090-xxxx-xxxxです。" }
  ],
  "summary": "今夜7時、2名、田中様でご予約を承りました。",
  "startTime": "2026-04-08T12:00:00.000Z"
}
```

## 設定一覧

| 変数 | 必須 | デフォルト | 説明 |
|---|---|---|---|
| `TWILIO_ACCOUNT_SID` | はい | — | Twilio アカウント SID |
| `TWILIO_AUTH_TOKEN` | はい | — | Twilio 認証トークン |
| `TWILIO_PHONE_NUMBER` | はい | — | Twilio 電話番号（E.164 形式） |
| `ANTHROPIC_API_KEY` | はい | — | Anthropic API キー |
| `SERVER_URL` | はい | — | Twilio Webhook のパブリック URL |
| `API_TOKEN` | いいえ | — | REST API 認証トークン（推奨） |
| `TWILIO_VALIDATE_WEBHOOKS` | いいえ | `true` | ユニットテスト時のみ `false` に設定 |
| `PORT` | いいえ | `3000` | サーバーポート |

## 言語対応

| 言語 | TTS 音声 | STT 言語コード |
|---|---|---|
| 中国語（普通話） | `Polly.Zhiyu` | `cmn-Hans-CN` |
| 英語 | `Polly.Joanna-Neural` | `en-US` |

リクエストボディで `"language": "zh-CN"` または `"language": "en-US"` を指定してください。相手の言語に合わせて自動切り替えも行います。

## セキュリティ

- **Twilio Webhook 署名検証** — `/twiml/*` へのリクエストはすべて HMAC-SHA1 で `X-Twilio-Signature` ヘッダーを検証。無効なリクエストは 403 を返します。
- **API 認証** — REST エンドポイントは `Authorization: Bearer <token>` が必要。`API_TOKEN` 環境変数で設定します。
- **セッション分離** — 各通話は独立したセッション ID を持ち、認証なしでは列挙できません。

> **注意:** セッションはメモリ上に保存されるため、サーバー再起動で失われます。本番環境では `sessions` Map を Redis やデータベースに置き換えてください。

## ライセンス

MIT
