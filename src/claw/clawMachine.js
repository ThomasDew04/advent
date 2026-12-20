// De grijpmachine van bal 21 in 3D (three.js). React (ClawDoor) regelt knoppen en tekst, dit bestand de rest.
//
// Poging 1: de prijs valt op de rand van de gleuf en stuitert terug. Poging 2: de kabel breekt, het licht valt uit
// en een technieker herstelt de grijper met plakband. Vanaf poging 3 wint ze met het groene dinootje.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { playSound, setMotor } from '../audio/clawSounds.js'
import { makePrize, technician } from './prizes.js'

const RAIL = 2.95
const UP = 0.45 // lengte van de kabel als hij opgetrokken is …
const GRIP = 0.62 // … en hoe ver een prijs onder de grijper hangt
const FLOOR = 0.44 // hoogte van een liggende prijs
const DOWN = RAIL - FLOOR - GRIP
const LIMIT = { x0: -1.55, x1: 1.55, z0: -1.05, z1: 1.1 }
const CHUTE = { x: -1.5, z: 1 }
const RIM_X = -1
const SPEED = 1.35
const PRIZES = [
  ['fox', -1.5, -1], ['snowman', -0.5, -1], ['reindeer', 0.5, -1], ['panda', 1.5, -1],
  ['bear', -1.5, -0.02], ['bunny', -0.5, 0], ['dino', 0.5, 0], ['penguin', 1.5, 0],
  ['gingerbread', -0.5, 1], ['polar', 0.5, 1], ['mouse', 1.5, 1],
]
const CANDY = ['#ff2f55', '#ffb703', '#18a8f0', '#2fd07a', '#a13dff', '#ffffff']
const GOLDEN = ['#ffe08a', '#ffb02e', '#ffffff']

const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2)
const easeIn = (k) => k * k
const easeOut = (k) => 1 - (1 - k) ** 3
const linear = (k) => k
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const spot = (x, y, z) => new THREE.Vector3(x, y, z)

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, ctx }
}

// Achterwand: winternacht met sterren, maan, heuvels en dennen
function drawNight(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#1b1464')
  sky.addColorStop(0.6, '#6c3fa8')
  sky.addColorStop(1, '#f08abf')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`
    ctx.beginPath()
    ctx.arc(Math.random() * w, Math.random() * h * 0.6, Math.random() * 2.2 + 0.5, 0, 7)
    ctx.fill()
  }
  ctx.fillStyle = '#fff6d5'
  ctx.beginPath()
  ctx.arc(w * 0.8, h * 0.22, h * 0.09, 0, 7)
  ctx.fill()
  for (const [base, color, tree] of [[0.66, '#a9c4ef', '#34568b'], [0.8, '#e6f0ff', '#1f7a5c']]) {
    const hill = (x) => h * (base + 0.05 * Math.sin((x / w) * 9 + base * 20))
    for (let x = 12; x < w; x += 48 + Math.random() * 40) {
      const size = h * (0.1 + Math.random() * 0.08)
      ctx.fillStyle = tree
      for (let k = 0; k < 3; k++) {
        const y = hill(x) - size * (0.3 + k * 0.35)
        const half = size * (0.45 - k * 0.1)
        ctx.beginPath()
        ctx.moveTo(x, y - size * 0.55)
        ctx.lineTo(x - half, y + size * 0.2)
        ctx.lineTo(x + half, y + size * 0.2)
        ctx.fill()
      }
    }
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, hill(x))
    ctx.lineTo(w, h)
    ctx.fill()
  }
}

const SIGN_W = 1024
const SIGN_H = 236
function drawSign(ctx, led) {
  const [w, h] = [SIGN_W, SIGN_H]
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#e01e47')
  bg.addColorStop(1, '#8a0f3c')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${h * 0.4}px Georgia, serif`
  ctx.lineWidth = h * 0.05
  ctx.strokeStyle = '#5a0626'
  ctx.strokeText('GRIJP JE KANS', w / 2, h * 0.31)
  ctx.fillStyle = '#ffe48a'
  ctx.fillText('GRIJP JE KANS', w / 2, h * 0.31)
  ctx.fillStyle = '#12060f'
  ctx.fillRect(w * 0.07, h * 0.58, w * 0.86, h * 0.31)
  ctx.font = `bold ${h * 0.25}px "Courier New", monospace`
  ctx.fillStyle = '#ffb02e'
  ctx.shadowColor = '#ff7a00'
  ctx.shadowBlur = 12
  ctx.fillText(led, w / 2, h * 0.745, w * 0.82)
  ctx.shadowBlur = 0
}

