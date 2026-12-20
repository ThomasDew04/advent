// De knuffels en het groene dinootje (de hoofdprijs) in de grijpmachine, opgebouwd uit eenvoudige vormen.
// Elke prijs is ±0,8 hoog met het midden op (0, 0, 0).

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const BALL = new THREE.SphereGeometry(1, 24, 18)
const materials = new Map()

function plush(color) {
  if (!materials.has(color))
    materials.set(
      color,
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.95,
        sheen: 1,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.5),
      }),
    )
  return materials.get(color)
}
const shiny = (color, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness })

function add(parent, geometry, material, [x, y, z] = [0, 0, 0], scale = 1) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  if (Array.isArray(scale)) mesh.scale.set(...scale)
  else mesh.scale.setScalar(scale)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
const ball = (parent, color, pos, scale) => add(parent, BALL, plush(color), pos, scale)

const EYE = shiny('#15100e')
const GLINT = new THREE.MeshBasicMaterial({ color: '#fff' })

function eyes(g, y, z, gap = 0.09, size = 0.036) {
  for (const side of [-1, 1]) {
    add(g, BALL, EYE, [side * gap, y, z], size)
    add(g, BALL, GLINT, [side * gap + 0.012, y + 0.014, z + size * 0.85], size * 0.32)
  }
}

function scarf(g, color, y = -0.02) {
  const ring = add(g, new THREE.TorusGeometry(0.17, 0.05, 10, 24), plush(color), [0, y, 0.01])
  ring.rotation.x = Math.PI / 2
  const tail = add(g, new RoundedBoxGeometry(0.09, 0.2, 0.05, 2, 0.02), plush(color), [0.1, y - 0.1, 0.2])
  tail.rotation.z = 0.2
}

function santaHat(g, y = 0.36) {
  const hat = new THREE.Group()
  hat.position.set(0.03, y, 0)
  hat.rotation.z = -0.25
  add(hat, new THREE.ConeGeometry(0.17, 0.28, 20), plush('#d62828'), [0, 0.13, 0])
  const brim = add(hat, new THREE.TorusGeometry(0.16, 0.045, 10, 24), plush('#ffffff'))
  brim.rotation.x = Math.PI / 2
  ball(hat, '#ffffff', [0, 0.28, 0], 0.06)
  g.add(hat)
}

function animal({ fur, light, ears = 'round', earColor = fur, limbs = fur, patches, nose = '#2b1b17', antlers, snout = 0.1 }) {
  const g = new THREE.Group()
  ball(g, fur, [0, -0.17, 0], [0.25, 0.24, 0.22])
  ball(g, light, [0, -0.17, 0.09], [0.17, 0.17, 0.15])
  ball(g, fur, [0, 0.16, 0.02], [0.23, 0.21, 0.2])
  for (const side of [-1, 1]) {
    const arm = ball(g, limbs, [side * 0.24, -0.1, 0.08], [0.08, 0.14, 0.08])
    arm.rotation.z = side * 0.7
    ball(g, limbs, [side * 0.15, -0.33, 0.15], [0.09, 0.09, 0.13])
    ball(g, light, [side * 0.15, -0.33, 0.265], [0.055, 0.055, 0.025])
    if (patches) ball(g, patches, [side * 0.09, 0.19, 0.175], [0.065, 0.075, 0.04])
    if (ears === 'round') {
      ball(g, earColor, [side * 0.17, 0.33, 0], [0.085, 0.085, 0.05])
      ball(g, light, [side * 0.17, 0.33, 0.035], [0.05, 0.05, 0.03])
    } else if (ears === 'long') {
      const ear = ball(g, earColor, [side * 0.1, 0.46, -0.02], [0.065, 0.2, 0.045])
      ear.rotation.z = side * -0.2
      const inner = ball(g, '#ff9ebb', [side * 0.1, 0.46, 0.015], [0.035, 0.15, 0.025])
      inner.rotation.z = side * -0.2
    } else {
      const ear = add(g, new THREE.ConeGeometry(0.09, 0.2, 16), plush(earColor), [side * 0.14, 0.38, 0])
      ear.rotation.z = side * -0.25
    }
    if (antlers) {
      const wood = plush('#8d6e53')
      const stem = add(g, new THREE.CapsuleGeometry(0.022, 0.2, 4, 8), wood, [side * 0.1, 0.46, 0])
      stem.rotation.z = side * -0.4
      const twig = add(g, new THREE.CapsuleGeometry(0.018, 0.09, 4, 8), wood, [side * 0.19, 0.49, 0])
      twig.rotation.z = side * -1.2
    }
  }
  ball(g, light, [0, 0.1, 0.18], [0.11, 0.08, snout])
  add(g, BALL, nose === '#ff2b2b' ? shiny(nose) : EYE, [0, 0.14, 0.18 + snout], nose === '#ff2b2b' ? 0.05 : 0.03)
  eyes(g, 0.2, 0.21)
  return g
}

