# 📞 Agente de Llamadas Telefónicas

> Un agente de IA que llama a restaurantes (o cualquier negocio) en tu nombre, impulsado por Claude + Twilio.

**Language / 语言 / 言語 / 언어 / Idioma:**
[English](README.md) · [中文](README.zh.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md)

---

## Cómo Funciona

```
Tú le indicas a Claude  →  Claude llama al restaurante vía Twilio
                                    ↓
                     El restaurante contesta
                                    ↓
              Claude genera una respuesta natural
                                    ↓
         Twilio la lee en voz alta (TTS: Polly.Zhiyu / Polly.Joanna)
                                    ↓
         El restaurante responde  →  Twilio transcribe el audio
                                    ↓
                     Se repite hasta completar la tarea
                                    ↓
         Claude cuelga y devuelve un resumen de la llamada
```

## Requisitos Previos

- [Node.js](https://nodejs.org) 18+
- [Cuenta de Twilio](https://console.twilio.com) con un número de teléfono comprado
- [Clave de API de Anthropic](https://console.anthropic.com)
- [ngrok](https://ngrok.com)（para desarrollo local — Twilio necesita una URL pública de Webhook）

## Instalación

```bash
git clone https://github.com/your-username/phone-call-agent
cd phone-call-agent
npm install
cp .env.example .env
```

Edita `.env` e ingresa tus credenciales：

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1xxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxx
SERVER_URL=https://your-ngrok-url.ngrok-free.app
API_TOKEN=                          # genera uno (ver más abajo)
```

**Generar un token de API seguro：**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Iniciar ngrok**（en una terminal separada）：
```bash
ngrok http 3000
# Copia la URL https generada en SERVER_URL de tu .env
```

**Iniciar el servidor：**
```bash
npm start
```

## Uso

### Skill para Claude Code

Copia `call-restaurant.md` a `~/.claude/skills/` y en cualquier sesión de Claude Code escribe：

```
/call-restaurant
```

Claude preguntará el número de teléfono y la tarea, y gestionará toda la llamada automáticamente.

### API REST

**Iniciar una llamada：**
```bash
curl -X POST http://localhost:3000/call \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_TOKEN" \
  -d '{
    "restaurantPhone": "+8613812345678",
    "task": "Reservar una mesa para 2 personas a las 7pm de hoy, nombre: García",
    "language": "zh-CN"
  }'
```

**Consultar el estado de la llamada：**
```bash
curl http://localhost:3000/call/<sessionId> \
  -H "Authorization: Bearer $API_TOKEN"
```

**Listar todas las llamadas：**
```bash
curl http://localhost:3000/calls \
  -H "Authorization: Bearer $API_TOKEN"
```

### Formato de Respuesta

```json
{
  "status": "completed",
  "transcript": [
    { "speaker": "agent",      "text": "Hola, me gustaría reservar una mesa para 2 personas a las 7pm de hoy." },
    { "speaker": "restaurant", "text": "Por supuesto, ¿a qué nombre?" },
    { "speaker": "agent",      "text": "García. El teléfono de contacto es 138xxxx." }
  ],
  "summary": "Reserva confirmada para 2 personas a las 7pm a nombre de García.",
  "startTime": "2026-04-08T12:00:00.000Z"
}
```

## Configuración

| Variable | Obligatoria | Valor por defecto | Descripción |
|---|---|---|---|
| `TWILIO_ACCOUNT_SID` | Sí | — | SID de cuenta Twilio |
| `TWILIO_AUTH_TOKEN` | Sí | — | Token de autenticación Twilio |
| `TWILIO_PHONE_NUMBER` | Sí | — | Tu número Twilio (formato E.164) |
| `ANTHROPIC_API_KEY` | Sí | — | Clave de API de Anthropic |
| `SERVER_URL` | Sí | — | URL pública para los Webhooks de Twilio |
| `API_TOKEN` | No | — | Token Bearer para la API REST (recomendado) |
| `TWILIO_VALIDATE_WEBHOOKS` | No | `true` | Establece `false` solo para pruebas unitarias |
| `PORT` | No | `3000` | Puerto del servidor |

## Soporte de Idiomas

| Idioma | Voz TTS | Código STT |
|---|---|---|
| Chino (Mandarín) | `Polly.Zhiyu` | `cmn-Hans-CN` |
| Inglés | `Polly.Joanna-Neural` | `en-US` |

Pasa `"language": "zh-CN"` o `"language": "en-US"` en el cuerpo de la solicitud. El agente también cambia de idioma automáticamente según cómo responda el restaurante.

## Seguridad

- **Validación de firma Twilio** — Todas las peticiones a `/twiml/*` se verifican mediante HMAC-SHA1 usando el encabezado `X-Twilio-Signature`. Las solicitudes inválidas reciben un 403.
- **Autenticación de API** — Los endpoints REST requieren `Authorization: Bearer <token>`, configurado con la variable `API_TOKEN`.
- **Aislamiento de sesiones** — Cada llamada tiene su propio ID de sesión y no es enumerable sin autenticación.

> **Nota:** Las sesiones se almacenan en memoria y se pierden al reiniciar el servidor. Para producción, sustituye el Map `sessions` por Redis o una base de datos.

## Licencia

MIT
