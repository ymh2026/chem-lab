/* 共享数据：抗酸剂、全球案例、插件目录、镜头机位
   化学计量比来自配平方程式，勿随意改动。 */
export const DRUGS = {
  nahco3: {
    id: 'nahco3', name: '碳酸氢钠', short: 'NaHCO₃', M: 84.006, k: 1, gas: true,
    speed: 4.6, form: '粉末', color: 0xf7f9f4, tint: 0xf4f7f2,
    eq: 'NaHCO₃ + HCl → NaCl + H₂O + CO₂↑',
    ion: 'HCO₃⁻ + H⁺ → H₂O + CO₂↑',
    note: '起效快；产气明显，长期大量用有碱中毒与反跳风险。',
    side: '嗳气、腹胀、代谢性碱中毒',
    good: '偶发反酸、需要快速缓解'
  },
  caco3: {
    id: 'caco3', name: '碳酸钙', short: 'CaCO₃', M: 100.09, k: 2, gas: true,
    speed: 3.2, form: '片剂', color: 0xfbfaf3, tint: 0xf7f4e9,
    eq: 'CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑',
    ion: 'CaCO₃ + 2H⁺ → Ca²⁺ + H₂O + CO₂↑',
    note: '容量大、价廉；产气并可能引起便秘，长期用需注意高钙。',
    side: '便秘、高钙血症（长期大量）',
    good: '需较强中和能力、无便秘倾向者'
  },
  aloh3: {
    id: 'aloh3', name: '氢氧化铝', short: 'Al(OH)₃', M: 78.00, k: 3, gas: false,
    speed: 1.6, form: '凝胶/片', color: 0xf2f6f8, tint: 0xeef5f8,
    eq: 'Al(OH)₃ + 3HCl → AlCl₃ + 3H₂O',
    ion: 'Al(OH)₃ + 3H⁺ → Al³⁺ + 3H₂O',
    note: '不产气、作用持久；起效慢，可能便秘，肾功能不全者有铝蓄积担忧。',
    side: '便秘、铝蓄积（肾功能不全）',
    good: '夜间反流、需长效、避免产气'
  },
  mgoh2: {
    id: 'mgoh2', name: '氢氧化镁', short: 'Mg(OH)₂', M: 58.32, k: 2, gas: false,
    speed: 3.6, form: '乳剂/片', color: 0xf8fbfd, tint: 0xf2f9fc,
    eq: 'Mg(OH)₂ + 2HCl → MgCl₂ + 2H₂O',
    ion: 'Mg(OH)₂ + 2H⁺ → Mg²⁺ + 2H₂O',
    note: '不产气、中和快；有轻泻作用，肾功能不全者需慎用镁蓄积。',
    side: '腹泻、高镁血症（肾功能不全）',
    good: '便秘倾向者、需快速不产气'
  },
  combo: {
    id: 'combo', name: '复方铝镁片', short: 'Al/Mg', M: 68.1, k: 2.45, gas: false,
    speed: 3.0, form: '复方片', color: 0xf4f7f9, tint: 0xf0f5f7,
    eq: 'Al(OH)₃ + 3HCl → AlCl₃ + 3H₂O；Mg(OH)₂ + 2HCl → MgCl₂ + 2H₂O',
    ion: 'Al(OH)₃ + 3H⁺ → Al³⁺ + 3H₂O；Mg(OH)₂ + 2H⁺ → Mg²⁺ + 2H₂O',
    note: '铝、镁按比例配合，便秘与腹泻倾向相互抵消，但并非简单“1+1”。',
    side: '两者副作用被部分抵消，仍需按肾功能评估',
    good: '需要平衡副作用、长期维持'
  }
};
export const DRUG_ORDER = ['nahco3', 'caco3', 'aloh3', 'mgoh2', 'combo'];
export const theoCapacity = (d) => d.k * 1000 / d.M;

