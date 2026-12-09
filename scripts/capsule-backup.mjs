// Haalt de VERSLEUTELDE tijdcapsule op van de site en bewaart ze in capsule/tijdcapsule.json,
// zodat er een kopie op GitHub staat. Je kan de berichtjes hiermee NIET lezen (daarvoor is
// CAPSULE_KEY nodig, die alleen op Netlify staat).
//
//   npm run capsule:backup            (of met een andere URL erachter: npm run capsule:backup -- https://…)

import { mkdir, writeFile } from 'node:fs/promises'

const site = (process.argv[2] || process.env.CAPSULE_SITE || 'https://aftellentotkerst.netlify.app').replace(/\/+$/, '')
if (!site) {
  console.error('Geef de URL van de site mee:  npm run capsule:backup -- https://jouw-site.netlify.app')
  process.exit(1)
}

const res = await fetch(`${site}/api/capsule`)
if (!res.ok) {
  console.error(`Ophalen mislukt: ${res.status} ${res.statusText}`)
  process.exit(1)
}
const capsule = await res.json()

const unsealed = capsule.messages.filter((m) => !m.sealed).length
await mkdir('capsule', { recursive: true })
await writeFile('capsule/tijdcapsule.json', JSON.stringify({ fetchedAt: new Date().toISOString(), ...capsule }, null, 2) + '\n')

console.log(`💌 ${capsule.count} berichtje(s) bewaard in capsule/tijdcapsule.json`)
for (const m of capsule.messages) console.log(`   ${new Date(m.at).toLocaleString('nl-BE')}  ·  ${m.length} tekens`)
if (unsealed) console.warn(`⚠️  ${unsealed} berichtje(s) zijn NIET versleuteld (CAPSULE_KEY ontbrak) en worden dus niet mee bewaard.`)
