// ============================================================
// aurora.js —— 顶部极光：Shader 绘制的丝滑半透明光带
// 翡翠绿 / 冰青 / 淡紫罗兰柔和渐变，缓慢起伏流动。
// 开场时 opacity 为 0，点击开启后 3 秒内缓缓浮现。
// ============================================================
import * as THREE from 'three'
import { CONFIG } from './config.js'

export function createAurora(scene) {
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 }, // 0 = 隐藏，1 = 完全浮现
    uColors: {
      value: [
        new THREE.Color(CONFIG.colors.aurora[0]),
        new THREE.Color(CONFIG.colors.aurora[1]),
        new THREE.Color(CONFIG.colors.aurora[2])
      ]
    }
  }

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColors[3];
      varying vec2 vUv;

      // 值噪声（简单 hash 噪声，足够做流动光带）
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 uv = vUv;
        // 三条错相位的流动光带
        float flow = uTime * 0.045;
        float n1 = noise(vec2(uv.x * 3.0 + flow, uv.y * 1.5 - flow * 0.6));
        float n2 = noise(vec2(uv.x * 5.0 - flow * 1.4, uv.y * 2.0 + flow));
        float band = smoothstep(0.35, 0.75, n1 * 0.65 + n2 * 0.35);
        // 顶部亮、底部渐隐；左右边缘也渐隐
        float vertical = smoothstep(0.0, 0.35, uv.y) * (1.0 - smoothstep(0.55, 1.0, uv.y));
        float horizontal = smoothstep(0.0, 0.12, uv.x) * (1.0 - smoothstep(0.88, 1.0, uv.x));
        // 三色沿 x 柔和渐变
        vec3 col = mix(uColors[0], uColors[1], smoothstep(0.15, 0.55, uv.x + n1 * 0.15));
        col = mix(col, uColors[2], smoothstep(0.55, 0.95, uv.x + n2 * 0.12));
        float a = band * vertical * horizontal * 0.55 * uOpacity;
        gl_FragColor = vec4(col * (0.7 + 0.6 * band), a);
      }`
  })

  // 宽幅曲面：放在树后上方，微微弯曲更有纵深
  const geo = new THREE.PlaneGeometry(46, 13, 48, 12)
  const posAttr = geo.attributes.position
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i)
    posAttr.setZ(i, -Math.pow(x / 23, 2) * 4) // 两端向后弯
  }
  geo.computeVertexNormals()

  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(0, 10.5, -16)
  mesh.rotation.x = -0.08
  scene.add(mesh)

  return {
    mesh,
    /** 0–1：浮现进度 */
    setOpacity(v) {
      uniforms.uOpacity.value = v
    },
    /** 换主题：更新极光三色 */
    setColors(colors) {
      colors.forEach((c, i) => {
        if (uniforms.uColors.value[i]) uniforms.uColors.value[i].set(c)
      })
    },
    update(t) {
      uniforms.uTime.value = t
    }
  }
}
