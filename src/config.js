// ============================================================
// config.js —— 全部可自定义项都集中在这里
// 改文案 / 颜色 / 粒子数量 / 音乐，都不用动别的代码。
// 也可以直接用链接参数覆盖文案，例如：
//   ?to=小明&from=阿华&year=2026
// ============================================================

export const CONFIG = {
  // ---- 文案（URL 参数 to / from / year 会优先覆盖） ----
  text: {
    intro: '有一份圣诞祝福请查收',
    startButton: '点击开启',
    greeting: 'Merry Christmas',
    // to / from 为空时不显示副标题；有值时显示为 “To 小明 · From 阿华”
    to: '',
    from: '',
    year: '2026'
  },

  // ---- 礼盒礼物：点击树底礼盒打开后出现 ----
  gifts: [
    { name: '金色星星', kind: 'star' },
    { name: '迷你圣诞树', kind: 'tree' },
    { name: '粉色爱心', kind: 'heart' },
    { name: '冰晶雪花', kind: 'crystal' }
  ],

  // ---- 主题：参考款的四主题循环（银白 → 暖金 → 冰蓝 → 粉樱） ----
  // tint 会乘到树身粒子 / 彩灯 / 星环上，aurora 是极光三色
  themes: [
    { name: '银白', tint: 0xffffff, aurora: ['#2effb0', '#3ad2ff', '#b07cff'] },
    { name: '暖金', tint: 0xffd98c, aurora: ['#ffb347', '#ff8c42', '#ffd166'] },
    { name: '冰蓝', tint: 0x9fd4ff, aurora: ['#3ad2ff', '#7cc4ff', '#b07cff'] },
    { name: '粉樱', tint: 0xffb3d9, aurora: ['#ff8fb3', '#ff9ff3', '#d9a7ff'] }
  ],

  colors: {
    background: 0x02040c,
    tree: {
      silver: 0xeaf2ff,
      ice: 0x9fd4ff,
      gold: 0xffd98c,
      champagne: 0xffe9b0
    },
    // 松针主色：真松树的深绿要暗、要沉、带一点蓝绿和灰绿，拒绝鲜亮荧光绿
    // （之前的亮绿 0x46c07a / 0x7ed491 太艳，是“塑料感”的来源之一）
    foliage: [0x0a3d22, 0x0e4d2b, 0x145c33, 0x1a6b3a, 0x216b3f, 0x2e7d4a, 0x3d7a52],
    foliageGold: 0xffd98c,
    foliageFrost: 0xdfeaff,
    lights: [0xffd166, 0xc0392b, 0x7cc4ff, 0xd9a7ff, 0xff9ff3],
    fireworks: [0xffd166, 0xd9a7ff, 0xeaf2ff, 0xffa26b, 0xff8fb3],
    aurora: ['#2effb0', '#3ad2ff', '#b07cff'], // 翡翠绿 / 冰青 / 淡紫罗兰
    ring: { gold: 0xffc86e, silver: 0xdfeaff }
  },

  // ---- 粒子数量（移动端会自动按比例下调，保证流畅） ----
  // 树身是 9.5 万片细针叶：视频里的树密得像绒，针叶要多、要细，靠密度出质感
  particles: {
    tree: 95000,       // 树身粒子（桌面）
    treeMobile: 40000,
    ring: 5200,
    ringMobile: 2800,
    stars: 1100,
    starsMobile: 650,
    snow: 900,         // 三层雪花总和（桌面）
    snowMobile: 480,
    garland: 1000,    // 螺旋金色灯带点数（更密更亮的彩带）
    garlandStars: 28,  // 灯带上的金色五角星数量
    lights: 220,
    ornaments: 64,     // 树身挂饰小球（约一半在背面，64 颗正面才够看）
    treeFlakes: 22,   // 树身雪花饰品
    bells: 16         // 树身金色小铃铛
  },

  // ---- 时间轴（秒） ----
  // 开场顺序：五角星最先在中央画出来 → 稍作停留 → 星升到顶 → 树慢慢汇聚
  // （金色光轨改在树生长时绕地环滑行，陪衬汇聚）
  timeline: {
    meteorDuration: 2.5,   // 金色光轨螺旋滑行（树生长时）
    starFormDuration: 1.8, // 五角星最先在画面中央画出来
    starHoldDuration: 1.0, // 星画好后在中央稍作停留、轻轻呼吸
    starRiseDuration: 1.8, // 五角星升到树顶
    growDuration: 7.0,     // 树慢慢汇聚生长（之前 5.5s，下半部 3 秒就成形了，不够慢）
    greetingDelay: 12.6,   // 祝福揭晓（开场全长约 11.6s 后）
    yearDelay: 16.0        // 年份汇聚显现（高潮后数秒）
  },

  // ---- 泛光（Bloom）：阈值提高、强度降低，只让星星 / 彩灯 / 烟花发光，
  // 树身松针不再参与泛光 —— 这是去掉“一坨光污染”的关键 ----
  bloom: {
    strength: 0.5,
    radius: 0.4,
    threshold: 0.68
  },

  // ---- 相机 ----
  camera: {
    fov: 50,
    distance: 13.5,       // 桌面
    distanceMobile: 17.5, // 手机竖屏拉远
    minDistance: 7,
    maxDistance: 24,
    minPolar: 0.45,       // 限制垂直角度，防止穿到地面下方
    maxPolar: 1.48
  },

  // ---- 音频 ----
  // musicUrl 留空时使用 Web Audio 合成的八音盒 / 风铃旋律（Last Christmas）作为兜底。
  // 想换成自己的音乐：把 .mp3 放到 public/（例如 public/music.mp3），
  // 然后把下面改成 musicUrl: './music.mp3' 即可；注意仍需在“点击开启”后播放。
  audio: {
    musicUrl: '',
    musicVolume: 0.5,
    chimeVolume: 0.6
  }
}

// URL 参数覆盖文案：?to=名字&from=署名&year=2026
export function applyUrlParams(config) {
  try {
    const params = new URLSearchParams(window.location.search)
    const to = params.get('to')
    const from = params.get('from')
    const year = params.get('year')
    const intro = params.get('intro')
    if (to) config.text.to = to
    if (from) config.text.from = from
    if (year) config.text.year = year
    if (intro) config.text.intro = intro
  } catch {
    // 忽略解析错误，沿用默认文案
  }
  return config
}

// 副标题：To / From 有其一才显示
export function greetingSub(config) {
  const { to, from } = config.text
  if (to && from) return `To ${to} · From ${from}`
  if (to) return `To ${to}`
  if (from) return `From ${from}`
  return ''
}