/* 全球 3D 互动实验平台对标：只记录已核实的信息 */
export const CASES = [
  {
    name: 'PhET Interactive Simulations', org: 'University of Colorado Boulder',
    url: 'https://phet.colorado.edu/',
    idea: '隐式脚手架：不写步骤清单，用可拖控件、默认参数与视觉线索把学生“引到”正确操作；改一个量，结果同帧变化。',
    adopt: '首屏只留三条主线；滑杆/器材与 3D 液面、pH 曲线同帧联动，提示藏在“当前提示”里。'
  },
  {
    name: 'Labster', org: 'Labster',
    url: 'https://www.labster.com/',
    idea: '情境叙事 + 角色化助手 Dr. One：先给“为什么要测”，助手只在关键错误节点插话。',
    adopt: '把实验包装成药品质检委托；步骤旁白只解释“为什么”，不打断操作。'
  },
  {
    name: 'ChemCollective', org: 'Carnegie Mellon University',
    url: 'https://chemcollective.org/',
    idea: '虚拟试剂架与自由倾倒：任意试剂拖到任意器皿，实时计算物种浓度；教师可加自定义物质。',
    adopt: '器材可拖、可先做后做；拆解与器材清单支持自由探索，不强制线性。'
  },
  {
    name: 'PraxiLabs', org: 'PraxiLabs',
    url: 'https://praxilabs.com/',
    idea: '可审计跳步：允许跳过，但每一步动作、读数与偏差都写进实验报告；教师端可回溯。',
    adopt: '11 步事件日志 + CSV / JSON 导出；跳步不拦，报告里标注未做步骤。'
  },
  {
    name: 'RSC Screen Experiments', org: 'Royal Society of Chemistry',
    url: 'https://edu.rsc.org/resources/collections/screen-experiments',
    idea: '同一实验拆成四级难度（认器材 → 指定样品 → 未知样品 → 误差诊断），每级可独立布置。',
    adopt: '引导 / 练习 / 考核 / 自由四模式，同一场景切换提示深度与评分。'
  },
  {
    name: 'Gizmos — Titration', org: 'ExploreLearning',
    url: 'https://gizmos.explorelearning.com/',
    idea: '图表与操作双向联动：滴一滴，曲线长一格；右侧固定数据面板，学生专注“为什么这里突跃”。',
    adopt: '右侧常驻滴定曲线与终点线；数据页提供完整曲线、数据表与平行测定。'
  },
  {
    name: 'MEL Science VR', org: 'MEL Science',
    url: 'https://melscience.com/US-en/vr/',
    idea: '宏观实验台一镜推进到分子层，再拉回看气泡；同一连续空间承载尺度穿越。',
    adopt: '8 组电影机位 + 巡游字幕；从实验台推到凹液面/样品盘，再回到全景。'
  },
  {
    name: 'Maroon', org: 'GameLabGraz (open source)',
    url: 'https://github.com/GameLabGraz/Maroon',
    idea: 'Web / PC / VR 三端共用一套实验逻辑，滴定与催化剂实验开源可读。',
    adopt: '桌面、VR 模拟与 WebXR 头显共用同一场景与手势 API；无头显也能演示。'
  },
  {
    name: 'three.js', org: 'three.js authors',
    url: 'https://threejs.org/',
    idea: 'r170 的 PBR、PMREM、EffectComposer、WebXR 与 GLTF 管线，浏览器里可做电影级实时渲染。',
    adopt: 'PMREM 环境、ACES 色调映射、SSAO / Bloom / SMAA 后处理与程序化接触阴影。'
  }
];