export function createClawMachine(canvas, { onTarget, reduced }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = environment.texture
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60)

  const mesh = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => {
    const m = new THREE.Mesh(geometry, material)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }
  const std = (color, roughness = 0.3, metalness = 0, extra) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  const box = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 4, r)

  // ---------- Kast ----------
  const red = new THREE.MeshPhysicalMaterial({ color: '#d0142f', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15 })
  const gold = std('#ffc94d', 0.22, 0.85)
  const chrome = std('#dfe7ee', 0.16, 1)
  mesh(box(4.5, 1.35, 3.5, 0.12), red, 0, -0.73, 0)
  for (const [w, d, x, z] of [[4.56, 0.12, 0, 1.69], [4.56, 0.12, 0, -1.69], [0.12, 3.5, -2.22, 0], [0.12, 3.5, 2.22, 0]]) {
    mesh(box(w, 0.12, d), gold, x, 0, z)
    mesh(box(w, 0.1, d), gold, x, 3.12, z)
  }
  const strips = []
  for (const x of [-2.19, 2.19])
    for (const z of [-1.66, 1.66]) {
      mesh(box(0.13, 3.1, 0.13, 0.04), red, x, 1.55, z)
      const light = new THREE.MeshBasicMaterial({ toneMapped: false })
      const strip = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.95, 8), light, x * 0.965, 1.55, z * 0.955)
      strip.castShadow = false
      strips.push(strip)
    }
  const night = canvasTexture(1024, 720, drawNight).texture
  const backMaterial = std('#ffffff', 0.9, 0, { map: night, emissiveMap: night, emissive: '#ffffff' })
  mesh(new THREE.PlaneGeometry(4.34, 3.06), backMaterial, 0, 1.55, -1.68)
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#dff3ff', transparent: true, opacity: 0.025, roughness: 0.03, side: THREE.DoubleSide, depthWrite: false,
  })
  for (const side of [-1, 1]) {
    const pane = mesh(new THREE.PlaneGeometry(3.3, 3), glass, side * 2.2, 1.55, 0)
    pane.rotation.y = Math.PI / 2
    pane.castShadow = false
  }
  mesh(new THREE.PlaneGeometry(4.3, 3), glass, 0, 1.55, 1.69).castShadow = false
  const streaks = canvasTexture(256, 256, (c) => {
    c.fillStyle = 'rgba(255,255,255,.1)'
    for (const [x, w] of [[120, 34], [172, 12]]) {
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x + w, 0)
      c.lineTo(x + w - 80, 256)
      c.lineTo(x - 80, 256)
      c.fill()
    }
  }).texture
  const shine = new THREE.MeshBasicMaterial({ map: streaks, transparent: true, depthWrite: false })
  mesh(new THREE.PlaneGeometry(4.2, 2.9), shine, 0.3, 1.55, 1.7).castShadow = false

  // Vloer van sneeuw met gekleurde ballen; links vooraan zit de gleuf
  const snowMat = std('#b9c6ee', 0.95)
  mesh(new THREE.BoxGeometry(3.2, 0.1, 3.3), snowMat, 0.6, 0.02, 0)
  mesh(new THREE.BoxGeometry(1.2, 0.1, 2.15), snowMat, -1.6, 0.02, -0.58)
  mesh(new THREE.BoxGeometry(1.15, 0.02, 1.15), std('#0c0509', 1), -1.58, -0.03, 1.07)
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 14, 10), std('#ffffff', 0.3), 230)
  balls.castShadow = balls.receiveShadow = true
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 230; i++) {
    let x, z
    do {
      x = (Math.random() - 0.5) * 4.1
      z = (Math.random() - 0.5) * 3.1
    } while (x < RIM_X + 0.12 && z > 0.38)
    balls.setMatrixAt(i, matrix.makeTranslation(x, 0.1 + Math.random() * 0.08, z))
    balls.setColorAt(i, new THREE.Color(CANDY[i % CANDY.length]))
  }
  scene.add(balls)
  const wall = new THREE.MeshPhysicalMaterial({ color: '#ffd9ec', transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false })
  mesh(new THREE.BoxGeometry(0.05, 0.8, 1.15), wall, RIM_X, 0.42, 1.06)
  mesh(new THREE.BoxGeometry(1.15, 0.8, 0.05), wall, -1.58, 0.42, 0.48)
  mesh(box(0.09, 0.07, 1.2, 0.03), gold, RIM_X, 0.83, 1.06)
  mesh(box(1.2, 0.07, 0.09, 0.03), gold, -1.58, 0.83, 0.48)

  // Voorkant: uitgiftevak met klep, en een bedieningspaneel met joystick, knop en muntgleuf
  mesh(box(1.1, 0.82, 0.08), gold, -1.5, -0.78, 1.74)
  mesh(new THREE.BoxGeometry(0.92, 0.64, 0.05), std('#1a070c', 1), -1.5, -0.78, 1.77)
  const flap = new THREE.Group()
  flap.position.set(-1.5, -0.47, 1.82)
  scene.add(flap)
  const flapMat = new THREE.MeshPhysicalMaterial({ color: '#ff9eb5', transparent: true, opacity: 0.5, roughness: 0.1 })
  mesh(box(0.9, 0.6, 0.03, 0.01), flapMat, 0, -0.31, 0, flap)
  const deck = mesh(box(2.9, 0.22, 0.85, 0.08), gold, 0.75, -0.32, 2.1)
  deck.rotation.x = 0.16
  const deckTop = new THREE.Group()
  deckTop.position.y = 0.12
  deck.add(deckTop)
  mesh(box(2.7, 0.03, 0.68, 0.01), std('#7d1238', 0.4), 0, 0, 0, deckTop)
  mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.05, 24), chrome, -0.85, 0.03, 0.02, deckTop)
  const stick = new THREE.Group()
  stick.position.set(-0.85, 0.02, 0.02)
  deckTop.add(stick)
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 12), chrome, 0, 0.2, 0, stick)
  mesh(new THREE.SphereGeometry(0.12, 24, 18), std('#ff1f4b', 0.15), 0, 0.42, 0, stick)
  const buttonMat = std('#ff3158', 0.25, 0, { emissive: '#ff1f4b' })
  mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.07, 28), chrome, 0.05, 0.03, 0.02, deckTop)
  const button = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 28), buttonMat, 0.05, 0.09, 0.02, deckTop)
  const kissPlate = canvasTexture(256, 160, (c) => {
    c.fillStyle = '#ffe9a8'
    c.fillRect(0, 0, 256, 160)
    c.fillStyle = '#8a0f3c'
    c.textAlign = 'center'
    c.font = 'bold 52px Georgia, serif'
    c.fillText('1 kus', 128, 62)
    c.fillStyle = '#250510'
    c.fillRect(48, 96, 160, 20)
  }).texture
  const plate = mesh(new THREE.PlaneGeometry(0.72, 0.45), std('#ffffff', 0.5, 0, { map: kissPlate }), 0.9, 0.03, 0.02, deckTop)
  plate.rotation.x = -Math.PI / 2

  // Lichtbord met lampjes errond en een zwaailicht erop
  const sign = new THREE.Group()
  sign.position.set(0, 3.72, -1.55)
  sign.rotation.x = -0.22
  scene.add(sign)
  mesh(box(4.4, 1.14, 0.22, 0.1), gold, 0, 0, 0, sign)
  const signArt = canvasTexture(SIGN_W, SIGN_H, (c) => drawSign(c, 'WELKOM'))
  const signMat = new THREE.MeshBasicMaterial({ map: signArt.texture, toneMapped: false })
  mesh(new THREE.PlaneGeometry(4.06, 0.9), signMat, 0, 0, 0.115, sign)
  const bulbSpots = []
  for (let i = 0; i < 20; i++) for (const y of [-0.51, 0.51]) bulbSpots.push([-2.09 + i * 0.22, y])
  for (let i = 0; i < 3; i++) for (const x of [-2.12, 2.12]) bulbSpots.push([x, -0.26 + i * 0.26])
  const bulbMat = new THREE.MeshBasicMaterial({ toneMapped: false })
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 12, 8), bulbMat, bulbSpots.length)
  const bulbOrder = bulbSpots.map(([x, y]) => Math.round(((Math.atan2(y * 3, x) + Math.PI) / (Math.PI * 2)) * 48))
  bulbSpots.forEach(([x, y], i) => bulbs.setMatrixAt(i, matrix.makeTranslation(x, y, 0.13)))
  sign.add(bulbs)
  mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.08, 20), chrome, 0, 0.62, 0, sign)
  const sirenMat = std('#ff1f3d', 0.2, 0, { emissive: '#ff0022', transparent: true, opacity: 0.85 })
  mesh(new THREE.SphereGeometry(0.16, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), sirenMat, 0, 0.66, 0, sign)

  // ---------- Licht ----------
  const ambient = new THREE.HemisphereLight('#cfe0ff', '#5a2848', 1)
  const key = new THREE.DirectionalLight('#fff3e0', 2)
  key.position.set(2.5, 8, 4.5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 4
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.02
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -4, near: 1, far: 20 })
  const pink = new THREE.PointLight('#ff4fa3', 1, 7)
  pink.position.set(-1.9, 2.5, 0.8)
  const blue = new THREE.PointLight('#45b6ff', 1, 7)
  blue.position.set(1.9, 2.5, 0.8)
  const alarm = new THREE.PointLight('#ff0a2a', 0, 14)
  const torch = new THREE.SpotLight('#fff2c4', 0, 8, 0.5, 0.6)
  scene.add(ambient, key, pink, blue, alarm, torch, torch.target)

  // ---------- Grijper ----------
  const bridge = mesh(box(0.16, 0.1, 3.25, 0.03), chrome, 0, RAIL + 0.1, 0)
  for (const z of [-1.5, 1.5])
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.3, 10), chrome, 0, RAIL + 0.1, z).rotation.z = Math.PI / 2
  const carriage = new THREE.Group()
  scene.add(carriage)
  mesh(box(0.42, 0.24, 0.42, 0.06), gold, 0, RAIL + 0.14, 0, carriage)
  const lampMat = new THREE.MeshBasicMaterial({ toneMapped: false })
  mesh(new THREE.SphereGeometry(0.05, 12, 8), lampMat, 0, RAIL + 0.3, 0, carriage)
  const pivot = new THREE.Group()
  scene.add(pivot)
  const cable = mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 8), std('#2d3142', 0.6), 0, 0, 0, pivot)
  const hub = new THREE.Group()
  pivot.add(hub)
  mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.22, 24), chrome, 0, 0, 0, hub)
  mesh(new THREE.TorusGeometry(0.17, 0.03, 10, 28), gold, 0, -0.05, 0, hub).rotation.x = Math.PI / 2
  mesh(new THREE.SphereGeometry(0.11, 18, 12), std('#ff1f4b', 0.2), 0, 0.13, 0, hub)
  const curve = new THREE.CatmullRomCurve3(
    [[0, 0], [0.3, -0.1], [0.46, -0.4], [0.38, -0.72], [0.2, -0.86]].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  )
  const prongs = [0, 1, 2].map((i) => {
    const spoke = new THREE.Group()
    spoke.rotation.y = (i * Math.PI * 2) / 3 + Math.PI / 2
    hub.add(spoke)
    const hinge = new THREE.Group()
    hinge.position.set(0.1, -0.08, 0)
    spoke.add(hinge)
    mesh(new THREE.TubeGeometry(curve, 24, 0.042, 10), chrome, 0, 0, 0, hinge)
    mesh(new THREE.SphereGeometry(0.06, 12, 8), gold, 0.2, -0.86, 0, hinge)
    return hinge
  })
  const tape = new THREE.Group()
  tape.visible = false
  hub.add(tape)
  const tapeMat = std('#f2dfa2', 0.8, 0, { side: THREE.DoubleSide })
  for (const [tilt, y] of [[0.25, 0.02], [-0.3, 0.05], [0.05, -0.03]])
    mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.085, 20, 1, true), tapeMat, 0, y, 0, tape).rotation.z = tilt
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false, toneMapped: false })
  const ring = mesh(new THREE.RingGeometry(0.4, 0.47, 40), ringMat, 0, 0.2, 0)
  ring.rotation.x = -Math.PI / 2
  ring.castShadow = false
  ring.renderOrder = 5

  // ---------- Prijzen en technieker ----------
  const prizes = PRIZES.map(([kind, x, z], i) => {
    const group = makePrize(kind)
    const turn = (i % 3) * 0.2 - 0.2
    group.position.set(x, FLOOR, z)
    group.rotation.y = turn
    if (kind === 'dino') group.scale.setScalar(1.18) // de hoofdprijs valt wat meer op
    scene.add(group)
    return { kind, group, home: spot(x, FLOOR, z), turn, hop: 0, hopHeight: 0, busy: false }
  })
  const prizeDino = prizes.find((p) => p.kind === 'dino')
  const fixer = technician()
  fixer.visible = false
  scene.add(fixer)
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 6, 6), std('#c9a66b', 0.9), 0, 3.4, -0.1, fixer).castShadow = false

  // ---------- Deeltjes: sneeuw, vonken en vuurwerk ----------
  const dot = canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.4, 'rgba(255,255,255,.8)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  }).texture
  const points = (count, size, blending) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).fill(-99), 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3))
    const p = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ map: dot, size, vertexColors: true, transparent: true, depthWrite: false, blending, toneMapped: false }),
    )
    p.frustumCulled = false
    scene.add(p)
    return geometry.attributes
  }
  const FLAKES = 90
  const flakes = points(FLAKES, 0.07, THREE.NormalBlending)
  for (let i = 0; i < FLAKES; i++)
    flakes.position.setXYZ(i, (Math.random() - 0.5) * 4.1, 0.2 + Math.random() * 2.8, (Math.random() - 0.5) * 3.1)
  const SPARKS = 320
  const sparks = points(SPARKS, 0.15, THREE.AdditiveBlending)
  const sparkData = Array.from({ length: SPARKS }, () => ({ life: 0, v: new THREE.Vector3() }))
  let nextSpark = 0
  const color = new THREE.Color()
  const burst = (at, count, speed, colors) => {
    for (let n = 0; n < count; n++) {
      const i = nextSpark++ % SPARKS
      sparkData[i].life = 0.7 + Math.random() * 0.8
      sparkData[i].v.randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.8))
      sparks.position.setXYZ(i, at.x, at.y, at.z)
      color.set(colors[n % colors.length])
      sparks.color.setXYZ(i, color.r, color.g, color.b)
    }
    sparks.color.needsUpdate = true
  }

  // Lichtstralen achter het gewonnen dinootje
  const rays = canvasTexture(512, 512, (c) => {
    c.translate(256, 256)
    const g = c.createLinearGradient(0, 0, 0, 250)
    g.addColorStop(0, 'rgba(255,240,170,.9)')
    g.addColorStop(1, 'rgba(255,220,120,0)')
    c.fillStyle = g
    for (let i = 0; i < 14; i++) {
      c.rotate((Math.PI * 2) / 14)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(-28, 250)
      c.lineTo(28, 250)
      c.fill()
    }
  }).texture
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: rays, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  )
  halo.scale.setScalar(4.2)
  scene.add(halo)

  // ---------- Toestand en animaties ----------
  const s = {
    x: -0.5, z: 0.5, len: -3, stub: null, open: 0.6, // stub = lengte van de afgebroken kabel
    ax: 0, az: 0, vx: 0, vz: 0, still: false, held: null,
    power: 0.12, alarm: 0, party: 0, shake: 0, flap: 0, press: 0, torch: 0, halo: 0, active: false,
    stickX: 0, stickZ: 0,
  }
  const WIDE = { x: 0, y: 1.52, z: 0, zoom: 1, height: 0.6 }
  const view = { ...WIDE }
  let tweens = []
  const tween = (ms, fn, ease = easeInOut) => new Promise((resolve) => tweens.push({ ms, fn, ease, resolve, t: 0 }))
  const wait = (ms) => tween(ms, () => {})
  const move = (obj, to, ms, ease) => {
    const from = {}
    for (const k in to) from[k] = obj[k]
    return tween(ms, (k) => { for (const p in to) obj[p] = from[p] + (to[p] - from[p]) * k }, ease)
  }
  const look = (to, ms) => (reduced ? Promise.resolve() : move(view, to, ms))
  const shake = (amount) => { if (!reduced) s.shake = amount }
  const led = (text) => {
    drawSign(signArt.ctx, text)
    signArt.texture.needsUpdate = true
  }
  const everybodyHop = (height) =>
    prizes.forEach((p, i) => {
      p.hop = -0.001 - i * 0.05
      p.hopHeight = height
    })
  const putBack = (p) => {
    s.held = null
    p.group.position.copy(p.home)
    p.group.rotation.set(0, p.turn, 0)
  }
  const away = (p) => Math.hypot(p.home.x - s.x, p.home.z - s.z)
  const nearest = () => prizes.reduce((best, p) => (away(p) < away(best) ? p : best))

  let lastX = s.x
  let lastZ = s.z
  let target = null
  let time = 0
  const focus = new THREE.Vector3()
  const gripPoint = new THREE.Vector3()

  function update(dt) {
    time += dt
    for (const t of [...tweens]) {
      t.t += dt * 1000
      const k = Math.min(1, t.t / t.ms)
      t.fn(t.ease(k))
      if (k === 1) {
        tweens = tweens.filter((o) => o !== t)
        t.resolve()
      }
    }

    // Grijper: rijden en naslingeren
    if (s.active) {
      s.x = clamp(s.x + s.stickX * SPEED * dt, LIMIT.x0, LIMIT.x1)
      s.z = clamp(s.z + s.stickZ * SPEED * dt, LIMIT.z0, LIMIT.z1)
      setMotor(Math.hypot(s.stickX, s.stickZ) > 0.15)
    }
    const damping = s.still ? 14 : 3.2
    const swing = s.still ? 0 : 0.2
    s.vx += ((clamp((s.x - lastX) / dt, -2, 2) * -swing - s.az) * 60 - s.vx * damping) * dt
    s.vz += ((clamp((s.z - lastZ) / dt, -2, 2) * swing - s.ax) * 60 - s.vz * damping) * dt
    s.az += s.vx * dt
    s.ax += s.vz * dt
    lastX = s.x
    lastZ = s.z
    bridge.position.x = s.x
    carriage.position.set(s.x, 0, s.z)
    pivot.position.set(s.x, RAIL, s.z)
    pivot.rotation.set(s.ax, 0, s.az)
    const length = Math.max(0.001, s.stub ?? s.len)
    cable.scale.y = length
    cable.position.y = -length / 2
    hub.position.y = -s.len
    for (const p of prongs) p.rotation.z = s.open * 0.55 - 0.08
    stick.rotation.set(s.stickZ * 0.45, 0, -s.stickX * 0.45)
    button.position.y = 0.09 - s.press * 0.06
    pivot.updateMatrixWorld(true)
    if (s.held) {
      s.held.group.position.copy(hub.localToWorld(gripPoint.set(0, -GRIP, 0)))
      s.held.group.rotation.set(s.ax, s.held.turn, s.az)
    }

    // De knuffels kijken de grijper na en springen op als er iets gebeurt
    for (const p of prizes) {
      if (p === s.held || p.busy) continue
      if (p.kind !== 'dino') {
        const want = clamp(Math.atan2(s.x - p.home.x, 4 - p.home.z + s.z), -0.6, 0.6)
        p.group.rotation.y += (want - p.group.rotation.y) * Math.min(1, dt * 3)
      }
      if (p.hop !== 0) {
        p.hop += dt * 2.4
        p.group.position.y = p.home.y + Math.sin(clamp(p.hop, 0, 1) * Math.PI) * p.hopHeight
        if (p.hop >= 1) p.hop = s.party ? 0.001 : 0
      }
    }

    // Richtcirkel op de grond
    const now = s.active ? nearest() : null
    if (now !== target) {
      target = now
      onTarget(now?.kind ?? null)
    }
    ring.visible = Boolean(now)
    if (now) {
      ring.position.set(s.x, 0.2, s.z)
      ringMat.color.set(now.kind === 'dino' ? '#ffd23f' : '#ffffff')
      ring.scale.setScalar(1 + Math.sin(time * 6) * 0.06)
    }

    // Licht
    ambient.intensity = 0.22 + s.power * 0.3
    scene.environmentIntensity = 0.1 + s.power * 0.28
    key.intensity = 0.25 + s.power * 1.6
    pink.intensity = blue.intensity = s.power * (s.party ? 18 : 9)
    if (s.party) {
      pink.color.setHSL((time * 0.5) % 1, 1, 0.6)
      blue.color.setHSL((time * 0.5 + 0.5) % 1, 1, 0.6)
    }
    backMaterial.emissiveIntensity = 0.08 + s.power * 0.45
    signMat.color.setScalar(0.22 + s.power * 0.78)
    buttonMat.emissiveIntensity = s.active ? 0.6 + Math.sin(time * 5) * 0.5 : 0.05
    lampMat.color.set(s.active ? '#7dffb0' : s.power > 0.5 ? '#ff5d5d' : '#331111')
    strips.forEach((strip, i) =>
      strip.material.color
        .setHSL((time * (s.party ? 0.8 : 0.07) + i * 0.12 + 0.85) % 1, 0.9, 0.62)
        .multiplyScalar(0.08 + s.power * 0.92),
    )
    const step = Math.floor(time * (s.party ? 16 : 7))
    bulbOrder.forEach((order, i) => {
      if (s.party) color.setHSL(((order + step) % 12) / 12, 1, 0.62)
      else color.set((order + step) % 4 < 2 ? '#fff0b3' : '#a8600f')
      bulbs.setColorAt(i, color.multiplyScalar(0.1 + s.power * 0.9))
    })
    bulbs.instanceColor.needsUpdate = true
    const pulse = s.alarm * (0.5 + 0.5 * Math.sin(time * 9))
    sirenMat.emissiveIntensity = 0.1 + pulse * 5 + s.party * 3
    alarm.position.set(Math.sin(time * 5) * 2, 3.3, Math.cos(time * 5) * 1.5 + 1)
    alarm.intensity = pulse * 45
    torch.intensity = s.torch * 55
    torch.position.set(fixer.position.x + 0.5, fixer.position.y + 1.5, fixer.position.z + 1.4)
    torch.target.position.set(s.x, FLOOR, s.z)
    flap.rotation.x = -s.flap * 1.5
    halo.material.opacity = s.halo
    halo.material.rotation = time * 0.35

    // Deeltjes
    for (let i = 0; i < FLAKES; i++) {
      let y = flakes.position.getY(i) - dt * (0.16 + (i % 5) * 0.035)
      if (y < 0.15) y = 3
      flakes.position.setXYZ(i, flakes.position.getX(i) + Math.sin(time + i) * dt * 0.06, y, flakes.position.getZ(i))
    }
    flakes.position.needsUpdate = true
    sparkData.forEach((d, i) => {
      if (d.life <= 0) return
      d.life -= dt
      d.v.y -= 4.5 * dt
      const at = sparks.position
      if (d.life <= 0) at.setY(i, -99)
      else at.setXYZ(i, at.getX(i) + d.v.x * dt, at.getY(i) + d.v.y * dt, at.getZ(i) + d.v.z * dt)
    })
    sparks.position.needsUpdate = true

    // Camera: schuin van boven, met af en toe inzoomen en schudden
    s.shake = Math.max(0, s.shake - dt * 1.6)
    const jitter = () => (Math.random() - 0.5) * s.shake * 0.35
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const distance = (Math.max(6.5 / 2 / tan, 5 / 2 / (tan * camera.aspect)) + 1.5) / view.zoom
    const sway = reduced ? 0 : Math.sin(time * 0.35) * 0.035
    focus.set(view.x + jitter(), view.y + jitter(), view.z)
    camera.position.set(
      focus.x + Math.sin(sway) * distance,
      focus.y + Math.sin(view.height) * distance,
      focus.z + Math.cos(view.height) * distance * Math.cos(sway),
    )
    camera.lookAt(focus)
    renderer.render(scene, camera)
  }

  let raf = 0
  let before = performance.now()
  const loop = (now) => {
    raf = requestAnimationFrame(loop)
    const dt = clamp((now - before) / 1000, 0.001, 0.05)
    before = now
    update(dt)
  }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  raf = requestAnimationFrame(loop)

  // ---------- Scenario's ----------
  async function failOnRim(p, say) {
    const g = p.group
    say('Je hebt hem! Rustig nu…')
    led('GRIJPER: VAST')
    playSound('up')
    look(WIDE, 1000)
    await move(s, { len: UP }, 1300)
    setMotor(true)
    await move(s, { x: RIM_X + 0.18, z: 1.02 }, 2300)
    setMotor(false)
    say('Bijna… bijna…')
    led('BIJNA...')
    playSound('drumroll')
    look({ x: -0.75, y: 1.15, z: 0.9, zoom: 1.75, height: 0.5 }, 1200)
    await wait(1500)
    playSound('slip')
    p.busy = true
    s.held = null
    move(s, { open: 1 }, 120)
    await move(g.position, { x: RIM_X, y: 1.26, z: 1.02 }, 420, easeIn)
    playSound('thud')
    shake(0.5)
    everybodyHop(0.12)
    say('\u00a0') // geen tekst terwijl de prijs valt
    led('NAAR LINKS!!')
    playSound('wobble')
    await tween(2100, (k) => {
      const lean = Math.sin(k * Math.PI * 5) * 0.42 * (0.35 + k)
      g.rotation.set(0, p.turn, -lean)
      g.position.x = RIM_X + lean * 0.4
    }, linear)
    playSound('boing')
    look(WIDE, 900)
    const from = g.position.clone()
    await tween(950, (k) => {
      g.position.lerpVectors(from, p.home, k)
      g.position.y += Math.sin(k * Math.PI) * 1.15
      g.rotation.z = -k * Math.PI * 4
    }, linear)
    putBack(p)
    p.busy = false
    playSound('thud')
    shake(1)
    burst(p.home, 30, 2, CANDY)
    everybodyHop(0.3)
    led('HAHAHAHA')
    playSound('sad')
    await wait(1300)
  }

  async function failOnCable(p, say) {
    say('Deze keer zit hij goed vast.')
    led('100% VEILIG')
    playSound('up')
    await move(s, { len: 1 }, 1500)
    await wait(500)
    say('Wat kraakt daar?')
    led('KRAAK...')
    look({ x: s.x * 0.8, y: 1.9, z: s.z, zoom: 1.6, height: 0.5 }, 1100)
    for (let i = 0; i < 4; i++) {
      playSound('creak')
      shake(0.25)
      burst(spot(s.x, RAIL - 0.15, s.z), 10, 1.4, GOLDEN)
      move(s, { len: 1.05 + i * 0.05, power: i % 2 ? 1 : 0.5 }, 90)
      await wait(430)
    }
    playSound('snap')
    burst(spot(s.x, RAIL - 0.3, s.z), 70, 3.2, GOLDEN)
    s.stub = 0.22
    s.still = true
    look(WIDE, 700)
    await move(s, { len: DOWN + 0.03 }, 430, easeIn)
    playSound('thud')
    playSound('powerDown')
    shake(2)
    putBack(p)
    everybodyHop(0.5)
    burst(p.home, 60, 2.6, CANDY)
    s.alarm = 1
    led('FOUT 404: GRIJPER')
    say('💥 De grijper is afgebroken. Dat is nog nooit iemand gelukt.')
    move(s, { power: 0.05 }, 500)
    playSound('alarm')
    await wait(1900)
    playSound('alarm')
    await wait(1300)

    // De technieker zakt aan een touw naar beneden
    say('🔧 De technieker is er al.')
    led('TECHNIEKER...')
    const side = s.x > 0.6 ? -0.75 : 0.75
    fixer.visible = true
    fixer.position.set(s.x + side, 5.5, s.z + 0.15)
    fixer.rotation.set(-0.3, side > 0 ? -0.3 : 0.3, 0)
    fixer.scale.x = Math.sign(side) // de hamer altijd aan de kant van de grijper
    move(s, { torch: 1, alarm: 0.25 }, 900)
    look({ x: s.x * 0.8 + side * 0.3, y: 0.9, z: s.z, zoom: 1.7, height: 0.55 }, 1600)
    await move(fixer.position, { y: 1.02 }, 1900, easeOut)
    playSound('squeak')
    await wait(400)
    say('*klop klop klop* "Beetje plakband en klaar."')
    for (let i = 0; i < 4; i++) {
      await move(fixer.userData.tool.rotation, { z: -0.4 }, 190)
      await move(fixer.userData.tool.rotation, { z: 1.2 }, 90, easeIn)
      playSound('hammer')
      shake(0.2)
      burst(spot(s.x + side * 0.35, 1.15, s.z + 0.1), 16, 1.8, GOLDEN)
    }
    tape.visible = true
    await wait(600)
    playSound('up')
    look(WIDE, 1300)
    move(fixer.position, { y: 6.4 }, 1700, easeIn)
    await move(s, { len: RAIL - 6, torch: 0 }, 1700, easeIn)
    fixer.visible = false
    s.stub = null
    s.alarm = 0
    s.open = 0.6
    playSound('powerUp')
    led('HERSTART...')
    for (const power of [0.6, 0.1, 0.8, 0.2, 1]) await move(s, { power }, 130)
    await move(s, { len: UP }, 1100, easeOut)
    say('Hersteld met plakband. Derde keer, goeie keer?')
  }

  async function notThisOne(p, say) {
    playSound('up')
    await move(s, { len: 1 }, 1000)
    led('VERKEERDE PRIJS')
    say('Schattig, maar dat is niet de hoofdprijs.')
    for (const d of [-0.12, 0.12, -0.12, 0]) await move(s, { x: p.home.x + d }, 170)
    await wait(700)
    s.still = true
    await move(s, { len: DOWN }, 900)
    putBack(p)
    await move(s, { open: 1 }, 220)
    await move(s, { len: UP }, 900)
    say('Mik op het groene dinootje!')
  }

  async function win(p, say) {
    const g = p.group
    say('Niet ademen…')
    led('NIET ADEMEN')
    playSound('up')
    look(WIDE, 1000)
    await move(s, { len: UP }, 1600)
    setMotor(true)
    await move(s, CHUTE, 2900)
    setMotor(false)
    say('Het plakband houdt het…')
    led('HOU VOL!')
    playSound('drumroll')
    look({ x: -1, y: 1.1, z: 0.9, zoom: 1.6, height: 0.5 }, 1300)
    await wait(1600)
    p.busy = true
    s.held = null
    move(s, { open: 1 }, 150)
    playSound('slip')
    await move(g.position, { x: CHUTE.x, y: -0.7, z: 1.05 }, 650, easeIn)
    playSound('thud')
    playSound('win')
    led('*** JACKPOT ***')
    say('JAAAA! 🎉 JACKPOT!')
    s.party = 1
    everybodyHop(0.45)
    for (const [x, z] of [[-1.3, -0.8], [1.3, -0.8], [0, 0.6]]) burst(spot(x, 2.6, z), 70, 3, CANDY)
    look(WIDE, 900)
    // Het dinootje rolt uit het vak en zweeft naar voren
    g.position.set(CHUTE.x, -0.78, 1.4)
    g.rotation.set(0, 0, 0)
    g.scale.setScalar(0.75)
    move(s, { flap: 1 }, 300)
    await wait(350)
    await move(g.position, { z: 2.7 }, 700)
    move(s, { flap: 0 }, 500)
    look({ x: 0, y: 1.05, z: 2.6, zoom: 1.75, height: 0.42 }, 1600)
    move(g.scale, { x: 1.5, y: 1.5, z: 1.5 }, 1500)
    move(s, { halo: 0.85 }, 1500)
    tween(1600, () => halo.position.set(g.position.x, g.position.y - 0.3, g.position.z - 0.8))
    await move(g.position, { x: 0, y: 1.05, z: 2.9 }, 1500)
    burst(spot(0, 1.2, 2.9), 90, 2.6, CANDY)
    const spin = () =>
      tween(4000, (k) => {
        g.rotation.y = k * Math.PI * 2
        g.position.y = 1.05 + Math.sin(k * Math.PI * 4) * 0.07
      }, linear).then(spin)
    spin()
  }

  return {
    // Er is een kus ingeworpen: de machine start op
    async start(say) {
      playSound('coin')
      await wait(350)
      playSound('powerUp')
      led('OPSTARTEN...')
      for (const power of [0.5, 0.15, 0.7, 0.3, 1]) await move(s, { power }, 140)
      everybodyHop(0.25)
      await move(s, { len: UP }, 1200, easeOut)
      led('POGING 1')
      say('Rij naar het groene dinootje en druk op de knop.')
      s.active = true
    },
    steer(x, z) {
      s.stickX = s.active ? x : 0
      s.stickZ = s.active ? z : 0
    },
    // Geeft true terug als ze het dinootje gewonnen heeft
    async grab(attempt, say) {
      const p = nearest()
      s.active = false
      s.stickX = s.stickZ = 0
      setMotor(false)
      s.still = true
      led(`POGING ${attempt}`)
      say('Daar gaat hij…')
      playSound('grab')
      move(s, { press: 1 }, 80).then(() => move(s, { press: 0 }, 200))
      await move(s, { x: p.home.x, z: p.home.z, open: 1 }, 450)
      look({ x: p.home.x * 0.7, y: 0.95, z: p.home.z * 0.8, zoom: 1.55, height: 0.62 }, 1300)
      playSound('down')
      await move(s, { len: DOWN }, 1400)
      playSound('clamp')
      await move(s, { open: 0.1 }, 350)
      p.hop = 0
      s.held = p
      await wait(250)
      s.still = false
      if (attempt === 1) await failOnRim(p, say)
      else if (attempt === 2) await failOnCable(p, say)
      else if (p.kind === 'dino') {
        await win(p, say)
        return true
      } else await notThisOne(p, say)
      s.still = false
      look(WIDE, 500)
      await move(s, { open: 0.6 }, 300)
      led(`POGING ${attempt + 1}`)
      s.active = true
      return false
    },
    // Het dinootje springt blij op en het beeld wordt wit
    async open() {
      playSound('open')
      burst(spot(0, 1.3, 3), 120, 3.6, CANDY)
      move(prizeDino.group.scale, { x: 2, y: 2, z: 2 }, 900, easeOut)
      move(halo.scale, { x: 14, y: 14 }, 900)
      await move(s, { halo: 1 }, 800)
    },
    dispose() {
      cancelAnimationFrame(raf)
      observer.disconnect()
      setMotor(false)
      tweens = []
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.map?.dispose()
        o.material?.dispose()
      })
      environment.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
}
