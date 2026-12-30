/* ==========================================================================
   HAMOBBING — Core Engine (2 Modes / 4-Lane Hard / Instant Tower Rebuild)
   Depends on : window.HAM_DATA, window.HAM_RENDER
   Text Policy: English + Hiragana only (No Kanji, No Katakana)
   ========================================================================== */

(() => {
  'use strict';

  const DATA = window.HAM_DATA;
  const RENDER = window.HAM_RENDER;

  // ========================================================================
  // DOM REFERENCES
  // ========================================================================
  const $ = (id) => document.getElementById(id);
  const canvas = $('game-canvas');
  const ctx = canvas.getContext('2d');

  const screens = {
    title: $('screen-title'),
    home: $('screen-home'),
    battle: $('screen-battle'),
    result: $('screen-result')
  };

  const modals = {
    backdrop: $('modal-backdrop'),
    hero: $('modal-hero'),
    map: $('modal-map'),
    ranking: $('modal-ranking'),
    assets: $('modal-assets')
  };

  // ========================================================================
  // PERSISTENT SAVE & CUSTOM ASSETS
  // ========================================================================
  function defaultSave() {
    return {
      seedBank: 100,
      unlockedSkins: ['default'],
      equippedSkin: 'default',
      clearedMaps: [],
      rankings: { casual: [], hard: [] }
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(DATA.STORAGE_KEY);
      if (!raw) return defaultSave();
      const parsed = JSON.parse(raw);
      const base = defaultSave();
      return {
        seedBank: Number.isFinite(parsed.seedBank) ? parsed.seedBank : base.seedBank,
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length ? parsed.unlockedSkins : base.unlockedSkins,
        equippedSkin: parsed.equippedSkin || 'default',
        clearedMaps: Array.isArray(parsed.clearedMaps) ? parsed.clearedMaps : [],
        rankings: {
          casual: Array.isArray(parsed.rankings?.casual) ? parsed.rankings.casual : [],
          hard: Array.isArray(parsed.rankings?.hard) ? parsed.rankings.hard : []
        }
      };
    } catch {
      return defaultSave();
    }
  }

  let save = loadSave();
  function persistSave() {
    try {
      localStorage.setItem(DATA.STORAGE_KEY, JSON.stringify(save));
    } catch {
      for (const m of ['casual', 'hard']) {
        save.rankings[m] = save.rankings[m].slice(0, 4);
      }
      try { localStorage.setItem(DATA.STORAGE_KEY, JSON.stringify(save)); } catch {}
    }
  }

  const customAssets = {};
  let customAssetDataUrls = {};

  function loadCustomAssets() {
    try {
      const raw = localStorage.getItem(DATA.ASSET_STORAGE_KEY);
      if (!raw) return;
      customAssetDataUrls = JSON.parse(raw) || {};
      Object.keys(customAssetDataUrls).forEach((k) => {
        const img = new Image();
        img.onload = () => { customAssets[k] = img; };
        img.src = customAssetDataUrls[k];
      });
    } catch {
      customAssetDataUrls = {};
    }
  }

  function persistCustomAssets() {
    try {
      localStorage.setItem(DATA.ASSET_STORAGE_KEY, JSON.stringify(customAssetDataUrls));
    } catch {}
  }

  // ========================================================================
  // LIGHTWEIGHT SYNTH SFX
  // ========================================================================
  let audioCtx = null;
  function unlockAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, dur, type, vol, endFreq) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
      gain.gain.setValueAtTime(vol || 0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {}
  }

  const SFX = {
    tap:   () => playTone(520, 0.055, 'triangle', 0.045, 290),
    shot:  () => playTone(640, 0.03, 'square', 0.015, 420),
    gate:  () => playTone(740, 0.05, 'triangle', 0.035, 980),
    crit:  () => playTone(780, 0.10, 'sawtooth', 0.045, 340),
    pick:  () => playTone(820, 0.07, 'sine', 0.05, 1180),
    up:    () => { playTone(440, 0.08, 'triangle', 0.055, 660); setTimeout(() => playTone(660, 0.12, 'triangle', 0.055, 920), 60); },
    rank:  () => { [523, 659, 880, 1175].forEach((f, i) => setTimeout(() => playTone(f, 0.11, 'triangle', 0.06), i * 55)); },
    alert: () => playTone(880, 0.15, 'sawtooth', 0.05, 600),
    just:  () => { playTone(620, 0.09, 'triangle', 0.065, 940); setTimeout(() => playTone(940, 0.16, 'triangle', 0.065, 1280), 65); },
    win:   () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 0.18, 'triangle', 0.065), i * 90)); },
    lose:  () => { [330, 277, 220].forEach((f, i) => setTimeout(() => playTone(f, 0.22, 'sawtooth', 0.05), i * 110)); }
  };

  // ========================================================================
  // DETERMINISTIC PRNG (Mulberry32)
  // ========================================================================
  function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ========================================================================
  // APP & DIORAMA STATE
  // ========================================================================
  const FIXED_DT = 1 / 60;
  let viewState = 'title';
  let activeRankTab = 'casual';
  let lastRunConfig = { modeId: 'casual', mapId: 1 };

  let canvasW = 390;
  let canvasH = 844;
  let dpr = 1;

  const diorama = {
    time: 0,
    map: DATA.MAPS[0],
    activeLane: 0,
    skinId: 'default',
    shake: 0,
    feverTimer: 0,
    rankCap: 3,
    selectedPedId: null,
    dancingPedId: 0,
    wheel: { x: -0.76, z: 0.09, angle: 0, rate: 12, turbo: 0, heroBoost: false },
    pedestals: [
      { id: 0, x: -0.74, z: 0.28, tower: { type: 'drum', rank: 2, xp: 40, fireAnim: 0 } },
      { id: 1, x:  0.74, z: 0.28, tower: { type: 'arrow', rank: 3, xp: 0, fireAnim: 0 } },
      { id: 2, x: -0.72, z: 0.50, tower: null },
      { id: 3, x:  0.72, z: 0.50, tower: { type: 'onsen', rank: 2, xp: 0, fireAnim: 0 } }
    ],
    hero: { x: -0.58, z: 0.28, radius: 0.32, dancing: true, moving: false },
    gates: [{ id: 1, kind: 'add', x: 0.30, z: 0.52, val: 12, hitFlash: 0 }],
    barrels: [],
    drops: [],
    allies: [],
    enemies: [],
    brawlClouds: [],
    projectiles: [],
    rings: [],
    floats: [],
    customAssets
  };

  function initDiorama() {
    diorama.map = DATA.MAPS[0];
    diorama.skinId = save.equippedSkin;
    diorama.allies = [];
    diorama.enemies = [
      { id: 1, type: 'nyaara', size: DATA.ENEMIES.nyaara.size, x: 0, z: 0.90, hp: 100, maxHp: 100, hitFlash: 0, slowTimer: 0, freezeTimer: 0 },
      { id: 2, type: 'snake', size: 1.0, x: -0.30, z: 0.64, hp: 100, maxHp: 100, hitFlash: 0, slowTimer: 0, freezeTimer: 0 },
      { id: 3, type: 'crow', size: 0.95, x: 0.30, z: 0.68, hp: 100, maxHp: 100, hitFlash: 0, slowTimer: 0, freezeTimer: 0 }
    ];
    for (let i = 0; i < 6; i++) {
      const laneIdx = i % 2;
      const z = 0.08 + i * 0.08;
      diorama.allies.push({
        id: i + 1,
        laneIdx,
        z,
        x: RENDER.getLaneX(diorama.map.lanes[laneIdx], z),
        hp: 100,
        maxHp: 100,
        phase: i * 0.7,
        hitFlash: 0,
        giant: false,
        buffed: i % 2 === 0
      });
    }
  }

  function updateDiorama(dt) {
    diorama.time += dt;
    diorama.skinId = save.equippedSkin;
    diorama.wheel.angle += dt * 7;
    diorama.activeLane = Math.floor(diorama.time / 5) % diorama.map.lanes.length;
    for (let i = 0; i < diorama.allies.length; i++) {
      const a = diorama.allies[i];
      a.z += dt * 0.08;
      if (a.z > 0.54) a.z = 0.04;
      a.x = RENDER.getLaneX(diorama.map.lanes[a.laneIdx], a.z) + Math.sin(diorama.time * 2 + i) * 0.025;
    }
    for (let i = 1; i < diorama.enemies.length; i++) {
      diorama.enemies[i].z = 0.64 + Math.sin(diorama.time * 0.9 + i * 2) * 0.05;
    }
  }

  // ========================================================================
  // RUNTIME MAP & BATTLE STATE CREATION
  // ========================================================================
  let battle = null;

  function buildRuntimeMap(baseMap, mode, rng) {
    const cloned = Object.assign({}, baseMap, {
      lanes: baseMap.lanes.map((ln) => ln.slice()),
      mods: Object.assign({}, baseMap.mods || {})
    });

    if (mode.isHard) {
      cloned.lanes = DATA.LANE_PRESETS.hard4.map((ln) => ln.slice());
      return cloned;
    }

    // Casual: randomly pick 2 or 3 lanes (deterministic via seeded rng)
    const targetLanes = rng() < 0.5 ? 2 : 3;
    const outerLeft = cloned.lanes[0] || [-0.40, -0.30, -0.16];
    const outerRight = cloned.lanes[cloned.lanes.length - 1] || [0.40, 0.30, 0.16];

    if (targetLanes === 2) {
      cloned.lanes = [outerLeft.slice(), outerRight.slice()];
    } else if (cloned.lanes.length !== 3) {
      cloned.lanes = [outerLeft.slice(), [0.0, 0.0, 0.0], outerRight.slice()];
    }
    return cloned;
  }

  function buildMidBossSchedule(mode) {
    if (mode.isHard) {
      // 4-lane staggered multi-front assaults (lanes 0, 1, 2, 3)
      return [
        { time: 45,  triggered: false, msg: 'ふたあたまのへびおう しゅつげん', color: '#a8e63c', spawns: [{ type: 'hydra', lane: 0, scale: 1.0 }] },
        { time: 90,  triggered: false, msg: 'りょうよくきょうしゅう！',         color: '#ff8a47', spawns: [{ type: 'hydra', lane: 0, scale: 1.0 }, { type: 'eagle', lane: 3, scale: 1.0 }] },
        { time: 140, triggered: false, msg: 'だいぐんしゅうらい！',             color: '#ff5d6c', spawns: [{ type: 'hydra', lane: 0, scale: 1.1 }, { type: 'eagle', lane: 1, scale: 1.1 }, { type: 'hydra', lane: 3, scale: 1.1 }] },
        { time: 195, triggered: false, msg: 'まもののだいしんげき！',           color: '#ff3b5c', spawns: [{ type: 'eagle', lane: 0, scale: 1.2 }, { type: 'hydra', lane: 2, scale: 1.2 }, { type: 'eagle', lane: 3, scale: 1.2 }] },
        { time: 250, triggered: false, msg: '4レーンそうこうげき！',           color: '#ff2244', spawns: [{ type: 'hydra', lane: 0, scale: 1.3 }, { type: 'eagle', lane: 1, scale: 1.25 }, { type: 'hydra', lane: 2, scale: 1.3 }, { type: 'eagle', lane: 3, scale: 1.25 }] }
      ];
    }
    return [
      { time: 50,  triggered: false, msg: 'ふたあたまのへびおう しゅつげん', color: '#a8e63c', spawns: [{ type: 'hydra', lane: 0, scale: 1.0 }] },
      { time: 105, triggered: false, msg: 'やいばばねのおおわし しゅうらい', color: '#e85d68', spawns: [{ type: 'eagle', lane: 99, scale: 1.0 }] },
      { time: 145, triggered: false, msg: 'りょうよくきょうしゅう！',         color: '#ff8a47', spawns: [{ type: 'hydra', lane: 0, scale: 1.05 }, { type: 'eagle', lane: 99, scale: 1.05 }] }
    ];
  }

  function createBattleState(modeId, mapId, skinId, seed, replayData) {
    const mode = DATA.MODES[modeId] || DATA.MODES.casual;
    const baseMap = DATA.getMap(mapId);
    const skin = DATA.getSkin(skinId);
    const rng = createRng(seed);
    const map = buildRuntimeMap(baseMap, mode, rng);
    const laneCount = map.lanes.length;
    const laneScale = DATA.getLaneScaling(laneCount);
    const duration = mode.duration || DATA.GAME_DURATION;

    const bossDef = DATA.ENEMIES.nyaara;
    const bossHp = Math.round(
      bossDef.hp
      * mode.enemyHpMul
      * (mode.bossHpMul || 1)
      * (map.mods.bossHpMul || 1)
      * laneScale.bossHpMul
    );

    const boss = {
      id: 1,
      type: 'nyaara',
      role: 'boss',
      laneIdx: Math.floor(laneCount / 2),
      x: 0,
      z: 0.91,
      hp: bossHp,
      maxHp: bossHp,
      atk: bossDef.atk * mode.enemyAtkMul * laneScale.atkMul,
      speed: 0,
      range: bossDef.range,
      size: bossDef.size,
      seeds: bossDef.seeds,
      score: bossDef.score,
      atkCd: 2.2,
      summonCd: mode.isHard ? 18 : 999,
      phase: 1,
      hitFlash: 0,
      slowTimer: 0,
      freezeTimer: 0,
      engaged: false
    };

    const pedestals = DATA.DEFAULT_PEDESTALS.map((p) => ({
      id: p.id,
      x: p.x,
      z: p.z,
      tower: null
    }));

    return {
      mode,
      map,
      laneCount,
      laneScale,
      skin,
      skinId: skin.id,
      seed,
      rng,
      duration,
      isReplay: !!replayData,
      replayData: replayData || null,
      replayCursor: 0,
      replaySpeed: 1,
      recordedInputs: [],

      paused: false,
      ended: false,
      tick: 0,
      time: 0,
      remaining: duration,
      nextUnitId: 20,

      activeLane: 0,
      nestHp: 100,
      maxNestHp: 100,
      seeds: mode.startSeeds || 55,
      seedAccum: 0,
      power: 0,
      totalW: 0,
      rankCap: 1,
      score: 0,
      kills: 0,
      alertCleared: 0,
      bossDefeated: false,
      shake: 0,
      feverTimer: 0,

      fac: { wheel: 1, nest: 1, dance: 1 },
      cardMods: {
        allyAtk: 0,
        allySpeed: 0,
        critRate: 0,
        seedPerSec: 0,
        powerMul: 0,
        towerRate: 0,
        danceBoost: 0
      },
      gateAtkBonus: 0,

      wheel: {
        x: -0.78,
        z: 0.08,
        angle: 0,
        rate: 4.5,
        turbo: 0,
        heroBoost: false
      },

      pedestals,
      selectedPedId: null,
      dancingPedId: null,
      focusTarget: null,

      hero: {
        x: 0,
        z: 0.22,
        tx: 0,
        tz: 0.22,
        radius: 0.34 * (1 + (map.mods.heroRadius || 0)),
        dancing: false,
        moving: false,
        healTick: 0,
        waveTick: 0
      },

      allies: [],
      enemies: [boss],
      boss,
      gates: [],
      barrels: [],
      drops: [],
      brawlClouds: [],
      projectiles: [],
      rings: [],
      floats: [],
      customAssets,

      allySpawnTimer: 0.25,
      enemySpawnTimer: 0.70,
      gateSpawnTimer: (mode.gateInterval || 13.5) * 0.50,
      barrelSpawnTimer: (mode.barrelInterval || 19.0) * 0.65,
      midBossSchedule: buildMidBossSchedule(mode),
      cardTimer: (mode.cardInterval || 24) * (1 - (map.mods.cardFaster || 0)),
      activeCards: null,
      alertTimer: mode.alertInterval || 24,
      activeAlert: null,
      shoutTimer: 2.5,
      lastMoveRecordTick: -10
    };
  }

  // ========================================================================
  // STAT AGGREGATION
  // ========================================================================
  function getMods(b) {
    const sb = b.skin.bonus || {};
    const mm = b.map.mods || {};
    const cm = b.cardMods;
    const feverMul = b.feverTimer > 0 ? 1.75 : 1.0;

    return {
      allyAtk: 1 + (sb.allyAtk || 0) + (mm.allyAtk || 0) + cm.allyAtk + b.gateAtkBonus * 0.022,
      allyHp: 1 + (sb.allyHp || 0),
      allyDef: Math.min(0.55, (sb.allyDef || 0) + (mm.allyDef || 0)),
      allySpeed: 1 + (mm.allySpeed || 0) + cm.allySpeed,
      critRate: Math.min(0.75, 0.08 + (mm.critRate || 0) + cm.critRate),
      spawnRate: (1 + (sb.spawnRate || 0) + (b.fac.nest - 1) * 0.19) * (b.feverTimer > 0 ? 1.32 : 1.0),
      maxAllies: 42 + (b.fac.nest - 1) * 7,
      healMul: 1 + (sb.healMul || 0),
      seedGain: 1 + (sb.seedGain || 0) + (mm.seedGain || 0),
      seedPerSec: 2.0 + (mm.seedPerSec || 0) + cm.seedPerSec,
      foeSlow: Math.min(0.45, (sb.foeSlow || 0) + (mm.foeSlow || 0)),
      foeVuln: 1 + (mm.foeVuln || 0),
      powerRate: (4.5 + (b.fac.wheel - 1) * 3.8 + (sb.powerFlat || 0))
        * (1 + (sb.powerMul || 0) + (mm.powerMul || 0) + cm.powerMul)
        * (b.wheel.turbo > 0 ? 2.1 : 1.0)
        * (b.wheel.heroBoost ? 1.6 : 1.0),
      danceRate: (26 + (b.fac.dance - 1) * 14)
        * (1 + (sb.danceMul || 0) + (mm.danceMul || 0) + cm.danceBoost),
      towerRate: (1 + (mm.towerRateMul || 0) + cm.towerRate) * feverMul,
      towerDiscount: mm.towerDiscount || 0,
      scoreMul: b.mode.scoreMul * (1 + (sb.scoreMul || 0) + (mm.scoreMul || 0)),
      heroRadius: 0.34 * (1 + (mm.heroRadius || 0))
    };
  }

  function getTowerCost(b, towerId) {
    const def = DATA.TOWERS[towerId];
    if (!def) return 999;
    const disc = getMods(b).towerDiscount;
    return Math.max(10, Math.round(def.cost * (1 - disc)));
  }

  // ========================================================================
  // FLOATING TEXT, RINGS & SPAWNING
  // ========================================================================
  function pushFloat(b, x, z, text, color, kind, crit) {
    if (b.floats.length > 48) b.floats.shift();
    b.floats.push({ x, z, text, color, kind: kind || 'dmg', crit: !!crit, life: 0.82, rise: 0 });
  }

  function pushRing(b, x, z, color, maxR) {
    if (b.rings.length > 24) b.rings.shift();
    b.rings.push({ x, z, color: color || '#fad37d', maxR: maxR || 56, life: 0.36, maxLife: 0.36 });
  }

  function addPower(b, amount) {
    if (amount <= 0) return;
    b.power += amount;
    b.totalW += amount;
    const newCap = DATA.getUnlockedRankCap(b.totalW);
    if (newCap > b.rankCap) {
      b.rankCap = newCap;
      const rInfo = DATA.getTowerRankInfo(newCap);
      b.shake = 0.45;
      pushRing(b, b.wheel.x, b.wheel.z, rInfo.ring, 90);
      pushFloat(b, 0, 0.38, `RANK ${newCap} (${rInfo.name}) かいほう！`, rInfo.ring, 'tag', true);
      SFX.rank();
      if (b.selectedPedId !== null) renderTowerPalette();
    }
  }

  function spawnHamster(b, laneOverride, opts) {
    const m = getMods(b);
    if (b.allies.length >= m.maxAllies) return;
    const o = opts || {};
    const laneIdx = typeof laneOverride === 'number'
      ? Math.min(b.map.lanes.length - 1, Math.max(0, laneOverride))
      : b.activeLane;
    const jitter = (b.rng() - 0.5) * 0.14;
    const z0 = typeof o.z === 'number' ? o.z : 0.05;
    const x0 = typeof o.x === 'number' ? o.x : (RENDER.getLaneX(b.map.lanes[laneIdx], z0) + jitter);
    const isGiant = !!o.giant;
    const maxHp = Math.round((isGiant ? 165 : 48) * m.allyHp);

    b.allies.push({
      id: b.nextUnitId++,
      laneIdx,
      jitter,
      x: x0,
      z: z0,
      hp: maxHp,
      maxHp,
      atk: (isGiant ? 26 : 10) * m.allyAtk,
      speed: (isGiant ? 0.13 : 0.162) * m.allySpeed,
      shootCd: 0.38 + b.rng() * 0.38,
      atkCd: 0.25,
      phase: b.rng() * 6.28,
      hitFlash: 0,
      engaged: false,
      giant: isGiant,
      buffed: false,
      shield: 0
    });
  }

  function spawnEnemy(b, typeKey, laneOverride, extraScale) {
    const def = DATA.ENEMIES[typeKey];
    if (!def) return;
    const laneIdx = typeof laneOverride === 'number'
      ? Math.min(b.map.lanes.length - 1, Math.max(0, laneOverride))
      : Math.floor(b.rng() * b.map.lanes.length);
    const jitter = (b.rng() - 0.5) * 0.09;

    const curve = DATA.evalCurve(b.mode, b.time);
    const mul = extraScale || 1;
    const hp = Math.round(def.hp * curve.hpMul * b.laneScale.hpMul * mul);
    const atk = def.atk * curve.atkMul * b.laneScale.atkMul * (1 + (b.map.mods.foeAtk || 0)) * mul;

    b.enemies.push({
      id: b.nextUnitId++,
      type: def.id,
      role: def.role,
      laneIdx,
      jitter,
      z: 0.94,
      x: RENDER.getLaneX(b.map.lanes[laneIdx], 0.94) + jitter,
      hp,
      maxHp: hp,
      atk,
      speed: def.speed * (b.mode.enemySpeedMul || 1.0),
      range: def.range,
      size: def.size,
      seeds: def.seeds,
      score: def.score,
      atkCd: 0.65 + b.rng() * 0.35,
      hitFlash: 0,
      slowTimer: 0,
      freezeTimer: 0,
      engaged: false
    });
  }

  function pickWeightedEnemy(b) {
    const pool = [DATA.ENEMIES.snake, DATA.ENEMIES.crow, DATA.ENEMIES.whitecat];
    const total = pool.reduce((s, e) => s + e.weight, 0);
    let r = b.rng() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].weight;
      if (r <= 0) return pool[i].id;
    }
    return 'snake';
  }

  function spawnGate(b) {
    const laneIdx = Math.floor(b.rng() * b.map.lanes.length);
    const tpl = DATA.GATE_TYPES[Math.floor(b.rng() * DATA.GATE_TYPES.length)];
    const hardPenalty = b.mode.isHard ? -4 : 0;
    const minV = tpl.startMin + hardPenalty;
    const maxV = tpl.startMax + (b.mode.isHard ? -2 : 0);
    const startVal = Math.floor(minV + b.rng() * (maxV - minV + 1));
    b.gates.push({
      id: b.nextUnitId++,
      kind: tpl.id,
      step: tpl.step,
      maxVal: tpl.maxVal,
      laneIdx,
      z: 0.87,
      x: RENDER.getLaneX(b.map.lanes[laneIdx], 0.87),
      val: startVal,
      hitFlash: 0,
      passed: false
    });
  }

  function spawnBarrel(b) {
    const laneIdx = Math.floor(b.rng() * b.map.lanes.length);
    const reward = DATA.BARREL_REWARDS[Math.floor(b.rng() * DATA.BARREL_REWARDS.length)];
    const curve = DATA.evalCurve(b.mode, b.time);
    const hp = Math.round(55 * curve.hpMul);
    b.barrels.push({
      id: b.nextUnitId++,
      laneIdx,
      z: 0.90,
      x: RENDER.getLaneX(b.map.lanes[laneIdx], 0.90),
      hp,
      maxHp: hp,
      reward,
      hitFlash: 0
    });
  }

  function spawnDrop(b, x, z, isGolden, val) {
    if (b.drops.length > 36) b.drops.shift();
    b.drops.push({
      id: b.nextUnitId++,
      x: Math.max(-0.88, Math.min(0.88, x + (b.rng() - 0.5) * 0.14)),
      z: Math.max(0.08, Math.min(0.86, z + (b.rng() - 0.5) * 0.08)),
      kind: isGolden ? 'golden' : 'seed',
      val: val || 8,
      life: 14.0
    });
  }

  // ========================================================================
  // COMMAND RECORDING & EXECUTION (LIVE + REPLAY)
  // ========================================================================
  function recordInput(b, cmd) {
    if (b.isReplay) return;
    b.recordedInputs.push(Object.assign({ t: b.tick }, cmd));
  }

  function findNearestLane(b, worldX, worldZ) {
    let best = b.activeLane;
    let bestD = 99;
    for (let i = 0; i < b.map.lanes.length; i++) {
      const lx = RENDER.getLaneX(b.map.lanes[i], Math.max(0.05, Math.min(0.95, worldZ)));
      const d = Math.abs(worldX - lx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function applyCommand(b, cmd) {
    if (b.ended) return;
    const m = getMods(b);

    if (cmd.type === 'move') {
      b.hero.tx = Math.max(-0.88, Math.min(0.88, cmd.x));
      b.hero.tz = Math.max(0.08, Math.min(0.76, cmd.z));
      b.activeLane = findNearestLane(b, b.hero.tx, b.hero.tz);
      return;
    }

    if (cmd.type === 'focus') {
      b.focusTarget = { x: cmd.x, z: cmd.z, life: 4.5 };
      pushRing(b, cmd.x, cmd.z, '#ff7b82', 46);
      SFX.tap();
      for (let i = 0; i < b.gates.length; i++) {
        const g = b.gates[i];
        if (Math.hypot(g.x - cmd.x, (g.z - cmd.z) * 1.4) < 0.24) hitGate(b, g);
      }
      for (let i = 0; i < b.barrels.length; i++) {
        const br = b.barrels[i];
        if (Math.hypot(br.x - cmd.x, (br.z - cmd.z) * 1.4) < 0.20) damageBarrel(b, br, Math.round(12 * m.allyAtk));
      }
      for (let i = 0; i < b.enemies.length; i++) {
        const e = b.enemies[i];
        if (Math.hypot(e.x - cmd.x, (e.z - cmd.z) * 1.4) < 0.19) damageEnemy(b, e, Math.round(12 * m.allyAtk), false);
      }
      return;
    }

    if (cmd.type === 'build') {
      const ped = b.pedestals[cmd.pedId];
      if (!ped || ped.tower) return;
      const def = DATA.TOWERS[cmd.towerId];
      if (!def) return;
      const cost = getTowerCost(b, cmd.towerId);
      if (b.seeds < cost) return;
      b.seeds -= cost;
      ped.tower = { type: def.id, rank: 1, xp: 0, fireCd: 0.25, fireAnim: 0 };
      b.score += Math.round(220 * m.scoreMul);
      pushRing(b, ped.x, ped.z, def.color, 58);
      pushFloat(b, ped.x, ped.z + 0.03, def.name, '#ffe89e', 'tag', false);
      SFX.up();
      b.hero.tx = ped.x + (ped.x < 0 ? 0.15 : -0.15);
      b.hero.tz = ped.z;
      if (!b.isReplay) closeTowerPalette();
      updateBattleHud();
      return;
    }

    if (cmd.type === 'overcharge') {
      const ped = b.pedestals[cmd.pedId];
      if (!ped || !ped.tower) return;
      const t = ped.tower;
      if (t.rank >= 5 || t.rank >= b.rankCap) return;
      const nextInfo = DATA.getTowerRankInfo(t.rank + 1);
      if (b.power < nextInfo.overchargeW) return;
      b.power -= nextInfo.overchargeW;
      promoteTower(b, ped);
      if (!b.isReplay) renderTowerPalette();
      updateBattleHud();
      return;
    }

    if (cmd.type === 'sell') {
      const ped = b.pedestals[cmd.pedId];
      if (!ped || !ped.tower) return;
      const def = DATA.TOWERS[ped.tower.type];
      const refund = Math.round((def ? def.cost : 20) * 0.7);
      b.seeds += refund;
      ped.tower = null;
      pushRing(b, ped.x, ped.z, '#fad37d', 52);
      pushFloat(b, ped.x, ped.z, `+${refund}`, '#fad37d', 'dmg', false);
      SFX.tap();
      if (!b.isReplay) {
        // Keep palette open and immediately switch to build menu for instant rebuild
        b.selectedPedId = ped.id;
        $('tower-palette').dataset.renderKey = '';
        renderTowerPalette();
      }
      updateBattleHud();
      return;
    }

    if (cmd.type === 'fac') {
      const id = cmd.id;
      const curLv = b.fac[id];
      if (!curLv || curLv >= DATA.MAX_FACILITY_LV) return;
      const cost = DATA.getFacilityCost(id, curLv, 0);
      if (b.seeds < cost) return;
      b.seeds -= cost;
      b.fac[id] = curLv + 1;
      b.score += Math.round(200 * m.scoreMul);
      pushRing(b, id === 'wheel' ? b.wheel.x : 0, 0.10, id === 'wheel' ? '#5ce1ff' : '#fad37d', 74);
      pushFloat(b, id === 'wheel' ? b.wheel.x : 0, 0.15, `${DATA.FACILITIES[id].name} LV ${b.fac[id]}`, '#ffe49e', 'tag', false);
      SFX.up();
      if (id === 'nest') spawnHamster(b);
      if (id === 'wheel') addPower(b, 15);
      updateBattleHud();
      return;
    }

    if (cmd.type === 'card') {
      if (!b.activeCards || !b.activeCards[cmd.idx]) return;
      applyCardEffect(b, b.activeCards[cmd.idx]);
      b.activeCards = null;
      renderCardTray();
      SFX.up();
      return;
    }

    if (cmd.type === 'alert') {
      if (!b.activeAlert) return;
      const al = b.activeAlert;
      const rewMul = b.map.mods.alertRewardMul || 1;
      const gainSeeds = Math.round(al.rewardSeeds * rewMul * m.seedGain);
      const gainPower = Math.round(al.rewardPower * rewMul);
      const gainScore = Math.round(al.rewardScore * rewMul * m.scoreMul);
      b.seeds += gainSeeds;
      addPower(b, gainPower);
      b.score += gainScore;
      b.alertCleared += 1;
      b.shake = 0.7;

      for (let i = 0; i < b.enemies.length; i++) {
        const e = b.enemies[i];
        damageEnemy(b, e, e.role === 'boss' ? 110 : 125, true);
      }
      pushRing(b, 0, 0.55, '#ffe588', 115);
      pushFloat(b, 0, 0.60, 'JUST', '#ffe588', 'tag', true);
      pushFloat(b, 0, 0.51, `+${gainSeeds} / +${gainPower}W`, '#8ef0ff', 'dmg', false);
      b.activeAlert = null;
      updateAlertBanner();
      SFX.just();
    }
  }

  function promoteTower(b, ped) {
    const t = ped.tower;
    if (!t || t.rank >= 5) return;
    t.rank += 1;
    t.xp = 0;
    const rInfo = DATA.getTowerRankInfo(t.rank);
    const m = getMods(b);
    b.score += Math.round(350 * t.rank * m.scoreMul);
    pushRing(b, ped.x, ped.z, rInfo.ring, 76);
    pushFloat(b, ped.x, ped.z + 0.04, t.rank === 5 ? 'くろ・きわみ！' : `RANK ${t.rank} (${rInfo.name})`, rInfo.ring, 'tag', true);
    SFX.rank();
  }

  function applyCardEffect(b, card) {
    const m = getMods(b);
    if (card.key === 'spawnNow') {
      for (let i = 0; i < card.val; i++) spawnHamster(b, i % b.map.lanes.length);
    } else if (card.key === 'allyAtk') {
      b.cardMods.allyAtk += card.val;
    } else if (card.key === 'seedsNow') {
      b.seeds += Math.round(card.val * m.seedGain);
    } else if (card.key === 'powerBoost') {
      b.cardMods.powerMul += card.val;
      addPower(b, 60);
    } else if (card.key === 'healAll') {
      b.allies.forEach((a) => { a.hp = a.maxHp; });
      b.nestHp = Math.min(b.maxNestHp, b.nestHp + 22);
    } else if (card.key === 'towerRate') {
      b.cardMods.towerRate += card.val;
    } else if (card.key === 'danceBoost') {
      b.cardMods.danceBoost += card.val;
    } else if (card.key === 'seedPerSec') {
      b.cardMods.seedPerSec += card.val;
    } else if (card.key === 'critRate') {
      b.cardMods.critRate += card.val;
    } else if (card.key === 'berserk') {
      b.cardMods.allyAtk += card.val;
      spawnHamster(b, b.activeLane, { giant: true });
      spawnHamster(b, (b.activeLane + 1) % b.map.lanes.length, { giant: true });
    } else if (card.key === 'smite') {
      b.shake = 0.85;
      pushRing(b, 0, 0.72, '#ff7846', 130);
      for (let i = 0; i < b.enemies.length; i++) {
        const e = b.enemies[i];
        damageEnemy(b, e, e.role === 'boss' ? Math.round(card.val * 0.65) : card.val, true);
      }
    }
    pushFloat(b, 0, 0.36, 'BONUS', '#fad37d', 'tag', false);
  }

  // ========================================================================
  // DAMAGE, GATES & BARRELS
  // ========================================================================
  function hitGate(b, g) {
    if (g.passed) return;
    if (g.val < g.maxVal) {
      g.val = Math.min(g.maxVal, g.val + g.step);
      g.hitFlash = 0.08;
      SFX.gate();
    }
  }

  function triggerGate(b, g) {
    if (g.passed) return;
    g.passed = true;
    const m = getMods(b);

    if (g.kind === 'add') {
      if (g.val > 0) {
        const count = Math.min(20, g.val);
        for (let i = 0; i < count; i++) {
          spawnHamster(b, g.laneIdx, { z: Math.max(0.10, g.z - 0.04) });
        }
        b.score += Math.round(count * 65 * m.scoreMul);
        pushRing(b, g.x, g.z, '#7ce2ff', 88);
        pushFloat(b, g.x, g.z + 0.04, `+${count} HAMSTER!`, '#9ceeff', 'tag', true);
        SFX.up();
      } else if (g.val < 0) {
        const loss = Math.min(b.mode.isHard ? 8 : 5, Math.abs(g.val));
        for (let k = 0; k < loss && b.allies.length > 2; k++) b.allies.pop();
        pushFloat(b, g.x, g.z + 0.04, `${g.val}`, '#ff7b82', 'tag', false);
      }
    } else if (g.kind === 'mul') {
      if (g.val > 1) {
        const addCount = Math.min(24, Math.max(4, b.allies.length * (g.val - 1)));
        for (let i = 0; i < addCount; i++) {
          spawnHamster(b, g.laneIdx, { z: Math.max(0.10, g.z - 0.03) });
        }
        b.score += Math.round(addCount * 80 * m.scoreMul);
        pushRing(b, g.x, g.z, '#ffe073', 102);
        pushFloat(b, g.x, g.z + 0.04, `x${g.val} おおぞうしょく！`, '#ffe88a', 'tag', true);
        SFX.rank();
      } else if (g.val === 1) {
        for (let i = 0; i < 4; i++) spawnHamster(b, g.laneIdx, { z: g.z });
        pushFloat(b, g.x, g.z + 0.04, '+4', '#9ceeff', 'tag', false);
      }
    } else if (g.kind === 'rapid') {
      if (g.val > 0) {
        b.gateAtkBonus += g.val;
        b.score += Math.round(g.val * 55 * m.scoreMul);
        pushRing(b, g.x, g.z, '#ffaa55', 80);
        pushFloat(b, g.x, g.z + 0.04, `ATK +${g.val}%`, '#ffe08a', 'tag', true);
        SFX.up();
      }
    } else if (g.kind === 'power') {
      if (g.val > 0) {
        addPower(b, g.val);
        b.score += Math.round(g.val * 12 * m.scoreMul);
        pushRing(b, g.x, g.z, '#5ce1ff', 85);
        pushFloat(b, g.x, g.z + 0.04, `+${g.val}W!`, '#8ef0ff', 'tag', true);
        SFX.up();
      }
    }
  }

  function damageBarrel(b, br, dmg) {
    if (br.hp <= 0) return;
    br.hp -= dmg;
    br.hitFlash = 0.09;
    if (br.hp <= 0) {
      const m = getMods(b);
      b.shake = 0.55;
      b.score += Math.round(650 * m.scoreMul);
      pushRing(b, br.x, br.z, br.reward.color, 100);
      pushFloat(b, br.x, br.z + 0.05, br.reward.text, br.reward.color, 'tag', true);
      SFX.rank();

      const rid = br.reward.id;
      if (rid === 'fever') {
        b.feverTimer = Math.max(b.feverTimer, 10.0);
      } else if (rid === 'giant') {
        for (let i = 0; i < 3; i++) {
          spawnHamster(b, (br.laneIdx + i) % b.map.lanes.length, { giant: true, z: 0.14 });
        }
      } else if (rid === 'freeze') {
        b.enemies.forEach((e) => {
          if (e.role !== 'boss') e.freezeTimer = Math.max(e.freezeTimer, 5.0);
          else e.slowTimer = Math.max(e.slowTimer, 5.0);
        });
      } else if (rid === 'surge') {
        addPower(b, 95);
        b.wheel.turbo = Math.max(b.wheel.turbo, 6.0);
      }
    }
  }

  function damageEnemy(b, e, dmg, isCrit, slowDur) {
    if (e.hp <= 0) return;
    const iceVuln = (e.slowTimer > 0 || e.freezeTimer > 0) ? 1.22 : 1.0;
    const finalDmg = Math.max(1, Math.round(dmg * iceVuln));
    e.hp -= finalDmg;
    e.hitFlash = 0.11;
    if (slowDur) e.slowTimer = Math.max(e.slowTimer, slowDur);

    pushFloat(
      b,
      e.x + (b.rng() - 0.5) * 0.06,
      e.z,
      isCrit ? `${finalDmg}!` : `${finalDmg}`,
      isCrit ? '#ffe066' : '#fff2dc',
      'dmg',
      isCrit
    );
    if (isCrit) SFX.crit();

    // Boss Rage Phases on Hard (75% -> Phase 2, 50% -> Phase 3, 25% -> Phase 4)
    if (e.role === 'boss' && b.mode.isHard && e.hp > 0) {
      const ratio = e.hp / Math.max(1, e.maxHp);
      const lastLn = b.map.lanes.length - 1;
      if (e.phase === 1 && ratio <= 0.75) {
        e.phase = 2;
        b.shake = 0.85;
        pushRing(b, e.x, e.z, '#ff6a2b', 135);
        pushFloat(b, 0, 0.76, 'NYAARA がいかった！', '#ff7847', 'tag', true);
        SFX.alert();
        spawnEnemy(b, 'whitecat', 0);
        spawnEnemy(b, 'whitecat', lastLn);
        spawnEnemy(b, 'crow', 1);
      } else if (e.phase === 2 && ratio <= 0.50) {
        e.phase = 3;
        b.shake = 0.95;
        pushRing(b, e.x, e.z, '#ff3b5c', 145);
        pushFloat(b, 0, 0.76, 'NYAARA もうこう！', '#ff4d63', 'tag', true);
        SFX.alert();
        spawnEnemy(b, 'hydra', 1, 1.0);
        spawnEnemy(b, 'whitecat', 0);
        spawnEnemy(b, 'whitecat', lastLn);
      } else if (e.phase === 3 && ratio <= 0.25) {
        e.phase = 4;
        b.shake = 1.0;
        pushRing(b, e.x, e.z, '#ff1744', 160);
        pushFloat(b, 0, 0.76, 'NYAARA さいしゅうけっせん！', '#ff2e4d', 'tag', true);
        SFX.alert();
        spawnEnemy(b, 'hydra', 0, 1.15);
        spawnEnemy(b, 'eagle', lastLn, 1.15);
        spawnEnemy(b, 'whitecat', 1);
        spawnEnemy(b, 'whitecat', 2);
      }
    }

    if (e.hp <= 0) {
      const m = getMods(b);
      const killSeeds = Math.round((e.seeds + (b.map.mods.killSeedBonus || 0)) * m.seedGain);
      const killScore = Math.round(e.score * m.scoreMul);
      const direct = Math.ceil(killSeeds * 0.55);
      const dropVal = Math.max(3, killSeeds - direct);
      b.seeds += direct;
      b.score += killScore;
      b.kills += 1;

      const isGolden = e.role === 'midboss' || b.rng() < 0.10;
      spawnDrop(b, e.x, e.z, isGolden, dropVal + (isGolden ? 10 : 0));
      pushRing(b, e.x, e.z, e.role === 'boss' ? '#ff6a3d' : '#d6a244', e.role === 'boss' ? 125 : 44);

      if (e.role === 'boss') {
        b.bossDefeated = true;
        b.shake = 1.0;
        finishBattle(b, true);
      }
    }
  }

  // ========================================================================
  // FIXED-TIMESTEP SIMULATION STEP
  // ========================================================================
  function stepBattle(b, dt) {
    if (b.paused || b.ended) return;

    if (b.isReplay && b.replayData) {
      const list = b.replayData.inputs || [];
      while (b.replayCursor < list.length && list[b.replayCursor].t <= b.tick) {
        applyCommand(b, list[b.replayCursor]);
        b.replayCursor++;
      }
    }

    b.tick += 1;
    b.time += dt;
    b.remaining = Math.max(0, b.duration - b.time);
    b.shake = Math.max(0, b.shake - dt * 2.8);
    b.feverTimer = Math.max(0, b.feverTimer - dt);
    b.wheel.turbo = Math.max(0, b.wheel.turbo - dt);
    if (b.focusTarget) {
      b.focusTarget.life -= dt;
      if (b.focusTarget.life <= 0) b.focusTarget = null;
    }

    // Move Capybara Hero toward target (tx, tz)
    const hdx = b.hero.tx - b.hero.x;
    const hdz = b.hero.tz - b.hero.z;
    const hdist = Math.hypot(hdx, hdz);
    const moveStep = 1.15 * dt;
    if (hdist > 0.015) {
      b.hero.moving = true;
      const step = Math.min(hdist, moveStep);
      b.hero.x += (hdx / hdist) * step;
      b.hero.z += (hdz / hdist) * step;
    } else {
      b.hero.x = b.hero.tx;
      b.hero.z = b.hero.tz;
      b.hero.moving = false;
    }

    // Check if Capybara is dancing next to a Tower or the Hamster Wheel
    b.hero.dancing = false;
    b.dancingPedId = null;
    b.wheel.heroBoost = false;

    const wheelDist = Math.hypot(b.hero.x - b.wheel.x, (b.hero.z - b.wheel.z) * 1.4);
    if (!b.hero.moving && wheelDist < 0.28) {
      b.hero.dancing = true;
      b.wheel.heroBoost = true;
    } else if (!b.hero.moving) {
      let bestPed = null;
      let bestD = 0.26;
      for (let i = 0; i < b.pedestals.length; i++) {
        const ped = b.pedestals[i];
        if (!ped.tower) continue;
        const d = Math.hypot(b.hero.x - ped.x, (b.hero.z - ped.z) * 1.35);
        if (d < bestD) {
          bestD = d;
          bestPed = ped;
        }
      }
      if (bestPed) {
        b.hero.dancing = true;
        b.dancingPedId = bestPed.id;
      }
    }

    const m = getMods(b);
    b.hero.radius = m.heroRadius;

    // Hamster Wheel Generator Tick
    b.wheel.rate = m.powerRate;
    b.wheel.angle += dt * (4.5 + b.wheel.rate * 0.28);
    addPower(b, m.powerRate * dt);

    // Dance XP Injection into Adjacent Tower
    if (b.dancingPedId !== null) {
      const ped = b.pedestals[b.dancingPedId];
      if (ped && ped.tower && ped.tower.rank < 5) {
        const rInfo = DATA.getTowerRankInfo(ped.tower.rank);
        const need = rInfo.danceXp || 100;
        if (ped.tower.rank < b.rankCap) {
          ped.tower.xp += m.danceRate * dt;
          if (ped.tower.xp >= need) {
            promoteTower(b, ped);
            if (!b.isReplay && b.selectedPedId === ped.id) renderTowerPalette();
          }
        } else {
          ped.tower.xp = Math.min(need * 0.98, ped.tower.xp + m.danceRate * dt);
        }
      }
    }

    // Magnetic Pickup of Dropped Seeds & Golden Turbo Seeds
    for (let i = b.drops.length - 1; i >= 0; i--) {
      const d = b.drops[i];
      d.life -= dt;
      if (d.life <= 0) {
        b.drops.splice(i, 1);
        continue;
      }
      const dist = Math.hypot(b.hero.x - d.x, (b.hero.z - d.z) * 1.35);
      if (dist < 0.34) {
        d.x += (b.hero.x - d.x) * Math.min(1, dt * 11);
        d.z += (b.hero.z - d.z) * Math.min(1, dt * 11);
      }
      if (dist < 0.09) {
        b.seeds += d.val;
        SFX.pick();
        if (d.kind === 'golden') {
          b.wheel.turbo = Math.max(b.wheel.turbo, 5.5);
          addPower(b, 28);
          pushRing(b, b.wheel.x, b.wheel.z, '#ffe478', 75);
          pushFloat(b, d.x, d.z, 'まわしぐるま TURBO!', '#ffe885', 'tag', true);
        } else {
          pushFloat(b, d.x, d.z, `+${d.val}`, '#fad37d', 'dmg', false);
        }
        b.drops.splice(i, 1);
      }
    }

    // Passive Seeds Income
    b.seedAccum += m.seedPerSec * dt;
    if (b.seedAccum >= 1) {
      const whole = Math.floor(b.seedAccum);
      b.seeds += whole;
      b.seedAccum -= whole;
    }

    // Auto Hamster Spawning
    b.allySpawnTimer -= dt * m.spawnRate;
    if (b.allySpawnTimer <= 0) {
      b.allySpawnTimer = 1.30;
      spawnHamster(b);
    }

    // S-Curve Enemy Spawning
    const curve = DATA.evalCurve(b.mode, b.time);
    b.enemySpawnTimer -= dt;
    if (b.enemySpawnTimer <= 0) {
      const rate = Math.max(0.2, curve.spawnRate * (b.map.mods.spawnMul || 1));
      const baseInterval = 1 / rate;
      b.enemySpawnTimer = baseInterval * (0.88 + b.rng() * 0.24);
      spawnEnemy(b, pickWeightedEnemy(b));
    }

    // Ore-tsuee Gate & Barrel Spawners
    b.gateSpawnTimer -= dt;
    if (b.gateSpawnTimer <= 0 && b.remaining > 12) {
      b.gateSpawnTimer = (b.mode.gateInterval || 13.5) + b.rng() * 3.0;
      spawnGate(b);
    }
    b.barrelSpawnTimer -= dt;
    if (b.barrelSpawnTimer <= 0 && b.remaining > 14) {
      b.barrelSpawnTimer = (b.mode.barrelInterval || 19.0) + b.rng() * 4.0;
      spawnBarrel(b);
    }

    // Scheduled Midboss Waves
    for (let i = 0; i < b.midBossSchedule.length; i++) {
      const ev = b.midBossSchedule[i];
      if (!ev.triggered && b.time >= ev.time) {
        ev.triggered = true;
        ev.spawns.forEach((sp) => {
          const ln = sp.lane === 99 ? b.map.lanes.length - 1 : sp.lane;
          spawnEnemy(b, sp.type, ln, sp.scale || 1.0);
        });
        pushFloat(b, 0, 0.82, ev.msg, ev.color, 'tag', true);
        b.shake = 0.68;
        SFX.alert();
      }
    }

    // Non-Stop 3-Choice Cards
    if (!b.activeCards) {
      b.cardTimer -= dt;
      if (b.cardTimer <= 0 && b.remaining > 16) {
        b.cardTimer = (b.mode.cardInterval || 24) * (1 - (b.map.mods.cardFaster || 0));
        const pool = DATA.CARDS.slice();
        const picked = [];
        for (let i = 0; i < 3 && pool.length; i++) {
          const idx = Math.floor(b.rng() * pool.length);
          picked.push(pool.splice(idx, 1)[0]);
        }
        b.activeCards = picked;
        renderCardTray();
      }
    }

    // Emergency Interrupts
    if (!b.activeAlert) {
      b.alertTimer -= dt;
      if (b.alertTimer <= 0 && b.remaining > 14) {
        b.alertTimer = (b.mode.alertInterval || 24) + b.rng() * 5.0;
        const tpl = DATA.ALERTS[Math.floor(b.rng() * DATA.ALERTS.length)];
        b.activeAlert = Object.assign({}, tpl, { timeLeft: b.mode.isHard ? 3.0 : 3.7 });
        updateAlertBanner();
        SFX.alert();
      }
    } else {
      b.activeAlert.timeLeft -= dt;
      if (b.activeAlert.timeLeft <= 0) {
        b.activeAlert = null;
        b.shake = 0.7;
        const allyDmg = b.mode.isHard ? 22 : 14;
        b.allies.forEach((a) => { a.hp -= allyDmg; a.hitFlash = 0.14; });
        if (b.mode.isHard) {
          b.nestHp = Math.max(0, b.nestHp - 12);
          if (b.nestHp <= 0) {
            finishBattle(b, false);
            return;
          }
        }
        pushFloat(b, 0, 0.45, 'きゅうしゅうひだん', '#e34f59', 'tag', false);
        updateAlertBanner();
      }
    }

    // Hero Capybara Healing Aura & Counter-Wave
    b.hero.healTick += dt;
    if (b.hero.healTick >= 0.75) {
      b.hero.healTick = 0;
      for (let i = 0; i < b.allies.length; i++) {
        const a = b.allies[i];
        if (Math.hypot(a.x - b.hero.x, (a.z - b.hero.z) * 1.4) <= b.hero.radius) {
          a.hp = Math.min(a.maxHp, a.hp + 6 * m.healMul);
        }
      }
    }
    if (b.skin.bonus?.shockwave) {
      b.hero.waveTick += dt;
      if (b.hero.waveTick >= 4.0) {
        b.hero.waveTick = 0;
        pushRing(b, b.hero.x, b.hero.z, b.skin.palette.aura, 84);
        for (let i = 0; i < b.enemies.length; i++) {
          const e = b.enemies[i];
          if (Math.hypot(e.x - b.hero.x, (e.z - b.hero.z) * 1.4) < 0.42) {
            damageEnemy(b, e, 28, false);
          }
        }
      }
    }

    stepTowers(b, dt, m);

    for (let i = b.gates.length - 1; i >= 0; i--) {
      const g = b.gates[i];
      g.hitFlash = Math.max(0, g.hitFlash - dt);
      g.z -= 0.052 * dt;
      g.x = RENDER.getLaneX(b.map.lanes[g.laneIdx], Math.max(0, g.z));

      const heroTouch = Math.hypot(b.hero.x - g.x, (b.hero.z - g.z) * 1.4) < 0.16;
      const squadTouch = g.z <= 0.28 && (g.laneIdx === b.activeLane || g.val > 0);
      if (heroTouch || squadTouch) triggerGate(b, g);
      if (g.passed || g.z <= 0.03) b.gates.splice(i, 1);
    }

    for (let i = b.barrels.length - 1; i >= 0; i--) {
      const br = b.barrels[i];
      br.hitFlash = Math.max(0, br.hitFlash - dt);
      br.z -= 0.044 * dt;
      br.x = RENDER.getLaneX(b.map.lanes[br.laneIdx], Math.max(0, br.z));
      if (br.hp <= 0 || br.z <= 0.04) b.barrels.splice(i, 1);
    }

    b.shoutTimer -= dt;
    if (b.shoutTimer <= 0 && b.allies.length > 0) {
      b.shoutTimer = 3.0 + b.rng() * 2.4;
      const speaker = b.allies[Math.floor(b.rng() * b.allies.length)];
      const line = DATA.SHOUTS[Math.floor(b.rng() * DATA.SHOUTS.length)];
      pushFloat(b, speaker.x, speaker.z + 0.02, line, '#ffe9b8', 'shout', false);
    }

    stepAllies(b, dt, m);
    stepEnemies(b, dt, m);

    b.allies = b.allies.filter((a) => a.hp > 0);
    b.enemies = b.enemies.filter((e) => e.hp > 0);

    buildBrawlClouds(b);
    stepProjectiles(b, dt, m);

    for (let i = b.rings.length - 1; i >= 0; i--) {
      b.rings[i].life -= dt;
      if (b.rings[i].life <= 0) b.rings.splice(i, 1);
    }
    for (let i = b.floats.length - 1; i >= 0; i--) {
      b.floats[i].life -= dt;
      b.floats[i].rise += dt * 36;
      if (b.floats[i].life <= 0) b.floats.splice(i, 1);
    }

    if (b.remaining <= 0 && !b.ended) {
      finishBattle(b, false);
    }
  }

  function stepTowers(b, dt, m) {
    for (let i = 0; i < b.pedestals.length; i++) {
      const ped = b.pedestals[i];
      const t = ped.tower;
      if (!t) continue;

      const def = DATA.TOWERS[t.type];
      const rInfo = DATA.getTowerRankInfo(t.rank);
      t.fireAnim = Math.max(0, (t.fireAnim || 0) - dt * 4);
      t.fireCd -= dt * m.towerRate;

      if (t.type === 'onsen' && t.fireCd <= 0) {
        t.fireCd = def.fireRate;
        const healAmt = 9 * rInfo.mult * m.healMul;
        let healed = false;
        for (let j = 0; j < b.allies.length; j++) {
          const a = b.allies[j];
          if (Math.hypot(a.x - ped.x, (a.z - ped.z) * 1.35) <= def.range * 1.25) {
            a.hp = Math.min(a.maxHp, a.hp + healAmt);
            a.shield = Math.max(a.shield, 0.22 + t.rank * 0.06);
            healed = true;
          }
        }
        if (healed) pushRing(b, ped.x, ped.z, '#5ee8c4', 44);
      } else if (t.type === 'clone' && t.fireCd <= 0) {
        t.fireCd = Math.max(1.4, def.fireRate / (0.85 + rInfo.mult * 0.32));
        const isGiant = t.rank >= 3 && b.rng() < (0.14 + t.rank * 0.07);
        const count = t.rank >= 4 ? 2 : 1;
        const laneIdx = findNearestLane(b, ped.x, ped.z);
        for (let k = 0; k < count; k++) {
          spawnHamster(b, laneIdx, { x: ped.x * 0.65, z: ped.z, giant: isGiant && k === 0 });
        }
        t.fireAnim = 1;
        pushRing(b, ped.x, ped.z, '#ffe073', 48);
      } else if (def.kind === 'attack' && t.fireCd <= 0) {
        const target = findTowerTarget(b, ped, def);
        if (target) {
          t.fireCd = Math.max(0.16, def.fireRate / (0.8 + rInfo.mult * 0.30));
          t.fireAnim = 1;
          const dmg = Math.round(def.dmg * rInfo.mult);
          const col = t.type === 'ice' ? '#7ee6ff' : (t.type === 'cannon' ? '#ff7c43' : rInfo.ring);
          b.projectiles.push({
            x: ped.x,
            z: ped.z,
            tx: target.x,
            tz: target.z,
            speed: t.type === 'cannon' ? 0.85 : 1.35,
            dmg,
            fromAlly: true,
            color: col,
            radius: t.type === 'cannon' ? 6.2 : 3.8,
            glow: true,
            splash: def.splash || 0,
            slowDur: def.slowDur ? def.slowDur * (0.85 + t.rank * 0.15) : 0,
            hitsGate: !!def.hitsGate,
            targetKind: target.kind,
            targetObj: target.obj
          });
        }
      }
    }
  }

  function findTowerTarget(b, ped, def) {
    const rngDist = def.range * 1.45;

    if (def.hitsGate) {
      for (let i = 0; i < b.gates.length; i++) {
        const g = b.gates[i];
        if (g.passed || g.val >= g.maxVal) continue;
        if (Math.hypot(g.x - ped.x, (g.z - ped.z) * 1.2) <= rngDist) {
          return { kind: 'gate', x: g.x, z: g.z, obj: g };
        }
      }
      for (let i = 0; i < b.barrels.length; i++) {
        const br = b.barrels[i];
        if (br.hp <= 0) continue;
        if (Math.hypot(br.x - ped.x, (br.z - ped.z) * 1.2) <= rngDist) {
          return { kind: 'barrel', x: br.x, z: br.z, obj: br };
        }
      }
    }

    let best = null;
    let bestScore = 999;
    for (let i = 0; i < b.enemies.length; i++) {
      const e = b.enemies[i];
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - ped.x, (e.z - ped.z) * 1.2);
      if (d > rngDist) continue;
      let sc = e.z;
      if (b.focusTarget && Math.hypot(e.x - b.focusTarget.x, e.z - b.focusTarget.z) < 0.25) sc -= 1.0;
      if (sc < bestScore) {
        bestScore = sc;
        best = e;
      }
    }
    return best ? { kind: 'enemy', x: best.x, z: best.z, obj: best } : null;
  }

  function stepAllies(b, dt, m) {
    const drums = [];
    for (let i = 0; i < b.pedestals.length; i++) {
      const ped = b.pedestals[i];
      if (ped.tower && ped.tower.type === 'drum') {
        const rInfo = DATA.getTowerRankInfo(ped.tower.rank);
        drums.push({ x: ped.x, z: ped.z, range: DATA.TOWERS.drum.range * 1.35, mult: rInfo.mult, rank: ped.tower.rank });
      }
    }

    for (let i = 0; i < b.allies.length; i++) {
      const a = b.allies[i];
      a.hitFlash = Math.max(0, a.hitFlash - dt);
      a.atkCd = Math.max(0, a.atkCd - dt);
      a.shootCd = Math.max(0, a.shootCd - dt);
      a.engaged = false;
      a.buffed = false;

      let drumAtk = 1.0;
      let drumRate = 1.0;
      let pierce = false;
      for (let d = 0; d < drums.length; d++) {
        const dr = drums[d];
        if (Math.hypot(a.x - dr.x, (a.z - dr.z) * 1.35) <= dr.range) {
          a.buffed = true;
          drumAtk = Math.max(drumAtk, 1 + 0.28 * dr.mult);
          drumRate = Math.max(drumRate, 1 + 0.22 * dr.mult);
          if (dr.rank >= 3) pierce = true;
        }
      }
      if (b.feverTimer > 0) {
        a.buffed = true;
        drumRate *= 1.55;
      }

      if (a.shootCd <= 0 && b.projectiles.length < 95) {
        const shootTarget = findAllyShotTarget(b, a);
        if (shootTarget) {
          a.shootCd = Math.max(0.30, 0.84 / drumRate);
          b.projectiles.push({
            x: a.x,
            z: a.z + 0.02,
            tx: shootTarget.x,
            tz: shootTarget.z,
            speed: 1.22,
            dmg: Math.max(3, Math.round(a.atk * 0.54 * drumAtk)),
            fromAlly: true,
            color: pierce ? '#ff9f4d' : '#ffe6a3',
            radius: a.giant ? 4.8 : (pierce ? 3.5 : 2.8),
            glow: pierce || a.giant,
            pierce,
            hitsGate: true,
            targetKind: shootTarget.kind,
            targetObj: shootTarget.obj
          });
        } else {
          a.shootCd = 0.24;
        }
      }

      let target = null;
      let bestDist = 99;
      for (let j = 0; j < b.enemies.length; j++) {
        const e = b.enemies[j];
        if (e.hp <= 0) continue;
        const d = Math.hypot((e.x - a.x) * 0.75, e.z - a.z);
        const reach = e.role === 'boss' ? 0.14 : 0.085;
        if (d < reach && d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (target) {
        a.engaged = true;
        if (a.atkCd <= 0) {
          a.atkCd = Math.max(0.30, 0.68 / drumRate);
          const isCrit = b.rng() < m.critRate;
          const dmg = Math.max(1, Math.round(a.atk * drumAtk * (isCrit ? 1.75 : 1) * m.foeVuln));
          damageEnemy(b, target, dmg, isCrit);
        }
      } else {
        a.z = Math.min(0.89, a.z + a.speed * dt);
        if (a.z < 0.42) a.laneIdx = b.activeLane;
        const targetX = RENDER.getLaneX(b.map.lanes[a.laneIdx], a.z) + a.jitter;
        a.x += (targetX - a.x) * Math.min(1, dt * 6);
      }
    }
  }

  function findAllyShotTarget(b, a) {
    for (let i = 0; i < b.gates.length; i++) {
      const g = b.gates[i];
      if (!g.passed && g.val < g.maxVal && g.z > a.z + 0.04 && g.z - a.z < 0.42 && Math.abs(g.x - a.x) < 0.28) {
        return { kind: 'gate', x: g.x, z: g.z, obj: g };
      }
    }
    for (let i = 0; i < b.barrels.length; i++) {
      const br = b.barrels[i];
      if (br.hp > 0 && br.z > a.z + 0.03 && br.z - a.z < 0.40 && Math.abs(br.x - a.x) < 0.26) {
        return { kind: 'barrel', x: br.x, z: br.z, obj: br };
      }
    }
    let best = null;
    let bestDz = 0.38;
    for (let i = 0; i < b.enemies.length; i++) {
      const e = b.enemies[i];
      if (e.hp <= 0) continue;
      const dz = e.z - a.z;
      if (dz > 0.02 && dz < bestDz && Math.abs(e.x - a.x) < 0.34) {
        bestDz = dz;
        best = e;
      }
    }
    return best ? { kind: 'enemy', x: best.x, z: best.z, obj: best } : null;
  }

  function stepEnemies(b, dt, m) {
    for (let i = 0; i < b.enemies.length; i++) {
      const e = b.enemies[i];
      if (e.hp <= 0) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.atkCd = Math.max(0, e.atkCd - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      e.engaged = false;

      if (e.freezeTimer > 0) continue;

      if (e.role === 'boss' && b.mode.isHard) {
        e.summonCd -= dt;
        if (e.summonCd <= 0) {
          e.summonCd = e.phase >= 4 ? 10 : (e.phase === 3 ? 12 : (e.phase === 2 ? 15 : 18));
          const count = e.phase >= 3 ? 3 : 2;
          for (let k = 0; k < count; k++) {
            spawnEnemy(b, k === 0 ? 'whitecat' : pickWeightedEnemy(b));
          }
        }
      }

      let targetAlly = null;
      let bestDist = 99;
      for (let j = 0; j < b.allies.length; j++) {
        const a = b.allies[j];
        if (a.hp <= 0) continue;
        const d = Math.hypot((a.x - e.x) * 0.75, a.z - e.z);
        if (d <= e.range && d < bestDist) {
          bestDist = d;
          targetAlly = a;
        }
      }

      if (targetAlly) {
        if (bestDist < 0.09) e.engaged = true;
        if (e.atkCd <= 0) {
          const bossCd = e.phase >= 4 ? 0.72 : (e.phase === 3 ? 0.85 : (e.phase === 2 ? 1.05 : 1.30));
          e.atkCd = e.role === 'boss' ? bossCd : (e.role === 'sniper' ? 1.08 : 0.90);
          const defMul = 1 - Math.min(0.68, m.allyDef + (targetAlly.shield || 0));
          const dmg = Math.max(1, Math.round(e.atk * defMul));
          if (e.range > 0.14) {
            b.projectiles.push({
              x: e.x,
              z: e.z,
              tx: targetAlly.x,
              tz: targetAlly.z,
              speed: 0.76,
              dmg,
              fromAlly: false,
              color: e.type === 'nyaara' ? '#ff6a2b' : (e.type === 'whitecat' ? '#b978ff' : '#e34f59'),
              radius: e.type === 'nyaara' ? 6.4 : 4.0,
              glow: true
            });
          } else {
            targetAlly.hp -= dmg;
            targetAlly.hitFlash = 0.12;
          }
        }
      } else if (e.role !== 'boss') {
        const iceSlow = e.slowTimer > 0 ? 0.54 : 1.0;
        const slow = (1 - m.foeSlow) * iceSlow;
        e.z -= e.speed * slow * dt;
        const laneX = RENDER.getLaneX(b.map.lanes[e.laneIdx], Math.max(0, e.z)) + e.jitter;
        e.x += (laneX - e.x) * Math.min(1, dt * 5);

        if (e.z <= 0.02) {
          const nestDmg = e.role === 'midboss' ? (b.mode.isHard ? 28 : 22) : (b.mode.isHard ? 12 : 9);
          b.nestHp = Math.max(0, b.nestHp - nestDmg);
          b.shake = 0.65;
          e.hp = 0;
          pushFloat(b, e.x, 0.06, 'すあなひだん', '#e34f59', 'tag', false);
          if (b.nestHp <= 0) {
            finishBattle(b, false);
            return;
          }
        }
      } else if (e.role === 'boss' && e.atkCd <= 0 && b.allies.length > 0) {
        const shots = b.mode.isHard ? Math.min(4, e.phase) : 1;
        e.atkCd = b.mode.isHard ? (e.phase >= 4 ? 1.25 : (e.phase === 3 ? 1.50 : (e.phase === 2 ? 1.85 : 2.25))) : 2.4;
        for (let s = 0; s < shots; s++) {
          const pick = b.allies[Math.floor(b.rng() * b.allies.length)];
          b.projectiles.push({
            x: e.x + (s - (shots - 1) * 0.5) * 0.08,
            z: e.z,
            tx: pick.x,
            tz: pick.z,
            speed: 0.62,
            dmg: Math.max(1, Math.round(e.atk * 0.72 * (1 - m.allyDef))),
            fromAlly: false,
            color: e.phase >= 3 ? '#ff2e4d' : '#ff6a2b',
            radius: 6.6,
            glow: true
          });
        }
      }
    }
  }

  function stepProjectiles(b, dt, m) {
    for (let i = b.projectiles.length - 1; i >= 0; i--) {
      const pr = b.projectiles[i];
      const dx = pr.tx - pr.x;
      const dz = pr.tz - pr.z;
      const dist = Math.hypot(dx, dz);
      const step = pr.speed * dt;

      if (dist <= step + 0.025) {
        if (pr.fromAlly) {
          if (pr.targetKind === 'gate' && pr.targetObj && !pr.targetObj.passed) {
            hitGate(b, pr.targetObj);
          } else if (pr.targetKind === 'barrel' && pr.targetObj && pr.targetObj.hp > 0) {
            damageBarrel(b, pr.targetObj, pr.dmg);
          } else if (pr.splash > 0) {
            pushRing(b, pr.tx, pr.tz, '#ff8c42', 64);
            for (let j = 0; j < b.enemies.length; j++) {
              const e = b.enemies[j];
              if (e.hp > 0 && Math.hypot(e.x - pr.tx, (e.z - pr.tz) * 1.3) <= pr.splash) {
                const isCrit = b.rng() < m.critRate;
                damageEnemy(b, e, Math.round(pr.dmg * (isCrit ? 1.7 : 1) * m.foeVuln), isCrit, pr.slowDur);
              }
            }
          } else {
            let hitObj = pr.targetObj && pr.targetObj.hp > 0 ? pr.targetObj : null;
            if (!hitObj) {
              for (let j = 0; j < b.enemies.length; j++) {
                const e = b.enemies[j];
                if (e.hp > 0 && Math.hypot(e.x - pr.tx, (e.z - pr.tz) * 1.3) < 0.12) {
                  hitObj = e;
                  break;
                }
              }
            }
            if (hitObj) {
              const isCrit = b.rng() < m.critRate;
              damageEnemy(b, hitObj, Math.round(pr.dmg * (isCrit ? 1.75 : 1) * m.foeVuln), isCrit, pr.slowDur);
              if (pr.pierce) {
                for (let j = 0; j < b.enemies.length; j++) {
                  const e2 = b.enemies[j];
                  if (e2 !== hitObj && e2.hp > 0 && e2.z >= hitObj.z && Math.hypot(e2.x - hitObj.x, e2.z - hitObj.z) < 0.18) {
                    damageEnemy(b, e2, Math.round(pr.dmg * 0.72 * m.foeVuln), false, 0);
                    break;
                  }
                }
              }
            }
          }
        } else {
          for (let j = 0; j < b.allies.length; j++) {
            const a = b.allies[j];
            if (Math.hypot(a.x - pr.tx, a.z - pr.tz) < 0.095) {
              a.hp -= pr.dmg;
              a.hitFlash = 0.14;
              break;
            }
          }
        }
        b.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / dist) * step;
        pr.z += (dz / dist) * step;
      }
    }
  }

  function buildBrawlClouds(b) {
    const clusters = [];
    for (let i = 0; i < b.allies.length; i++) {
      const a = b.allies[i];
      if (!a.engaged) continue;
      let found = null;
      for (let c = 0; c < clusters.length; c++) {
        if (Math.hypot(clusters[c].x - a.x, clusters[c].z - a.z) < 0.16) {
          found = clusters[c];
          break;
        }
      }
      if (!found) {
        found = { x: a.x, z: a.z, allyCount: 0, foeCount: 0, intensity: 0 };
        clusters.push(found);
      }
      found.allyCount += 1;
      found.x = (found.x * (found.allyCount - 1) + a.x) / found.allyCount;
      found.z = (found.z * (found.allyCount - 1) + a.z) / found.allyCount;
    }

    for (let i = 0; i < b.enemies.length; i++) {
      const e = b.enemies[i];
      if (!e.engaged && e.role !== 'boss') continue;
      for (let c = 0; c < clusters.length; c++) {
        if (Math.hypot(clusters[c].x - e.x, clusters[c].z - e.z) < 0.18) {
          clusters[c].foeCount += 1;
          break;
        }
      }
    }

    b.brawlClouds = clusters.filter((c) => c.allyCount >= 1 && c.foeCount >= 1);
    b.brawlClouds.forEach((c) => { c.intensity = c.allyCount + c.foeCount; });
  }

  // ========================================================================
  // FINISH BATTLE, SCORING & TOP4 REPLAY SAVE
  // ========================================================================
  function finishBattle(b, victory) {
    if (b.ended) return;
    b.ended = true;
    closeTowerPalette();

    if (b.isReplay) {
      setTimeout(() => {
        battle = null;
        showScreen('home');
        openModal('ranking');
      }, 900);
      return;
    }

    const m = getMods(b);
    const bossDamageRatio = 1 - Math.max(0, b.boss.hp) / Math.max(1, b.boss.maxHp);
    const bossDmgBonus = Math.round(bossDamageRatio * 5200 * m.scoreMul);
    const timeBonus = victory
      ? Math.round((2000 + (b.remaining / Math.max(1, b.duration)) * 10000) * m.scoreMul)
      : 0;
    const powerBonus = Math.round(b.totalW * 2.2 * m.scoreMul);
    const nestBonus = Math.round((b.nestHp / b.maxNestHp) * 1800 * m.scoreMul);
    const finalScore = Math.round(b.score + bossDmgBonus + timeBonus + powerBonus + nestBonus);
    const rank = DATA.getRank(finalScore, b.mode.id);

    const seedReward = Math.max(
      30,
      Math.round((finalScore / 150 + (victory ? 65 : 22)) * b.mode.seedRewardMul)
    );
    save.seedBank += seedReward;

    if (victory && !save.clearedMaps.includes(b.map.id)) {
      save.clearedMaps.push(b.map.id);
    }

    const modeId = b.mode.id;
    const list = save.rankings[modeId] || [];
    const prevBest = list.length ? list[0].score : 0;
    const isNewRecord = finalScore > prevBest;

    list.push({
      score: finalScore,
      rank: rank.name,
      mapId: b.map.id,
      skinId: b.skinId,
      victory,
      date: new Date().toISOString().slice(0, 10),
      replay: {
        modeId,
        mapId: b.map.id,
        skinId: b.skinId,
        seed: b.seed,
        inputs: b.recordedInputs
      }
    });
    list.sort((x, y) => y.score - x.score);
    save.rankings[modeId] = list.slice(0, 4);
    persistSave();

    const banner = $('res-banner');
    if (victory) {
      banner.textContent = 'VICTORY';
      banner.classList.remove('defeat');
      SFX.win();
    } else if (b.nestHp <= 0) {
      banner.textContent = 'DEFEAT';
      banner.classList.add('defeat');
      SFX.lose();
    } else {
      banner.textContent = 'TIME UP';
      banner.classList.remove('defeat');
      SFX.win();
    }

    const resRank = $('res-rank');
    resRank.textContent = rank.name;
    resRank.className = `result-rank ${rank.cls}`;
    $('res-record').classList.toggle('hidden', !isNewRecord);
    $('res-score').textContent = finalScore.toLocaleString();
    $('res-seeds').textContent = `+${seedReward}`;

    $('res-breakdown').innerHTML = [
      `<div class="bd-row"><span>たおしたせんか</span><span class="num">${b.score.toLocaleString()}</span></div>`,
      `<div class="bd-row"><span>NYAARA けずり (${Math.round(bossDamageRatio * 100)}%)</span><span class="num">+${bossDmgBonus.toLocaleString()}</span></div>`,
      `<div class="bd-row"><span>はつでん (${Math.round(b.totalW)}W)</span><span class="num">+${powerBonus.toLocaleString()}</span></div>`,
      `<div class="bd-row"><span>のこりじかん・すあな</span><span class="num">+${(timeBonus + nestBonus).toLocaleString()}</span></div>`
    ].join('');

    updateHomeUi();
    showScreen('result');
  }

  // ========================================================================
  // UI UPDATES & 6-TOWER PALETTE
  // ========================================================================
  function showScreen(name) {
    viewState = name;
    Object.keys(screens).forEach((k) => screens[k].classList.toggle('active', k === name));
    if (name === 'home') updateHomeUi();
  }

  function updateHomeUi() {
    const skin = DATA.getSkin(save.equippedSkin);
    $('home-hero-name').textContent = skin.name;
    $('home-seed-bank').textContent = save.seedBank.toLocaleString();

    for (const modeId of ['casual', 'hard']) {
      const top = save.rankings[modeId]?.[0];
      const bestEl = $(`best-${modeId}`);
      const rankEl = $(`rank-${modeId}`);
      if (!bestEl || !rankEl) continue;
      if (top) {
        bestEl.textContent = top.score.toLocaleString();
        const r = DATA.getRank(top.score, modeId);
        rankEl.textContent = r.name;
        rankEl.className = `rank-crest ${r.cls}`;
      } else {
        bestEl.textContent = '0';
        rankEl.textContent = '-';
        rankEl.className = 'rank-crest rank-none';
      }
    }
  }

  function openTowerPalette(pedId) {
    if (!battle || battle.isReplay) return;
    battle.selectedPedId = pedId;
    renderTowerPalette();
    $('tower-palette').classList.remove('hidden');
  }

  function closeTowerPalette() {
    if (battle) battle.selectedPedId = null;
    const paletteEl = $('tower-palette');
    paletteEl.dataset.renderKey = '';
    paletteEl.classList.add('hidden');
  }

  function renderTowerPalette() {
    if (!battle || battle.selectedPedId === null) return;
    const ped = battle.pedestals[battle.selectedPedId];
    if (!ped) {
      closeTowerPalette();
      return;
    }

    const paletteEl = $('tower-palette');
    const titleEl = $('palette-title');
    const buildGrid = $('palette-build-grid');
    const manageBox = $('palette-manage');

    const stateKey = ped.tower
      ? `${battle.seed}:m:${ped.id}:${ped.tower.type}:${ped.tower.rank}`
      : `${battle.seed}:b:${ped.id}`;

    if (paletteEl.dataset.renderKey === stateKey) {
      if (!ped.tower) {
        buildGrid.querySelectorAll('[data-build-tower]').forEach((btn) => {
          const cost = getTowerCost(battle, btn.dataset.buildTower);
          btn.classList.toggle('affordable', battle.seeds >= cost);
        });
      } else {
        const t = ped.tower;
        const ovBtn = manageBox.querySelector('[data-overcharge-ped]');
        const noteEl = manageBox.querySelector('.manage-note');
        if (ovBtn) {
          if (t.rank >= 5) {
            ovBtn.textContent = 'MAX RANK';
            ovBtn.disabled = true;
            if (noteEl) noteEl.textContent = 'さいこうランク (くろ・きわみ)';
          } else {
            const nextInfo = DATA.getTowerRankInfo(t.rank + 1);
            if (t.rank >= battle.rankCap) {
              ovBtn.textContent = `NEED ${nextInfo.unlockW}W`;
              ovBtn.disabled = true;
              if (noteEl) noteEl.textContent = `まわしぐるまで ${nextInfo.unlockW}W までためよう`;
            } else {
              ovBtn.textContent = `POWER ${nextInfo.overchargeW}W`;
              ovBtn.disabled = battle.power < nextInfo.overchargeW;
              if (noteEl) noteEl.textContent = 'となりでおどるか POWER でランク UP';
            }
          }
        }
      }
      return;
    }

    paletteEl.dataset.renderKey = stateKey;

    if (!ped.tower) {
      titleEl.textContent = 'TOWER をたてる';
      manageBox.classList.add('hidden');
      buildGrid.classList.remove('hidden');

      buildGrid.innerHTML = DATA.TOWER_ORDER.map((tid) => {
        const def = DATA.TOWERS[tid];
        const cost = getTowerCost(battle, tid);
        const ok = battle.seeds >= cost;
        return `
          <button class="tower-opt ${ok ? 'affordable' : ''}" data-build-tower="${tid}" type="button">
            <div class="tower-opt-top">
              <span class="tower-tag ${def.tagCls}">${def.tag}</span>
              <span class="tower-opt-cost num">${cost}</span>
            </div>
            <span class="tower-opt-name">${def.name}</span>
            <span class="tower-opt-desc">${def.desc}</span>
          </button>
        `;
      }).join('');
    } else {
      const t = ped.tower;
      const def = DATA.TOWERS[t.type];
      const rInfo = DATA.getTowerRankInfo(t.rank);
      titleEl.textContent = `${def.name} のかんり`;
      buildGrid.classList.add('hidden');
      manageBox.classList.remove('hidden');

      let btnLabel = 'MAX RANK';
      let canOvercharge = false;
      let note = 'さいこうランク (くろ・きわみ)';

      if (t.rank < 5) {
        const nextInfo = DATA.getTowerRankInfo(t.rank + 1);
        if (t.rank >= battle.rankCap) {
          btnLabel = `NEED ${nextInfo.unlockW}W`;
          note = `まわしぐるまで ${nextInfo.unlockW}W までためよう`;
        } else {
          btnLabel = `POWER ${nextInfo.overchargeW}W`;
          canOvercharge = battle.power >= nextInfo.overchargeW;
          note = 'となりでおどるか POWER でランク UP';
        }
      }

      const refund = Math.round(def.cost * 0.7);
      manageBox.innerHTML = `
        <div class="manage-summary">
          <div class="manage-info">
            <span class="manage-name">${def.name}</span>
            <span class="manage-note">${note}</span>
          </div>
          <span class="manage-rank-badge ${rInfo.cls}">RANK ${t.rank} ${rInfo.name}</span>
        </div>
        <div class="manage-actions">
          <button class="iron-btn volt sm" data-overcharge-ped="${ped.id}" ${canOvercharge ? '' : 'disabled'} type="button">${btnLabel}</button>
          <button class="iron-btn danger sm" data-sell-ped="${ped.id}" type="button">こわして たてかえ +${refund}</button>
        </div>
      `;
    }
  }

  function updateBattleHud() {
    if (!battle) return;
    const b = battle;
    const mins = Math.floor(b.remaining / 60);
    const secs = Math.floor(b.remaining % 60);
    const timerEl = $('hud-timer');
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    timerEl.classList.toggle('urgent', b.remaining <= 30);

    const bossPct = Math.max(0, Math.min(100, (b.boss.hp / Math.max(1, b.boss.maxHp)) * 100));
    $('hud-boss-bar').style.width = `${bossPct}%`;
    $('hud-score').textContent = b.score.toLocaleString();
    $('hud-seeds').textContent = Math.floor(b.seeds).toLocaleString();
    $('hud-nest-hp').textContent = Math.ceil(b.nestHp);
    $('hud-ally-count').textContent = b.allies.length;
    $('hud-foe-count').textContent = b.enemies.length;

    $('hud-power').textContent = Math.floor(b.power).toLocaleString();
    const capInfo = DATA.getTowerRankInfo(b.rankCap);
    $('hud-rank-cap').textContent = `RANK MAX ${b.rankCap} (${capInfo.name})`;
    const nextTh = DATA.getNextRankThreshold(b.totalW);
    if (nextTh) {
      $('hud-total-w').textContent = `${Math.floor(b.totalW)} / ${nextTh.nextW}W`;
      const pct = ((b.totalW - nextTh.prevW) / Math.max(1, nextTh.nextW - nextTh.prevW)) * 100;
      $('hud-cap-bar').style.width = `${Math.max(0, Math.min(100, pct))}%`;
    } else {
      $('hud-total-w').textContent = `${Math.floor(b.totalW)}W MAX`;
      $('hud-cap-bar').style.width = '100%';
    }
    $('hud-fever-pill').classList.toggle('hidden', b.feverTimer <= 0);

    $('fac-rate-wheel').textContent = `+${Math.round(b.wheel.rate)}W/s`;
    for (const fid of ['wheel', 'nest', 'dance']) {
      const lv = b.fac[fid];
      const btn = $(`btn-fac-${fid}`);
      $(`fac-lv-${fid}`).textContent = `LV ${lv}`;
      const costEl = $(`fac-cost-${fid}`);
      if (lv >= DATA.MAX_FACILITY_LV) {
        costEl.textContent = 'MAX';
        btn.classList.remove('affordable');
        btn.classList.add('maxed');
      } else {
        const cost = DATA.getFacilityCost(fid, lv, 0);
        costEl.textContent = cost;
        btn.classList.remove('maxed');
        btn.classList.toggle('affordable', b.seeds >= cost);
      }
    }

    if (b.activeAlert) {
      $('hud-alert-time').textContent = Math.max(0, b.activeAlert.timeLeft).toFixed(1);
    }
    if (b.selectedPedId !== null) renderTowerPalette();
  }

  function updateAlertBanner() {
    const el = $('hud-alert');
    if (!battle || !battle.activeAlert || battle.isReplay) {
      el.classList.add('hidden');
      return;
    }
    $('hud-alert-text').textContent = battle.activeAlert.text;
    $('hud-alert-time').textContent = battle.activeAlert.timeLeft.toFixed(1);
    el.classList.remove('hidden');
  }

  function renderCardTray() {
    const tray = $('hud-cards');
    if (!battle || !battle.activeCards || battle.isReplay) {
      tray.classList.add('hidden');
      tray.innerHTML = '';
      return;
    }
    tray.innerHTML = battle.activeCards.map((c, idx) => `
      <button class="choice-card ${c.cls}" data-card-idx="${idx}" type="button">
        <span class="card-tier">${c.tier}</span>
        <span class="card-name">${c.name}</span>
        <span class="card-effect">${c.effect}</span>
      </button>
    `).join('');
    tray.classList.remove('hidden');
  }

  // ========================================================================
  // LAUNCHERS & MODALS
  // ========================================================================
  function startBattle(modeId, fixedMapId) {
    unlockAudio();
    const safeModeId = DATA.MODES[modeId] ? modeId : 'casual';
    const mode = DATA.MODES[safeModeId];
    let mapId = fixedMapId;
    if (!mapId) {
      if (mode.randomMap) mapId = DATA.MAPS[Math.floor(Math.random() * DATA.MAPS.length)].id;
      else if (safeModeId === 'hard') mapId = 20;
      else mapId = 1;
    }
    lastRunConfig = { modeId: safeModeId, mapId };
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    battle = createBattleState(safeModeId, mapId, save.equippedSkin, seed, null);
    prepareBattleScreen();
  }

  function startReplay(replayData) {
    if (!replayData) return;
    unlockAudio();
    closeAllModals();
    const safeModeId = DATA.MODES[replayData.modeId] ? replayData.modeId : 'casual';
    battle = createBattleState(safeModeId, replayData.mapId, replayData.skinId, replayData.seed, replayData);
    prepareBattleScreen();
  }

  function prepareBattleScreen() {
    $('hud-mode-tag').textContent = battle.mode.tag;
    $('hud-map-name').textContent = `${battle.map.name} (${battle.laneCount}L)`;
    $('overlay-pause').classList.add('hidden');
    $('hud-bottom').classList.toggle('hidden', battle.isReplay);
    $('hud-replay-bar').classList.toggle('hidden', !battle.isReplay);
    $('btn-replay-speed').textContent = '1x';
    closeTowerPalette();
    updateAlertBanner();
    renderCardTray();
    updateBattleHud();
    showScreen('battle');
  }

  function openModal(name) {
    modals.backdrop.classList.remove('hidden');
    ['hero', 'map', 'ranking', 'assets'].forEach((k) => modals[k].classList.toggle('hidden', k !== name));
    if (name === 'hero') renderHeroModal();
    if (name === 'map') renderMapModal();
    if (name === 'ranking') renderRankingModal();
    if (name === 'assets') renderAssetsModal();
  }

  function closeAllModals() {
    modals.backdrop.classList.add('hidden');
    ['hero', 'map', 'ranking', 'assets'].forEach((k) => modals[k].classList.add('hidden'));
  }

  function renderHeroModal() {
    $('modal-seed-bank').textContent = save.seedBank.toLocaleString();
    $('btn-gacha-pull').disabled = save.seedBank < DATA.GACHA_COST;
    $('hero-skin-grid').innerHTML = DATA.HERO_SKINS.map((s) => {
      const owned = save.unlockedSkins.includes(s.id);
      const eq = save.equippedSkin === s.id;
      const cls = ['skin-card', owned ? '' : 'locked', eq ? 'equipped' : ''].join(' ').trim();
      const action = eq ? 'EQUIPPED' : (owned ? 'EQUIP' : 'LOCKED');
      return `
        <button class="${cls}" data-skin-id="${s.id}" type="button">
          <div class="skin-head">
            <span class="rarity-tag ${s.rarity}">${s.rarity}</span>
            <span class="skin-swatch" style="background:${s.palette.cloak};border-color:${s.palette.trim}"></span>
          </div>
          <span class="skin-name">${s.name}</span>
          <span class="skin-passive">${s.passiveText}</span>
          <span class="skin-action">${action}</span>
        </button>
      `;
    }).join('');
  }

  function pullGacha() {
    if (save.seedBank < DATA.GACHA_COST) return;
    unlockAudio();
    save.seedBank -= DATA.GACHA_COST;
    const pool = DATA.HERO_SKINS.filter((s) => s.weight > 0);
    const total = pool.reduce((sum, s) => sum + s.weight, 0);
    let r = Math.random() * total;
    let won = pool[0];
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].weight;
      if (r <= 0) { won = pool[i]; break; }
    }
    const box = $('gacha-result-box');
    if (!save.unlockedSkins.includes(won.id)) {
      save.unlockedSkins.push(won.id);
      save.equippedSkin = won.id;
      box.textContent = `[${won.rarity}] ${won.name} — NEW`;
      SFX.win();
    } else {
      save.seedBank += 40;
      box.textContent = `[${won.rarity}] ${won.name} — かぶり +40`;
      SFX.up();
    }
    box.classList.remove('hidden');
    persistSave();
    updateHomeUi();
    renderHeroModal();
  }

  function renderMapModal() {
    $('map-clear-count').textContent = `${save.clearedMaps.length} / ${DATA.MAPS.length}`;
    $('map-list').innerHTML = DATA.MAPS.map((m) => {
      const cleared = save.clearedMaps.includes(m.id);
      return `
        <button class="map-card ${cleared ? 'cleared' : ''}" data-launch-map="${m.id}" type="button">
          <span class="map-num">MAP ${m.code}</span>
          ${cleared ? '<span class="map-clear-mark">CLEAR</span>' : ''}
          <span class="map-name">${m.name}</span>
          <span class="map-trait">${m.trait}</span>
        </button>
      `;
    }).join('');
  }

  function renderRankingModal() {
    if (!DATA.MODES[activeRankTab]) activeRankTab = 'casual';
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rankTab === activeRankTab);
    });
    const list = save.rankings[activeRankTab] || [];
    const container = $('ranking-list');
    if (!list.length) {
      container.innerHTML = '<div class="empty-state">きろくがありません</div>';
      return;
    }
    container.innerHTML = list.map((row, idx) => {
      const map = DATA.getMap(row.mapId);
      const skin = DATA.getSkin(row.skinId);
      const rObj = DATA.getRank(row.score, activeRankTab);
      return `
        <div class="rank-row">
          <div class="rank-pos">${idx + 1}</div>
          <div class="rank-info">
            <div class="rank-top">
              <span class="rank-score">${row.score.toLocaleString()}</span>
              <span class="rarity-tag ${rObj.name === 'MAGNUS' ? 'UR' : (rObj.name === 'GOLD' || rObj.name === 'PLATINUM' ? 'SR' : 'R')}">${rObj.name}</span>
            </div>
            <div class="rank-meta">${map.name} / ${skin.name}</div>
          </div>
          ${row.replay ? `<button class="iron-btn sm" data-replay-idx="${idx}" type="button">PLAY</button>` : ''}
        </div>
      `;
    }).join('');
  }

  function renderAssetsModal() {
    $('asset-list').innerHTML = DATA.ASSET_SLOTS.map((slot) => {
      const src = customAssetDataUrls[slot.key] || RENDER.generateDefaultThumb(slot.key, save.equippedSkin);
      return `
        <div class="asset-row">
          <img class="asset-thumb" src="${src}" alt="${slot.name}">
          <div class="asset-info">
            <div class="asset-name">${slot.name}</div>
            <div class="asset-key">${customAssetDataUrls[slot.key] ? 'CUSTOM' : 'DEFAULT'}</div>
          </div>
          <label class="file-label">
            UPLOAD
            <input type="file" accept="image/*" data-asset-upload="${slot.key}">
          </label>
        </div>
      `;
    }).join('');
  }

  function handleAssetUpload(key, file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 160;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const cw = Math.max(1, Math.round(img.width * scale));
        const ch = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        c.getContext('2d').drawImage(img, 0, 0, cw, ch);
        const dataUrl = c.toDataURL('image/png');
        customAssetDataUrls[key] = dataUrl;
        const finalImg = new Image();
        finalImg.onload = () => {
          customAssets[key] = finalImg;
          persistCustomAssets();
          renderAssetsModal();
        };
        finalImg.src = dataUrl;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // ========================================================================
  // ONE-HAND DRAG / PEDESTAL TAP / FOCUS-FIRE INPUTS
  // ========================================================================
  let activePointer = null;

  function getCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return { sx: ev.clientX - rect.left, sy: ev.clientY - rect.top };
  }

  function findTappedPedestal(b, sx, sy) {
    let best = null;
    let bestDist = 48;
    for (let i = 0; i < b.pedestals.length; i++) {
      const ped = b.pedestals[i];
      const p = RENDER.project(ped.x, ped.z, canvasW, canvasH);
      const d = Math.hypot(sx - p.sx, sy - (p.sy - 10 * p.scale));
      if (d < bestDist) {
        bestDist = d;
        best = ped;
      }
    }
    return best;
  }

  function isEnemyOrGateTap(b, wx, wz) {
    for (let i = 0; i < b.gates.length; i++) {
      if (Math.hypot(b.gates[i].x - wx, (b.gates[i].z - wz) * 1.4) < 0.22) return true;
    }
    for (let i = 0; i < b.barrels.length; i++) {
      if (Math.hypot(b.barrels[i].x - wx, (b.barrels[i].z - wz) * 1.4) < 0.19) return true;
    }
    for (let i = 0; i < b.enemies.length; i++) {
      if (Math.hypot(b.enemies[i].x - wx, (b.enemies[i].z - wz) * 1.4) < 0.18) return true;
    }
    return false;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!battle || battle.paused || battle.ended || battle.isReplay || viewState !== 'battle') return;
    unlockAudio();
    canvas.setPointerCapture(ev.pointerId);
    const { sx, sy } = getCanvasCoords(ev);
    const wPos = RENDER.unproject(sx, sy, canvasW, canvasH);
    activePointer = {
      id: ev.pointerId,
      startX: sx,
      startY: sy,
      moved: false,
      wx: Number(wPos.x.toFixed(3)),
      wz: Number(wPos.z.toFixed(3))
    };
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!activePointer || activePointer.id !== ev.pointerId) return;
    if (!battle || battle.paused || battle.ended || battle.isReplay) return;
    const { sx, sy } = getCanvasCoords(ev);
    if (Math.hypot(sx - activePointer.startX, sy - activePointer.startY) > 14) {
      activePointer.moved = true;
      closeTowerPalette();
    }
    if (activePointer.moved && battle.tick - battle.lastMoveRecordTick >= 3) {
      battle.lastMoveRecordTick = battle.tick;
      const wPos = RENDER.unproject(sx, sy, canvasW, canvasH);
      const cmd = { type: 'move', x: Number(wPos.x.toFixed(3)), z: Number(wPos.z.toFixed(3)) };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    }
  });

  function endPointer(ev) {
    if (!activePointer || activePointer.id !== ev.pointerId) return;
    const p = activePointer;
    activePointer = null;
    if (!battle || battle.paused || battle.ended || battle.isReplay) return;

    if (!p.moved) {
      const { sx, sy } = getCanvasCoords(ev);
      const ped = findTappedPedestal(battle, sx, sy);
      if (ped) {
        SFX.tap();
        openTowerPalette(ped.id);
        const moveCmd = {
          type: 'move',
          x: Number((ped.x + (ped.x < 0 ? 0.15 : -0.15)).toFixed(3)),
          z: Number(ped.z.toFixed(3))
        };
        recordInput(battle, moveCmd);
        applyCommand(battle, moveCmd);
        return;
      }

      closeTowerPalette();
      const wPos = RENDER.unproject(sx, sy, canvasW, canvasH);
      const wx = Number(wPos.x.toFixed(3));
      const wz = Number(wPos.z.toFixed(3));

      if (isEnemyOrGateTap(battle, wx, wz)) {
        const fCmd = { type: 'focus', x: wx, z: wz };
        recordInput(battle, fCmd);
        applyCommand(battle, fCmd);
      } else {
        const mCmd = { type: 'move', x: wx, z: wz };
        recordInput(battle, mCmd);
        applyCommand(battle, mCmd);
        SFX.tap();
      }
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // ========================================================================
  // DOM EVENTS
  // ========================================================================
  function hideRemovedScoreUi() {
    document.querySelectorAll('[data-mode="score"], [data-rank-tab="score"]').forEach((el) => {
      el.style.display = 'none';
    });
  }

  function bindEvents() {
    hideRemovedScoreUi();

    const enterHome = () => {
      unlockAudio();
      SFX.tap();
      showScreen('home');
    };
    screens.title.addEventListener('click', enterHome);
    screens.title.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') enterHome();
    });

    document.querySelectorAll('.mode-plate').forEach((btn) => {
      btn.addEventListener('click', () => startBattle(btn.dataset.mode));
    });

    document.querySelectorAll('[data-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        SFX.tap();
        openModal(btn.dataset.openModal);
      });
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeAllModals);
    });
    modals.backdrop.addEventListener('click', (e) => {
      if (e.target === modals.backdrop) closeAllModals();
    });

    $('btn-gacha-pull').addEventListener('click', pullGacha);
    $('hero-skin-grid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-skin-id]');
      if (!card) return;
      const id = card.dataset.skinId;
      if (!save.unlockedSkins.includes(id)) return;
      save.equippedSkin = id;
      persistSave();
      updateHomeUi();
      renderHeroModal();
      SFX.tap();
    });

    $('map-list').addEventListener('click', (e) => {
      const card = e.target.closest('[data-launch-map]');
      if (!card) return;
      const mapId = Number(card.dataset.launchMap);
      closeAllModals();
      startBattle('casual', mapId);
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeRankTab = btn.dataset.rankTab;
        renderRankingModal();
        SFX.tap();
      });
    });
    $('ranking-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-replay-idx]');
      if (!btn) return;
      const entry = save.rankings[activeRankTab]?.[Number(btn.dataset.replayIdx)];
      if (entry && entry.replay) startReplay(entry.replay);
    });

    $('asset-list').addEventListener('change', (e) => {
      const input = e.target.closest('[data-asset-upload]');
      if (!input || !input.files?.[0]) return;
      handleAssetUpload(input.dataset.assetUpload, input.files[0]);
    });
    $('btn-assets-reset').addEventListener('click', () => {
      customAssetDataUrls = {};
      Object.keys(customAssets).forEach((k) => delete customAssets[k]);
      try { localStorage.removeItem(DATA.ASSET_STORAGE_KEY); } catch {}
      renderAssetsModal();
      SFX.tap();
    });

    $('btn-palette-close').addEventListener('click', closeTowerPalette);
    $('palette-build-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-build-tower]');
      if (!btn || !battle || battle.selectedPedId === null || battle.isReplay) return;
      const cmd = { type: 'build', pedId: battle.selectedPedId, towerId: btn.dataset.buildTower };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    });
    $('palette-manage').addEventListener('click', (e) => {
      if (!battle || battle.isReplay) return;
      const ov = e.target.closest('[data-overcharge-ped]');
      if (ov) {
        const cmd = { type: 'overcharge', pedId: Number(ov.dataset.overchargePed) };
        recordInput(battle, cmd);
        applyCommand(battle, cmd);
        return;
      }
      const sl = e.target.closest('[data-sell-ped]');
      if (sl) {
        const cmd = { type: 'sell', pedId: Number(sl.dataset.sellPed) };
        recordInput(battle, cmd);
        applyCommand(battle, cmd);
      }
    });

    document.querySelectorAll('.fac-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!battle || battle.paused || battle.ended || battle.isReplay) return;
        const cmd = { type: 'fac', id: btn.dataset.fac };
        recordInput(battle, cmd);
        applyCommand(battle, cmd);
      });
    });

    $('hud-cards').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-card-idx]');
      if (!btn || !battle || battle.paused || battle.ended || battle.isReplay) return;
      const cmd = { type: 'card', idx: Number(btn.dataset.cardIdx) };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    });

    $('hud-alert').addEventListener('click', () => {
      if (!battle || battle.paused || battle.ended || battle.isReplay) return;
      const cmd = { type: 'alert' };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    });

    $('btn-pause').addEventListener('click', () => {
      if (!battle || battle.ended) return;
      battle.paused = true;
      $('overlay-pause').classList.remove('hidden');
      SFX.tap();
    });
    $('btn-resume').addEventListener('click', () => {
      if (!battle) return;
      battle.paused = false;
      $('overlay-pause').classList.add('hidden');
      SFX.tap();
    });
    $('btn-pause-retry').addEventListener('click', () => {
      if (battle && battle.isReplay) startReplay(battle.replayData);
      else startBattle(lastRunConfig.modeId, lastRunConfig.modeId === 'casual' ? null : lastRunConfig.mapId);
    });
    $('btn-pause-home').addEventListener('click', () => {
      battle = null;
      activePointer = null;
      showScreen('home');
    });

    $('btn-replay-speed').addEventListener('click', () => {
      if (!battle || !battle.isReplay) return;
      battle.replaySpeed = battle.replaySpeed === 1 ? 2 : 1;
      $('btn-replay-speed').textContent = `${battle.replaySpeed}x`;
      SFX.tap();
    });
    $('btn-replay-exit').addEventListener('click', () => {
      battle = null;
      showScreen('home');
      openModal('ranking');
    });

    $('btn-result-retry').addEventListener('click', () => {
      startBattle(lastRunConfig.modeId, lastRunConfig.modeId === 'casual' ? null : lastRunConfig.mapId);
    });
    $('btn-result-home').addEventListener('click', () => {
      battle = null;
      showScreen('home');
    });
  }

  // ========================================================================
  // CANVAS RESIZE & MAIN LOOP
  // ========================================================================
  function resizeCanvas() {
    const app = $('app');
    const rect = app.getBoundingClientRect();
    canvasW = Math.max(320, Math.round(rect.width));
    canvasH = Math.max(480, Math.round(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvasW * dpr);
    canvas.height = Math.round(canvasH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let lastTs = 0;
  let accum = 0;
  let hudTickCounter = 0;

  function mainLoop(ts) {
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (viewState === 'battle' && battle) {
      const speedMul = battle.isReplay ? battle.replaySpeed : 1;
      accum += rawDt * speedMul;
      let safety = 0;
      while (accum >= FIXED_DT && safety < 6) {
        stepBattle(battle, FIXED_DT);
        accum -= FIXED_DT;
        safety++;
      }
      hudTickCounter++;
      if (hudTickCounter % 4 === 0) updateBattleHud();
      RENDER.renderFrame(ctx, canvasW, canvasH, battle);
    } else {
      accum = 0;
      updateDiorama(rawDt);
      RENDER.renderFrame(ctx, canvasW, canvasH, diorama);
    }

    requestAnimationFrame(mainLoop);
  }

  // ========================================================================
  // BOOTSTRAP
  // ========================================================================
  loadCustomAssets();
  initDiorama();
  bindEvents();
  resizeCanvas();
  updateHomeUi();
  window.addEventListener('resize', resizeCanvas);
  requestAnimationFrame(mainLoop);
})();
