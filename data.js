/* ==========================================================================
   HAMOBBING — Game Master Data (20 Maps / 11 Hero Skins / Enemies / Cards)
   Text Policy: English / Kanji / Hiragana only (No Katakana)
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
      enemyHpMul: 1.06,
      enemyAtkMul: 1.02,
      spawnMul: 1.08,
      scoreMul: 1.25,
      seedRewardMul: 1.25,
      randomMap: false
    },
    hard: {
      id: 'hard',
      title: '高難易度',
      tag: 'HARD',
      enemyHpMul: 1.48,
      enemyAtkMul: 1.38,
      spawnMul: 1.34,
      scoreMul: 1.7,
      seedRewardMul: 1.65,
      randomMap: false
    }
  };

  const RANKS = [
    { name: 'MAGNUS',   min: 28000, cls: 'rank-magnus' },
    { name: 'PLATINUM', min: 19500, cls: 'rank-platinum' },
    { name: 'GOLD',     min: 13000, cls: 'rank-gold' },
    { name: 'SILVER',   min: 7500,  cls: 'rank-silver' },
    { name: 'BRONZE',   min: 0,     cls: 'rank-bronze' }
  ];

  // 11 Capybara Hero Skins (1 Default + 10 Gacha)
  const HERO_SKINS = [
    {
      id: 'default',
      name: '不動の勇者',
      rarity: 'N',
      weight: 0,
      passiveText: '味方防御 +5%',
      palette: { fur: '#8c6239', furDark: '#5b3c20', cloak: '#7c2529', trim: '#d6a244', aura: '#e2a43b', prop: 'shield' },
      bonus: { allyDef: 0.05 }
    },
    {
      id: 'iron_guard',
      name: '鉄壁の湯守',
      rarity: 'N',
      weight: 22,
      passiveText: '前線耐久 +14%',
      palette: { fur: '#825c3c', furDark: '#523824', cloak: '#3b485c', trim: '#9db0c7', aura: '#7ba4d4', prop: 'bucket' },
      bonus: { allyHp: 0.14 }
    },
    {
      id: 'seed_baron',
      name: '種蒔きの旅人',
      rarity: 'N',
      weight: 22,
      passiveText: '種の獲得 +18%',
      palette: { fur: '#997042', furDark: '#644626', cloak: '#2f5e3e', trim: '#e0c05a', aura: '#79c973', prop: 'satchel' },
      bonus: { seedGain: 0.18 }
    },
    {
      id: 'lantern_guide',
      name: '灯火の導き手',
      rarity: 'R',
      weight: 16,
      passiveText: '範囲回復 +20%',
      palette: { fur: '#8f663e', furDark: '#5c3f24', cloak: '#5a3921', trim: '#f6c96a', aura: '#ffbe4f', prop: 'lantern' },
      bonus: { healMul: 0.20, allyDef: 0.06 }
    },
    {
      id: 'moss_sage',
      name: '苔むす賢者',
      rarity: 'R',
      weight: 16,
      passiveText: '巣穴の出撃速度 +18%',
      palette: { fur: '#7d6847', furDark: '#4f402a', cloak: '#274c3b', trim: '#84cc9a', aura: '#58c28c', prop: 'staff' },
      bonus: { spawnRate: 0.18 }
    },
    {
      id: 'crimson_shield',
      name: '紅蓮の盾士',
      rarity: 'R',
      weight: 15,
      passiveText: '味方攻撃 +15%',
      palette: { fur: '#805238', furDark: '#4f2f1e', cloak: '#8f1d24', trim: '#f0b654', aura: '#e85050', prop: 'greatsword' },
      bonus: { allyAtk: 0.15 }
    },
    {
      id: 'frost_monk',
      name: '氷霧の修行者',
      rarity: 'SR',
      weight: 9,
      passiveText: '敵行軍速度 -16%',
      palette: { fur: '#8f8478', furDark: '#5b534b', cloak: '#264b68', trim: '#b4ecff', aura: '#76d8f5', prop: 'orb' },
      bonus: { foeSlow: 0.16, allyHp: 0.10 }
    },
    {
      id: 'gilded_king',
      name: '黄金の湯殿王',
      rarity: 'SR',
      weight: 8,
      passiveText: 'SCORE 倍率 +18%',
      palette: { fur: '#a3773c', furDark: '#6b4b1e', cloak: '#854e12', trim: '#ffe588', aura: '#ffd65c', prop: 'crown' },
      bonus: { scoreMul: 0.18, seedGain: 0.12 }
    },
    {
      id: 'storm_warden',
      name: '雷鳴の守護者',
      rarity: 'SR',
      weight: 8,
      passiveText: 'CRITICAL 発生 +16%',
      palette: { fur: '#756455', furDark: '#463b32', cloak: '#352e5c', trim: '#f2da6b', aura: '#b68dff', prop: 'halberd' },
      bonus: { critRate: 0.16, allyAtk: 0.10 }
    },
    {
      id: 'eclipse_lord',
      name: '黒蝕の覇者',
      rarity: 'UR',
      weight: 4,
      passiveText: '全能力 +16%・反撃波',
      palette: { fur: '#42393c', furDark: '#231e21', cloak: '#2a111a', trim: '#f0674c', aura: '#eb4958', prop: 'eclipse' },
      bonus: { allyAtk: 0.16, allyHp: 0.16, shockwave: 1 }
    },
    {
      id: 'celestial_god',
      name: '星天の不動神',
      rarity: 'UR',
      weight: 3,
      passiveText: '味方全強化 +22%・毎秒種+2',
      palette: { fur: '#baa07c', furDark: '#7a6448', cloak: '#1b2b52', trim: '#fff1b3', aura: '#98e2ff', prop: 'halo' },
      bonus: { allyAtk: 0.22, allyHp: 0.22, seedPerSec: 2, scoreMul: 0.12 }
    }
  ];

  // 20 Distinct 64bit Dark Fantasy Maps (Y-branching / Environment / Terrain Mods)
  // lanes: array of [startX_at_near, midX_at_fork, endX_at_far] in normalized -1..1 space
  const MAPS = [
    {
      id: 1, code: '01', name: '暗黒城の正門', trait: '均整の二股戦場', env: 'ember',
      lanes: [[-0.42, -0.32, -0.18], [0.42, 0.32, 0.18]],
      colors: { skyTop: '#0d0f18', skyBot: '#241b1e', groundNear: '#272933', groundFar: '#16171f', road: '#3a3532', roadEdge: '#665848', accent: '#e2a43b', fog: 'rgba(26,18,16,0.34)' },
      mods: {}
    },
    {
      id: 2, code: '02', name: '濡れ石の回廊', trait: '雨脚により敵減速', env: 'rain',
      lanes: [[-0.36, -0.22, -0.12], [0.36, 0.22, 0.12]],
      colors: { skyTop: '#09101a', skyBot: '#1b2938', groundNear: '#202b36', groundFar: '#111821', road: '#303c48', roadEdge: '#5b7285', accent: '#6fb4e6', fog: 'rgba(20,38,54,0.36)' },
      mods: { foeSlow: 0.12 }
    },
    {
      id: 3, code: '03', name: '灰降る鐘楼', trait: 'CRITICAL 発生 +10%', env: 'ash',
      lanes: [[-0.46, -0.38, -0.20], [0.46, 0.38, 0.20]],
      colors: { skyTop: '#141316', skyBot: '#2d2829', groundNear: '#2d2a2b', groundFar: '#191718', road: '#423c3a', roadEdge: '#7a6c64', accent: '#d99a5b', fog: 'rgba(42,36,34,0.38)' },
      mods: { critRate: 0.10 }
    },
    {
      id: 4, code: '04', name: '深霧の墓地', trait: '味方被弾軽減 +10%', env: 'fog',
      lanes: [[-0.40, -0.50, -0.22], [0.40, 0.50, 0.22]],
      colors: { skyTop: '#0a1214', skyBot: '#1b2b2b', groundNear: '#1d2928', groundFar: '#101818', road: '#2d3b39', roadEdge: '#57736d', accent: '#7bc9b0', fog: 'rgba(28,54,50,0.44)' },
      mods: { allyDef: 0.10 }
    },
    {
      id: 5, code: '05', name: '凍土の吊り橋', trait: '狭路・前線火力 +14%', env: 'snow',
      lanes: [[-0.26, -0.18, -0.10], [0.26, 0.18, 0.10]],
      colors: { skyTop: '#0a1424', skyBot: '#243c59', groundNear: '#2c3d4f', groundFar: '#172330', road: '#475b6e', roadEdge: '#9fc5de', accent: '#a8e3ff', fog: 'rgba(130,180,220,0.22)' },
      mods: { allyAtk: 0.14 }
    },
    {
      id: 6, code: '06', name: '歯車の地下工房', trait: '施設強化費用 -12%', env: 'gear',
      lanes: [[-0.48, -0.34, -0.20], [0.0, 0.0, 0.0], [0.48, 0.34, 0.20]],
      colors: { skyTop: '#14100d', skyBot: '#2e2218', groundNear: '#2b241e', groundFar: '#171310', road: '#44382c', roadEdge: '#9c7844', accent: '#e5aa46', fog: 'rgba(48,34,18,0.34)' },
      mods: { facDiscount: 0.12 }
    },
    {
      id: 7, code: '07', name: '蛍火の地下湖', trait: 'ひまわりの種 毎秒+1', env: 'firefly',
      lanes: [[-0.44, -0.26, -0.16], [0.44, 0.26, 0.16]],
      colors: { skyTop: '#071314', skyBot: '#122b2e', groundNear: '#152b2d', groundFar: '#0b181a', road: '#234244', roadEdge: '#5ca388', accent: '#a4f279', fog: 'rgba(18,52,48,0.36)' },
      mods: { seedPerSec: 1 }
    },
    {
      id: 8, code: '08', name: '赤錆の鍛冶場', trait: '鍛冶効果 +20%', env: 'spark',
      lanes: [[-0.38, -0.38, -0.18], [0.38, 0.38, 0.18]],
      colors: { skyTop: '#170c0c', skyBot: '#381a15', groundNear: '#301d1a', groundFar: '#1b100e', road: '#4a2d26', roadEdge: '#a85334', accent: '#ff7c43', fog: 'rgba(66,24,14,0.36)' },
      mods: { forgeMul: 0.20 }
    },
    {
      id: 9, code: '09', name: '毒沼の桟橋', trait: '敵防御低下 +12%', env: 'spore',
      lanes: [[-0.46, -0.20, -0.26], [0.46, 0.20, 0.26]],
      colors: { skyTop: '#0e0c18', skyBot: '#211c33', groundNear: '#21271e', groundFar: '#121711', road: '#363228', roadEdge: '#6e7c44', accent: '#a0e04c', fog: 'rgba(42,56,28,0.38)' },
      mods: { foeVuln: 0.12 }
    },
    {
      id: 10, code: '10', name: '月影の礼拝堂', trait: '祠の回復力 +22%', env: 'moon',
      lanes: [[-0.40, -0.28, -0.15], [0.40, 0.28, 0.15]],
      colors: { skyTop: '#0a0d1c', skyBot: '#1d2444', groundNear: '#22263b', groundFar: '#131624', road: '#363c57', roadEdge: '#808cb8', accent: '#cad8ff', fog: 'rgba(30,38,76,0.34)' },
      mods: { healMul: 0.22 }
    },
    {
      id: 11, code: '11', name: '黒曜の闘技場', trait: '獲得 SCORE +15%', env: 'ember',
      lanes: [[-0.50, -0.44, -0.24], [0.0, 0.0, 0.0], [0.50, 0.44, 0.24]],
      colors: { skyTop: '#120d10', skyBot: '#2d1c20', groundNear: '#262126', groundFar: '#141115', road: '#3c3238', roadEdge: '#8e6244', accent: '#f2b149', fog: 'rgba(44,22,26,0.34)' },
      mods: { scoreMul: 0.15 }
    },
    {
      id: 12, code: '12', name: '朽ちた書庫', trait: '3択札の出現早化', env: 'dust',
      lanes: [[-0.44, -0.22, -0.16], [0.0, 0.0, 0.0], [0.44, 0.22, 0.16]],
      colors: { skyTop: '#12100d', skyBot: '#2b241c', groundNear: '#2a241d', groundFar: '#17130f', road: '#42392d', roadEdge: '#827156', accent: '#e0c482', fog: 'rgba(48,38,24,0.34)' },
      mods: { cardFaster: 0.25 }
    },
    {
      id: 13, code: '13', name: '紅蓮の溶鉱炉', trait: '敵味方ともに火力 +22%', env: 'magma',
      lanes: [[-0.34, -0.28, -0.16], [0.34, 0.28, 0.16]],
      colors: { skyTop: '#1c0908', skyBot: '#471710', groundNear: '#331714', groundFar: '#1c0c0a', road: '#4f241c', roadEdge: '#d4582a', accent: '#ff9642', fog: 'rgba(92,28,12,0.40)' },
      mods: { allyAtk: 0.22, foeAtk: 0.22 }
    },
    {
      id: 14, code: '14', name: '白骨の渓谷', trait: '味方行軍速度 +18%', env: 'wind',
      lanes: [[-0.48, -0.36, -0.22], [0.48, 0.36, 0.22]],
      colors: { skyTop: '#141518', skyBot: '#2f3033', groundNear: '#32302d', groundFar: '#1c1b1a', road: '#4c4740', roadEdge: '#9e9586', accent: '#e6decb', fog: 'rgba(60,56,50,0.34)' },
      mods: { allySpeed: 0.18 }
    },
    {
      id: 15, code: '15', name: '星見の尖塔', trait: '割込み成功報酬 2倍', env: 'star',
      lanes: [[-0.38, -0.18, -0.10], [0.38, 0.18, 0.10]],
      colors: { skyTop: '#070917', skyBot: '#181c3e', groundNear: '#1d213a', groundFar: '#0f1224', road: '#2d3357', roadEdge: '#7b87c4', accent: '#9ae2ff', fog: 'rgba(22,28,68,0.34)' },
      mods: { alertRewardMul: 2.0 }
    },
    {
      id: 16, code: '16', name: '血染めの庭園', trait: '敵撃破の種 +2', env: 'petal',
      lanes: [[-0.46, -0.32, -0.16], [0.46, 0.32, 0.16]],
      colors: { skyTop: '#140a10', skyBot: '#301422', groundNear: '#261720', groundFar: '#140c11', road: '#3d2530', roadEdge: '#9c4358', accent: '#f26b82', fog: 'rgba(56,18,32,0.36)' },
      mods: { killSeedBonus: 2 }
    },
    {
      id: 17, code: '17', name: '雷雲の城壁', trait: '連打援護の威力 +25%', env: 'lightning',
      lanes: [[-0.34, -0.34, -0.14], [0.34, 0.34, 0.14]],
      colors: { skyTop: '#0b0e1a', skyBot: '#21273f', groundNear: '#242938', groundFar: '#131620', road: '#384054', roadEdge: '#7d8db5', accent: '#ffe678', fog: 'rgba(34,42,72,0.38)' },
      mods: { tapBonus: 0.25 }
    },
    {
      id: 18, code: '18', name: '深淵の封印門', trait: '三路交差・敵多勢高得点', env: 'void',
      lanes: [[-0.50, -0.30, -0.22], [0.0, 0.0, 0.0], [0.50, 0.30, 0.22]],
      colors: { skyTop: '#080612', skyBot: '#1c1233', groundNear: '#1d162b', groundFar: '#0e0a17', road: '#302447', roadEdge: '#7a56ad', accent: '#c98aff', fog: 'rgba(38,20,68,0.42)' },
      mods: { spawnMul: 1.18, scoreMul: 0.22 }
    },
    {
      id: 19, code: '19', name: '王城の紅絨毯', trait: '勇者範囲 +25%', env: 'torch',
      lanes: [[-0.40, -0.26, -0.16], [0.40, 0.26, 0.16]],
      colors: { skyTop: '#140b0e', skyBot: '#33171d', groundNear: '#2e1a1e', groundFar: '#180d10', road: '#5e1d26', roadEdge: '#d9a441', accent: '#f7ca65', fog: 'rgba(56,20,24,0.34)' },
      mods: { heroRadius: 0.25 }
    },
    {
      id: 20, code: '20', name: '魔黒猫の玉座', trait: '決戦・全倍率上昇', env: 'hellfire',
      lanes: [[-0.46, -0.34, -0.18], [0.0, 0.0, 0.0], [0.46, 0.34, 0.18]],
      colors: { skyTop: '#12070a', skyBot: '#381116', groundNear: '#24151a', groundFar: '#12090c', road: '#3d1d24', roadEdge: '#e08b36', accent: '#ff7043', fog: 'rgba(72,18,16,0.40)' },
      mods: { scoreMul: 0.30, seedGain: 0.25, bossHpMul: 1.15 }
    }
  ];

  // Enemy Definitions (Front-facing pixel/64bit models)
  const ENEMIES = {
    snake: {
      id: 'snake',
      name: '大蛇',
      role: 'melee',
      hp: 58,
      atk: 9,
      speed: 0.125,
      range: 0.055,
      size: 1.0,
      seeds: 5,
      score: 120,
      weight: 46
    },
    crow: {
      id: 'crow',
      name: '狙撃烏',
      role: 'sniper',
      hp: 40,
      atk: 12,
      speed: 0.15,
      range: 0.22,
      size: 0.95,
      seeds: 6,
      score: 160,
      weight: 30
    },
    whitecat: {
      id: 'whitecat',
      name: '魔導白猫',
      role: 'mage',
      hp: 68,
      atk: 14,
      speed: 0.105,
      range: 0.25,
      size: 1.08,
      seeds: 9,
      score: 230,
      weight: 24
    },
    hydra: {
      id: 'hydra',
      name: '双頭の毒蛇王',
      role: 'midboss',
      hp: 460,
      atk: 24,
      speed: 0.078,
      range: 0.08,
      size: 1.65,
      seeds: 45,
      score: 1500,
      weight: 0
    },
    eagle: {
      id: 'eagle',
      name: '刃羽の大鷲',
      role: 'midboss',
      hp: 540,
      atk: 28,
      speed: 0.095,
      range: 0.20,
      size: 1.72,
      seeds: 55,
      score: 1900,
      weight: 0
    },
    nyaara: {
      id: 'nyaara',
      name: '魔黒猫 NYAARA',
      role: 'boss',
      hp: 1650,
      atk: 32,
      speed: 0.0,
      range: 0.34,
      size: 2.2,
      seeds: 140,
      score: 6000,
      weight: 0
    }
  };

  // 3 Sunflower Seed Facilities
  const FACILITIES = {
    nest:   { id: 'nest',   name: '巣穴', baseCost: 20, costMul: 1.48, desc: '出撃間隔短縮・上限増' },
    forge:  { id: 'forge',  name: '鍛冶', baseCost: 25, costMul: 1.52, desc: '味方攻撃・CRITICAL 増' },
    shrine: { id: 'shrine', name: '祠',   baseCost: 30, costMul: 1.55, desc: '勇者加護・毎秒種増' }
  };

  // Non-Stop 3-Choice Tactical Cards
  const CARDS = [
    { id: 'horde',     tier: 'COMMON',  cls: '',             name: '大増援の角笛',   effect: 'HAMSTER 兵 8体即出撃',     key: 'spawnNow',   val: 8 },
    { id: 'whetstone', tier: 'COMMON',  cls: '',             name: '黒鉄の砥石',     effect: '味方攻撃 +20%',            key: 'allyAtk',    val: 0.20 },
    { id: 'seedsack',  tier: 'COMMON',  cls: '',             name: '黄金の種袋',     effect: 'ひまわりの種 +45',         key: 'seedsNow',   val: 45 },
    { id: 'march',     tier: 'COMMON',  cls: '',             name: '突撃太鼓',       effect: '行軍速度 +22%',            key: 'allySpeed',  val: 0.22 },
    { id: 'sanctuary', tier: 'COMMON',  cls: '',             name: '温湯の癒し',     effect: '全味方 HP 全回復',         key: 'healAll',    val: 1.0 },
    { id: 'crithorn',  tier: 'GOLD',    cls: 'tier-gold',    name: '必殺の牙',       effect: 'CRITICAL 率 +18%',         key: 'critRate',   val: 0.18 },
    { id: 'fortress',  tier: 'GOLD',    cls: 'tier-gold',    name: '不動の城壁',     effect: '勇者耐久と範囲 +30%',      key: 'heroBoost',  val: 0.30 },
    { id: 'harvest',   tier: 'GOLD',    cls: 'tier-gold',    name: '豊穣の祝福',     effect: '毎秒の種 +3',              key: 'seedPerSec', val: 3 },
    { id: 'volley',    tier: 'GOLD',    cls: 'tier-gold',    name: '連打の加護',     effect: 'HOLD と連打威力 +35%',     key: 'tapBoost',   val: 0.35 },
    { id: 'inferno',   tier: 'CRIMSON', cls: 'tier-crimson', name: '背水の突貫',     effect: '味方攻撃 +38%・即10体',    key: 'berserk',    val: 0.38 },
    { id: 'meteor',    tier: 'CRIMSON', cls: 'tier-crimson', name: '天罰の松明',     effect: '全敵に大打撃・NYAARA 削り', key: 'smite',      val: 240 },
    { id: 'glory',     tier: 'CRIMSON', cls: 'tier-crimson', name: '覇者の刻印',     effect: 'SCORE 倍率 +25%',          key: 'scoreMul',   val: 0.25 }
  ];

  // Emergency Interrupt Events
  const ALERTS = [
    { id: 'crow_dive',   text: '狙撃烏の急襲を撃ち落とせ', rewardSeeds: 32, rewardScore: 650 },
    { id: 'cat_curse',   text: '魔導白猫の詠唱を断て',     rewardSeeds: 36, rewardScore: 750 },
    { id: 'eagle_blade', text: '大鷲の刃羽を弾き返せ',     rewardSeeds: 44, rewardScore: 950 },
    { id: 'nyaara_gaze', text: 'NYAARA の魔眼を封じよ',    rewardSeeds: 52, rewardScore: 1200 }
  ];

  // Cute Hiragana Shouts for Hamster Soldiers
  const SHOUTS = [
    'たねだ！',
    'もぐもぐ',
    'ほっぺぱんぱん',
    'とつげき！',
    'まけないぞ！',
    'かぴばらさま！',
    'ひまわり！',
    'おしこめ！'
  ];

  // Asset Replacement Slots
  const ASSET_SLOTS = [
    { key: 'hamster',  name: 'HAMSTER 兵 (後姿)' },
    { key: 'hero',     name: '不動の勇者 CAPYBARA' },
    { key: 'snake',    name: '大蛇' },
    { key: 'crow',     name: '狙撃烏' },
    { key: 'whitecat', name: '魔導白猫' },
    { key: 'hydra',    name: '双頭の毒蛇王' },
    { key: 'eagle',    name: '刃羽の大鷲' },
    { key: 'nyaara',   name: '魔黒猫 NYAARA' }
  ];

  function getRank(score) {
    for (let i = 0; i < RANKS.length; i++) {
      if (score >= RANKS[i].min) return RANKS[i];
    }
    return RANKS[RANKS.length - 1];
  }

  function getSkin(id) {
    return HERO_SKINS.find(s => s.id === id) || HERO_SKINS[0];
  }

  function getMap(id) {
    return MAPS.find(m => m.id === id) || MAPS[0];
  }

  function getFacilityCost(facId, currentLv, discount) {
    const f = FACILITIES[facId];
    if (!f) return 999;
    const raw = f.baseCost * Math.pow(f.costMul, Math.max(0, currentLv - 1));
    return Math.max(8, Math.round(raw * (1 - (discount || 0))));
  }

  return {
    GAME_DURATION,
    GACHA_COST,
    MAX_FACILITY_LV,
    STORAGE_KEY,
    ASSET_STORAGE_KEY,
    MODES,
    RANKS,
    HERO_SKINS,
    MAPS,
    ENEMIES,
    FACILITIES,
    CARDS,
    ALERTS,
    SHOUTS,
    ASSET_SLOTS,
    getRank,
    getSkin,
    getMap,
    getFacilityCost
  };
})();