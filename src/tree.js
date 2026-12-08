// ============================================================
// tree.js —— 粒子圣诞树 + 地面金色星环 + 流星光球 + 礼盒
// 树身用自定义 Shader 的 Points 实现：
//   每个粒子从地面中心出发，按高度自下而上、带螺旋地升腾到位，
//   到位后持续呼吸闪烁；整棵树成型后缓慢自转。
// ============================================================
import * as THREE from 'three'
import { CONFIG } from './config.js'
import { makeGlowTexture, makeDotTexture, makeLeafTexture, makeGoldStarTexture, makeSnowflakeTexture, makeRand, clamp, smoothstep } from './particles.js'

const TREE_H = 7.6
const TREE_R = 2.7
const TIERS = 9 // 松针分层：9 层枝叶，每层边缘下垂，轮廓呈阶梯状而非光滑圆锥

/** 该高度处的树冠半径：光滑圆锥 × 阶梯起伏（每层边缘略宽、层间略收） */
function radiusAt(h) {
  const base = (1 - h) * TREE_R
  const scallop = 1 + 0.15 * Math.sin(h * Math.PI * TIERS)
  return Math.max(0.05, base * scallop)
}

export function createTree(scene, isMobile, glowTex) {
  const rnd = makeRand(20261225)
  const dotTex = makeDotTexture() // 灯带 / 彩灯 / 星环 / 星点仍用小圆点
  const leafTex = makeLeafTexture() // 树身松针用细长针叶贴图：圆点叠起来就是“一坨色块”
  const treeCount = isMobile ? CONFIG.particles.treeMobile : CONFIG.particles.tree
  const group = new THREE.Group()
  group.position.y = 0
  scene.add(group)

  // ---------- 树身松针：分层枝叶 + 细小叶形粒子 ----------
  // 圆点 + 实心底衬叠出来是“一坨颜色”：表面平滑、颜色均匀，没有树叶感；
  // 改成小叶形贴图 + 更大的深浅/大小变化 + 更密的数量，靠针叶本身出质感，
  // 底衬只保留很暗的半透明阴影（针叶缝里的暗部），不再是一块亮面。
  const target = new Float32Array(treeCount * 3)
  const start = new Float32Array(treeCount * 3)
  const aSize = new Float32Array(treeCount)
  const aColor = new Float32Array(treeCount * 3)
  const aPhase = new Float32Array(treeCount)
  const aHeight = new Float32Array(treeCount)
  const aRot = new Float32Array(treeCount) // 每片针叶的朝向（弧度）：shader 里旋转贴图，针叶方向各异才像真树
  const aBurst = new Float32Array(treeCount * 3) // 炸开方向：每个粒子随机一个散开方向
  const foliagePalette = CONFIG.colors.foliage.map((c) => new THREE.Color(c))
  const goldTip = new THREE.Color(CONFIG.colors.foliageGold)
  const frostTip = new THREE.Color(CONFIG.colors.foliageFrost)
  for (let i = 0; i < treeCount; i++) {
    // 高度按表面积均匀取样：h = 1 - sqrt(U)，密度 ∝ (1-h) ∝ 树冠半径，
    // 这样单位面积上的针叶数上下一致；之前用 pow(rnd, 0.7)，顶部单位面积
    // 的针叶是底部的 20 多倍，上下分布极不均匀，看着很突兀。
    const h = 1 - Math.sqrt(rnd())
    const rMax = radiusAt(h)
    const kind = rnd()
    let r, a
    if (kind < 0.55) {
      // 枝叶表面：贴在轮廓上，边缘处微微下垂
      r = rMax * (0.86 + rnd() * 0.14)
      a = rnd() * Math.PI * 2
    } else if (kind < 0.85) {
      // 枝条射线：固定 12 个方向之一，沿枝条由内向外排布
      const branch = Math.floor(rnd() * 12)
      a = (branch / 12) * Math.PI * 2 + (rnd() - 0.5) * 0.22
      r = rMax * (0.15 + rnd() * 0.85)
    } else {
      // 内部填充：暗色打底，让树身有厚度、不透光
      r = rMax * Math.sqrt(rnd()) * 0.8
      a = rnd() * Math.PI * 2
    }
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    // 枝叶边缘下垂：越靠外越低（层与层之间看得出分界，但别太陡，免得断层感突兀）
    const droop = Math.pow(r / Math.max(0.05, rMax), 2) * 0.30
    const y = 0.15 + h * TREE_H - droop
    target[i * 3] = x
    target[i * 3 + 1] = y
    target[i * 3 + 2] = z
    // 出发点：地面中心附近，带一点随机
    start[i * 3] = (rnd() - 0.5) * 0.6
    start[i * 3 + 1] = 0.1 + rnd() * 0.3
    start[i * 3 + 2] = (rnd() - 0.5) * 0.6
    const pick = rnd()
    const col = pick < 0.97
      ? foliagePalette[Math.floor(rnd() * foliagePalette.length)]
      : pick < 0.98 ? goldTip : frostTip // 金色针尖只剩 1%、霜点 2%：再多就是满树塑料亮点
    const shade = 0.6 + rnd() * 0.55 // 深浅拉大：暗绿打底、亮绿针尖，缝隙透出暗色才有深度
    aColor[i * 3] = col.r * shade
    aColor[i * 3 + 1] = col.g * shade
    aColor[i * 3 + 2] = col.b * shade
    aSize[i] = 0.06 + rnd() * 0.08 // 针叶更细更密（0.06–0.14）：视频里的针叶细密如绒，粗针叶才像塑料
    aPhase[i] = rnd() * Math.PI * 2
    aHeight[i] = h
    aRot[i] = rnd() * Math.PI * 2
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
  treeGeo.setAttribute('aRot', new THREE.BufferAttribute(aRot, 1))

  const treeUniforms = {
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uExplode: { value: 0 }, // 0 = 聚成树形，1 = 完全炸散
    uTint: { value: new THREE.Color(0xffffff) }, // 主题色：乘到树身粒子上
    uHue: { value: 0 }, // 色相偏移（弧度）：成型后整棵树缓慢变色，绿→蓝→紫→红→绿
    uMap: { value: leafTex }, // 细腻小叶贴图，不是柔光圆点
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
  }
  const treeMat = new THREE.ShaderMaterial({
    uniforms: treeUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending, // 关键：普通混合，叠加不再越叠越白
    vertexShader: /* glsl */ `
      attribute vec3 aStart;
      attribute vec3 aBurst;
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aHeight;
      attribute float aRot;
      uniform float uTime;
      uniform float uProgress;
      uniform float uExplode;
      uniform vec3 uTint;
      uniform float uHue;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRot;
      // 色相旋转矩阵（绕亮度轴旋转；转置即反向，动画来回摆动时无影响）
      vec3 hueRotate(vec3 c, float angle) {
        float co = cos(angle);
        float si = sin(angle);
        mat3 m = mat3(
          vec3(0.299 + 0.701 * co + 0.114 * si, 0.299 - 0.299 * co - 0.114 * si, 0.299 - 0.299 * co + 0.886 * si),
          vec3(0.587 - 0.587 * co + 0.114 * si, 0.587 + 0.413 * co + 0.114 * si, 0.587 - 0.587 * co - 0.114 * si),
          vec3(0.114 - 0.114 * co - 0.701 * si, 0.114 - 0.114 * co + 0.299 * si, 0.114 + 0.886 * co - 0.114 * si)
        );
        return m * c;
      }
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
        // 细微闪烁：幅度很小，只让松针“活”起来，不再整棵闪成光球
        float tw = 0.88 + 0.12 * sin(uTime * 1.6 + aPhase);
        vColor = hueRotate(aColor * uTint, uHue) * tw;
        vAlpha = (0.35 + 0.65 * p) * (1.0 - uExplode * 0.45);
        vRot = aRot;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = aSize * uPixelRatio * (240.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRot;
      void main() {
        // 每片针叶按自己的朝向旋转贴图：细长针叶方向各异，才有针叶的走向和重叠感
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRot), s = sin(vRot);
        uv = mat2(c, -s, s, c) * uv + 0.5;
        vec4 tex = texture2D(uMap, uv);
        gl_FragColor = vec4(vColor, tex.a * vAlpha);
      }`
  })
  const treePoints = new THREE.Points(treeGeo, treeMat)
  treePoints.frustumCulled = false
  group.add(treePoints)

  // ---------- 底衬已删除：光滑锥体就是“一坨颜色”的来源 ----------
  // 之前不管多暗多透明，只要有一层连续曲面，层边、树尖和轮廓外侧就会露出一大片
  // 光滑“底板”，针叶只是浮在它上面；真树的实心感来自针叶本身的密度和深浅，
  // 不是一块板。删掉底衬后，树身由 9.5 万片细针叶 + 暗色内部填充构成，
  // 缝隙里透出的是暗绿针叶和夜空，像真松树一样有深度。
  // 树干已彻底删除：它从头到尾都不出现，视频里的树也没有树桩。

  // ---------- 螺旋流光灯带：细金线，贴着阶梯树冠走 ----------
  const garlandCount = CONFIG.particles.garland
  const gPos = new Float32Array(garlandCount * 3)
  const gCol = new Float32Array(garlandCount * 3)
  const TURNS = 5
  for (let i = 0; i < garlandCount; i++) {
    const s = i / garlandCount
    const r = radiusAt(s) + 0.1
    const a = s * TURNS * Math.PI * 2
    gPos[i * 3] = Math.cos(a) * r
    gPos[i * 3 + 1] = 0.2 + s * TREE_H
    gPos[i * 3 + 2] = Math.sin(a) * r
    // 全部暖金色：之前每 3 个点里有 2 个是冷白/冰蓝，整条带子看着是银白色虚线，不是金色彩带
    const v = 0.85 + rnd() * 0.15
    gCol[i * 3] = 1.0 * v
    gCol[i * 3 + 1] = (0.75 + rnd() * 0.15) * v
    gCol[i * 3 + 2] = (0.3 + rnd() * 0.2) * v
  }
  const garlandGeo = new THREE.BufferGeometry()
  garlandGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3))
  garlandGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3))
  const garlandMat = new THREE.PointsMaterial({
    size: 0.15, map: dotTex, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  })
  const garland = new THREE.Points(garlandGeo, garlandMat)
  garland.frustumCulled = false
  group.add(garland)

  // ---------- 灯带上的金色五角星：沿螺旋每隔一段挂一颗，闪烁发光 ----------
  // 用户要彩带更炫亮、上面多一些金色五角星：星星用四角星芒贴片 + 加色混合，
  // 大小不一、各自闪烁，亮度跟着灯带一起淡入 / 炸开时一起消失
  const garlandStarMat = new THREE.SpriteMaterial({
    map: makeGoldStarTexture(), color: 0xffd166, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending
  })
  const garlandStars = []
  const garlandStarCount = CONFIG.particles.garlandStars
  for (let i = 0; i < garlandStarCount; i++) {
    const s = (i + 0.5) / garlandStarCount
    const r = radiusAt(s) + 0.12
    const a = s * TURNS * Math.PI * 2
    const spr = new THREE.Sprite(garlandStarMat)
    spr.position.set(Math.cos(a) * r, 0.2 + s * TREE_H, Math.sin(a) * r)
    const base = 0.3 + rnd() * 0.15 // 金星再大一点，五角星形状才看得清
    spr.scale.setScalar(base)
    spr.userData.phase = rnd() * Math.PI * 2
    spr.userData.base = base
    group.add(spr)
    garlandStars.push(spr)
  }

  // ---------- 多色呼吸彩灯 ----------
  const lightCount = CONFIG.particles.lights
  const lPos = new Float32Array(lightCount * 3)
  const lCol = new Float32Array(lightCount * 3)
  const lightColors = CONFIG.colors.lights.map((c) => new THREE.Color(c))
  for (let i = 0; i < lightCount; i++) {
    const h = 0.05 + rnd() * 0.9
    const r = radiusAt(h) * 1.02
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
    size: 0.11, map: dotTex, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  })
  const lights = new THREE.Points(lightGeo, lightMat)
  lights.frustumCulled = false
  group.add(lights)

  // ---------- 树顶星：精致的双层描边五角星（照视频里 0:02 那颗星） ----------
  // 视频里的星不是一根细线：外层大星 + 内层小星双层描边，轮廓上密密麻麻
  // 嵌满金色粒子，星芒之间还有细密的金线，中心亮、边缘锐，非常精致；
  // 之前只有一根细线 + 60 个点，放大看太简陋。
  const STAR_FORM_Y = 3.4 // 星最初在画面中央形成的位置（开场先画星，再升到顶）
  const STAR_TOP_Y = TREE_H + 0.45
  const starGroup = new THREE.Group()
  starGroup.position.set(0, STAR_FORM_Y, 0)
  starGroup.scale.setScalar(0.001)
  function starOutlinePoints(outer, inner, rot) {
    const pts = []
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? outer : inner
      const a = (i * Math.PI) / 5 - Math.PI / 2 + rot
      pts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, 0))
    }
    pts.push(pts[0].clone())
    return pts
  }
  function dotsAlongOutline(pts, count, pos, offset) {
    for (let i = 0; i < count; i++) {
      const seg = Math.floor((i / count) * 10)
      const t = (i / count) * 10 - seg
      const p0 = pts[seg]
      const p1 = pts[seg + 1]
      pos[offset + i * 3] = p0.x + (p1.x - p0.x) * t
      pos[offset + i * 3 + 1] = p0.y + (p1.y - p0.y) * t
      pos[offset + i * 3 + 2] = 0
    }
  }
  const starOuter = starOutlinePoints(0.72, 0.30, 0)
  const starInner = starOutlinePoints(0.42, 0.18, Math.PI / 5) // 内层小星转 36°，星角错开
  const starLineGeo = new THREE.BufferGeometry().setFromPoints(starOuter)
  const starLine = new THREE.Line(
    starLineGeo,
    new THREE.LineBasicMaterial({ color: 0xffd98c, transparent: true, opacity: 0.95 })
  )
  starGroup.add(starLine)
  const starInnerGeo = new THREE.BufferGeometry().setFromPoints(starInner)
  starGroup.add(new THREE.Line(
    starInnerGeo,
    new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.8 })
  ))
  // 轮廓金点：外层 200 + 内层 130，密密地嵌在两条描边上
  const starDotCount = 330
  const starDotPos = new Float32Array(starDotCount * 3)
  dotsAlongOutline(starOuter, 200, starDotPos, 0)
  dotsAlongOutline(starInner, 130, starDotPos, 200)
  const starDotGeo = new THREE.BufferGeometry()
  starDotGeo.setAttribute('position', new THREE.BufferAttribute(starDotPos, 3))
  const starDots = new THREE.Points(starDotGeo, new THREE.PointsMaterial({
    size: 0.075, map: dotTex, color: 0xffe9a8, transparent: true,
    opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  }))
  starDots.frustumCulled = false
  starGroup.add(starDots)
  // 星芒内线：中心到 5 个星角各一条细金线，像视频里星心的放射纹
  const spokeCount = 70
  const spokePos = new Float32Array(spokeCount * 3)
  for (let i = 0; i < spokeCount; i++) {
    const tip = i % 5
    const a = (tip * Math.PI * 2) / 5 - Math.PI / 2
    const tt = 0.08 + (Math.floor(i / 5) / 14) * 0.85
    const jitter = (rnd() - 0.5) * 0.06
    spokePos[i * 3] = Math.cos(a) * 0.72 * tt + Math.cos(a + Math.PI / 2) * jitter
    spokePos[i * 3 + 1] = Math.sin(a) * 0.72 * tt + Math.sin(a + Math.PI / 2) * jitter
    spokePos[i * 3 + 2] = 0
  }
  const spokeGeo = new THREE.BufferGeometry()
  spokeGeo.setAttribute('position', new THREE.BufferAttribute(spokePos, 3))
  const starSpokes = new THREE.Points(spokeGeo, new THREE.PointsMaterial({
    size: 0.06, map: dotTex, color: 0xffd98c, transparent: true,
    opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  }))
  starSpokes.frustumCulled = false
  starGroup.add(starSpokes)
  // 星体填充：星形内部密密地填满金色粒子，像视频里那颗“fancy 粒子星”
  // （之前只有轮廓有点，放大看中间是空的，只有光晕）
  const fillCount = 550
  const fillPos = new Float32Array(fillCount * 3)
  function pointInStar(x, y) {
    // 射线法：点是否在 10 顶点星形多边形内
    let inside = false
    for (let i = 0, j = 9; i < 10; j = i++) {
      const xi = starOuter[i].x, yi = starOuter[i].y
      const xj = starOuter[j].x, yj = starOuter[j].y
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside
    }
    return inside
  }
  let fi = 0
  let guard = 0
  while (fi < fillCount && guard < fillCount * 40) {
    guard++
    const x = (rnd() - 0.5) * 1.44
    const y = (rnd() - 0.5) * 1.44
    if (!pointInStar(x, y)) continue
    fillPos[fi * 3] = x
    fillPos[fi * 3 + 1] = y
    fillPos[fi * 3 + 2] = 0
    fi++
  }
  const fillGeo = new THREE.BufferGeometry()
  fillGeo.setAttribute('position', new THREE.BufferAttribute(fillPos, 3))
  const starFill = new THREE.Points(fillGeo, new THREE.PointsMaterial({
    size: 0.055, map: dotTex, color: 0xffd98c, transparent: true,
    opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  }))
  starFill.frustumCulled = false
  starGroup.add(starFill)
  // 星心一小团柔光：很小很淡，只给星星中心一点亮度，不是大圆盘
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffe9a8, transparent: true, opacity: 0.3,
    depthWrite: false, blending: THREE.AdditiveBlending
  }))
  starGlow.scale.setScalar(1.9)
  starGroup.add(starGlow)
  const starLight = new THREE.PointLight(0xffd98c, 0, 12, 1.6)
  starGroup.add(starLight)
  group.add(starGroup)

  // ---------- 树身挂饰：小巧的立体彩球（标准材质，带真实高光） ----------
  // 旧版是扁平纯色圆点，像卡通贴纸；改用金属感标准材质，靠场景点光源打出高光
  const ornamentColors = [0xd23b3b, 0xffc94d, 0x4d8dff, 0xe8eefc, 0xff8fb3]
  const ornamentMats = []
  const ornaments = new THREE.Group()
  for (let i = 0; i < CONFIG.particles.ornaments; i++) {
    const h = 0.08 + rnd() * 0.82
    const a = rnd() * Math.PI * 2
    const r = radiusAt(h) * 0.98
    const mat = new THREE.MeshStandardMaterial({
      color: ornamentColors[i % ornamentColors.length],
      roughness: 0.25, metalness: 0.55, transparent: true, opacity: 0,
      // 自发光：深色球（蓝/红）在暗绿树身上也能看清颜色，不再是小黑点
      emissive: ornamentColors[i % ornamentColors.length], emissiveIntensity: 0.45
    })
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05 + rnd() * 0.04, 16, 16), mat)
    ball.position.set(Math.cos(a) * r, 0.2 + h * TREE_H, Math.sin(a) * r)
    ornamentMats.push(mat)
    ornaments.add(ball)
  }
  group.add(ornaments)

  // ---------- 树身雪花 + 金色小铃铛（圣诞饰品） ----------
  // 雪花：白色六角冰晶贴片，贴在枝叶表面，缓慢自转
  const snowflakeTex = makeSnowflakeTexture()
  const treeFlakes = []
  const flakeMats = []
  for (let i = 0; i < CONFIG.particles.treeFlakes; i++) {
    const h = 0.1 + rnd() * 0.85
    const a = rnd() * Math.PI * 2
    const r = radiusAt(h) * 1.02
    const mat = new THREE.SpriteMaterial({
      map: snowflakeTex, color: 0xeaf4ff, transparent: true, opacity: 0, depthWrite: false
    })
    const spr = new THREE.Sprite(mat)
    spr.position.set(Math.cos(a) * r, 0.2 + h * TREE_H, Math.sin(a) * r)
    spr.scale.setScalar(0.16 + rnd() * 0.12)
    spr.userData.rotSpeed = (rnd() - 0.5) * 1.6 // 转快一点：六瓣雪花转 60° 看起来一样，转太慢截图里看不出在转
    group.add(spr)
    treeFlakes.push(spr)
    flakeMats.push(mat)
  }
  // 铃铛：车床拉出的金色铃铛形，挂在枝叶表面，轻轻摇摆
  const bellGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.055, 0),
    new THREE.Vector2(0.062, 0.02),
    new THREE.Vector2(0.05, 0.06),
    new THREE.Vector2(0.028, 0.1),
    new THREE.Vector2(0.02, 0.12),
    new THREE.Vector2(0.001, 0.13)
  ], 14)
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xffd166, metalness: 0.85, roughness: 0.22,
    emissive: 0x664411, emissiveIntensity: 0.5, transparent: true, opacity: 0
  })
  const bells = []
  for (let i = 0; i < CONFIG.particles.bells; i++) {
    const h = 0.15 + rnd() * 0.8
    const a = rnd() * Math.PI * 2
    const r = radiusAt(h) * 0.98
    const bell = new THREE.Mesh(bellGeo, bellMat)
    bell.position.set(Math.cos(a) * r, 0.2 + h * TREE_H, Math.sin(a) * r)
    bell.scale.setScalar(1.5) // 铃铛放大 1.5 倍：之前太小太暗，混在挂饰里看不见
    bell.userData.phase = rnd() * Math.PI * 2
    group.add(bell)
    bells.push(bell)
  }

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
    { x: 2.6, z: 1.5, s: 0.42, c: 0 },
    { x: -2.9, z: 1.1, s: 0.34, c: 1 },
    { x: 1.75, z: -2.4, s: 0.3, c: 2 },
    { x: -1.5, z: -2.75, s: 0.38, c: 0 }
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

  // 树心暖光：成型后点亮（强度压低，避免把松针照成光球）
  const coreLight = new THREE.PointLight(0xffc86e, 0, 14, 1.8)
  coreLight.position.set(0, 3.4, 0)
  group.add(coreLight)

  // ---------- 地面星环：细密的同心圆点环，像轨道线一样精致 ----------
  // 旧版是大号金色光点，8 圈细环 + 小圆点 + 以银白为主，亮度压低
  const ringCount = isMobile ? CONFIG.particles.ringMobile : CONFIG.particles.ring
  const rPos = new Float32Array(ringCount * 3)
  const rCol = new Float32Array(ringCount * 3)
  const ringGold = new THREE.Color(CONFIG.colors.ring.gold)
  const ringSilver = new THREE.Color(CONFIG.colors.ring.silver)
  for (let i = 0; i < ringCount; i++) {
    const ring = Math.floor(rnd() * 8) // 8 个同心细环
    const radius = 3.0 + ring * 0.75 + rnd() * 0.35
    const a = rnd() * Math.PI * 2
    rPos[i * 3] = Math.cos(a) * radius
    rPos[i * 3 + 1] = 0.02 + rnd() * 0.05
    rPos[i * 3 + 2] = Math.sin(a) * radius
    const col = rnd() < 0.8 ? ringSilver : ringGold
    const b = 0.5 + rnd() * 0.4
    rCol[i * 3] = col.r * b; rCol[i * 3 + 1] = col.g * b; rCol[i * 3 + 2] = col.b * b
  }
  const ringGeo = new THREE.BufferGeometry()
  ringGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3))
  ringGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3))
  const ringMat = new THREE.PointsMaterial({
    size: 0.045, map: dotTex, vertexColors: true, transparent: true,
    opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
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
  let starP = 0 // 树顶星形成进度：视频里星最先画出来，开场“画星”阶段完成
  let starPulse = 1 // 星的呼吸脉冲：停留时微微放大缩小
  let ringP = 0.12 // 地面星环形成进度：随流星阶段由淡入亮
  let ornamentT = 0 // 挂饰淡入进度：树长好后 2 秒内逐个显现

  function applyExplodeVisuals() {
    treeUniforms.uExplode.value = explode
    const k = 1 - explode
    // 快淡出：顶星 / 灯带 / 金星 / 铃铛 / 雪花要跟着针叶一起炸开，不能慢慢磨蹭；
    // 之前用 k 线性淡出，炸开瞬间东西还留在原地 5–6 秒才消失，特别突兀
    // （树干已彻底删除，不再有树桩的问题）
    const kFast = 1 - Math.min(1, explode * 2.5)
    garlandMat.opacity = clamp((growth - 0.25) * 2.2, 0, 0.85) * kFast
    lightMat.opacity = clamp((growth - 0.45) * 2.0, 0, 0.85) * k
    starGroup.scale.setScalar(Math.max(0.001, starP * kFast))
    starLight.intensity = starP * 10 * k
    coreLight.intensity = growth * 8 * (1 - explode * 0.7)
    // 顶星整组也要藏起来：只缩 scale 不够，星点是 Points，缩到 0.001 时几百个
    // 金点会叠在同一个位置，变成一个 15px 左右的白色亮点，炸开后还留在原地
    starGroup.visible = explode < 0.4
    garlandStarMat.opacity = garlandMat.opacity
    gifts.visible = growth > 0.85 && explode < 0.5
    for (const m of ornamentMats) m.opacity = ornamentT * k
    bellMat.opacity = ornamentT * kFast
    for (const m of flakeMats) m.opacity = ornamentT * 0.9 * kFast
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
    /** 树顶星形成进度（0–1）：开场“画星”阶段调用，星在画面中央形成 */
    setStarProgress(p) {
      starP = clamp(p, 0, 1)
      starGroup.scale.setScalar(Math.max(0.001, starP * starPulse))
      starLight.intensity = starP * 10
    },
    /** 星的呼吸脉冲（停留时用）：1 = 正常大小，微微放大缩小 */
    setStarPulse(v) {
      starPulse = v
      starGroup.scale.setScalar(Math.max(0.001, starP * starPulse))
    },
    /** 星升到顶：开场先在中央画星（p=0），再以合适的速度升到树顶（p=1） */
    setStarRise(p) {
      const e = 1 - Math.pow(1 - clamp(p, 0, 1), 3) // easeOutCubic：起步稳、到顶缓
      starGroup.position.y = STAR_FORM_Y + (STAR_TOP_Y - STAR_FORM_Y) * e
    },
    /** 地面星环形成进度（0–1）：流星阶段由淡入亮 */
    setRingProgress(p) { ringP = clamp(p, 0.05, 1) },
    /** 色相偏移（弧度）：保留接口，当前不再循环变色，树叶固定绿色 */
    setHue(v) {
      treeUniforms.uHue.value = v
    },
    treeHeight: TREE_H,
    get growth() {
      return growth
    },
    setGrowth(p) {
      growth = clamp(p, 0, 1)
      treeUniforms.uProgress.value = growth
      garlandMat.opacity = clamp((growth - 0.25) * 2.2, 0, 0.85)
      garlandStarMat.opacity = garlandMat.opacity
      lightMat.opacity = clamp((growth - 0.45) * 2.0, 0, 0.85)
      coreLight.intensity = growth * 8
      gifts.visible = growth > 0.85
    },
    reset() {
      this.setGrowth(0)
      group.rotation.y = 0
      resetGifts()
      explode = 0
      explodeTarget = 0
      treeUniforms.uExplode.value = 0
      treeUniforms.uHue.value = 0
      starGroup.visible = true
      starGroup.position.y = STAR_FORM_Y // 星回到画面中央的形成位置
      garlandStarMat.opacity = 0
      starP = 0
      starPulse = 1
      ringP = 0.12
      ornamentT = 0
      for (const m of ornamentMats) m.opacity = 0
      bellMat.opacity = 0
      for (const m of flakeMats) m.opacity = 0
      starGroup.scale.setScalar(0.001)
      starLight.intensity = 0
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
      // 星环缓慢旋转 + 呼吸（亮度由形成进度 ringP 控制）
      ringGroup.rotation.y = t * 0.045
      ringMat.opacity = ringP * (0.55 + 0.12 * Math.sin(t * 0.9))
      // 挂饰淡入：树长好后 2 秒内逐个显现
      if (growth >= 1 && ornamentT < 1) {
        ornamentT = Math.min(1, ornamentT + dt * 0.5)
        for (const m of ornamentMats) m.opacity = ornamentT * (1 - explode)
        bellMat.opacity = ornamentT * (1 - explode)
        for (const m of flakeMats) m.opacity = ornamentT * 0.9 * (1 - explode)
      }
      // 铃铛轻摇 + 树身雪花慢转（幅度加大：之前摆得太小，截图里看不出在动）
      for (const bell of bells) {
        bell.rotation.z = Math.sin(t * 2.0 + bell.userData.phase) * 0.26
        bell.rotation.x = Math.cos(t * 1.6 + bell.userData.phase) * 0.14
      }
      for (const spr of treeFlakes) {
        spr.material.rotation += dt * spr.userData.rotSpeed
      }
      // 成型后整棵树缓慢自转（可由自动旋转开关关掉）
      if (growth >= 1 && autoRotate) {
        group.rotation.y += dt * 0.12
        starGroup.rotation.y = t * 0.6
      }
      // 彩灯呼吸 + 灯带金星闪烁（每颗星大小微微起伏）
      if (lightMat.opacity > 0) {
        lightMat.opacity = clamp((growth - 0.45) * 2.0, 0, 0.85) * (0.75 + 0.25 * Math.sin(t * 2.2)) * (1 - explode)
      }
      for (const spr of garlandStars) {
        spr.scale.setScalar(spr.userData.base * (0.8 + 0.25 * Math.sin(t * 2.4 + spr.userData.phase)))
      }
    }
  }
}
