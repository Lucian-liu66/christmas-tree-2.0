# Christmas Tree 2.0 🎄✨

电影级光影质感的 **3D 动态粒子圣诞树** Web 交互项目。

深邃夜空 + 流动极光 + 金色粒子星环 + 三层六角晶体飘雪 + UnrealBloom 泛光，
点击「点击开启」后：精致的双层描边五角星最先在画面中央画出来、稍作停留、再升到树顶 →
9.5 万片细密松针慢慢汇聚成树（深绿真实配色，无树桩），金色光轨在树生长时绕地环滑行陪衬、
地面星环由淡入亮 → 金色螺旋灯带、五角星、彩球、雪花、铃铛显现 → `Merry Christmas` 祝福揭晓 →
树叶保持稳定的深绿色（不再循环变色，像真松树）→ 粒子烟花持续盛放 → 金色粒子汇聚出年份 2026。

在线访问（GitHub Pages 自动部署后）：`https://<你的用户名>.github.io/christmas-tree-2.0/`

## 快速开始

```bash
npm install
npm run dev      # 本地开发，打开 http://localhost:5173
npm run build    # 构建静态站点，产物在 dist/
npm run preview  # 本地预览构建产物，http://localhost:4173
```

> 需要 Node.js 18+。构建产物是纯静态文件，可直接部署到任意静态托管。

## 自定义文案（不用改代码）

直接改链接参数发给不同朋友：

```
https://<你的用户名>.github.io/christmas-tree-2.0/?to=小明&from=阿华&year=2026
```

| 参数 | 含义 | 默认 |
| --- | --- | --- |
| `to` | 收件人名字 | （空） |
| `from` | 署名 | （空） |
| `year` | 年份字样 | `2026` |
| `intro` | 开场提示文字 | `有一份圣诞祝福请查收` |

也可以直接改 `src/config.js` 里的 `text`、`colors`、`particles`、
`timeline`、`bloom`、`camera` 等配置。

## 自定义音乐

默认使用 Web Audio API 合成的八音盒 / 风铃版《Last Christmas》循环，
无需任何音频文件。

想换成自己的音乐：

1. 把 `.mp3` 放到 `public/`，例如 `public/music.mp3`；
2. 打开 `src/config.js`，把 `audio.musicUrl` 改成 `'./music.mp3'`；
3. 重新构建部署即可。

注意：浏览器禁止自动播放，音乐一定是在用户点击「点击开启」后才开始播放。

## 交互说明

- **拖拽 / 单指滑动**：旋转视角（带阻尼惯性，俯仰角已限制，不会穿到地面下方）
- **滚轮 / 双指缩放**：拉近 / 拉远
- **点击天空空白处**（树成型后）：在该位置额外放一朵烟花
- **点击树底礼盒**（树成型后）：礼盒盖子掀开，里面会弹出一件圣诞礼物（金色星星 / 迷你圣诞树 / 粉色爱心 / 冰晶雪花），同时响起风铃音、绽放一朵小烟花并弹出提示；礼物名字可以在 `src/config.js` 的 `gifts` 里改
- **💥 炸开 / ✨ 汇聚**（树成型后，顶部操作栏）：炸开让整棵树的粒子向四周散开、灯带与树顶星渐隐，同时 Bloom 短暂增强、放一朵烟花；汇聚让粒子重新聚回树形。也可以**双击画面**或**快速上滑**炸开
- **🎨 主题**（顶部操作栏）：四主题循环切换 —— 银白 → 暖金 → 冰蓝 → 粉樱，同时改变树身粒子色调与极光配色，可在 `src/config.js` 的 `themes` 里改
- **🔄 自动旋转**（顶部操作栏）：开关树成型后的缓慢自转；拖动旋转与滚轮 / 双指缩放始终可用
- **右下角控制栏**：♪ 音乐开关、↻ 重新播放动画、⛶ 全屏切换

## 项目结构

```
christmas-tree-2.0/
├── index.html                  # 入口页面（开场 UI / 祝福 / 控制栏）
├── vite.config.js              # base './'，适配 GitHub Pages 项目站点
├── package.json
├── src/
│   ├── main.js                 # 入口 + 动画状态机 + 视角/点击交互
│   ├── config.js               # 全部可自定义项（文案/颜色/粒子/音乐/时间轴）
│   ├── scene.js                # 渲染器 / 相机 / 远景繁星 / Bloom 后期
│   ├── tree.js                 # 分层松针圣诞树 + 细星环 + 流星光球 + 礼盒 + 挂饰
│   ├── aurora.js               # 顶部极光（Shader 光带）
│   ├── snow.js                 # 三层六角晶体飘雪（Shader）
│   ├── fireworks.js            # 粒子烟花（升空 / 绽放 / 重力 / 渐隐）
│   ├── audio.js                # Web Audio 合成音乐盒 + 风铃音效
│   ├── particles.js            # 辉光/雪花/星芒/松针叶形贴图生成 + 工具函数
│   └── style.css               # 全局样式
├── public/                     # 静态资源（放 music.mp3 等）
└── .github/workflows/deploy.yml  # 推送到 main 后自动部署到 GitHub Pages
```

## 部署到 GitHub Pages

1. 在 GitHub 新建仓库，名字建议 `christmas-tree-2.0`；
2. 把本项目推送到 `main` 分支；
3. 仓库 → **Settings → Pages → Build and deployment → Source** 选择
   **GitHub Actions**；
4. 推送后 `.github/workflows/deploy.yml` 会自动构建并部署，
   访问地址为 `https://<你的用户名>.github.io/christmas-tree-2.0/`。

## 技术栈

- [Three.js](https://threejs.org/)（`three/addons` 的 `UnrealBloomPass` 后期泛光）
- [Vite](https://vitejs.dev/)（ES Modules + 静态构建）
- Web Audio API（合成音乐，无外部音频依赖）
- 自定义 GLSL Shader（树身粒子生长 / 极光 / 飘雪）
