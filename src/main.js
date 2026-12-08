// ============================================================
// main.js —— 入口与动画状态机
// 状态：idle（待机）→ starForm（五角星最先在中央画出来）→ starHold（星稍作停留）
//      → starRise（星升到树顶）→ growing（树慢慢汇聚 5.5s，金色光轨绕地环滑行陪衬）
//      → celebration（祝福 + 烟花循环）
// 视角：拖拽旋转（带阻尼惯性，限制俯仰）+ 滚轮 / 双指缩放
// 彩蛋：成型后点击天空空白处，在该位置放一朵烟花
// ============================================================
import * as THREE from 'three'
import { CONFIG, applyUrlParams, greetingSub } from './config.js'
import { createScene } from './scene.js'
import { createAurora } from './aurora.js'
import { createTree } from './tree.js'
import { createSnow } from './snow.js'
import { Fireworks } from './fireworks.js'
import { AudioEngine } from './audio.js'
import { makeGlowTexture, clamp } from './particles.js'

applyUrlParams(CONFIG)

const isMobile = window.innerWidth < 768 || (('ontouchstart' in window) && window.innerHeight > window.innerWidth)
const canvas = document.getElementById('scene')
const glowTex = makeGlowTexture()

// ---------- 场景 ----------
const world = createScene(canvas, isMobile)
const { scene, camera, composer } = world
const aurora = createAurora(scene)
const tree = createTree(scene, isMobile, glowTex)
const snow = createSnow(scene, isMobile)
const audio = new AudioEngine()
const fireworks = new Fireworks(scene, glowTex, () => audio.fireworkPop())

// 暖色环境光：让礼盒等 MeshBasic 之外的材质也有层次（目前主要用 Basic/Points）
scene.add(new THREE.AmbientLight(0x334466, 0.6))

// ---------- DOM ----------
const introEl = document.getElementById('intro')
const introTextEl = document.getElementById('intro-text')
const introToEl = document.getElementById('intro-to')
const startBtn = document.getElementById('start-btn')
const greetingEl = document.getElementById('greeting')
const greetingSubEl = document.getElementById('greeting-sub')
const yearEl = document.getElementById('year-text')
const musicBtn = document.getElementById('music-btn')
const replayBtn = document.getElementById('replay-btn')
const fullscreenBtn = document.getElementById('fullscreen-btn')
const dragHintEl = document.getElementById('drag-hint')
const actionBarEl = document.getElementById('action-bar')
const explodeBtn = document.getElementById('explode-btn')
const gatherBtn = document.getElementById('gather-btn')
const themeBtn = document.getElementById('theme-btn')
const rotateBtn = document.getElementById('rotate-btn')
const giftToastEl = document.getElementById('gift-toast')
let giftToastTimer = null
function showGiftToast(text) {
  if (!giftToastEl) return
  giftToastEl.textContent = text
  giftToastEl.classList.add('show')
  if (giftToastTimer) window.clearTimeout(giftToastTimer)
  giftToastTimer = window.setTimeout(() => giftToastEl.classList.remove('show'), 2600)
}

// 点击礼盒 / 天空的射线检测（复用一个 Raycaster）
const raycaster = new THREE.Raycaster()

introTextEl.textContent = CONFIG.text.intro
startBtn.textContent = CONFIG.text.startButton
yearEl.textContent = CONFIG.text.year
if (CONFIG.text.to) introToEl.textContent = `To ${CONFIG.text.to}`
greetingSubEl.textContent = greetingSub(CONFIG)

// ---------- 状态机 ----------
let state = 'idle' // idle | starForm | starHold | starRise | growing | celebration
let stateStart = 0 // 当前阶段开始的 performance.now()/1000
let elapsed = 0
let meteorBurst = false // 树生长时金色光轨只爆发一次

function setState(next) {
  state = next
  stateStart = performance.now() / 1000
}

function showCelebrationUI() {
  greetingEl.classList.add('show')
  dragHintEl.classList.add('show')
  actionBarEl.classList.add('show')
}

// ---------- 绽放脉冲：炸开 / 汇聚时 Bloom 短暂增强，像光晕绽开一样 ----------
let bloomTarget = CONFIG.bloom.strength
let bloomPulseUntil = 0
function bloomPulse(strength = 1.5, ms = 900) {
  bloomTarget = strength
  bloomPulseUntil = performance.now() + ms
}

