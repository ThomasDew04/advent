// Tijdcapsule (luikje 10): bewaart haar berichtje VERSLEUTELD in Netlify Blobs en geeft het pas vanaf
// 24 december leesbaar vrij.
//
//   POST /api/capsule                    { message } -> versleutelen en bewaren (dit doet de kalender)
//   GET  /api/capsule                    -> zonder wachtwoord: alleen dát er berichtjes zijn (wanneer, hoe lang)
//                                           + de onleesbare versleutelde versie (voor de kopie op GitHub)
//   GET  /api/capsule  met header x-capsule-password
//                                        -> vóór 24 december: nog op slot; vanaf 24 december: de berichtjes zelf
//
// Twee environment variables in Netlify (Site configuration → Environment variables), NIET in de code:
//   CAPSULE_KEY       geheime sleutel waarmee de berichtjes versleuteld worden (lang, willekeurig; niet nodig om te onthouden)
//   CAPSULE_PASSWORD  jouw wachtwoord om ze op 24 december te openen
// De datum komt van de server, dus de klok van een gsm verzetten helpt niet.

import { getStore } from '@netlify/blobs'

const OPEN_AT = Date.parse('2026-12-24T00:00:00+01:00') // 24 december, middernacht Belgische tijd
const MAX_LENGTH = 5000

const env = (name) => globalThis.Netlify?.env.get(name) ?? process.env[name]

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

const b64 = (buf) => Buffer.from(buf).toString('base64')
const unb64 = (s) => new Uint8Array(Buffer.from(s, 'base64'))

async function aesKey() {
  const secret = env('CAPSULE_KEY')
  if (!secret) return null
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function seal(message) {
  const key = await aesKey()
  // Zonder sleutel toch bewaren, zodat haar berichtje nooit verloren gaat (wel onversleuteld)
  if (!key) return { plain: message }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(message))
  return { iv: b64(iv), data: b64(data) }
}

async function open(entry) {
  if (entry.plain !== undefined) return entry.plain
  const key = await aesKey()
  if (!key) throw new Error('CAPSULE_KEY ontbreekt op Netlify')
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(entry.iv) }, key, unb64(entry.data))
  return new TextDecoder().decode(data)
}

export default async (req) => {
  const store = getStore({ name: 'tijdcapsule', consistency: 'strong' })

  if (req.method === 'POST') {
    let body
    try {
      body = await req.json()
    } catch {
      return json({ error: 'Ongeldig verzoek' }, 400)
    }
    const message = typeof body?.message === 'string' ? body.message.trim() : ''
    if (!message) return json({ error: 'Het berichtje is leeg' }, 400)
    if (message.length > MAX_LENGTH) return json({ error: 'Het berichtje is te lang' }, 413)

    const at = new Date().toISOString()
    const entry = { at, length: message.length, ...(await seal(message)) }
    await store.setJSON(`bericht-${at}-${Math.random().toString(36).slice(2, 8)}`, entry)
    return json({ ok: true, at })
  }

  if (req.method === 'GET') {
    const { blobs } = await store.list()
    const entries = (await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' }))))
      .filter(Boolean)
      .sort((a, b) => a.at.localeCompare(b.at))
    const openAt = Number(env('CAPSULE_OPEN_AT_TEST')) || OPEN_AT // alleen om lokaal te testen
    const opensAt = new Date(openAt).toISOString()

    const given = req.headers.get('x-capsule-password')
    if (!given) {
      // Zonder wachtwoord: wel zien dát er iets is, niet wát (en de versleutelde versie voor de kopie op GitHub)
      return json({
        opensAt,
        count: entries.length,
        messages: entries.map(({ at, length, iv, data, plain }) => ({
          at,
          length,
          sealed: plain === undefined,
          ...(plain === undefined ? { iv, data } : {}),
        })),
      })
    }

    const password = env('CAPSULE_PASSWORD')
    if (!password) return json({ error: 'Er is nog geen wachtwoord ingesteld op Netlify (CAPSULE_PASSWORD).' }, 500)
    if (given !== password) {
      await new Promise((r) => setTimeout(r, 600)) // raden wat trager maken
      return json({ error: 'Fout wachtwoord' }, 401)
    }
    if (Date.now() < openAt) return json({ locked: true, opensAt, count: entries.length })

    const messages = await Promise.all(entries.map(async (e) => ({ at: e.at, message: await open(e) })))
    return json({ locked: false, messages })
  }

  return json({ error: 'Niet toegestaan' }, 405)
}

export const config = { path: '/api/capsule' }
