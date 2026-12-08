import { env } from 'node:process'
import { createClient } from '@supabase/supabase-js'
import { notificationProvider, type Channel } from '../server/notificationProviders'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const keyPattern = /^[a-z0-9._:-]{1,128}$/i
const maximumBodyBytes = 4096

type Input = { business_id: string; entry_id: string; channel: Channel; dry_run?: boolean }
type State = 'reserved' | 'mocked' | 'accepted' | 'rejected' | 'unknown'
type Reservation =
  | { state: State; id: string; replayed: true }
  | { state: 'mocked'; id: string; replayed: false }
  | { state: 'reserved'; id: string; replayed: false; recipient: string; business: string; location: string; ticket: number }
  | { state: 'invalid' | 'not_found' | 'insufficient_credits' | 'invalid_recipient' | 'entry_closed' }

function json(status: number, value: Record<string, unknown>, headers?: Record<string, string>) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

function parseInput(value: unknown): Input | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { business_id, entry_id, channel, dry_run } = value as Partial<Input>
  if (typeof business_id !== 'string' || !uuid.test(business_id) ||
    typeof entry_id !== 'string' || !uuid.test(entry_id) ||
    (channel !== 'sms' && channel !== 'whatsapp' && channel !== 'email') ||
    (dry_run !== undefined && typeof dry_run !== 'boolean')) return undefined
  return { business_id, entry_id, channel, dry_run }
}

async function readInput(request: Request): Promise<Input | Response> {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return json(415, { error: 'json_required' })
  }
  if (Number(request.headers.get('content-length')) > maximumBodyBytes) return json(413, { error: 'payload_too_large' })
  const reader = request.body?.getReader()
  if (!reader) return json(400, { error: 'invalid_body' })
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = ''
  let size = 0
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > maximumBodyBytes) {
        await reader.cancel().catch(() => undefined)
        return json(413, { error: 'payload_too_large' })
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    const input = parseInput(JSON.parse(text + decoder.decode()))
    return input ?? json(400, { error: 'invalid_business_entry_or_channel' })
  } catch {
    return json(400, { error: 'invalid_body' })
  } finally {
    reader.releaseLock()
  }
}

const statusForState: Record<State, number> = { reserved: 202, mocked: 200, accepted: 200, rejected: 502, unknown: 202 }

async function notify(request: Request) {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' })
  const token = /^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  if (!token) return json(401, { error: 'authentication_required' })

  const input = await readInput(request)
  if (input instanceof Response) return input
  const key = request.headers.get('idempotency-key') ?? 'default'
  if (!keyPattern.test(key)) return json(400, { error: 'invalid_idempotency_key' })
  const url = env.SUPABASE_URL?.trim() || env.VITE_SUPABASE_URL?.trim()
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !serviceKey) return json(503, { error: 'notification_service_unavailable' })

  try {
    const client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: (input, init) => {
          const timeout = AbortSignal.timeout(8000)
          return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([timeout, init.signal]) : timeout })
        },
      },
    })
    const { data: auth, error: authError } = await client.auth.getUser(token)
    if (authError && (!authError.status || authError.status >= 500)) {
      return json(503, { error: 'authentication_service_unavailable' })
    }
    if (authError || !auth.user) return json(401, { error: 'invalid_session' })

    const provider = notificationProvider(input.channel, input.dry_run === true)
    const { data, error } = await client.rpc('turnly_reserve_notification', {
      actor_id: auth.user.id,
      business_id_value: input.business_id,
      entry_id_value: input.entry_id,
      channel_value: input.channel,
      request_key: key,
      dry_run: !provider,
      provider_name: provider?.name ?? 'mock',
    })
    if (error || !data) return json(503, { error: 'notification_log_unavailable' })
    const result = data as Reservation

    if (!('id' in result)) {
      const status = { invalid: 400, not_found: 404, insufficient_credits: 409, invalid_recipient: 422, entry_closed: 409 }[result.state]
      return json(status, { error: result.state })
    }
    if (result.replayed || result.state === 'mocked') {
      return json(statusForState[result.state], { id: result.id, status: result.state, replayed: result.replayed })
    }
    if (!provider) return json(503, { error: 'notification_service_unavailable', id: result.id })

    const delivery = await provider.send(result)
    const { data: finished, error: finishError } = await client.rpc('turnly_finish_notification', {
      log_id_value: result.id,
      outcome: delivery.outcome,
      provider_reference: delivery.outcome === 'accepted' ? delivery.providerId : null,
    })
    if (finishError || !finished || !Object.hasOwn(statusForState, finished.state)) {
      return json(503, { id: result.id, status: 'unknown', error: 'notification_confirmation_unavailable' })
    }
    const state = finished.state as State
    return json(statusForState[state], { id: result.id, status: state, replayed: false })
  } catch {
    return json(503, { error: 'notification_service_unavailable' })
  }
}

export default { fetch: notify }
