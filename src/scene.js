// ============================================================
// scene.js —— 渲染器 / 相机 / 星空 / Bloom 后期
// ============================================================
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { CONFIG } from './config.js'
import { makeGlowTexture, makeRand } from './particles.js'

export function createScene(canvas, isMobile) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(CONFIG.colors.background)
  // 轻微雾效：远景更深邃，粒子更有纵深
  scene.fog = new THREE.FogExp2(0x02040c, 0.016)

  const camera = new THREE.PerspectiveCamera(
    CONFIG.camera.fov,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  )
  camera.position.set(0, 4.2, isMobile ? CONFIG.camera.distanceMobile : CONFIG.camera.distance)

  // ---- Bloom 后期：阈值 0.55，避免过曝发白 ----
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    CONFIG.bloom.strength,
    CONFIG.bloom.radius,
    CONFIG.bloom.threshold
  )
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  // ---- 远景繁星：微弱闪烁 ----
  const starCount = isMobile ? CONFIG.particles.starsMobile : CONFIG.particles.stars
  const rnd = makeRand(20261225)
  const pos = new Float32Array(starCount * 3)
  const phase = new Float32Array(starCount)
  const size = new Float32Array(starCount)
  for (let i = 0; i < starCount; i++) {
    // 分布在很大的球壳上，避开正下方
    const r = 55 + rnd() * 40
    const theta = rnd() * Math.PI * 2
    const y = rnd() * 0.9 + 0.08
    const horiz = Math.sqrt(Math.max(0, 1 - y * y))
    pos[i * 3] = Math.cos(theta) * horiz * r
    pos[i * 3 + 1] = y * r * 0.55
    pos[i * 3 + 2] = Math.sin(theta) * horiz * r
    phase[i] = rnd() * Math.PI * 2
    size[i] = 0.5 + rnd() * 1.6
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMap: { value: makeGlowTexture() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      varying float vTw;
      void main() {
        vTw = 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * 0.7 + aPhase));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (140.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vTw;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vec3(0.82, 0.88, 1.0) * vTw, tex.a * vTw * 0.75);
      }`
  })
  const stars = new THREE.Points(starGeo, starMat)
  scene.add(stars)

  // ---- 地面：极暗的反射感圆盘，承接星环 ----
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(30, 64),
    new THREE.MeshBasicMaterial({ color: 0x04081a, transparent: true, opacity: 0.9 })
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.02
  scene.add(ground)

  function resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    composer.setSize(w, h)
  }
  window.addEventListener('resize', resize)

  return {
    renderer,
    scene,
    camera,
    composer,
    bloom,
    update(t) {
      starMat.uniforms.uTime.value = t
    },
    resize
  }
}
