import { Buffer } from 'node:buffer'
import { env } from 'node:process'

export type Channel = 'sms' | 'whatsapp' | 'email'
export type Delivery = { outcome: 'accepted'; providerId: string } | { outcome: 'rejected' | 'unknown' }
type Message = { id: string; recipient: string; business: string; location: string; ticket: number }
type Provider = {
  name: 'twilio' | 'whatsapp_cloud' | 'resend'
  send: (message: Message) => Promise<Delivery>
}

function setting(name: string) {
  return env[name]?.trim() || undefined
}

function turnText(message: Message) {
  return message.business + ': It’s your turn! Please head to the counter at ' + message.location + ' (ticket #' + message.ticket + ').'
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

async function deliver(
  url: string, options: RequestInit, reference: (payload: Record<string, unknown>) => unknown,
): Promise<Delivery> {
  try {
    const response = await fetch(url, { ...options, method: 'POST', signal: AbortSignal.timeout(10000), redirect: 'error' })
    if (!response.ok) {
      const definitiveRejection = response.status >= 400 && response.status < 500 && ![408,409,499].includes(response.status)
      await response.body?.cancel().catch(() => undefined)
      return { outcome: definitiveRejection ? 'rejected' : 'unknown' }
    }
    const payload = object(await response.json())
    const id = reference(payload)
    if (payload.status === 'failed' || payload.status === 'undelivered') return { outcome: 'rejected' }
    return typeof id === 'string' && id.trim()
      ? { outcome: 'accepted', providerId: id.slice(0,200) }
      : { outcome: 'unknown' }
  } catch {
    // A timeout or broken connection can happen after the provider accepts the request.
    return { outcome: 'unknown' }
  }
}

function twilio(channel: 'sms' | 'whatsapp'): Provider | undefined {
  const account = setting('TWILIO_ACCOUNT_SID')
  const token = setting('TWILIO_AUTH_TOKEN')
  const sender = channel === 'sms' ? setting('TWILIO_FROM_NUMBER') : setting('TWILIO_WHATSAPP_FROM')
  const contentSid = channel === 'whatsapp' ? setting('TWILIO_WHATSAPP_CONTENT_SID') : undefined
  if (!account || !token || !sender) return undefined

  return {
    name: 'twilio',
    send(message) {
      const to = channel === 'whatsapp' ? 'whatsapp:' + message.recipient : message.recipient
      const from = channel === 'whatsapp' ? 'whatsapp:' + sender.replace(/^whatsapp:/i, '') : sender
      const body = new URLSearchParams({ To: to, From: from })
      if (contentSid) {
        body.set('ContentSid', contentSid)
        body.set('ContentVariables', JSON.stringify({ 1: message.business, 2: String(message.ticket), 3: message.location }))
      } else {
        body.set('Body', turnText(message))
      }
      return deliver('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(account) + '/Messages.json', {
        headers: { Authorization: 'Basic ' + Buffer.from(account + ':' + token).toString('base64') },
        body,
      }, payload => payload.sid)
    },
  }
}

function whatsappCloud(): Provider | undefined {
  const token = setting('WHATSAPP_API_TOKEN')
  const phoneId = setting('WHATSAPP_PHONE_ID')
  const template = setting('WHATSAPP_TEMPLATE_NAME')
  const language = setting('WHATSAPP_TEMPLATE_LANGUAGE') ?? 'en_US'
  const configuredVersion = setting('WHATSAPP_GRAPH_VERSION')
  const version = configuredVersion && /^v\d+\.\d+$/.test(configuredVersion) ? configuredVersion : 'v23.0'
  if (!token || !phoneId) return undefined

  return {
    name: 'whatsapp_cloud',
    send(message) {
      const content = template ? {
        type: 'template',
        template: {
          name: template, language: { code: language },
          components: [{ type: 'body', parameters: [message.business, String(message.ticket), message.location]
            .map(value => ({ type: 'text', text: value })) }],
        },
      } : { type: 'text', text: { body: turnText(message) } }
      return deliver('https://graph.facebook.com/' + version + '/' + encodeURIComponent(phoneId) + '/messages', {
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: message.recipient.slice(1), ...content }),
      }, payload => object(Array.isArray(payload.messages) ? payload.messages[0] : null).id)
    },
  }
}

function resend(): Provider | undefined {
  const token = setting('RESEND_API_KEY')
  const from = setting('RESEND_FROM_EMAIL')
  if (!token || !from) return undefined
  return {
    name: 'resend',
    send(message) {
      return deliver('https://api.resend.com/emails', {
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Idempotency-Key': message.id },
        body: JSON.stringify({
          from, to: [message.recipient], subject: 'It’s your turn at ' + message.business.replace(/[\r\n]/g, ' '), text: turnText(message),
        }),
      }, payload => payload.id)
    },
  }
}

export function notificationProvider(channel: Channel, dryRun: boolean) {
  if (dryRun || setting('NOTIFY_DRY_RUN')?.toLowerCase() === 'true') return undefined
  if (channel === 'sms') return twilio('sms')
  if (channel === 'whatsapp') return whatsappCloud() ?? twilio('whatsapp')
  return resend()
}