// ---------- 参考款互动：炸开 / 汇聚 / 主题循环 / 自动旋转 ----------
function doExplode() {
  if (state !== 'celebration' || tree.exploded) return
  tree.explode()
  bloomPulse(1.6, 1000)
  fireworks.burstAt(0, 4.5, 0)
  audio.fireworkPop()
  showGiftToast('💥 粒子炸开 · 点 ✨ 汇聚可以重组')
}
function doGather() {
  if (state !== 'celebration' || !tree.exploded) return
  tree.reassemble()
  bloomPulse(1.4, 800)
  showGiftToast('✨ 粒子重新汇聚成树')
}
explodeBtn.addEventListener('click', doExplode)
gatherBtn.addEventListener('click', doGather)

let themeIndex = 0
function applyTheme(i) {
  themeIndex = i % CONFIG.themes.length
  const theme = CONFIG.themes[themeIndex]
  tree.setTheme(theme.tint)
  aurora.setColors(theme.aurora)
  themeBtn.textContent = `🎨 ${theme.name}`
  showGiftToast(`🎨 主题：${theme.name}`)
}
themeBtn.addEventListener('click', () => applyTheme(themeIndex + 1))

rotateBtn.addEventListener('click', () => {
  const on = !tree.autoRotate
  tree.setAutoRotate(on)
  rotateBtn.textContent = on ? '🔄 自动旋转' : '🔄 已暂停'
  rotateBtn.classList.toggle('off', !on)
})

// ---------- 流星拖尾 ----------
const TRAIL_N = 26
const trailPos = new Float32Array(TRAIL_N * 3)
const trailGeo = new THREE.BufferGeometry()
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3))
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
  color: 0xffd98c, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending
}))
trail.frustumCulled = false
trail.visible = false
scene.add(trail)
const trailHistory = []

function updateMeteor(p) {
  // p: 0–1，光球沿金色星环螺旋滑行并冲向中心
  const turns = 2.2
  const angle = p * turns * Math.PI * 2
  const radius = 6.4 * (1 - p) + 0.15
  const x = Math.cos(angle) * radius
  const z = Math.sin(angle) * radius
  const y = 0.35 + Math.sin(p * Math.PI) * 0.5
  tree.meteor.position.set(x, y, z)
  tree.meteor.visible = true
  trail.visible = true
  trailHistory.unshift(new THREE.Vector3(x, y, z))
  if (trailHistory.length > TRAIL_N) trailHistory.pop()
  for (let i = 0; i < TRAIL_N; i++) {
    const v = trailHistory[Math.min(i, trailHistory.length - 1)] || new THREE.Vector3(x, y, z)
    trailPos[i * 3] = v.x
    trailPos[i * 3 + 1] = v.y
    trailPos[i * 3 + 2] = v.z
  }
  trailGeo.attributes.position.needsUpdate = true
}

// ---------- 视角控制（拖拽旋转 + 阻尼 + 滚轮/双指缩放） ----------
const orbit = {
  theta: 0, phi: 1.18,
  targetTheta: 0, targetPhi: 1.18,
  distance: isMobile ? CONFIG.camera.distanceMobile : CONFIG.camera.distance,
  targetDistance: isMobile ? CONFIG.camera.distanceMobile : CONFIG.camera.distance,
  center: new THREE.Vector3(0, 3.6, 0)
}
const pointers = new Map()
let dragStart = null
let pinchStart = 0
let downPos = null
let downTime = 0

function applyCamera() {
  const sp = Math.sin(orbit.phi)
  camera.position.set(
    orbit.center.x + orbit.distance * sp * Math.sin(orbit.theta),
    orbit.center.y + orbit.distance * Math.cos(orbit.phi),
    orbit.center.z + orbit.distance * sp * Math.cos(orbit.theta)
  )
  camera.lookAt(orbit.center)
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 1) {
    dragStart = { x: e.clientX, y: e.clientY, theta: orbit.targetTheta, phi: orbit.targetPhi }
    downPos = { x: e.clientX, y: e.clientY }
    downTime = performance.now()
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()]
    pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
    dragStart = null
  }
})

canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 1 && dragStart) {
    const dx = e.clientX - dragStart.x
    const dy = e.clientY - dragStart.y
    orbit.targetTheta = dragStart.theta - dx * 0.005
    orbit.targetPhi = clamp(
      dragStart.phi - dy * 0.004,
      CONFIG.camera.minPolar, CONFIG.camera.maxPolar
    )
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()]
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
    if (pinchStart > 0 && dist > 0) {
      orbit.targetDistance = clamp(
        orbit.targetDistance * (pinchStart / dist),
        CONFIG.camera.minDistance, CONFIG.camera.maxDistance
      )
      pinchStart = dist
    }
  }
})

function endPointer(e) {
  const wasClick = downPos
    && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 12
    && performance.now() - downTime < 600
  pointers.delete(e.pointerId)
  if (pointers.size === 0) dragStart = null
  // 手势：快速上滑炸开（参考款的“上滑炸开”）
  if (downPos && state === 'celebration') {
    const dx = e.clientX - downPos.x
    const dy = e.clientY - downPos.y
    if (dy < -90 && Math.abs(dx) < 60 && performance.now() - downTime < 500) {
      doExplode()
      downPos = null
      return
    }
  }
  // 彩蛋：成型后点击礼盒开礼物；点击天空空白处放烟花
  if (wasClick && state === 'celebration') {
    const ndc = new THREE.Vector2(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1
    )
    // 先看有没有点中礼盒
    raycaster.setFromCamera(ndc, camera)
    const hits = raycaster.intersectObjects(tree.giftMeshes, true)
    if (hits.length > 0) {
      let obj = hits[0].object
      while (obj && !obj.userData.gift) obj = obj.parent
      const gift = obj ? obj.userData.gift : null
      if (gift) {
        const wasOpened = tree.openGift(gift)
        audio.giftChime()
        fireworks.burstAt(hits[0].point.x, hits[0].point.y + 0.4, hits[0].point.z)
        showGiftToast(wasOpened ? `再看一次 · ${gift.name}` : `打开礼盒 · 得到${gift.name}`)
        downPos = null
        return
      }
    }
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, camera)
    const point = ray.ray.at(12, new THREE.Vector3())
    point.y = clamp(point.y, 5, 15)
    point.x = clamp(point.x, -13, 13)
    fireworks.burstAt(point.x, point.y, point.z)
    audio.fireworkPop()
  }
  downPos = null
}
canvas.addEventListener('pointerup', endPointer)
// 手势：双击炸开 / 再双击汇聚（参考款的“双击炸开”）
canvas.addEventListener('dblclick', () => {
  if (state !== 'celebration') return
  if (tree.exploded) doGather()
  else doExplode()
})
canvas.addEventListener('pointercancel', (e) => {
  pointers.delete(e.pointerId)
  dragStart = null
  downPos = null
})
canvas.addEventListener('wheel', (e) => {
  e.preventDefault()
  orbit.targetDistance = clamp(
    orbit.targetDistance * (1 + Math.sign(e.deltaY) * 0.08),
    CONFIG.camera.minDistance, CONFIG.camera.maxDistance
  )
}, { passive: false })

// ---------- 交互：开启 / 音乐 / 重播 / 全屏 ----------
function startShow() {
  if (state !== 'idle') return
  audio.chime()
  audio.startMusic()
  musicBtn.classList.remove('off')
  introEl.classList.add('hidden')
  meteorBurst = false
  tree.meteor.visible = false
  trail.visible = false
  setState('starForm')
  trailHistory.length = 0
}

startBtn.addEventListener('click', startShow)

musicBtn.addEventListener('click', () => {
  if (!audio.ctx) {
    // 尚未开启过：先创建音频再播放（仍需用户手势，按钮点击即是手势）
    audio.startMusic()
    musicBtn.classList.remove('off')
    return
  }
  const on = audio.toggleMusic()
  musicBtn.classList.toggle('off', !on)
})

function restartAnimation() {
  greetingShown = false
  yearShown = false
  tree.reset()
  fireworks.reset()
  aurora.setOpacity(0)
  greetingEl.classList.remove('show')
  yearEl.classList.remove('show')
  dragHintEl.classList.remove('show')
  actionBarEl.classList.remove('show')
  bloomTarget = CONFIG.bloom.strength
  bloomPulseUntil = 0
  meteorBurst = false
  trail.visible = false
  tree.meteor.visible = false
  introEl.classList.add('hidden')
  if (!audio.enabled) {
    audio.startMusic()
    musicBtn.classList.remove('off')
  }
  setState('starForm')
  trailHistory.length = 0
}
replayBtn.addEventListener('click', restartAnimation)

