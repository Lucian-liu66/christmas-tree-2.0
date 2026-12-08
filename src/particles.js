// ============================================================
// particles.js —— 粒子贴图（Sprite）生成器
// 全部用 Canvas 程序化绘制，不依赖任何外部图片资源。
// ============================================================
import * as THREE from 'three'

function canvasTexture(size, draw) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  draw(g, size)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 细腻针叶圆点：实心小圆核 + 极淡光晕，专给树身松针用。
    旧版共用的柔和辉光贴图太“糊”，几千个叠加就是一坨光污染；
    这个贴图核小边硬，成千上万个叠在一起仍是一棵有纹理的树。 */
export function makeDotTexture() {
  return canvasTexture(64, (g, s) => {
    const cx = s / 2, cy = s / 2
    // 外层极淡光晕
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, s / 2)
    halo.addColorStop(0, 'rgba(255,255,255,0.28)')
    halo.addColorStop(0.45, 'rgba(255,255,255,0.10)')
    halo.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = halo
    g.fillRect(0, 0, s, s)
    // 实心圆核
    g.fillStyle = 'rgba(255,255,255,1)'
    g.beginPath(); g.arc(cx, cy, s * 0.20, 0, Math.PI * 2); g.fill()
  })
}

/** 松针叶形贴图：细长针叶（约 3:1），两头尖、中间亮脉 —— 圆点在 2–3 像素下
    和圆点没有区别，看起来就是闪粉；针叶必须够细够长，放大后才看得出是叶子。
    注意：贴图本身不决定方向，方向由每个粒子的 aRot 在 shader 里旋转。 */
export function makeLeafTexture() {
  return canvasTexture(64, (g, s) => {
    const cx = s / 2, cy = s / 2
    // 针叶形：上下尖、中间窄的细长梭形
    g.beginPath()
    g.moveTo(cx, 2)
    g.bezierCurveTo(cx + s * 0.13, cy - s * 0.2, cx + s * 0.13, cy + s * 0.2, cx, s - 2)
    g.bezierCurveTo(cx - s * 0.13, cy + s * 0.2, cx - s * 0.13, cy - s * 0.2, cx, 2)
    g.closePath()
    const grad = g.createRadialGradient(cx, cy, 1, cx, cy, s * 0.3)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.55, 'rgba(255,255,255,0.85)')
    grad.addColorStop(1, 'rgba(255,255,255,0.5)')
    g.fillStyle = grad
    g.fill()
    // 叶脉：中间一道亮线
    g.strokeStyle = 'rgba(255,255,255,0.95)'
    g.lineWidth = 2.5
    g.beginPath(); g.moveTo(cx, 5); g.lineTo(cx, s - 5); g.stroke()
  })
}

/** 金色五角星贴图：实心五角星 + 淡淡金色光晕，专给灯带上的金星用。
    之前的 makeStarTexture 是四角十字星芒，放大看是十字闪光，不是五角星。 */
export function makeGoldStarTexture() {
  return canvasTexture(128, (g, s) => {
    const cx = s / 2, cy = s / 2
    // 外层淡淡金色光晕
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, s / 2)
    halo.addColorStop(0, 'rgba(255,214,102,0.55)')
    halo.addColorStop(0.5, 'rgba(255,214,102,0.18)')
    halo.addColorStop(1, 'rgba(255,214,102,0)')
    g.fillStyle = halo
    g.fillRect(0, 0, s, s)
    // 实心五角星
    g.fillStyle = 'rgba(255,214,102,1)'
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? s * 0.32 : s * 0.13
      const a = (i * Math.PI) / 5 - Math.PI / 2
      const x = cx + Math.cos(a) * rad
      const y = cy + Math.sin(a) * rad
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y)
    }
    g.closePath()
    g.fill()
  })
}

/** 柔和辉光圆点：粒子、灯带、烟花、星星共用 */
export function makeGlowTexture() {
  return canvasTexture(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.25, 'rgba(255,255,255,0.85)')
    grad.addColorStop(0.55, 'rgba(255,255,255,0.22)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, s, s)
  })
}

/** 六角晶体雪花：六条主枝 + 细小分叉，精致不廉价 */
export function makeSnowflakeTexture() {
  return canvasTexture(128, (g, s) => {
    const cx = s / 2, cy = s / 2, R = s * 0.46
    g.clearRect(0, 0, s, s)
    g.strokeStyle = 'rgba(255,255,255,0.95)'
    g.lineCap = 'round'
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3
      const x = cx + Math.cos(a) * R
      const y = cy + Math.sin(a) * R
      // 主枝
      g.lineWidth = 3.2
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke()
      // 枝上两对小分叉
      g.lineWidth = 2
      for (const t of [0.45, 0.72]) {
        const bx = cx + Math.cos(a) * R * t
        const by = cy + Math.sin(a) * R * t
        const len = R * 0.16
        for (const d of [-0.6, 0.6]) {
          g.beginPath()
          g.moveTo(bx, by)
          g.lineTo(bx + Math.cos(a + d) * len, by + Math.sin(a + d) * len)
          g.stroke()
        }
      }
      // 枝端小圆点
      g.fillStyle = 'rgba(255,255,255,0.9)'
      g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill()
    }
    // 中心六边形
    g.fillStyle = 'rgba(255,255,255,0.85)'
    g.beginPath()
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3
      const x = cx + Math.cos(a) * 7
      const y = cy + Math.sin(a) * 7
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y)
    }
    g.closePath(); g.fill()
  })
}

/** 小星星（四角星芒） */
export function makeStarTexture() {
  return canvasTexture(64, (g, s) => {
    const cx = s / 2, cy = s / 2
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, s / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.4, 'rgba(255,255,255,0.35)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, s, s)
    g.fillStyle = 'rgba(255,255,255,0.95)'
    // 横竖两道星芒
    g.fillRect(cx - 1.5, 4, 3, s - 8)
    g.fillRect(4, cy - 1.5, s - 8, 3)
  })
}

/** 确定性随机数：每次打开是同一棵树、同一片星空 */
export function makeRand(seed) {
  let s = seed >>> 0
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