function penguin() {
  const g = new THREE.Group()
  ball(g, '#26374d', [0, -0.08, 0], [0.27, 0.34, 0.24])
  ball(g, '#ffffff', [0, -0.13, 0.07], [0.2, 0.26, 0.19])
  ball(g, '#26374d', [0, 0.2, 0.01], [0.21, 0.19, 0.2])
  for (const side of [-1, 1]) {
    ball(g, '#ffffff', [side * 0.07, 0.19, 0.13], [0.09, 0.1, 0.09])
    const wing = ball(g, '#26374d', [side * 0.27, -0.08, 0], [0.05, 0.2, 0.11])
    wing.rotation.z = side * 0.35
    ball(g, '#ff9f1c', [side * 0.11, -0.4, 0.12], [0.09, 0.035, 0.13])
  }
  const beak = add(g, new THREE.ConeGeometry(0.05, 0.13, 14), plush('#ff9f1c'), [0, 0.14, 0.26])
  beak.rotation.x = Math.PI / 2
  eyes(g, 0.21, 0.212, 0.075)
  return g
}

export function technician() {
  const g = penguin()
  const yellow = shiny('#ffc300')
  // Helm wat naar achteren, zodat je zijn gezicht ziet als je van boven kijkt
  const helmet = new THREE.Group()
  helmet.position.set(0, 0.3, -0.04)
  helmet.rotation.x = -0.35
  add(helmet, new THREE.SphereGeometry(0.19, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), yellow)
  add(helmet, new THREE.CylinderGeometry(0.22, 0.22, 0.025, 24), yellow)
  g.add(helmet)
  const tool = new THREE.Group()
  tool.position.set(-0.3, -0.05, 0.12)
  add(tool, new THREE.CylinderGeometry(0.02, 0.02, 0.32, 8), plush('#8d5524'), [0, 0.12, 0])
  add(tool, new THREE.BoxGeometry(0.17, 0.08, 0.08), shiny('#90a4ae', 0.9), [0, 0.28, 0])
  g.add(tool)
  g.userData.tool = tool
  return g
}

function snowman() {
  const g = new THREE.Group()
  ball(g, '#ffffff', [0, -0.2, 0], [0.26, 0.23, 0.24])
  ball(g, '#ffffff', [0, 0.12, 0], 0.19)
  const carrot = add(g, new THREE.ConeGeometry(0.035, 0.18, 12), plush('#ff7b00'), [0, 0.12, 0.25])
  carrot.rotation.x = Math.PI / 2
  for (const y of [-0.12, -0.22]) add(g, BALL, EYE, [0, y, 0.235], 0.025)
  eyes(g, 0.17, 0.17, 0.07, 0.028)
  scarf(g, '#1d9a6c')
  add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.025, 24), plush('#2b2d42'), [0, 0.28, 0])
  add(g, new THREE.CylinderGeometry(0.13, 0.13, 0.2, 24), plush('#2b2d42'), [0, 0.38, 0])
  add(g, new THREE.CylinderGeometry(0.135, 0.135, 0.045, 24), plush('#d62828'), [0, 0.32, 0])
  return g
}

