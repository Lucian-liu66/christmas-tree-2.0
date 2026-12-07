// ============================================================
// tree.js —— 粒子圣诞树 + 地面金色星环 + 流星光球 + 礼盒
// 树身用自定义 Shader 的 Points 实现：
//   每个粒子从地面中心出发，按高度自下而上、带螺旋地升腾到位，
//   到位后持续呼吸闪烁；整棵树成型后缓慢自转。
// ============================================================
import * as THREE from 'three'
import { CONFIG } from './config.js'
import { makeGlowTexture, makeRand, clamp, smoothstep } from './particles.js'

const TREE_H = 7.6
const TREE_R = 2.7

export function createTree(scene, isMobile, glowTex) {
  const rnd = makeRand(20261225)
  const treeCount = isMobile ? CONFIG.particles.treeMobile : CONFIG.particles.tree
  const group = new THREE.Group()
  group.position.y = 0
  scene.add(group)

  // ---------- 树身粒子 ----------
  const target = new Float32Array(treeCount * 3)
  const start = new Float32Array(treeCount * 3)
  const aSize = new Float32Array(treeCount)
  const aColor = new Float32Array(treeCount * 3)
  const aPhase = new Float32Array(treeCount)
  const aHeight = new Float32Array(treeCount)
  const aBurst = new Float32Array(treeCount * 3) // 炸开方向：每个粒子随机一个散开方向
  const palette = [
    new THREE.Color(CONFIG.colors.tree.silver),
    new THREE.Color(CONFIG.colors.tree.ice),
    new THREE.Color(CONFIG.colors.tree.gold),
    new THREE.Color(CONFIG.colors.tree.champagne)
  ]
  for (let i = 0; i < treeCount; i++) {
    const h = Math.pow(rnd(), 0.82) // 高度 0=底部 1=树顶，底部更密
    const rMax = (1 - h) * TREE_R
    const r = rMax * Math.sqrt(rnd()) * 0.96
    const a = rnd() * Math.PI * 2
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const y = 0.15 + h * TREE_H
    target[i * 3] = x
    target[i * 3 + 1] = y
    target[i * 3 + 2] = z
    // 出发点：地面中心附近，带一点随机
    start[i * 3] = (rnd() - 0.5) * 0.6
    start[i * 3 + 1] = 0.1 + rnd() * 0.3
    start[i * 3 + 2] = (rnd() - 0.5) * 0.6
    const pick = rnd()
    const col = pick < 0.5 ? palette[0] : pick < 0.78 ? palette[1] : pick < 0.92 ? palette[2] : palette[3]
    aColor[i * 3] = col.r
    aColor[i * 3 + 1] = col.g
    aColor[i * 3 + 2] = col.b
    aSize[i] = 0.09 + rnd() * 0.22
    aPhase[i] = rnd() * Math.PI * 2
    aHeight[i] = h
    // 随机散开方向（球面均匀）
    const bt = rnd() * Math.PI * 2
    const bp = Math.acos(2 * rnd() - 1)
    aBurst[i * 3] = Math.sin(bp) * Math.cos(bt)
    aBurst[i * 3 + 1] = Math.cos(bp) * 0.7 + 0.3
    aBurst[i * 3 + 2] = Math.sin(bp) * Math.sin(bt)
  }
  const treeGeo = new THREE.BufferGeometry()
  treeGeo.setAttribute('position', new THREE.BufferAttribute(target, 3))
  treeGeo.setAttribute('aStart', new THREE.BufferAttribute(start, 3))
  treeGeo.setAttribute('aBurst', new THREE.BufferAttribute(aBurst, 3))
  treeGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1))
  treeGeo.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3))
  treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1))
  treeGeo.setAttribute('aHeight', new THREE.BufferAttribute(aHeight, 1))

  const treeUniforms = {
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uExplode: { value: 0 }, // 0 = 聚成树形，1 = 完全炸散
    uTint: { value: new THREE.Color(0xffffff) }, // 主题色：乘到树身粒子上
    uMap: { value: glowTex },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
  }
  const treeMat = new THREE.ShaderMaterial({
    uniforms: treeUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aStart;
      attribute vec3 aBurst;
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aHeight;
      uniform float uTime;
      uniform float uProgress;
      uniform float uExplode;
      uniform vec3 uTint;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        // 自下而上：高度越低越先到位
        float p = smoothstep(aHeight * 0.85, aHeight * 0.85 + 0.30, uProgress);
        vec3 pos = mix(aStart, position, p);
        // 生长过程中的螺旋
        float ang = (1.0 - p) * 4.0;
        float c = cos(ang), s = sin(ang);
        pos.xz = mat2(c, -s, s, c) * pos.xz;
        // 炸开：沿各自的随机方向散开，越高散得越远
        pos += aBurst * uExplode * (2.0 + aHeight * 3.5);
        // 到位后的呼吸闪烁
        float tw = 0.65 + 0.35 * sin(uTime * 2.0 + aPhase);
        vColor = aColor * uTint * (0.75 + 0.45 * tw);
        vAlpha = (0.25 + 0.75 * p) * (1.0 - uExplode * 0.45);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = aSize * uPixelRatio * (0.8 + 0.35 * tw) * (240.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vColor, tex.a * vAlpha);
      }`
  })
  const treePoints = new THREE.Points(treeGeo, treeMat)
  treePoints.frustumCulled = false
  group.add(treePoints)

  // ---------- 螺旋流光灯带 ----------
  const garlandCount = CONFIG.particles.garland
  const gPos = new Float32Array(garlandCount * 3)
  const gCol = new Float32Array(garlandCount * 3)
  const TURNS = 5
  for (let i = 0; i < garlandCount; i++) {
    const s = i / garlandCount
    const r = (1 - s) * TREE_R + 0.12
    const a = s * TURNS * Math.PI * 2
    gPos[i * 3] = Math.cos(a) * r
    gPos[i * 3 + 1] = 0.2 + s * TREE_H
    gPos[i * 3 + 2] = Math.sin(a) * r
    const warm = i % 3 === 0
    gCol[i * 3] = warm ? 1.0 : 0.75
    gCol[i * 3 + 1] = warm ? 0.85 : 0.9
    gCol[i * 3 + 2] = warm ? 0.55 : 1.0
  }
  const garlandGeo = new THREE.BufferGeometry()
  garlandGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3))
  garlandGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3))
  const garlandMat = new THREE.PointsMaterial({
    size: 0.16, map: glowTex, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  })
  const garland = new THREE.Points(garlandGeo, garlandMat)
  garland.frustumCulled = false
  group.add(garland)

  // ---------- 多色呼吸彩灯 ----------
  const lightCount = CONFIG.particles.lights
  const lPos = new Float32Array(lightCount * 3)
  const lCol = new Float32Array(lightCount * 3)
  const lightColors = CONFIG.colors.lights.map((c) => new THREE.Color(c))
  for (let i = 0; i < lightCount; i++) {
    const h = 0.05 + rnd() * 0.9
    const r = (1 - h) * TREE_R * 0.98
    const a = rnd() * Math.PI * 2
    lPos[i * 3] = Math.cos(a) * r
    lPos[i * 3 + 1] = 0.2 + h * TREE_H
    lPos[i * 3 + 2] = Math.sin(a) * r
    const col = lightColors[i % lightColors.length]
    lCol[i * 3] = col.r; lCol[i * 3 + 1] = col.g; lCol[i * 3 + 2] = col.b
  }
  const lightGeo = new THREE.BufferGeometry()
  lightGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3))
  lightGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3))
  const lightMat = new THREE.PointsMaterial({
    size: 0.24, map: glowTex, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  })
  const lights = new THREE.Points(lightGeo, lightMat)
  lights.frustumCulled = false
  group.add(lights)

  // ---------- 树顶星：五角星拉伸体 + 辉光贴片 ----------
  const starGroup = new THREE.Group()
  starGroup.position.set(0, TREE_H + 0.45, 0)
  starGroup.scale.setScalar(0.001)
  const starShape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? 0.55 : 0.23
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const x = Math.cos(a) * rad
    const y = Math.sin(a) * rad
    if (i === 0) starShape.moveTo(x, y); else starShape.lineTo(x, y)
  }
  starShape.closePath()
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 })
  starGeo.center()
  const starMesh = new THREE.Mesh(
    starGeo,
    new THREE.MeshBasicMaterial({ color: 0xfff3c0 })
  )
  starGroup.add(starMesh)
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffe9a8, transparent: true, opacity: 0.9,
    depthWrite: false, blending: THREE.AdditiveBlending
  }))
  starGlow.scale.setScalar(3.2)
  starGroup.add(starGlow)
  const starLight = new THREE.PointLight(0xffd98c, 0, 12, 1.6)
  starGroup.add(starLight)
  group.add(starGroup)

  // ---------- 树底礼盒（可点击打开，里面藏着圣诞礼物） ----------
  // 每个礼盒 = 盒身 + 可掀开的盖子 + 藏在里面的礼物（初始缩到看不见）
  function makeGiftContent(kind, glow) {
    const g = new THREE.Group()
    if (kind === 'star') {
      const shape = new THREE.Shape()
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 0.34 : 0.14
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const x = Math.cos(a) * rad
        const y = Math.sin(a) * rad
        if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y)
      }
      shape.closePath()
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false })
      geo.center()
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd166 })))
    } else if (kind === 'tree') {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.55, 12),
        new THREE.MeshBasicMaterial({ color: 0x2fae6e })
      )
      cone.position.y = 0.28
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8),
        new THREE.MeshBasicMaterial({ color: 0x8a5a2b })
      )
      trunk.position.y = -0.02
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe9a8 })
      )
      top.position.y = 0.58
      g.add(cone, trunk, top)
    } else if (kind === 'heart') {
      const shape = new THREE.Shape()
      shape.moveTo(0, -0.28)
      shape.bezierCurveTo(-0.42, -0.02, -0.32, 0.3, 0, 0.12)
      shape.bezierCurveTo(0.32, 0.3, 0.42, -0.02, 0, -0.28)
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 })
      geo.center()
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff7fb3 })))
    } else {
      // crystal：冰晶雪花（八面体）
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32),
        new THREE.MeshBasicMaterial({ color: 0x9fd4ff })
      )
      g.add(crystal)
    }
    const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xffe9a8, transparent: true, opacity: 0.55,
      depthWrite: false, blending: THREE.AdditiveBlending
    }))
    glowSprite.scale.setScalar(1.0)
    g.add(glowSprite)
    return g
  }

  const giftColors = [0xc0392b, 0x2e6fb0, 0x8e44ad]
  const gifts = new THREE.Group()
  const giftDefs = [
    { x: 2.1, z: 1.2, s: 0.42, c: 0 },
    { x: -2.3, z: 0.9, s: 0.34, c: 1 },
    { x: 1.4, z: -1.9, s: 0.3, c: 2 },
    { x: -1.2, z: -2.2, s: 0.38, c: 0 }
  ]
  const giftList = []
  const giftMeshes = []
  giftDefs.forEach((d, i) => {
    const def = CONFIG.gifts[i % CONFIG.gifts.length]
    const giftGroup = new THREE.Group()
    giftGroup.position.set(d.x, 0, d.z)
    giftGroup.rotation.y = rnd() * Math.PI
    // 盒身
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(d.s, d.s * 0.72, d.s),
      new THREE.MeshBasicMaterial({ color: giftColors[d.c] })
    )
    body.position.y = d.s * 0.36
    giftGroup.add(body)
    // 盒身上的丝带
    const ribbonH = new THREE.Mesh(
      new THREE.BoxGeometry(d.s * 1.02, d.s * 0.14, d.s * 1.02),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8 })
    )
    ribbonH.position.y = d.s * 0.36
    const ribbonV = new THREE.Mesh(
      new THREE.BoxGeometry(d.s * 0.14, d.s * 0.72, d.s * 1.02),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8 })
    )
    ribbonV.position.y = d.s * 0.36
    giftGroup.add(ribbonH, ribbonV)
    // 盖子（可掀开）：单独一组，方便做掀盖动画
    const lidGroup = new THREE.Group()
    lidGroup.position.y = d.s * 0.72
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(d.s * 1.08, d.s * 0.18, d.s * 1.08),
      new THREE.MeshBasicMaterial({ color: giftColors[d.c], transparent: true })
    )
    lid.position.y = d.s * 0.09
    const lidRibbon = new THREE.Mesh(
      new THREE.BoxGeometry(d.s * 0.16, d.s * 0.2, d.s * 1.1),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true })
    )
    lidRibbon.position.y = d.s * 0.09
    lidGroup.add(lid, lidRibbon)
    giftGroup.add(lidGroup)
    // 藏在里面的礼物，初始缩到最小
    const content = makeGiftContent(def.kind, glowTex)
    content.position.y = d.s * 0.72 + 0.32
    content.scale.setScalar(0.001)
    content.visible = false
    giftGroup.add(content)
    // 隐形大号点击区：树成型后会缓慢自转，礼盒位置一直在动，
    // 只按盒子本身很难点中，所以用一个比盒子大一圈的隐形球来接点击
    const hitArea = new THREE.Mesh(
      new THREE.SphereGeometry(d.s * 1.6, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    )
    hitArea.position.y = d.s * 0.55
    giftGroup.add(hitArea)
    const gift = {
      group: giftGroup, lidGroup, lid, lidRibbon, content,
      lidHomeY: d.s * 0.72, contentHomeY: d.s * 0.72 + 0.32,
      name: def.name, kind: def.kind,
      opened: false, openT: 0, phase: rnd() * Math.PI * 2
    }
    giftGroup.traverse((o) => { o.userData.gift = gift })
    giftList.push(gift)
    giftMeshes.push(giftGroup)
    gifts.add(giftGroup)
  })
  gifts.visible = false
  group.add(gifts)

  function resetGifts() {
    for (const gift of giftList) {
      gift.opened = false
      gift.openT = 0
      gift.lidGroup.position.y = gift.lidHomeY
      gift.lidGroup.rotation.z = 0
      gift.lid.material.opacity = 1
      gift.lidRibbon.material.opacity = 1
      gift.content.visible = false
      gift.content.scale.setScalar(0.001)
      gift.content.position.y = gift.contentHomeY
    }
  }

  function openGift(gift) {
    if (!gift) return false
    const wasOpened = gift.opened
    gift.opened = true
    gift.openT = 0
    gift.content.visible = true
    return wasOpened
  }

  function easeOutBack(x) {
    const c1 = 1.70158
    const c3 = c1 + 1
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
  }

  // 树心暖光：成型后点亮
  const coreLight = new THREE.PointLight(0xffc86e, 0, 14, 1.8)
  coreLight.position.set(0, 3.4, 0)
  group.add(coreLight)

  // ---------- 地面金色星环：同心圆粒子漩涡 ----------
  const ringCount = isMobile ? CONFIG.particles.ringMobile : CONFIG.particles.ring
  const rPos = new Float32Array(ringCount * 3)
  const rCol = new Float32Array(ringCount * 3)
  const ringGold = new THREE.Color(CONFIG.colors.ring.gold)
  const ringSilver = new THREE.Color(CONFIG.colors.ring.silver)
  for (let i = 0; i < ringCount; i++) {
    const ring = Math.floor(rnd() * 6) // 6 个同心环
    const radius = 3.1 + ring * 0.85 + rnd() * 0.5
    const a = rnd() * Math.PI * 2
    rPos[i * 3] = Math.cos(a) * radius
    rPos[i * 3 + 1] = 0.02 + rnd() * 0.06
    rPos[i * 3 + 2] = Math.sin(a) * radius
    const col = rnd() < 0.72 ? ringGold : ringSilver
    const b = 0.55 + rnd() * 0.45
    rCol[i * 3] = col.r * b; rCol[i * 3 + 1] = col.g * b; rCol[i * 3 + 2] = col.b * b
  }
  const ringGeo = new THREE.BufferGeometry()
  ringGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3))
  ringGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3))
  const ringMat = new THREE.PointsMaterial({
    size: 0.09, map: glowTex, vertexColors: true, transparent: true,
    opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  })
  const ringGroup = new THREE.Group()
  const ring = new THREE.Points(ringGeo, ringMat)
  ring.frustumCulled = false
  ringGroup.add(ring)
  scene.add(ringGroup)

  // ---------- 流星光球（点击开启后螺旋滑行） ----------
  const meteor = new THREE.Group()
  const meteorCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  )
  const meteorGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffe9a8, transparent: true, opacity: 0.95,
    depthWrite: false, blending: THREE.AdditiveBlending
  }))
  meteorGlow.scale.setScalar(2.4)
  meteor.add(meteorCore, meteorGlow)
  meteor.visible = false
  scene.add(meteor)

  let growth = 0
  let explode = 0 // 当前炸散进度 0–1
  let explodeTarget = 0
  let autoRotate = true

  function applyExplodeVisuals() {
    treeUniforms.uExplode.value = explode
    const k = 1 - explode
    garlandMat.opacity = clamp((growth - 0.25) * 2.2, 0, 0.95) * k
    lightMat.opacity = clamp((growth - 0.45) * 2.0, 0, 0.95) * k
    const sp = smoothstep(0.92, 1.0, growth)
    starGroup.scale.setScalar(Math.max(0.001, sp * (1 - explode * 0.9)))
    starLight.intensity = sp * 22 * k
    coreLight.intensity = growth * 14 * (1 - explode * 0.7)
    gifts.visible = growth > 0.85 && explode < 0.5
  }

  return {
    group,
    ringGroup,
    meteor,
    gifts: giftList,
    giftMeshes,
    openGift,
    resetGifts,
    get exploded() { return explodeTarget > 0.5 },
    /** 粒子炸散 */
    explode() { explodeTarget = 1 },
    /** 粒子重新汇聚成树 */
    reassemble() { explodeTarget = 0 },
    toggleExplode() { explodeTarget = explodeTarget > 0.5 ? 0 : 1 },
    /** 主题色：树身粒子色调 + 彩灯 / 灯带 / 星环 */
    setTheme(tintHex) {
      const tint = new THREE.Color(tintHex)
      treeUniforms.uTint.value.copy(tint)
      garlandMat.color.copy(tint)
      lightMat.color.copy(tint)
      ringMat.color.copy(tint)
    },
    setAutoRotate(v) { autoRotate = !!v },
    get autoRotate() { return autoRotate },
    treeHeight: TREE_H,
    get growth() {
      return growth
    },
    setGrowth(p) {
      growth = clamp(p, 0, 1)
      treeUniforms.uProgress.value = growth
      garlandMat.opacity = clamp((growth - 0.25) * 2.2, 0, 0.95)
      lightMat.opacity = clamp((growth - 0.45) * 2.0, 0, 0.95)
      // 树顶星最后点亮
      const sp = smoothstep(0.92, 1.0, growth)
      starGroup.scale.setScalar(Math.max(0.001, sp))
      starLight.intensity = sp * 22
      coreLight.intensity = growth * 14
      gifts.visible = growth > 0.85
    },
    reset() {
      this.setGrowth(0)
      group.rotation.y = 0
      resetGifts()
      explode = 0
      explodeTarget = 0
      treeUniforms.uExplode.value = 0
    },
    update(t, dt) {
      treeUniforms.uTime.value = t
      // 炸散 / 汇聚动画：向目标值平滑过渡
      if (Math.abs(explodeTarget - explode) > 0.001) {
        explode += (explodeTarget - explode) * Math.min(1, dt * 2.4)
        if (Math.abs(explodeTarget - explode) < 0.01) explode = explodeTarget
        applyExplodeVisuals()
      }
      // 礼盒开盖动画：盖子掀起 + 礼物弹出来，之后礼物轻轻上下浮动、缓慢自转
      for (const gift of giftList) {
        if (!gift.opened) continue
        if (gift.openT < 1) {
          gift.openT = Math.min(1, gift.openT + dt * 1.8)
          const e = easeOutBack(gift.openT)
          gift.content.scale.setScalar(Math.max(0.001, e))
          gift.lidGroup.position.y = gift.lidHomeY + gift.openT * 0.85
          gift.lidGroup.rotation.z = -gift.openT * 0.9
          gift.lid.material.opacity = 1 - gift.openT * 0.85
          gift.lidRibbon.material.opacity = 1 - gift.openT * 0.85
        } else {
          gift.content.position.y = gift.contentHomeY + Math.sin(t * 2 + gift.phase) * 0.07
          gift.content.rotation.y += dt * 0.8
        }
      }
      // 星环缓慢旋转 + 呼吸
      ringGroup.rotation.y = t * 0.045
      ringMat.opacity = 0.82 + 0.14 * Math.sin(t * 0.9)
      // 成型后整棵树缓慢自转（可由自动旋转开关关掉）
      if (growth >= 1 && autoRotate) {
        group.rotation.y += dt * 0.12
        starGroup.rotation.y = t * 0.6
        starGlow.material.opacity = 0.75 + 0.2 * Math.sin(t * 2.4)
      }
      // 彩灯呼吸
      if (lightMat.opacity > 0) {
        lightMat.opacity = clamp((growth - 0.45) * 2.0, 0, 0.95) * (0.75 + 0.25 * Math.sin(t * 2.2))
      }
    }
  }
}