export const PLUGINS = [
  { id: 'reading', name: '视差读数训练', icon: 'eye', desc: '拖动视线高度，观察凹液面“表观读数”如何偏移，训练平视读数。', tag: 'READING' },
  { id: 'error', name: '误差归因演示', icon: 'warn', desc: '俯视、仰视、过滴三种典型错误对抗酸容量的定量影响。', tag: 'ERROR' },
  { id: 'parallel', name: '平行测定', icon: 'rows', desc: '模拟 3 次平行滴定，输出均值、极差与相对标准偏差。', tag: 'REPEAT' },
  { id: 'export', name: '数据导出', icon: 'down', desc: '把当前实验的体积、pH 与终点记录导出 CSV / JSON，接入报告。', tag: 'DATA' },
  { id: 'indicator', name: '终点颜色', icon: 'drop', desc: '甲基橙与酚酞的变色区间、液体颜色和 pH 的同帧对照。', tag: 'COLOR' },
  { id: 'shots', name: '镜头脚本', icon: 'film', desc: '导出 8 组电影机位与字幕，便于录课、剪片与二次开发。', tag: 'CAMERA' }
];

/* 分镜演示：每一拍 = 一个机位 + 一句字幕 + 一个动作 */
export const STORIES = {
  titration: {
    name: '滴定全过程',
    beats: [
      { dur: 4, shot: 0, title: '把滴定管装满', text: '0.1000 mol/L NaOH · 50.00 mL 酸式滴定管。<b>0 在上、50 在下</b>，这是回滴定的起点。' },
      { dur: 4, cam: { pos: [0.95, 1.55, 0.85], target: [0.335, 1.40, 0.066], fov: 30 }, lens: true, title: '分度 0.1 mL', text: '每一小格 <b>0.1 mL</b>，估读到 <b>0.01 mL</b>；白色背衬条把凹液面衬出来。' },
      { dur: 4, cam: { pos: [0.55, 1.55, 0.38], target: [0.335, 1.55, 0.073], fov: 22 }, lens: true, title: '把刻度读成数字', text: '先找 <b>30</b> 的大格，再数 0.1 mL 小格，最后估读 0.01 mL。' },
      { dur: 3, cam: { pos: [0.52, 1.13, 0.24], target: [0.335, 1.10, 0.068], fov: 23 }, act: 'flow', title: '旋塞：流速的阀门', text: 'PTFE 旋塞开度决定滴速；接近终点时只开一条缝，让液滴逐滴落下。' },
      { dur: 4, cam: { pos: [0.335, 1.26, 0.30], target: [0.335, 0.985, 0.060], fov: 26 }, act: 'drop', title: '液滴落入烧杯', text: '镜头贴近烧杯口：液滴从尖嘴脱离、落进液面，溅起微小涟漪；局部浓度先变化，再被搅拌均一。' },
      { dur: 5, cam: { pos: [0.72, 1.72, 0.40], target: [0.335, 1.70, 0.073], fov: 17 }, lens: true, title: '凹液面在下降', text: '液滴脱离管尖，液面每下降 1 大格 = <b>1.00 mL</b>。' },
      { dur: 5, cam: { pos: [0.335, 1.08, 0.35], target: [0.335, 0.97, 0.064], fov: 34 }, title: '烧杯里发生了什么', text: 'OH⁻ 中和剩余 HCl；搅拌让局部浓度均匀，颜色和 pH 同时变化。' },
      { dur: 4, cam: { pos: [0.335, 1.14, 0.30], target: [0.335, 0.985, 0.060], fov: 26 }, act: 'microTitration', title: '液面之下的粒子', text: 'H⁺ 被 OH⁻ / CO₃²⁻ 捕获：红色 H⁺ 减少、蓝色 OH⁻ 增加；宏观颜色、pH 与微观粒子同步。' },
      { dur: 4, cam: { pos: [0.86, 1.20, 0.56], target: [0.56, 1.03, 0.05], fov: 30 }, title: 'pH 正在爬升', text: '从 1.00 起步，接近 3.50 时每一滴都让 pH 跳一大步。' },
      { dur: 4, cam: { pos: [0.335, 1.08, 0.35], target: [0.335, 0.97, 0.064], fov: 34 }, act: 'finish', title: '终点：pH 3.50', text: '甲基橙由黄变橙；再滴就过量，容量会偏小。' },
      { dur: 5, cam: { pos: [0.72, 1.72, 0.40], target: [0.335, 1.70, 0.073], fov: 17 }, lens: true, act: 'read', title: '读数 29.57 mL', text: '视线与凹液面最低点相平：<b>V(NaOH) = 29.57 mL</b>。' },
      { dur: 5, shot: 7, act: 'done', title: '从体积到容量', text: '抗酸容量 = (10.00 mmol − 0.1000 mmol·mL⁻¹ × 29.57 mL) / 0.800 g = <b>8.80 mmol·g⁻¹</b>。' }
    ]
  },
  prep: {
    name: '样品前处理',
    beats: [
      { dur: 3, shot: 0, title: '一片药的前处理', text: '称量 → 加酸 → 溶解 → 水浴 → 装电极。每一步都影响最后的数字。' },
      { dur: 6, cam: { pos: [-1.05, 1.02, 0.70], target: [-0.88, 0.962, 0.14], fov: 28 }, act: 'weigh', lens: false, title: '0.8000 g 的起点', text: '天平去皮，称量纸 + 0.8000 g 样品；<b>质量直接进入分母</b>。' },
      { dur: 5, cam: { pos: [0.34, 1.24, 0.60], target: [0.10, 0.96, 0.05], fov: 30 }, act: 'pour', title: '100.0 mL 人工胃液', text: '0.1000 mol/L HCl 全部倒入烧杯；液面上升，酸大量过量。' },
      { dur: 6, cam: { pos: [0.34, 1.22, 0.54], target: [0.10, 0.96, 0.05], fov: 32 }, act: 'dissolve', title: '搅拌、溶解、反应', text: '粉末在酸里崩解，气泡与涡流出现；难溶抗酸剂需要时间把酸“吃”进去。' },
      { dur: 5, cam: { pos: [-0.02, 1.36, 0.75], target: [-0.32, 1.00, -0.05], fov: 30 }, act: 'heat', title: '37 °C 水浴', text: '恒温水浴让反应充分；温度进入回滴定模型的活度修正。' },
      { dur: 4, cam: { pos: [0.86, 1.20, 0.56], target: [0.56, 1.03, 0.05], fov: 28 }, act: 'dip', title: '电极浸入液面', text: '复合电极球泡浸入液面下 2–3 cm，读数稳定后开始滴定。' },
      { dur: 6, cam: { pos: [0.28, 1.03, 0.24], target: [0.10, 0.98, 0.05], fov: 28 }, act: 'micro', title: '液面之下', text: 'H⁺ 被 OH⁻ / CO₃²⁻ 捕获；宏观的颜色与微观的粒子是同一件事。' },
      { dur: 4, shot: 0, act: 'finishprep', title: '可以开始滴定了', text: '接下来：装液、排气、开旋塞、看凹液面、读终点。' }
    ]
  },
  calibration: {
    name: 'pH 计校准',
    beats: [
      { dur: 4, cam: { pos: [0.95, 1.42, 0.80], target: [0.56, 1.05, 0.04], fov: 26 }, act: 'calStart', title: '两点校准之前', text: '先检查电极球泡、BNC 接口与校准液；电极不能干放，也不能碰壁。' },
      { dur: 5, cam: { pos: [0.55, 1.15, 0.45], target: [0.12, 0.98, 0.05], fov: 24 }, act: 'calRinse', title: '蒸馏水冲洗电极', text: '用蒸馏水冲洗球泡，再用滤纸轻轻吸干；避免把上一瓶缓冲液带进下一瓶。' },
      { dur: 5, cam: { pos: [0.78, 1.20, 0.52], target: [0.34, 1.02, 0.08], fov: 26 }, act: 'cal4', title: 'pH 4.00 缓冲液', text: '球泡浸入 pH 4.00 缓冲液，轻搅后静置；读数稳定在 <b>4.00</b> 再确认。' },
      { dur: 5, cam: { pos: [0.78, 1.20, 0.52], target: [0.34, 1.02, 0.08], fov: 26 }, act: 'cal686', title: 'pH 6.86 缓冲液', text: '冲洗后换 pH 6.86 缓冲液，读数稳定在 <b>6.86</b>；两点斜率应接近 100%。' },
      { dur: 5, cam: { pos: [0.95, 1.42, 0.80], target: [0.56, 1.05, 0.04], fov: 26 }, act: 'calDone', title: '校准完成', text: '斜率 <b>99.2%</b>、零点偏移 <b>+0.01</b>；保存校准，回到样品测量。' }
    ]
  }
};