function gingerbread() {
  const g = new THREE.Group()
  const dough = '#b5703a'
  ball(g, dough, [0, 0.16, 0], [0.22, 0.21, 0.12])
  ball(g, dough, [0, -0.12, 0], [0.19, 0.22, 0.11])
  for (const side of [-1, 1]) {
    const arm = ball(g, dough, [side * 0.22, -0.02, 0], [0.15, 0.075, 0.085])
    arm.rotation.z = side * 0.35
    const leg = ball(g, dough, [side * 0.12, -0.31, 0.02], [0.09, 0.14, 0.1])
    leg.rotation.z = side * 0.2
    const cuff = add(g, new THREE.TorusGeometry(0.065, 0.012, 8, 16), GLINT, [side * 0.28, 0, 0.01])
    cuff.rotation.y = Math.PI / 2
  }
  for (const [y, c] of [[-0.05, '#e63946'], [-0.17, '#2a9d8f']]) add(g, BALL, shiny(c), [0, y, 0.11], 0.032)
  const smile = add(g, new THREE.TorusGeometry(0.08, 0.011, 8, 16, Math.PI), GLINT, [0, 0.14, 0.115])
  smile.rotation.z = Math.PI
  eyes(g, 0.2, 0.11, 0.075, 0.028)
  return g
}

// De hoofdprijs: een groen dinootje met een lichte buik, grote ogen bovenop de kop en gele stekeltjes
function dino() {
  const g = new THREE.Group()
  const green = '#4cc552'
  const belly = '#fff6dc'
  ball(g, green, [0, -0.15, -0.02], [0.25, 0.26, 0.23])
  ball(g, belly, [0, -0.16, 0.08], [0.17, 0.19, 0.16])
  ball(g, green, [0, 0.16, 0.03], [0.2, 0.19, 0.19])
  ball(g, green, [0, 0.11, 0.19], [0.15, 0.11, 0.12])
  for (const side of [-1, 1]) {
    add(g, BALL, EYE, [side * 0.045, 0.14, 0.305], 0.018)
    ball(g, '#ff9eb5', [side * 0.15, 0.1, 0.14], [0.05, 0.035, 0.03])
    ball(g, '#ffffff', [side * 0.075, 0.31, 0.1], [0.075, 0.09, 0.07])
    add(g, BALL, EYE, [side * 0.072, 0.31, 0.165], 0.036)
    add(g, BALL, GLINT, [side * 0.072 + 0.012, 0.325, 0.196], 0.012)
    const arm = ball(g, green, [side * 0.23, -0.08, 0.07], [0.07, 0.12, 0.07])
    arm.rotation.z = side * 0.6
    ball(g, green, [side * 0.14, -0.36, 0.08], [0.1, 0.07, 0.15])
  }
  const smile = add(g, new THREE.TorusGeometry(0.06, 0.01, 8, 16, Math.PI), EYE, [0, 0.08, 0.3])
  smile.rotation.z = Math.PI
  for (const [y, z, size] of [[0.29, -0.1, 0.06], [0.14, -0.2, 0.07], [-0.04, -0.25, 0.06]]) {
    const spike = add(g, new THREE.ConeGeometry(size, size * 1.6, 12), plush('#ffd23f'), [0, y, z])
    spike.rotation.x = -0.9
  }
  const tail = add(g, new THREE.ConeGeometry(0.1, 0.3, 14), plush(green), [0, -0.3, -0.27])
  tail.rotation.x = -2.1
  return g
}

const BUILD = {
  dino,
  penguin: () => {
    const g = penguin()
    scarf(g, '#e63946', 0.05)
    return g
  },
  snowman,
  gingerbread,
  bear: () => {
    const g = animal({ fur: '#a8672f', light: '#f2d3a5' })
    santaHat(g)
    return g
  },
  polar: () => {
    const g = animal({ fur: '#f4f8fb', light: '#ffffff' })
    scarf(g, '#3a86ff', 0)
    return g
  },
  panda: () => animal({ fur: '#ffffff', light: '#ffffff', earColor: '#2b2d42', limbs: '#2b2d42', patches: '#2b2d42' }),
  bunny: () => animal({ fur: '#ffc2d4', light: '#ffffff', ears: 'long', snout: 0.06 }),
  fox: () => animal({ fur: '#f3722c', light: '#fff3e0', ears: 'point', snout: 0.14 }),
  reindeer: () => {
    const g = animal({ fur: '#9c6644', light: '#e6ccb2', ears: 'point', antlers: true, nose: '#ff2b2b' })
    scarf(g, '#d62828', 0)
    return g
  },
  mouse: () => {
    const g = animal({ fur: '#a9b4c2', light: '#ffd6e0' })
    santaHat(g)
    return g
  },
}

export const makePrize = (kind) => BUILD[kind]()
