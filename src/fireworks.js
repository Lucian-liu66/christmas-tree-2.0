// ============================================================
// fireworks.js —— 粒子烟花
// 升空火箭（拖尾）→ 高空绽放：粒子带重力下坠、拖尾、渐隐。
// 自动在夜空左右两侧随机升空；点击天空空白处可手动绽放一朵。
// ============================================================
import * as THREE from 'three'
import { CONFIG } from './config.js'
import { makeGlowTexture, makeRand } from './particles.js'

const MAX_PARTICLES = 140

export class Fireworks {
  constructor(scene, glowTex, onPop) {
    this.scene = scene
    this.glowTex = glowTex || makeGlowTexture()
    this.onPop = onPop || null
    this.rockets = [] // { mesh, vel, targetY, color }
    this.bursts = [] // { points, vel: Float32Array, life, maxLife, geo }
    this.rnd = makeRand(777)
    this.autoTimer = 0
    this.colors = CONFIG.colors.fireworks.map((c) => new THREE.Color(c))
  }

  launch(x, y, z, colorHex) {
    const color = colorHex !== undefined
      ? new THREE.Color(colorHex)
      : this.colors[Math.floor(this.rnd() * this.colors.length)]
    const startY = -0.5
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshBasicMaterial({ color })
    )
    mesh.position.set(x, startY, z)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex, color, transparent: true, opacity: 0.9,
      depthWrite: false, blending: THREE.AdditiveBlending
    }))
    glow.scale.setScalar(1.6)
    mesh.add(glow)
    this.scene.add(mesh)
    this.rockets.push({
      mesh,
      vel: 7 + this.rnd() * 3,
      targetY: y,
      color
    })
  }

  /** 直接在某点绽放（用于点击天空彩蛋） */
  burstAt(x, y, z) {
    this.spawnBurst(new THREE.Vector3(x, y, z))
  }

  /** 自动在夜空左右两侧随机升空（位置收进画面内：之前太偏太远，
      很多烟花升空 / 绽放在画面外，看起来像“没有自动烟花”） */
  autoLaunch() {
    const side = this.rnd() < 0.5 ? -1 : 1
    const x = side * (3 + this.rnd() * 5)
    const y = 7 + this.rnd() * 4
    const z = -3 - this.rnd() * 4
    this.launch(x, y, z)
  }

  spawnBurst(center) {
    const count = MAX_PARTICLES
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const vel = new Float32Array(count * 3)
    const base = this.colors[Math.floor(this.rnd() * this.colors.length)]
    const alt = this.colors[Math.floor(this.rnd() * this.colors.length)]
    for (let i = 0; i < count; i++) {
      pos[i * 3] = center.x
      pos[i * 3 + 1] = center.y
      pos[i * 3 + 2] = center.z
      // 球面均匀方向
      const theta = this.rnd() * Math.PI * 2
      const phi = Math.acos(2 * this.rnd() - 1)
      const speed = 2.2 + this.rnd() * 4.2
      vel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed
      vel[i * 3 + 1] = Math.cos(phi) * speed
      vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed
      const c = this.rnd() < 0.7 ? base : alt
      const b = 0.7 + this.rnd() * 0.3
      col[i * 3] = c.r * b
      col[i * 3 + 1] = c.g * b
      col[i * 3 + 2] = c.b * b
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const mat = new THREE.PointsMaterial({
      size: 0.3, map: this.glowTex, vertexColors: true, transparent: true,
      opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    })
    const points = new THREE.Points(geo, mat)
    points.frustumCulled = false
    this.scene.add(points)
    this.bursts.push({ points, vel, life: 0, maxLife: 2.6 + this.rnd() * 0.8, geo, mat })
    if (this.onPop) this.onPop()
  }

  update(dt, t, autoEnabled) {
    // 自动升空：庆祝阶段每 1.6–2.8 秒一朵
    if (autoEnabled) {
      this.autoTimer -= dt
      if (this.autoTimer <= 0) {
        this.autoLaunch()
        this.autoTimer = 1.6 + this.rnd() * 1.2
      }
    }
    // 火箭上升
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]
      r.mesh.position.y += r.vel * dt
      r.mesh.position.x += Math.sin(t * 3 + i) * dt * 0.3
      if (r.mesh.position.y >= r.targetY) {
        const p = r.mesh.position.clone()
        this.scene.remove(r.mesh)
        this.rockets.splice(i, 1)
        this.spawnBurst(p)
      }
    }
    // 绽放粒子：重力下坠 + 阻力 + 渐隐
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]
      b.life += dt
      const posAttr = b.geo.attributes.position
      for (let j = 0; j < posAttr.count; j++) {
        b.vel[j * 3 + 1] -= 2.4 * dt // 重力
        b.vel[j * 3] *= 1 - 0.55 * dt
        b.vel[j * 3 + 1] *= 1 - 0.25 * dt
        b.vel[j * 3 + 2] *= 1 - 0.55 * dt
        posAttr.array[j * 3] += b.vel[j * 3] * dt
        posAttr.array[j * 3 + 1] += b.vel[j * 3 + 1] * dt
        posAttr.array[j * 3 + 2] += b.vel[j * 3 + 2] * dt
      }
      posAttr.needsUpdate = true
      const k = 1 - b.life / b.maxLife
      b.mat.opacity = Math.max(0, k)
      if (b.life >= b.maxLife) {
        this.scene.remove(b.points)
        b.geo.dispose()
        b.mat.dispose()
        this.bursts.splice(i, 1)
      }
    }
  }

  reset() {
    for (const r of this.rockets) this.scene.remove(r.mesh)
    for (const b of this.bursts) {
      this.scene.remove(b.points)
      b.geo.dispose()
      b.mat.dispose()
    }
    this.rockets = []
    this.bursts = []
    this.autoTimer = 0.5
  }
}
