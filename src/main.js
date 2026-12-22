// ============================================================
// main.js —— 入口与动画状态机
// 打开页面即呈现封面同款效果：深蓝星空 + 金色圆框 + 真实诺贝松圣诞树。
// 状态：idle（真实树待点亮）→ celebration（灯光、飘雪、烟花与祝福）
// 视角：拖拽轻摆 / 视差 + 滚轮 / 双指缩放；点击天空或双击放烟花。
// 旧粒子树保留在代码中但默认隐藏，避免打开后又变回粒子/贴纸感。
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
import { REALISTIC_TREE_IMAGE } from './realisticTreeImage.js'

applyUrlParams(CONFIG)

const isMobile = window.innerWidth < 768 || (('ontouchstart' in window) && window.innerHeight > window.innerWidth)
const canvas = document.getElementById('scene')
const glowTex = makeGlowTexture()

// ---------- 场景 ----------
const world = createScene(canvas, isMobile)
const { scene, camera, composer } = world
const aurora = createAurora(scene)
const tree = createTree(scene, isMobile, glowTex)
tree.group.visible = false // 打开后以真实诺贝松为主视觉，不再呈现粒子树
tree.meteor.visible = false
const snow = createSnow(scene, isMobile)
const audio = new AudioEngine()
const fireworks = new Fireworks(scene, glowTex, () => audio.fireworkPop())

// 暖色环境光：让礼盒等 MeshBasic 之外的材质也有层次（目前主要用 Basic/Points）
scene.add(new THREE.AmbientLight(0x334466, 0.6))

// ---------- DOM ----------
const realisticStageEl = document.getElementById('realistic-stage')
const realisticFrameEl = document.getElementById('realistic-frame')
const realisticTreeEl = document.getElementById('realistic-tree')
const treeSparklesEl = document.getElementById('tree-sparkles')
const domSnowEl = document.getElementById('dom-snow')
realisticTreeEl.src = REALISTIC_TREE_IMAGE

// 枝叶深处的暖黄微光：只落在树冠范围内，点亮后像灯串一样呼吸闪烁
function seededRandom(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}
const sparkleRand = seededRandom(20261222)
for (let i = 0; i < 54; i++) {
  const y = 17 + sparkleRand() * 70
  const halfWidth = Math.min(39, 4 + (y - 14) * 0.46)
  const x = 50 + (sparkleRand() * 2 - 1) * halfWidth
  const dot = document.createElement('span')
  dot.style.left = `${x}%`
  dot.style.top = `${y}%`
  dot.style.setProperty('--s', `${2 + sparkleRand() * 3.6}px`)
  dot.style.setProperty('--d', `${1.7 + sparkleRand() * 2.1}s`)
  dot.style.setProperty('--delay', `${-sparkleRand() * 3.8}s`)
  treeSparklesEl.appendChild(dot)
}
// 前景飘雪：让真实树不只是静态封面
const snowRand = seededRandom(20261225)
for (let i = 0; i < 58; i++) {
  const flake = document.createElement('span')
  const size = 2 + snowRand() * 4.5
  flake.style.left = `${snowRand() * 100}%`
  flake.style.width = `${size}px`
  flake.style.height = `${size}px`
  flake.style.setProperty('--d', `${7 + snowRand() * 10}s`)
  flake.style.setProperty('--delay', `${-snowRand() * 16}s`)
  flake.style.setProperty('--drift', `${(snowRand() - 0.5) * 120}px`)
  domSnowEl.appendChild(flake)
}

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

introTextEl.textContent = CONFIG.text.intro
startBtn.textContent = CONFIG.text.startButton
yearEl.textContent = CONFIG.text.year
if (CONFIG.text.to) introToEl.textContent = `To ${CONFIG.text.to}`
greetingSubEl.textContent = greetingSub(CONFIG)

// ---------- 状态机 ----------
let state = 'idle' // idle | celebration
let stateStart = 0 // 当前阶段开始的 performance.now()/1000
let elapsed = 0
let lightsOn = true
let autoSway = true
let celebrationTimers = []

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

// ---------- 真实树互动：烟花 / 灯光 / 背景主题 / 轻摆 ----------
function launchFireworks(count = 2) {
  if (state !== 'celebration') return
  bloomPulse(1.45, 900)
  for (let i = 0; i < count; i++) {
    window.setTimeout(() => fireworks.autoLaunch(), i * 420)
  }
  audio.fireworkPop()
}
function doExplode() {
  launchFireworks(3)
  showGiftToast('🎆 烟花绽放')
}
function doGather() {
  if (state !== 'celebration') return
  lightsOn = !lightsOn
  realisticStageEl.classList.toggle('lights-off', !lightsOn)
  gatherBtn.textContent = lightsOn ? '✨ 灯光' : '✨ 已关灯'
  gatherBtn.classList.toggle('off', !lightsOn)
  showGiftToast(lightsOn ? '✨ 暖黄灯串点亮' : '✨ 灯光已调暗')
}
explodeBtn.addEventListener('click', doExplode)
gatherBtn.addEventListener('click', doGather)

