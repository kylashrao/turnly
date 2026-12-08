# Turnly

Turnly is a Vite and React workspace for managing queues, reservations, guest check-in, and lobby displays. It uses Supabase for authentication, data, and Realtime, and a Vercel Function for outbound guest notifications.

## Local setup

1. Use Node.js 22 and run `npm ci`.
2. Copy `.env.example` to `.env.local` and fill in the browser credentials. Use the same Supabase project for the browser and server.
3. Run `npm run dev` for the Vite app or `npx vercel dev` for the app and `/api/notify` together. Verify the build with `npm run build`.

## Supabase checklist

- Start with the existing Turnly schema and its foreign keys, including `businesses`, `locations`, `staff_members`, `lists`, `entries`, `customers`, `services`, `feedback_items`, and `notification_logs`. The files here extend that schema.
- Apply the files in [supabase/migrations](supabase/migrations) in numerical order through the Supabase SQL Editor or your linked migration workflow. Apply each migration once. The five migrations cover onboarding, operations and Realtime, public guest passes, workspace administration, and notification credit accounting.
- Enable email authentication. Set the production domain as the Auth Site URL and allow your local, preview, and production `/login` and `/signup` callback URLs. For Google sign-in, configure the provider in Supabase and register the Supabase callback URL with Google.
- Allow public Realtime Broadcast channels if you use the guest ticket and lobby screens. The operations migration publishes `entries`, `locations`, and `lists` for the authenticated workspace.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Browser credentials. Use the Supabase project URL and public anon key. |
| `VITE_TERMS_URL`, `VITE_PRIVACY_URL` | Optional links for onboarding. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase credentials. The URL falls back to `VITE_SUPABASE_URL`. |
| `NOTIFY_DRY_RUN` | Set to `true` for local and preview environments. A channel also runs in mock mode when its provider credentials are incomplete. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Twilio SMS. Use an SMS-capable sender. |
| `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_ID` | WhatsApp Cloud API. Set `WHATSAPP_GRAPH_VERSION` to a supported Graph API version when needed. |
| `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE` | Optional approved Meta template and its locale, which defaults to `en_US`. |
| `TWILIO_WHATSAPP_FROM`, `TWILIO_WHATSAPP_CONTENT_SID` | Optional WhatsApp fallback using the Twilio account credentials and a WhatsApp-enabled sender. Set the Content SID for an approved template. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Resend email with a sender on a verified domain. |

Keep service-role and provider credentials server-side. In Vercel, add them under Project Settings → Environment Variables without the `VITE_` prefix. WhatsApp template parameters are business name, ticket number, and location name, in that order. Use an approved template outside the provider’s customer-service window.

## Deploy from GitHub

- Push the repository to GitHub and import it as a **Vite** project in Vercel with the repository root as the project root.
- Set Node.js to **22.x**. Use `npm run build` and `dist` as the output directory. Vercel serves the API function and routes application deep links to the SPA.
- Add the environment variables for the intended Vercel environments. Set `NOTIFY_DRY_RUN=true` on Preview and on the first Production deployment.
- Deploy, check sign-in and a deep link, then run the notification smoke test below with a test entry that has a valid email or E.164 phone number. Check the log row and confirm the balance stayed the same. When ready to send, configure the providers and disable the Production dry-run flag before redeploying.

## Notification smoke test

`POST /api/notify` requires the workspace owner’s Supabase access token. The server looks up the recipient from the entry or its linked customer and sends a fixed turn notification.

```bash
curl -i "$TURNLY_URL/api/notify" \
  -H "Authorization: Bearer $TURNLY_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: deploy-smoke-test' \
  --data '{"business_id":"BUSINESS_UUID","entry_id":"ENTRY_UUID","channel":"sms","dry_run":true}'
```

Use `sms`, `whatsapp`, or `email`. Reuse the same idempotency key when replaying an attempt. Without a header, the endpoint uses one default key per business, entry, channel, and dry-run mode.

- `mocked` records a log without a send or credit debit. `accepted` confirms that the provider accepted the message. Live SMS and WhatsApp use one credit each. Email uses zero credits.
- `rejected` refunds any reserved credit. `reserved` or `unknown` can indicate an in-flight attempt or an ambiguous provider outcome. Check the provider before requesting another send.
- For reconciliation, a database administrator can inspect `notification_logs.turnly_delivery_state` and call `public.turnly_finish_notification(log_id, outcome, provider_reference)` after confirming the outcome. Use `accepted` or `rejected` for `outcome` and the provider’s message reference if available. The function settles the attempt and applies any refund once.