fullscreenBtn.addEventListener('click', () => {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen().catch(() => {})
})

// ---------- 主循环 ----------
const clock = new THREE.Clock()
let greetingShown = false
let yearShown = false

function animate() {
  requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  const t = clock.elapsedTime
  const now = performance.now() / 1000
  elapsed = now - stateStart

  // 视角阻尼
  orbit.theta += (orbit.targetTheta - orbit.theta) * 0.08
  orbit.phi += (orbit.targetPhi - orbit.phi) * 0.08
  orbit.distance += (orbit.targetDistance - orbit.distance) * 0.08
  applyCamera()

  // 绽放脉冲：Bloom 向目标强度平滑过渡，脉冲结束后回到默认
  if (performance.now() > bloomPulseUntil) bloomTarget = CONFIG.bloom.strength
  world.bloom.strength += (bloomTarget - world.bloom.strength) * 0.08

  // 状态机（开场：五角星最先出现 → 稍作停留 → 星升到顶 → 树慢慢汇聚）
  if (state === 'starForm') {
    aurora.setOpacity(0.9)
    // 五角星最先出现：在画面中央画出来，同时地面星环由淡入亮
    const p = clamp(elapsed / CONFIG.timeline.starFormDuration, 0, 1)
    tree.setStarProgress(p)
    tree.setStarRise(0)
    tree.setRingProgress(0.12 + 0.88 * p)
    if (p >= 1) setState('starHold')
  } else if (state === 'starHold') {
    aurora.setOpacity(0.9)
    // 星画好后在中央稍作停留、轻轻呼吸，再升上去
    tree.setStarProgress(1)
    tree.setStarRise(0)
    tree.setStarPulse(1 + 0.06 * Math.sin(elapsed * Math.PI * 2))
    if (elapsed >= CONFIG.timeline.starHoldDuration) {
      tree.setStarPulse(1)
      setState('starRise')
    }
  } else if (state === 'starRise') {
    aurora.setOpacity(0.9)
    // 星以合适的速度升到树顶
    const p = clamp(elapsed / CONFIG.timeline.starRiseDuration, 0, 1)
    tree.setStarProgress(1)
    tree.setStarRise(p)
    if (p >= 1) setState('growing')
  } else if (state === 'growing') {
    aurora.setOpacity(0.9 + 0.1 * Math.sin(t * 0.3))
    tree.setStarRise(1) // 星留在树顶
    tree.setStarPulse(1)
    // 金色光轨改在树生长时绕地环滑行，陪衬汇聚
    if (!meteorBurst) {
      const mp = clamp(elapsed / CONFIG.timeline.meteorDuration, 0, 1)
      updateMeteor(mp)
      if (mp >= 1) {
        meteorBurst = true
        tree.meteor.visible = false
        trail.visible = false
        fireworks.burstAt(0, 0.8, 0)
      }
    }
    const p = clamp(elapsed / CONFIG.timeline.growDuration, 0, 1)
    tree.setGrowth(p)
    if (p >= 1) {
      setState('celebration')
      // 庆祝开始：立即放两朵烟花暖场
      fireworks.autoLaunch()
      window.setTimeout(() => fireworks.autoLaunch(), 700)
    }
  } else if (state === 'celebration') {
    aurora.setOpacity(1)
    // 树叶固定绿色，不再循环变色：变色会让整棵树在紫—蓝—绿之间漂移，
    // 像“一坨颜色”而不是真松树；视频的变色是粒子特效，真树叶是绿的。
    // 以总时长计时：祝福在开场结束后不久、年份在高潮后数秒出现
    const total = CONFIG.timeline.starFormDuration + CONFIG.timeline.starHoldDuration
      + CONFIG.timeline.starRiseDuration + CONFIG.timeline.growDuration + elapsed
    if (!greetingShown && total >= CONFIG.timeline.greetingDelay) {
      greetingShown = true
      showCelebrationUI()
    }
    if (!yearShown && total >= CONFIG.timeline.yearDelay) {
      yearShown = true
      yearEl.classList.add('show')
    }
  }

  world.update(t)
  aurora.update(t)
  tree.update(t, dt)
  snow.update(t)
  fireworks.update(dt, t, state === 'celebration')

  composer.render()
}

applyCamera()
animate()

// 导出少量状态供调试（不影响正常使用）
window.__christmasTree = {
  get state() { return state },
  restart: restartAnimation,
  config: CONFIG
}
