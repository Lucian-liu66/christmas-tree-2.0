// ============================================================
// snow.js —— 多层立体飘雪
// 三层：远景（小、密、慢）、中景（六角晶体雪花）、前景（大、微虚化、慢速）
// 雪花在 Shader 里下落 + 摇摆 + 自转（用 gl_PointCoord 旋转贴图近似自转），
// 不占用 CPU 逐点更新，移动端也流畅。
// ============================================================
import * as THREE from 'three'
import { CONFIG } from './config.js'
import { makeGlowTexture, makeSnowflakeTexture, makeRand } from './particles.js'

function createLayer(scene, { count, sizeMin, sizeMax, area, speed, opacity, texture, soft }) {
  const rnd = makeRand(1000 + count)
  const pos = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  const sz = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * area.x
    pos[i * 3 + 1] = rnd() * area.y
    pos[i * 3 + 2] = (rnd() - 0.5) * area.z
    seed[i] = rnd() * 100
    sz[i] = sizeMin + rnd() * (sizeMax - sizeMin)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1))
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: texture },
      uSpeed: { value: speed },
      uOpacity: { value: opacity },
      uSoft: { value: soft ? 1 : 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uSpeed;
      uniform float uPixelRatio;
      varying float vRot;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        // 下落：用时间取模循环，高度 0–22
        float fall = mod(p.y - uTime * uSpeed * (0.7 + fract(aSeed) * 0.6), 22.0);
        p.y = fall;
        // 轻柔摇摆
        p.x += sin(uTime * 0.6 + aSeed * 6.28) * 0.7;
        p.z += cos(uTime * 0.45 + aSeed * 4.0) * 0.4;
        vRot = uTime * (0.15 + fract(aSeed * 0.37) * 0.35) + aSeed;
        vAlpha = 0.55 + 0.45 * sin(uTime * 0.8 + aSeed * 9.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (180.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uSoft;
      varying float vRot;
      varying float vAlpha;
      void main() {
        // 绕中心旋转贴图坐标，模拟雪花自转
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRot), s = sin(vRot);
        uv = mat2(c, -s, s, c) * uv + 0.5;
        vec4 tex = texture2D(uMap, uv);
        float a = tex.a * uOpacity * vAlpha;
        if (uSoft > 0.5) a *= 0.55; // 前景微虚化：更淡更柔
        gl_FragColor = vec4(vec3(0.92, 0.96, 1.0), a);
      }`
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  scene.add(points)
  return {
    update(t) {
      mat.uniforms.uTime.value = t
    }
  }
}

export function createSnow(scene, isMobile) {
  const total = isMobile ? CONFIG.particles.snowMobile : CONFIG.particles.snow
  const glow = makeGlowTexture()
  const flake = makeSnowflakeTexture()
  const layers = [
    // 远景：小雪粒
    createLayer(scene, {
      count: Math.round(total * 0.45), sizeMin: 0.05, sizeMax: 0.12,
      area: { x: 44, y: 22, z: 30 }, speed: 0.55, opacity: 0.75, texture: glow, soft: false
    }),
    // 中景：六角晶体雪花
    createLayer(scene, {
      count: Math.round(total * 0.35), sizeMin: 0.22, sizeMax: 0.42,
      area: { x: 34, y: 22, z: 22 }, speed: 0.85, opacity: 0.9, texture: flake, soft: false
    }),
    // 前景：大雪花，微虚化景深
    createLayer(scene, {
      count: Math.round(total * 0.2), sizeMin: 0.55, sizeMax: 0.95,
      area: { x: 22, y: 22, z: 12 }, speed: 1.15, opacity: 0.8, texture: flake, soft: true
    })
  ]
  return {
    update(t) {
      for (const l of layers) l.update(t)
    }
  }
}