let themeIndex = 0
function applyTheme(i) {
  themeIndex = i % CONFIG.themes.length
  const theme = CONFIG.themes[themeIndex]
  aurora.setColors(theme.aurora)
  realisticStageEl.dataset.theme = theme.name
  themeBtn.textContent = `🎨 ${theme.name}`
  showGiftToast(`🎨 背景主题：${theme.name}`)
}
themeBtn.addEventListener('click', () => applyTheme(themeIndex + 1))

rotateBtn.addEventListener('click', () => {
  autoSway = !autoSway
  rotateBtn.textContent = autoSway ? '🔄 轻摆' : '🔄 已暂停'
  rotateBtn.classList.toggle('off', !autoSway)
})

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
  // 手势：快速上滑放烟花
  if (downPos && state === 'celebration') {
    const dx = e.clientX - downPos.x
    const dy = e.clientY - downPos.y
    if (dy < -90 && Math.abs(dx) < 60 && performance.now() - downTime < 500) {
      launchFireworks(3)
      downPos = null
      return
    }
  }
  // 彩蛋：点亮后点击天空空白处放烟花；真实树保持在金色圆框中
  if (wasClick && state === 'celebration') {
    const ndc = new THREE.Vector2(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1
    )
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
// 手势：双击放烟花
canvas.addEventListener('dblclick', () => {
  if (state !== 'celebration') return
  launchFireworks(3)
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
function clearCelebrationTimers() {
  for (const id of celebrationTimers) window.clearTimeout(id)
  celebrationTimers = []
}
function lightRealisticTree() {
  clearCelebrationTimers()
  setState('celebration')
  realisticStageEl.classList.add('lit')
  realisticStageEl.classList.toggle('lights-off', !lightsOn)
  celebrationTimers.push(window.setTimeout(() => {
    greetingShown = true
    showCelebrationUI()
  }, CONFIG.timeline.greetingDelay * 1000))
  celebrationTimers.push(window.setTimeout(() => {
    yearShown = true
    yearEl.classList.add('show')
  }, CONFIG.timeline.yearDelay * 1000))
  celebrationTimers.push(window.setTimeout(() => launchFireworks(2), CONFIG.timeline.fireworkDelay * 1000))
}
function startShow() {
  if (state !== 'idle') return
  audio.chime()
  audio.startMusic()
  musicBtn.classList.remove('off')
  introEl.classList.add('hidden')
  lightRealisticTree()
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
  clearCelebrationTimers()
  greetingShown = false
  yearShown = false
  fireworks.reset()
  greetingEl.classList.remove('show')
  yearEl.classList.remove('show')
  dragHintEl.classList.remove('show')
  actionBarEl.classList.remove('show')
  bloomTarget = CONFIG.bloom.strength
  bloomPulseUntil = 0
  introEl.classList.add('hidden')
  realisticStageEl.classList.remove('lit')
  if (!audio.enabled) {
    audio.startMusic()
    musicBtn.classList.remove('off')
  }
  // 重新点亮真实树：短暂停顿后灯串、祝福与烟花依次回来
  celebrationTimers.push(window.setTimeout(lightRealisticTree, 420))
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

  // 真实树舞台：拖动产生轻微视差/倾斜，滚轮与双指缩放圆框；自动轻摆让画面活起来
  const baseDistance = isMobile ? CONFIG.camera.distanceMobile : CONFIG.camera.distance
  const sway = autoSway ? Math.sin(t * 0.45) * 0.035 : 0
  const tiltY = clamp(-orbit.theta * 0.18, -0.16, 0.16) + sway
  const tiltX = clamp((orbit.phi - 1.18) * 0.12, -0.08, 0.08) + (autoSway ? Math.cos(t * 0.38) * 0.012 : 0)
  const frameScale = clamp(baseDistance / orbit.distance, 0.84, 1.16)
  realisticFrameEl.style.setProperty('--tx', `${clamp(-orbit.theta * 18, -26, 26)}px`)
  realisticFrameEl.style.setProperty('--ty', `${clamp((orbit.phi - 1.18) * 24, -18, 18)}px`)
  realisticFrameEl.style.setProperty('--rx', `${tiltX}rad`)
  realisticFrameEl.style.setProperty('--ry', `${tiltY}rad`)
  realisticFrameEl.style.setProperty('--scale', frameScale.toFixed(3))

  if (state === 'idle') {
    aurora.setOpacity(0.58 + 0.08 * Math.sin(t * 0.3))
  } else if (state === 'celebration') {
    aurora.setOpacity(0.92 + 0.08 * Math.sin(t * 0.3))
  }

  world.update(t)
  aurora.update(t)
  // 粒子树已隐藏，打开后只呈现真实诺贝松；这里只更新星空、极光、飘雪与烟花。
  snow.update(t)
  fireworks.update(dt, t, state === 'celebration')

  composer.render()
}

applyCamera()
animate()

// 导出少量状态供调试（不影响正常使用）
window.__christmasTree = {
  get state() { return state },
  realistic: true,
  restart: restartAnimation,
  config: CONFIG
}
