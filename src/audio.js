// ============================================================
// audio.js —— Web Audio 合成音频
// 浏览器禁止自动播放：所有声音都必须由“点击开启”触发。
// 默认用八音盒 / 风铃合成 Last Christmas 循环；如需换音乐，
// 在 config.js 里填 audio.musicUrl（例如 './music.mp3'，
// 把 mp3 放到 public/），即可改用外部音频文件。
// ============================================================
import { CONFIG } from './config.js'

/** Last Christmas 副歌（D 大调），[频率 Hz, 拍数]
 *  Last Christmas, I gave you my heart / But the very next day you gave it away
 *  This year, to save me from tears / I'll give it to someone special
 *  旋律按公开的钢琴简谱整理：E5 D5 A4 B4 C#5 F#5 G5 等，~~ 为长音、~ 为中音、无标记为短音。 */
const MELODY = [
  [659.25, 2], [659.25, 1], [587.33, 1],
  [440.0, 0.5], [659.25, 0.5], [659.25, 0.5], [739.99, 0.5], [587.33, 2],
  [493.88, 0.5], [493.88, 0.5], [659.25, 0.5], [659.25, 0.5], [739.99, 2], [587.33, 2],
  [493.88, 0.5], [554.37, 0.5], [587.33, 0.5], [554.37, 0.5], [493.88, 2],
  [739.99, 2], [659.25, 2],
  [493.88, 0.5], [739.99, 0.5], [783.99, 0.5], [739.99, 0.5], [659.25, 2],
  [493.88, 0.5], [554.37, 0.5], [587.33, 0.5], [554.37, 0.5], [554.37, 1], [587.33, 1], [554.37, 1], [440.0, 2],
  [0, 2]
]
const BEAT = 0.45

export class AudioEngine {
  constructor() {
    this.ctx = null
    this.master = null
    this.musicOn = false
    this.timer = null
    this.step = 0
    this.mp3 = null // 外部 mp3（config.musicUrl 有值时使用）
    this.mp3On = false
  }

  /** 必须在用户手势里调用 */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return false
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = CONFIG.audio.musicVolume
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return true
  }

  tone(freq, when, dur, type, vol) {
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(0, when)
    g.gain.linearRampToValueAtTime(vol, when + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    o.connect(g)
    g.connect(this.master)
    o.start(when)
    o.stop(when + dur + 0.05)
  }

  /** 风铃 / 铃铛音色：基频 + 泛音，指数衰减 */
  bell(freq, when, vol = 0.2) {
    this.tone(freq, when, 1.1, 'sine', vol)
    this.tone(freq * 2.76, when, 0.6, 'sine', vol * 0.35)
    this.tone(freq * 5.4, when, 0.35, 'sine', vol * 0.15)
  }

  /** 礼盒打开时的上行风铃音（四音） */
  giftChime() {
    if (!this.ensure()) return
    const now = this.ctx.currentTime + 0.02
    this.bell(1318.51, now, 0.35)
    this.bell(1567.98, now + 0.09, 0.32)
    this.bell(2093.0, now + 0.18, 0.3)
    this.bell(2637.02, now + 0.27, 0.25)
  }

  /** 点击开启时的清脆叮咚（上行三音） */
  chime() {
    if (!this.ensure()) return
    const now = this.ctx.currentTime + 0.02
    this.bell(1046.5, now, CONFIG.audio.chimeVolume * 0.4)
    this.bell(1318.51, now + 0.12, CONFIG.audio.chimeVolume * 0.35)
    this.bell(1567.98, now + 0.24, CONFIG.audio.chimeVolume * 0.3)
  }

  /** 烟花绽放的轻柔“噗”声：短促噪声 + 低频正弦 */
  fireworkPop() {
    if (!this.ctx || !this.musicOn) return
    const now = this.ctx.currentTime
    this.tone(180, now, 0.25, 'sine', 0.12)
    this.tone(90, now, 0.35, 'triangle', 0.1)
  }

  playNote() {
    if (!this.musicOn || !this.ctx) return
    const [freq, beats] = MELODY[this.step % MELODY.length]
    this.step++
    const now = this.ctx.currentTime + 0.05
    if (freq > 0) {
      // 八音盒：三角波主音 + 八度泛音 + 铃铛伴奏
      this.tone(freq, now, beats * BEAT * 0.95, 'triangle', 0.16)
      this.tone(freq * 2, now, beats * BEAT * 0.6, 'sine', 0.05)
      this.bell(freq * 2, now, 0.05)
    }
    this.timer = window.setTimeout(() => this.playNote(), beats * BEAT * 1000)
  }

  /** 开启音乐：优先用外部 mp3，否则用合成八音盒 */
  startMusic() {
    if (!this.ensure()) return false
    if (CONFIG.audio.musicUrl) {
      if (!this.mp3) {
        this.mp3 = new Audio(CONFIG.audio.musicUrl)
        this.mp3.loop = true
        this.mp3.volume = CONFIG.audio.musicVolume
      }
      void this.mp3.play().catch(() => {
        // mp3 加载失败时回落到合成音乐
        this.mp3 = null
        this.startSynth()
      })
      this.mp3On = true
      this.musicOn = true
      return true
    }
    return this.startSynth()
  }

  startSynth() {
    if (!this.ensure()) return false
    this.musicOn = true
    this.step = 0
    this.playNote()
    return true
  }

  stopMusic() {
    this.musicOn = false
    if (this.timer) {
      window.clearTimeout(this.timer)
      this.timer = null
    }
    if (this.mp3) {
      this.mp3.pause()
      this.mp3On = false
    }
  }

  toggleMusic() {
    if (this.musicOn) {
      this.stopMusic()
      return false
    }
    this.startMusic()
    return true
  }

  get enabled() {
    return this.musicOn
  }
}
