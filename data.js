/* ==========================================================================
   HAMOBBING — Master Data (Wheel Power / 6 Towers / Gates / 20 Maps / 11 Skins)
   Text Policy: English + Hiragana only (No Kanji, No Katakana)
   ========================================================================== */

window.HAM_DATA = (() => {
  'use strict';

  const GAME_DURATION = 120;
  const GACHA_COST = 100;
  const MAX_FACILITY_LV = 8;
  const STORAGE_KEY = 'hamobbing_save_v1';
  const ASSET_STORAGE_KEY = 'hamobbing_assets_v1';

  const MODES = {
    casual: {
      id: 'casual',
      title: 'RANDOM CASUAL',
      tag: 'CASUAL',
      enemyHpMul: 0.88,
      enemyAtkMul: 0.86,
      spawnMul: 0.92,
      scoreMul: 1.0,
      seedRewardMul: 1.0,
      randomMap: true
    },
    score: {
      id: 'score',
      title: 'SCORE ATTACK',
      tag: 'SCORE',
      enemyHpMul: 1.08,
      enemyAtkMul: 1.04,
      spawnMul: 1.08,
      scoreMul: 1.25,
      seedRewardMul: 1.25,
      randomMap: false
    },
    hard: {
      id: 'hard',
      title: 'げきむず',
      tag: 'HARD',
      enemyHpMul: 1.50,
      enemyAtkMul: 1.40,
      spawnMul: 1.36,
      scoreMul: 1.75,
      seedRewardMul: 1.70,
      randomMap: false
    }
  };

  const RANKS = [
    { name: 'MAGNUS',   min: 30000, cls: 'rank-magnus' },
    { name: 'PLATINUM', min: 21000, cls: 'rank-platinum' },
    { name: 'GOLD',     min: 14000, cls: 'rank-gold' },
    { name: 'SILVER',   min: 8000,  cls: 'rank-silver' },
    { name: 'BRONZE',   min: 0,     cls: 'rank-bronze' }
  ];

  // ========================================================================
  // HAMSTER WHEEL GENERATOR & 5 TOWER EVOLUTION RANKS (White -> Black)
  // ========================================================================
  const TOWER_RANKS = [
    { rank: 1, name: 'しろ',     cls: 'trank-1', unlockW: 0,    overchargeW: 0,   danceXp: 100, mult: 1.00, color: '#e8e6df', ring: '#ffffff' },
    { rank: 2, name: 'みどり',   cls: 'trank-2', unlockW: 120,  overchargeW: 45,  danceXp: 170, mult: 1.45, color: '#42c980', ring: '#8cf5ba' },
    { rank: 3, name: 'あお',     cls: 'trank-3', unlockW: 320,  overchargeW: 90,  danceXp: 260, mult: 2.05, color: '#4ea8f5', ring: '#9cd6ff' },
    { rank: 4, name: 'むらさき', cls: 'trank-4', unlockW: 650,  overchargeW: 155, danceXp: 380, mult: 2.85, color: '#b46cff', ring: '#e1bdff' },
    { rank: 5, name: 'くろ',     cls: 'trank-5', unlockW: 1100, overchargeW: 240, danceXp: 0,   mult: 3.95, color: '#1b1824', ring: '#f5b841' }
  ];

  // ========================================================================
  // 6 TOWERS (3 Hamster Support + 3 Firepower & Gate-Flipping)
  // ========================================================================
  const TOWER_ORDER = ['drum', 'onsen', 'clone', 'arrow', 'cannon', 'ice'];

  const TOWERS = {
    drum: {
      id: 'drum',
      kind: 'support',
      tag: 'SUP',
      tagCls: 'sup',
      name: 'たいこやぐら',
      cost: 35,
      desc: 'みかたのこうげき・はやさ UP',
      range: 0.34,
      color: '#e8823c',
      fireRate: 0,
      dmg: 0
    },
    onsen: {
      id: 'onsen',
      kind: 'support',
      tag: 'SUP',
      tagCls: 'sup',
      name: 'おゆどの',
      cost: 40,
      desc: 'みかたをいやし・まもり UP',
      range: 0.34,
      color: '#52cfa0',
      fireRate: 0.9,
      dmg: 0
    },
    clone: {
      id: 'clone',
      kind: 'support',
      tag: 'SUP',
      tagCls: 'sup',
      name: 'ふえのもん',
      cost: 55,
      desc: 'とおるみかたをふやす・でか化',
      range: 0.28,
      color: '#f2c74b',
      fireRate: 3.4,
      dmg: 0
    },
    arrow: {
      id: 'arrow',
      kind: 'attack',
      tag: 'ATK',
      tagCls: 'atk',
      name: 'れんしゃとう',
      cost: 25,
      desc: 'てきと GATE をはやうち',
      range: 0.48,
      color: '#6bb8ff',
      fireRate: 0.34,
      dmg: 14,
      hitsGate: true
    },
    cannon: {
      id: 'cannon',
      kind: 'attack',
      tag: 'ATK',
      tagCls: 'atk',
      name: 'おおづつ',
      cost: 45,
      desc: 'はんいばくげきでいっそう',
      range: 0.46,
      color: '#e85862',
      fireRate: 1.25,
      dmg: 42,
      splash: 0.17,
      hitsGate: true
    },
    ice: {
      id: 'ice',
      kind: 'attack',
      tag: 'ATK',
      tagCls: 'atk',
      name: 'こおりとう',
      cost: 40,
      desc: 'てきをおそく・やわくする',
      range: 0.44,
      color: '#7ee6ff',
      fireRate: 0.85,
      dmg: 16,
      slowDur: 2.6,
      hitsGate: false
    }
  };

  // 3 Base Facilities (Wheel / Nest / Dance)
  const FACILITIES = {
    wheel: { id: 'wheel', name: 'まわしぐるま', baseCost: 20, costMul: 1.46, desc: 'はつでん・RANK かいほう' },
    nest:  { id: 'nest',  name: 'すあな',       baseCost: 25, costMul: 1.48, desc: 'HAMSTER しゅつげき UP' },
    dance: { id: 'dance', name: 'おどり',       baseCost: 30, costMul: 1.50, desc: 'そだてはやさ・おうえん UP' }
  };

  // 6 Default Tower Pedestals along the 3D Road Flanks
  const DEFAULT_PEDESTALS = [
    { id: 0, x: -0.74, z: 0.28 },
    { id: 1, x:  0.74, z: 0.28 },
    { id: 2, x: -0.72, z: 0.50 },
    { id: 3, x:  0.72, z: 0.50 },
    { id: 4, x: -0.68, z: 0.72 },
    { id: 5, x:  0.68, z: 0.72 }
  ];

  // ========================================================================
  // ORE-TSUEE GATES & BARRELS
  // ========================================================================
  const GATE_TYPES = [
    { id: 'add',   labelPrefix: '',      startMin: -8,  startMax: 3,  step: 1, maxVal: 26 },
    { id: 'mul',   labelPrefix: 'x',     startMin: -6,  startMax: 1,  step: 1, maxVal: 3  },
    { id: 'rapid', labelPrefix: 'ATK +', startMin: -5,  startMax: 4,  step: 1, maxVal: 25 },
    { id: 'power', labelPrefix: '+',     startMin: -10, startMax: 15, step: 3, maxVal: 95 }
  ];

  const BARREL_REWARDS = [
    { id: 'fever',  text: 'FEVER 10s',       sub: 'ぜん TOWER ちょうれんしゃ', color: '#ffe073' },
    { id: 'giant',  text: 'でか HAMSTER x3', sub: 'きょだいへい 3たいしゅつげき', color: '#ff9654' },
    { id: 'freeze', text: 'ぜんてきこおり',  sub: 'てき 5びょうていし',       color: '#7ee6ff' },
    { id: 'surge',  text: 'POWER +95W',      sub: 'まわしぐるまおおはつでん', color: '#5ce1ff' }
  ];

  // ========================================================================
  // 11 CAPYBARA HERO SKINS (1 Default + 10 Gacha)
  // ========================================================================
  const HERO_SKINS = [
    {
      id: 'default',
      name: 'ふどうのゆうしゃ',
      rarity: 'N',
      weight: 0,
      passiveText: 'みかたのまもり +6%',
      palette: { fur: '#8c6239', furDark: '#5b3c20', cloak: '#7c2529', trim: '#d6a244', aura: '#e2a43b', prop: 'shield' },
      bonus: { allyDef: 0.06 }
    },
    {
      id: 'iron_guard',
      name: 'てっぺきのゆもり',
      rarity: 'N',
      weight: 22,
      passiveText: 'みかたのたいりょく +15%',
      palette: { fur: '#825c3c', furDark: '#523824', cloak: '#3b485c', trim: '#9db0c7', aura: '#7ba4d4', prop: 'bucket' },
      bonus: { allyHp: 0.15 }
    },
    {
      id: 'seed_baron',
      name: 'たねまきのたびびと',
      rarity: 'N',
      weight: 22,
      passiveText: 'たねのかくとく +18%',
      palette: { fur: '#997042', furDark: '#644626', cloak: '#2f5e3e', trim: '#e0c05a', aura: '#79c973', prop: 'satchel' },
      bonus: { seedGain: 0.18 }
    },
    {
      id: 'lantern_guide',
      name: 'ともしびのみちびき',
      rarity: 'R',
      weight: 16,
      passiveText: 'おゆどの・いやし +22%',
      palette: { fur: '#8f663e', furDark: '#5c3f24', cloak: '#5a3921', trim: '#f6c96a', aura: '#ffbe4f', prop: 'lantern' },
      bonus: { healMul: 0.22, allyDef: 0.06 }
    },
    {
      id: 'moss_sage',
      name: 'こけむすけんじゃ',
      rarity: 'R',
      weight: 16,
      passiveText: 'すあなのしゅつげき +18%',
      palette: { fur: '#7d6847', furDark: '#4f402a', cloak: '#274c3b', trim: '#84cc9a', aura: '#58c28c', prop: 'staff' },
      bonus: { spawnRate: 0.18 }
    },
    {
      id: 'crimson_shield',
      name: 'ぐれんのたてし',
      rarity: 'R',
      weight: 15,
      passiveText: 'みかたのこうげき +16%',
      palette: { fur: '#805238', furDark: '#4f2f1e', cloak: '#8f1d24', trim: '#f0b654', aura: '#e85050', prop: 'greatsword' },
      bonus: { allyAtk: 0.16 }
    },
    {
      id: 'frost_monk',
      name: 'こおりぎりのしゅぎょう',
      rarity: 'SR',
      weight: 9,
      passiveText: 'てきのすすみ -16%',
      palette: { fur: '#8f8478', furDark: '#5b534b', cloak: '#264b68', trim: '#b4ecff', aura: '#76d8f5', prop: 'orb' },
      bonus: { foeSlow: 0.16, allyHp: 0.10 }
    },
    {
      id: 'gilded_king',
      name: 'おうごんのゆどのおう',
      rarity: 'SR',
      weight: 8,
      passiveText: 'SCORE ばいりつ +18%',
      palette: { fur: '#a3773c', furDark: '#6b4b1e', cloak: '#854e12', trim: '#ffe588', aura: '#ffd65c', prop: 'crown' },
      bonus: { scoreMul: 0.18, seedGain: 0.12 }
    },
    {
      id: 'storm_warden',
      name: 'かみなりのおどりと',
      rarity: 'SR',
      weight: 8,
      passiveText: 'はつでん +24%・おどり +24%',
      palette: { fur: '#756455', furDark: '#463b32', cloak: '#352e5c', trim: '#f2da6b', aura: '#5ce1ff', prop: 'halberd' },
      bonus: { powerMul: 0.24, danceMul: 0.24 }
    },
    {
      id: 'eclipse_lord',
      name: 'くろしょくのはしゃ',
      rarity: 'UR',
      weight: 4,
      passiveText: 'ぜんちから +16%・はんげきは',
      palette: { fur: '#42393c', furDark: '#231e21', cloak: '#2a111a', trim: '#f0674c', aura: '#eb4958', prop: 'eclipse' },
      bonus: { allyAtk: 0.16, allyHp: 0.16, powerMul: 0.15, shockwave: 1 }
    },
    {
      id: 'celestial_god',
      name: 'ほしぞらのふどうしん',
      rarity: 'UR',
      weight: 3,
      passiveText: 'ぜんきょうか +22%・まいびょう +3W',
      palette: { fur: '#baa07c', furDark: '#7a6448', cloak: '#1b2b52', trim: '#fff1b3', aura: '#98e2ff', prop: 'halo' },
      bonus: { allyAtk: 0.22, allyHp: 0.22, powerFlat: 3, scoreMul: 0.12 }
    }
  ];

  // ========================================================================
  // 20 DISTINCT 64BIT DARK FANTASY MAPS (English + Hiragana)
  // ========================================================================
  const MAPS = [
    {
      id: 1, code: '01', name: 'あんこくじょうのもん', trait: 'バランスのいいふたまたみち'.replace('バランス', 'つりあい'), env: 'ember',
      lanes: [[-0.38, -0.30, -0.16], [0.38, 0.30, 0.16]],
      colors: { skyTop: '#0d0f18', skyBot: '#241b1e', groundNear: '#272933', groundFar: '#16171f', road: '#3a3532', roadEdge: '#665848', accent: '#e2a43b', fog: 'rgba(26,18,16,0.34)' },
      mods: {}
    },
    {
      id: 2, code: '02', name: 'ぬれいしのかいろう', trait: 'あめでてきがおそくなる', env: 'rain',
      lanes: [[-0.34, -0.22, -0.12], [0.34, 0.22, 0.12]],
      colors: { skyTop: '#09101a', skyBot: '#1b2938', groundNear: '#202b36', groundFar: '#111821', road: '#303c48', roadEdge: '#5b7285', accent: '#6fb4e6', fog: 'rgba(20,38,54,0.36)' },
      mods: { foeSlow: 0.12 }
    },
    {
      id: 3, code: '03', name: 'はいふるかねつきどう', trait: 'CRITICAL はっせい +12%', env: 'ash',
      lanes: [[-0.42, -0.34, -0.18], [0.42, 0.34, 0.18]],
      colors: { skyTop: '#141316', skyBot: '#2d2829', groundNear: '#2d2a2b', groundFar: '#191718', road: '#423c3a', roadEdge: '#7a6c64', accent: '#d99a5b', fog: 'rgba(42,36,34,0.38)' },
      mods: { critRate: 0.12 }
    },
    {
      id: 4, code: '04', name: 'ふかきりのぼち', trait: 'みかたのまもり +12%', env: 'fog',
      lanes: [[-0.36, -0.44, -0.20], [0.36, 0.44, 0.20]],
      colors: { skyTop: '#0a1214', skyBot: '#1b2b2b', groundNear: '#1d2928', groundFar: '#101818', road: '#2d3b39', roadEdge: '#57736d', accent: '#7bc9b0', fog: 'rgba(28,54,50,0.44)' },
      mods: { allyDef: 0.12 }
    },
    {
      id: 5, code: '05', name: 'こおりのつりばし', trait: 'せまいみち・みかたこうげき +15%', env: 'snow',
      lanes: [[-0.24, -0.18, -0.10], [0.24, 0.18, 0.10]],
      colors: { skyTop: '#0a1424', skyBot: '#243c59', groundNear: '#2c3d4f', groundFar: '#172330', road: '#475b6e', roadEdge: '#9fc5de', accent: '#a8e3ff', fog: 'rgba(130,180,220,0.22)' },
      mods: { allyAtk: 0.15 }
    },
    {
      id: 6, code: '06', name: 'はぐるまのちかこうぼう', trait: 'まわしぐるまはつでん +25%', env: 'gear',
      lanes: [[-0.42, -0.30, -0.18], [0.0, 0.0, 0.0], [0.42, 0.30, 0.18]],
      colors: { skyTop: '#14100d', skyBot: '#2e2218', groundNear: '#2b241e', groundFar: '#171310', road: '#44382c', roadEdge: '#9c7844', accent: '#e5aa46', fog: 'rgba(48,34,18,0.34)' },
      mods: { powerMul: 0.25 }
    },
    {
      id: 7, code: '07', name: 'ほたるびのみずうみ', trait: 'まいびょうのたね +2', env: 'firefly',
      lanes: [[-0.40, -0.26, -0.16], [0.40, 0.26, 0.16]],
      colors: { skyTop: '#071314', skyBot: '#122b2e', groundNear: '#152b2d', groundFar: '#0b181a', road: '#234244', roadEdge: '#5ca388', accent: '#a4f279', fog: 'rgba(18,52,48,0.36)' },
      mods: { seedPerSec: 2 }
    },
    {
      id: 8, code: '08', name: 'あかさびのかじば', trait: 'TOWER たてひよう -15%', env: 'spark',
      lanes: [[-0.36, -0.34, -0.16], [0.36, 0.34, 0.16]],
      colors: { skyTop: '#170c0c', skyBot: '#381a15', groundNear: '#301d1a', groundFar: '#1b100e', road: '#4a2d26', roadEdge: '#a85334', accent: '#ff7c43', fog: 'rgba(66,24,14,0.36)' },
      mods: { towerDiscount: 0.15 }
    },
    {
      id: 9, code: '09', name: 'どくぬまのさんばし', trait: 'てきのうけるだめ +14%', env: 'spore',
      lanes: [[-0.42, -0.22, -0.24], [0.42, 0.22, 0.24]],
      colors: { skyTop: '#0e0c18', skyBot: '#211c33', groundNear: '#21271e', groundFar: '#121711', road: '#363228', roadEdge: '#6e7c44', accent: '#a0e04c', fog: 'rgba(42,56,28,0.38)' },
      mods: { foeVuln: 0.14 }
    },
    {
      id: 10, code: '10', name: 'つきかげのれいはいどう', trait: 'おどりそだて +28%', env: 'moon',
      lanes: [[-0.38, -0.26, -0.14], [0.38, 0.26, 0.14]],
      colors: { skyTop: '#0a0d1c', skyBot: '#1d2444', groundNear: '#22263b', groundFar: '#131624', road: '#363c57', roadEdge: '#808cb8', accent: '#cad8ff', fog: 'rgba(30,38,76,0.34)' },
      mods: { danceMul: 0.28 }
    },
    {
      id: 11, code: '11', name: 'くろいしのとうぎじょう', trait: 'かくとく SCORE +16%', env: 'ember',
      lanes: [[-0.44, -0.38, -0.20], [0.0, 0.0, 0.0], [0.44, 0.38, 0.20]],
      colors: { skyTop: '#120d10', skyBot: '#2d1c20', groundNear: '#262126', groundFar: '#141115', road: '#3c3238', roadEdge: '#8e6244', accent: '#f2b149', fog: 'rgba(44,22,26,0.34)' },
      mods: { scoreMul: 0.16 }
    },
    {
      id: 12, code: '12', name: 'くちたしょこ', trait: '3たくふだのはやさ UP', env: 'dust',
      lanes: [[-0.40, -0.22, -0.16], [0.0, 0.0, 0.0], [0.40, 0.22, 0.16]],
      colors: { skyTop: '#12100d', skyBot: '#2b241c', groundNear: '#2a241d', groundFar: '#17130f', road: '#42392d', roadEdge: '#827156', accent: '#e0c482', fog: 'rgba(48,38,24,0.34)' },
      mods: { cardFaster: 0.25 }
    },
    {
      id: 13, code: '13', name: 'ぐれんのようこうろ', trait: 'てきもみかたもこうげき +22%', env: 'magma',
      lanes: [[-0.32, -0.26, -0.14], [0.32, 0.26, 0.14]],
      colors: { skyTop: '#1c0908', skyBot: '#471710', groundNear: '#331714', groundFar: '#1c0c0a', road: '#4f241c', roadEdge: '#d4582a', accent: '#ff9642', fog: 'rgba(92,28,12,0.40)' },
      mods: { allyAtk: 0.22, foeAtk: 0.22 }
    },
    {
      id: 14, code: '14', name: 'しろほねのたに', trait: 'みかたのあし +20%', env: 'wind',
      lanes: [[-0.44, -0.34, -0.20], [0.44, 0.34, 0.20]],
      colors: { skyTop: '#141518', skyBot: '#2f3033', groundNear: '#32302d', groundFar: '#1c1b1a', road: '#4c4740', roadEdge: '#9e9586', accent: '#e6decb', fog: 'rgba(60,56,50,0.34)' },
      mods: { allySpeed: 0.20 }
    },
    {
      id: 15, code: '15', name: 'ほしみのせんとう', trait: 'ALERT せいこうほうしゅう 2ばい', env: 'star',
      lanes: [[-0.36, -0.18, -0.10], [0.36, 0.18, 0.10]],
      colors: { skyTop: '#070917', skyBot: '#181c3e', groundNear: '#1d213a', groundFar: '#0f1224', road: '#2d3357', roadEdge: '#7b87c4', accent: '#9ae2ff', fog: 'rgba(22,28,68,0.34)' },
      mods: { alertRewardMul: 2.0 }
    },
    {
      id: 16, code: '16', name: 'ちぞめのにわ', trait: 'てきをたおすたね +2', env: 'petal',
      lanes: [[-0.42, -0.30, -0.16], [0.42, 0.30, 0.16]],
      colors: { skyTop: '#140a10', skyBot: '#301422', groundNear: '#261720', groundFar: '#140c11', road: '#3d2530', roadEdge: '#9c4358', accent: '#f26b82', fog: 'rgba(56,18,32,0.36)' },
      mods: { killSeedBonus: 2 }
    },
    {
      id: 17, code: '17', name: 'かみなりぐものじょうへき', trait: 'はつでん +20%・TOWER れんしゃ +15%', env: 'lightning',
      lanes: [[-0.34, -0.32, -0.14], [0.34, 0.32, 0.14]],
      colors: { skyTop: '#0b0e1a', skyBot: '#21273f', groundNear: '#242938', groundFar: '#131620', road: '#384054', roadEdge: '#7d8db5', accent: '#ffe678', fog: 'rgba(34,42,72,0.38)' },
      mods: { powerMul: 0.20, towerRateMul: 0.15 }
    },
    {
      id: 18, code: '18', name: 'しんえんのふういんもん', trait: 'みっつのみち・たせいこうとくてん', env: 'void',
      lanes: [[-0.44, -0.28, -0.20], [0.0, 0.0, 0.0], [0.44, 0.28, 0.20]],
      colors: { skyTop: '#080612', skyBot: '#1c1233', groundNear: '#1d162b', groundFar: '#0e0a17', road: '#302447', roadEdge: '#7a56ad', accent: '#c98aff', fog: 'rgba(38,20,68,0.42)' },
      mods: { spawnMul: 1.18, scoreMul: 0.22 }
    },
    {
      id: 19, code: '19', name: 'おうじょうのあかじゅうたん', trait: 'ゆうしゃのはんい +28%', env: 'torch',
      lanes: [[-0.38, -0.26, -0.16], [0.38, 0.26, 0.16]],
      colors: { skyTop: '#140b0e', skyBot: '#33171d', groundNear: '#2e1a1e', groundFar: '#180d10', road: '#5e1d26', roadEdge: '#d9a441', accent: '#f7ca65', fog: 'rgba(56,20,24,0.34)' },
      mods: { heroRadius: 0.28 }
    },
    {
      id: 20, code: '20', name: 'まぐろねこのぎょくざ', trait: 'けっせん・ぜんばいりつ UP', env: 'hellfire',
      lanes: [[-0.42, -0.32, -0.18], [0.0, 0.0, 0.0], [0.42, 0.32, 0.18]],
      colors: { skyTop: '#12070a', skyBot: '#381116', groundNear: '#24151a', groundFar: '#12090c', road: '#3d1d24', roadEdge: '#e08b36', accent: '#ff7043', fog: 'rgba(72,18,16,0.40)' },
      mods: { scoreMul: 0.30, seedGain: 0.25, powerMul: 0.20, bossHpMul: 1.15 }
    }
  ];

  // ========================================================================
  // ENEMIES (Front-facing models)
  // ========================================================================
  const ENEMIES = {
    snake: {
      id: 'snake',
      name: 'おおへび',
      role: 'melee',
      hp: 62,
      atk: 9,
      speed: 0.115,
      range: 0.06,
      size: 1.0,
      seeds: 6,
      score: 130,
      weight: 46
    },
    crow: {
      id: 'crow',
      name: 'ねらいがらす',
      role: 'sniper',
      hp: 44,
      atk: 12,
      speed: 0.14,
      range: 0.22,
      size: 0.95,
      seeds: 7,
      score: 170,
      weight: 30
    },
    whitecat: {
      id: 'whitecat',
      name: 'まどうしろねこ',
      role: 'mage',
      hp: 74,
      atk: 14,
      speed: 0.10,
      range: 0.25,
      size: 1.08,
      seeds: 10,
      score: 240,
      weight: 24
    },
    hydra: {
      id: 'hydra',
      name: 'ふたあたまのへびおう',
      role: 'midboss',
      hp: 520,
      atk: 24,
      speed: 0.072,
      range: 0.085,
      size: 1.65,
      seeds: 48,
      score: 1600,
      weight: 0
    },
    eagle: {
      id: 'eagle',
      name: 'やいばばねのおおわし',
      role: 'midboss',
      hp: 620,
      atk: 28,
      speed: 0.088,
      range: 0.20,
      size: 1.72,
      seeds: 58,
      score: 2000,
      weight: 0
    },
    nyaara: {
      id: 'nyaara',
      name: 'まぐろねこ NYAARA',
      role: 'boss',
      hp: 2100,
      atk: 30,
      speed: 0.0,
      range: 0.34,
      size: 2.2,
      seeds: 160,
      score: 6500,
      weight: 0
    }
  };

  // Non-Stop 3-Choice Tactical Cards
  const CARDS = [
    { id: 'horde',     tier: 'COMMON',  cls: '',             name: 'おおぞうえんのふえ',   effect: 'HAMSTER 10たいしゅつげき',     key: 'spawnNow',   val: 10 },
    { id: 'whetstone', tier: 'COMMON',  cls: '',             name: 'くろがねのといし',     effect: 'みかたのこうげき +22%',        key: 'allyAtk',    val: 0.22 },
    { id: 'seedsack',  tier: 'COMMON',  cls: '',             name: 'おうごんのたねぶくろ', effect: 'ひまわりのたね +55',           key: 'seedsNow',   val: 55 },
    { id: 'wheel_oil', tier: 'COMMON',  cls: '',             name: 'まわしぐるまあぶら',   effect: 'はつでん +30%・+60W',          key: 'powerBoost', val: 0.30 },
    { id: 'sanctuary', tier: 'COMMON',  cls: '',             name: 'おゆのいやし',         effect: 'ぜんみかた・すあなかいふく',   key: 'healAll',    val: 1.0 },
    { id: 'tower_h',   tier: 'GOLD',    cls: 'tier-gold',    name: 'とうのかご',           effect: 'ぜん TOWER はやさ +25%',       key: 'towerRate',  val: 0.25 },
    { id: 'dance_f',   tier: 'GOLD',    cls: 'tier-gold',    name: 'ねっきのおどり',       effect: 'おどりそだて +45%',            key: 'danceBoost', val: 0.45 },
    { id: 'harvest',   tier: 'GOLD',    cls: 'tier-gold',    name: 'みのりのしゅくふく',   effect: 'まいびょうのたね +4',          key: 'seedPerSec', val: 4 },
    { id: 'crithorn',  tier: 'GOLD',    cls: 'tier-gold',    name: 'ひっさつのきば',       effect: 'CRITICAL +20%',                key: 'critRate',   val: 0.20 },
    { id: 'inferno',   tier: 'CRIMSON', cls: 'tier-crimson', name: 'はいすいのとっかん',   effect: 'こうげき +38%・でか2たい',     key: 'berserk',    val: 0.38 },
    { id: 'meteor',    tier: 'CRIMSON', cls: 'tier-crimson', name: 'てんばつのたいまつ',   effect: 'ぜんてきへおおうち',           key: 'smite',      val: 280 },
    { id: 'glory',     tier: 'CRIMSON', cls: 'tier-crimson', name: 'はしゃのこくいん',     effect: 'SCORE ばいりつ +26%',          key: 'scoreMul',   val: 0.26 }
  ];

  // Emergency Interrupt Events
  const ALERTS = [
    { id: 'crow_dive',   text: 'ねらいがらすをうちおとせ', rewardSeeds: 35, rewardPower: 45, rewardScore: 700 },
    { id: 'cat_curse',   text: 'しろねこのじゅもんをとめろ', rewardSeeds: 40, rewardPower: 55, rewardScore: 800 },
    { id: 'eagle_blade', text: 'おおわしのはねをはじけ',   rewardSeeds: 48, rewardPower: 65, rewardScore: 1000 },
    { id: 'nyaara_gaze', text: 'NYAARA のまなざしをふうじよ', rewardSeeds: 56, rewardPower: 80, rewardScore: 1300 }
  ];

  // Cute Hiragana Shouts for Hamster Soldiers
  const SHOUTS = [
    'たねだ！',
    'もぐもぐ',
    'ほっぺぱんぱん',
    'とつげき！',
    'まわすぞ！',
    'でんききた！',
    'ひまわり！',
    'おしこめ！'
  ];

  // Asset Replacement Slots
  const ASSET_SLOTS = [
    { key: 'hamster',  name: 'HAMSTER へい' },
    { key: 'hero',     name: 'ゆうしゃ CAPYBARA' },
    { key: 'snake',    name: 'おおへび' },
    { key: 'crow',     name: 'ねらいがらす' },
    { key: 'whitecat', name: 'まどうしろねこ' },
    { key: 'hydra',    name: 'ふたあたまのへびおう' },
    { key: 'eagle',    name: 'やいばばねのおおわし' },
    { key: 'nyaara',   name: 'まぐろねこ NYAARA' }
  ];

  // ========================================================================
  // HELPERS
  // ========================================================================
  function getRank(score) {
    for (let i = 0; i < RANKS.length; i++) {
      if (score >= RANKS[i].min) return RANKS[i];
    }
    return RANKS[RANKS.length - 1];
  }

  function getSkin(id) {
    return HERO_SKINS.find((s) => s.id === id) || HERO_SKINS[0];
  }

  function getMap(id) {
    return MAPS.find((m) => m.id === id) || MAPS[0];
  }

  function getFacilityCost(facId, currentLv, discount) {
    const f = FACILITIES[facId];
    if (!f) return 999;
    const raw = f.baseCost * Math.pow(f.costMul, Math.max(0, currentLv - 1));
    return Math.max(8, Math.round(raw * (1 - (discount || 0))));
  }

  function getTowerRankInfo(rank) {
    return TOWER_RANKS[Math.max(0, Math.min(TOWER_RANKS.length - 1, (rank || 1) - 1))];
  }

  function getUnlockedRankCap(totalW) {
    let cap = 1;
    for (let i = 0; i < TOWER_RANKS.length; i++) {
      if (totalW >= TOWER_RANKS[i].unlockW) cap = TOWER_RANKS[i].rank;
    }
    return cap;
  }

  function getNextRankThreshold(totalW) {
    for (let i = 0; i < TOWER_RANKS.length; i++) {
      if (totalW < TOWER_RANKS[i].unlockW) {
        const prevW = i > 0 ? TOWER_RANKS[i - 1].unlockW : 0;
        return { prevW, nextW: TOWER_RANKS[i].unlockW, nextRank: TOWER_RANKS[i].rank };
      }
    }
    return null;
  }

  return {
    GAME_DURATION,
    GACHA_COST,
    MAX_FACILITY_LV,
    STORAGE_KEY,
    ASSET_STORAGE_KEY,
    MODES,
    RANKS,
    TOWER_RANKS,
    TOWER_ORDER,
    TOWERS,
    FACILITIES,
    DEFAULT_PEDESTALS,
    GATE_TYPES,
    BARREL_REWARDS,
    HERO_SKINS,
    MAPS,
    ENEMIES,
    CARDS,
    ALERTS,
    SHOUTS,
    ASSET_SLOTS,
    getRank,
    getSkin,
    getMap,
    getFacilityCost,
    getTowerRankInfo,
    getUnlockedRankCap,
    getNextRankThreshold
  };
})();