export const SHOTS = [
  { id: 'overview', name: '全景', en: 'ESTABLISHING', pos: [1.47, 1.52, 2.60], target: [0.02, 1.06, 0.02], fov: 33,
    title: '一间可以走进去的实验室', text: '25 件 Blender 实物器材、102 个命名部件。先看整体，再决定从哪一步开始。', q: '这套装置里，哪一步真正决定了“抗酸容量”这个数字？' },
  { id: 'balance', name: '天平', en: 'WEIGHING', pos: [-0.55, 1.50, 1.05], target: [-0.885, 1.10, 0], fov: 26,
    title: '0.8000 g 的起点', text: '分析天平读到 0.1 mg，称量纸与防风罩都不是摆设；样品质量直接进入最终计算。', q: '如果称量纸没有去皮，结果会偏大还是偏小？' },
  { id: 'bath', name: '水浴', en: '37 °C BATH', pos: [-0.05, 1.45, 0.92], target: [-0.33, 1.00, -0.06], fov: 28,
    title: '让反应充分发生', text: '37 °C 水浴 3 min，模拟胃内温度；难溶的抗酸剂需要时间把酸“吃”进去。', q: '为什么不用直接滴定，而要先过量加酸再回滴？' },
  { id: 'burette', name: '滴定', en: 'TITRATION', pos: [1.05, 1.62, 1.05], target: [0.33, 1.30, 0.068], fov: 34,
    title: '0.1000 mol/L 的每一滴', text: '酸式滴定管 50 mL，分度 0.1 mL。接近终点时逐滴加入，pH 的突跃会告诉你停在哪里。', q: '旋塞开度与 pH 变化速度是什么关系？' },
  { id: 'meniscus', name: '凹液面', en: 'MENISCUS', pos: [0.335, 1.78, 0.42], target: [0.335, 1.77, 0.064], fov: 14,
    title: '视线必须与凹液面最低点相平', text: '俯视读数偏大、仰视偏小；这条弯月面是滴定误差最常见的来源。', q: '你现在的视线，会让读数偏大还是偏小？' },
  { id: 'ph', name: 'pH 电极', en: 'pH ELECTRODE', pos: [0.95, 1.42, 0.80], target: [0.56, 1.05, 0.04], fov: 26,
    title: '玻璃球泡正在“感知”H⁺', text: '复合电极的球泡浸入液面下 2–3 cm；电位差经 pH 计换算成读数，与指示剂颜色互相印证。', q: 'pH 计读数与甲基橙颜色对得上吗？' },
  { id: 'samples', name: '样品盘', en: 'ANTACID SAMPLES', pos: [-1.78, 1.42, 0.52], target: [-1.00, 0.97, -0.30], fov: 30,
    title: '四种抗酸剂，四种策略', text: '碳酸氢钠快、碳酸钙容量大、氢氧化铝持久、氢氧化镁不产气；复方片试图把副作用相互抵消。', q: '容量最大的药，一定最适合所有患者吗？' },
  { id: 'finale', name: '收束', en: 'FINALE', pos: [1.05, 2.12, 1.82], target: [0.08, 0.96, 0], fov: 36,
    title: '从宏观回到符号', text: '一次性把装置、曲线与数据收进同一画面：抗酸容量 = (10.00 − 0.1000·V) / 0.800，V 以 mL 计，结果 mmol·g⁻¹。', q: '如果终点读错 0.10 mL，容量会偏多少？' }
];
