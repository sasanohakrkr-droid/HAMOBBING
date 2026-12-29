/* ==========================================================================
   HAMOBBING — Core Game Engine, Multi-Touch, Deterministic TOP4 Replay & UI
   Depends on : window.HAM_DATA, window.HAM_RENDER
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
      rankings: { casual: [], score: [], hard: [] }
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
          score: Array.isArray(parsed.rankings?.score) ? parsed.rankings.score : [],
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
      // If storage quota is tight, trim oldest replay payloads safely
      for (const m of ['casual', 'score', 'hard']) {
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
  // LIGHTWEIGHT SYNTH SFX (Zero External Audio Files)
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
      gain.gain.setValueAtTime(vol || 0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {}
  }

  const SFX = {
    tap:   () => playTone(520, 0.06, 'triangle', 0.05, 280),
    hit:   () => playTone(190, 0.05, 'square', 0.03, 90),
    crit:  () => playTone(760, 0.11, 'sawtooth', 0.05, 320),
    up:    () => { playTone(440, 0.08, 'triangle', 0.06, 660); setTimeout(() => playTone(660, 0.12, 'triangle', 0.06, 880), 60); },
    alert: () => playTone(880, 0.16, 'sawtooth', 0.05, 620),
    just:  () => { playTone(620, 0.09, 'triangle', 0.07, 940); setTimeout(() => playTone(940, 0.16, 'triangle', 0.07, 1240), 70); },
    win:   () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 0.18, 'triangle', 0.07), i * 90)); },
    lose:  () => { [330, 277, 220].forEach((f, i) => setTimeout(() => playTone(f, 0.22, 'sawtooth', 0.05), i * 110)); }
  };

  // ========================================================================
  // DETERMINISTIC PRNG (Mulberry32) FOR EXACT REPLAYS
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
  // APP & SIMULATION STATE
  // ========================================================================
  const FIXED_DT = 1 / 60;
  let viewState = 'title'; // 'title' | 'home' | 'battle' | 'result'
  let activeRankTab = 'casual';
  let lastRunConfig = { modeId: 'casual', mapId: 1 };

  let canvasW = 390;
  let canvasH = 844;
  let dpr = 1;

  // Live background diorama state for Title & Home screens
  const diorama = {
    time: 0,
    map: DATA.MAPS[0],
    activeLane: 0,
    skinId: 'default',
    shake: 0,
    hero: { x: 0, z: 0.20, radius: 0.34 },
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
      { id: 1, type: 'nyaara', size: DATA.ENEMIES.nyaara.size, x: 0, z: 0.90, hp: 100, maxHp: 100, hitFlash: 0 },
      { id: 2, type: 'snake', size: 1.0, x: -0.32, z: 0.62, hp: 100, maxHp: 100, hitFlash: 0 },
      { id: 3, type: 'crow', size: 0.95, x: 0.30, z: 0.68, hp: 100, maxHp: 100, hitFlash: 0 }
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
        hitFlash: 0
      });
    }
  }

  function updateDiorama(dt) {
    diorama.time += dt;
    diorama.skinId = save.equippedSkin;
    diorama.activeLane = Math.floor(diorama.time / 5) % diorama.map.lanes.length;
    for (let i = 0; i < diorama.allies.length; i++) {
      const a = diorama.allies[i];
      a.z += dt * 0.085;
      if (a.z > 0.56) a.z = 0.04;
      a.x = RENDER.getLaneX(diorama.map.lanes[a.laneIdx], a.z) + Math.sin(diorama.time * 2 + i) * 0.03;
    }
    for (let i = 1; i < diorama.enemies.length; i++) {
      const e = diorama.enemies[i];
      e.z = 0.62 + Math.sin(diorama.time * 0.9 + i * 2) * 0.05;
    }
  }

  // Active Battle State
  let battle = null;

  function createBattleState(modeId, mapId, skinId, seed, replayData) {
    const mode = DATA.MODES[modeId] || DATA.MODES.casual;
    const map = DATA.getMap(mapId);
    const skin = DATA.getSkin(skinId);
    const rng = createRng(seed);

    const bossDef = DATA.ENEMIES.nyaara;
    const bossHp = Math.round(bossDef.hp * mode.enemyHpMul * (map.mods.bossHpMul || 1));

    const boss = {
      id: 1,
      type: 'nyaara',
      role: 'boss',
      laneIdx: Math.floor(map.lanes.length / 2),
      x: 0,
      z: 0.91,
      hp: bossHp,
      maxHp: bossHp,
      atk: bossDef.atk * mode.enemyAtkMul,
      speed: 0,
      range: bossDef.range,
      size: bossDef.size,
      seeds: bossDef.seeds,
      score: bossDef.score,
      atkCd: 2.2,
      hitFlash: 0
    };

    return {
      mode,
      map,
      skin,
      skinId: skin.id,
      seed,
      rng,
      isReplay: !!replayData,
      replayData: replayData || null,
      replayCursor: 0,
      replaySpeed: 1,
      recordedInputs: [],

      paused: false,
      ended: false,
      tick: 0,
      time: 0,
      remaining: DATA.GAME_DURATION,
      nextUnitId: 10,

      activeLane: 0,
      nestHp: 100,
      maxNestHp: 100,
      seeds: 30,
      seedAccum: 0,
      score: 0,
      kills: 0,
      alertCleared: 0,
      bossDefeated: false,
      shake: 0,

      fac: { nest: 1, forge: 1, shrine: 1 },
      cardMods: {
        allyAtk: 0,
        allySpeed: 0,
        critRate: 0,
        heroBoost: 0,
        seedPerSec: 0,
        tapBoost: 0,
        scoreMul: 0
      },

      hero: {
        x: 0,
        z: 0.20,
        radius: 0.34 * (1 + (map.mods.heroRadius || 0)),
        healTick: 0,
        waveTick: 0
      },

      allies: [],
      enemies: [boss],
      boss,
      brawlClouds: [],
      projectiles: [],
      rings: [],
      floats: [],
      customAssets,

      // Timers
      allySpawnTimer: 0.4,
      enemySpawnTimer: 1.0,
      midBoss1Spawned: false,
      midBoss2Spawned: false,
      cardTimer: 18 * (1 - (map.mods.cardFaster || 0)),
      activeCards: null,
      alertTimer: 22,
      activeAlert: null,
      shoutTimer: 2.6,

      // Input visuals
      holdPos: { active: false, x: 0, z: 0.45 },
      holdTick: 0,
      lastHoldRecordTick: -10,
      swipeTrail: []
    };
  }

  // ========================================================================
  // STAT AGGREGATION HELPERS
  // ========================================================================
  function getMods(b) {
    const sb = b.skin.bonus || {};
    const mm = b.map.mods || {};
    const cm = b.cardMods;
    const forgeScale = 1 + (mm.forgeMul || 0);

    return {
      allyAtk: 1 + (sb.allyAtk || 0) + (mm.allyAtk || 0) + cm.allyAtk + (b.fac.forge - 1) * 0.16 * forgeScale,
      allyHp: 1 + (sb.allyHp || 0) + (b.fac.shrine - 1) * 0.08,
      allyDef: Math.min(0.55, (sb.allyDef || 0) + (mm.allyDef || 0) + (b.fac.shrine - 1) * 0.03),
      allySpeed: 1 + (mm.allySpeed || 0) + cm.allySpeed,
      critRate: Math.min(0.75, 0.08 + (sb.critRate || 0) + (mm.critRate || 0) + cm.critRate + (b.fac.forge - 1) * 0.03),
      spawnRate: 1 + (sb.spawnRate || 0) + (b.fac.nest - 1) * 0.18,
      maxAllies: 26 + (b.fac.nest - 1) * 4,
      healMul: 1 + (sb.healMul || 0) + (mm.healMul || 0) + (b.fac.shrine - 1) * 0.15,
      seedGain: 1 + (sb.seedGain || 0) + (mm.seedGain || 0),
      seedPerSec: 1.8 + (sb.seedPerSec || 0) + (mm.seedPerSec || 0) + cm.seedPerSec + (b.fac.shrine - 1) * 0.85,
      foeSlow: Math.min(0.45, (sb.foeSlow || 0) + (mm.foeSlow || 0)),
      foeVuln: 1 + (mm.foeVuln || 0),
      foeAtk: 1 + (mm.foeAtk || 0),
      tapMul: 1 + (mm.tapBonus || 0) + cm.tapBoost + (b.fac.forge - 1) * 0.12,
      scoreMul: b.mode.scoreMul * (1 + (sb.scoreMul || 0) + (mm.scoreMul || 0) + cm.scoreMul),
      facDiscount: mm.facDiscount || 0,
      heroRadius: 0.34 * (1 + (mm.heroRadius || 0) + cm.heroBoost)
    };
  }

  // ========================================================================
  // FLOATING TEXT, RINGS & SPAWNING
  // ========================================================================
  function pushFloat(b, x, z, text, color, kind, crit) {
    if (b.floats.length > 42) b.floats.shift();
    b.floats.push({ x, z, text, color, kind: kind || 'dmg', crit: !!crit, life: 0.78, rise: 0 });
  }

  function pushRing(b, x, z, color, maxR) {
    if (b.rings.length > 20) b.rings.shift();
    b.rings.push({ x, z, color: color || '#fad37d', maxR: maxR || 56, life: 0.36, maxLife: 0.36 });
  }

  function spawnHamster(b, laneOverride) {
    const m = getMods(b);
    if (b.allies.length >= m.maxAllies) return;
    const laneIdx = typeof laneOverride === 'number'
      ? Math.min(b.map.lanes.length - 1, Math.max(0, laneOverride))
      : b.activeLane;
    const jitter = (b.rng() - 0.5) * 0.11;
    const maxHp = Math.round(46 * m.allyHp);
    b.allies.push({
      id: b.nextUnitId++,
      laneIdx,
      jitter,
      z: 0.04,
      x: RENDER.getLaneX(b.map.lanes[laneIdx], 0.04) + jitter,
      hp: maxHp,
      maxHp,
      atk: 11 * m.allyAtk,
      speed: 0.175 * m.allySpeed,
      atkCd: 0.25,
      phase: b.rng() * 6.28,
      hitFlash: 0,
      engaged: false
    });
  }

  function spawnEnemy(b, typeKey, laneOverride) {
    const def = DATA.ENEMIES[typeKey];
    if (!def) return;
    const laneIdx = typeof laneOverride === 'number'
      ? laneOverride
      : Math.floor(b.rng() * b.map.lanes.length);
    const jitter = (b.rng() - 0.5) * 0.10;
    const hp = Math.round(def.hp * b.mode.enemyHpMul * (1 + b.time / 160));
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
      atk: def.atk * b.mode.enemyAtkMul * (1 + (b.map.mods.foeAtk || 0)),
      speed: def.speed,
      range: def.range,
      size: def.size,
      seeds: def.seeds,
      score: def.score,
      atkCd: 0.7 + b.rng() * 0.4,
      hitFlash: 0,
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

  // ========================================================================
  // PLAYER / REPLAY COMMAND EXECUTION
  // ========================================================================
  function recordInput(b, cmd) {
    if (b.isReplay) return;
    b.recordedInputs.push(Object.assign({ t: b.tick }, cmd));
  }

  function applyCommand(b, cmd) {
    if (b.ended) return;
    const m = getMods(b);

    if (cmd.type === 'lane') {
      const idx = Math.max(0, Math.min(b.map.lanes.length - 1, cmd.lane));
      if (b.activeLane !== idx) {
        b.activeLane = idx;
        SFX.tap();
      }
      return;
    }

    if (cmd.type === 'tap') {
      const tx = cmd.x;
      const tz = cmd.z;
      pushRing(b, tx, tz, '#fad37d', 62);
      SFX.tap();

      let hitAny = false;
      const dmgBase = 16 * m.tapMul;
      for (let i = 0; i < b.enemies.length; i++) {
        const e = b.enemies[i];
        const dx = e.x - tx;
        const dz = (e.z - tz) * 1.45;
        if (dx * dx + dz * dz < 0.085) {
          const isCrit = b.rng() < m.critRate;
          const dmg = Math.round(dmgBase * (isCrit ? 1.85 : 1) * m.foeVuln);
          damageEnemy(b, e, dmg, isCrit);
          hitAny = true;
        }
      }
      // Also rally nearby allies slightly
      for (let i = 0; i < b.allies.length; i++) {
        const a = b.allies[i];
        const dx = a.x - tx;
        const dz = (a.z - tz) * 1.4;
        if (dx * dx + dz * dz < 0.09) {
          a.atkCd = Math.max(0, a.atkCd - 0.14);
        }
      }
      if (hitAny) b.shake = Math.max(b.shake, 0.22);
      return;
    }

    if (cmd.type === 'holdStart') {
      b.holdPos.active = true;
      b.holdPos.x = cmd.x;
      b.holdPos.z = cmd.z;
      return;
    }

    if (cmd.type === 'holdMove') {
      b.holdPos.x = cmd.x;
      b.holdPos.z = cmd.z;
      return;
    }

    if (cmd.type === 'holdEnd') {
      b.holdPos.active = false;
      return;
    }

    if (cmd.type === 'fac') {
      const id = cmd.id;
      const curLv = b.fac[id];
      if (!curLv || curLv >= DATA.MAX_FACILITY_LV) return;
      const cost = DATA.getFacilityCost(id, curLv, m.facDiscount);
      if (b.seeds < cost) return;
      b.seeds -= cost;
      b.fac[id] = curLv + 1;
      b.score += Math.round(180 * m.scoreMul);
      pushRing(b, 0, 0.12, '#fad37d', 74);
      pushFloat(b, 0, 0.16, `${DATA.FACILITIES[id].name} LV ${b.fac[id]}`, '#ffe28a', 'tag', false);
      SFX.up();
      if (id === 'nest') spawnHamster(b);
      updateBattleHud();
      return;
    }

    if (cmd.type === 'card') {
      if (!b.activeCards || !b.activeCards[cmd.idx]) return;
      const card = b.activeCards[cmd.idx];
      applyCardEffect(b, card);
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
      const gainScore = Math.round(al.rewardScore * rewMul * m.scoreMul);
      b.seeds += gainSeeds;
      b.score += gainScore;
      b.alertCleared += 1;
      b.shake = 0.7;

      // Counter-shockwave damages all non-boss enemies and chips Nyaara
      for (let i = 0; i < b.enemies.length; i++) {
        const e = b.enemies[i];
        const dmg = e.role === 'boss' ? 85 : 95;
        damageEnemy(b, e, dmg, true);
      }
      pushRing(b, 0, 0.55, '#ffe588', 110);
      pushFloat(b, 0, 0.58, 'JUST', '#ffe588', 'tag', true);
      pushFloat(b, 0, 0.50, `+${gainSeeds}`, '#a4f279', 'dmg', false);
      b.activeAlert = null;
      updateAlertBanner();
      SFX.just();
    }
  }

  function applyCardEffect(b, card) {
    const m = getMods(b);
    if (card.key === 'spawnNow') {
      for (let i = 0; i < card.val; i++) spawnHamster(b, i % b.map.lanes.length);
    } else if (card.key === 'allyAtk') {
      b.cardMods.allyAtk += card.val;
    } else if (card.key === 'seedsNow') {
      b.seeds += Math.round(card.val * m.seedGain);
    } else if (card.key === 'allySpeed') {
      b.cardMods.allySpeed += card.val;
    } else if (card.key === 'healAll') {
      b.allies.forEach((a) => { a.hp = a.maxHp; });
      b.nestHp = Math.min(b.maxNestHp, b.nestHp + 20);
    } else if (card.key === 'critRate') {
      b.cardMods.critRate += card.val;
    } else if (card.key === 'heroBoost') {
      b.cardMods.heroBoost += card.val;
    } else if (card.key === 'seedPerSec') {
      b.cardMods.seedPerSec += card.val;
    } else if (card.key === 'tapBoost') {
      b.cardMods.tapBoost += card.val;
    } else if (card.key === 'berserk') {
      b.cardMods.allyAtk += card.val;
      for (let i = 0; i < 10; i++) spawnHamster(b, i % b.map.lanes.length);
    } else if (card.key === 'smite') {
      b.shake = 0.85;
      pushRing(b, 0, 0.72, '#ff7846', 130);
      for (let i = 0; i < b.enemies.length; i++) {
        const e = b.enemies[i];
        damageEnemy(b, e, e.role === 'boss' ? Math.round(card.val * 0.7) : card.val, true);
      }
    } else if (card.key === 'scoreMul') {
      b.cardMods.scoreMul += card.val;
    }
    pushFloat(b, 0, 0.35, 'BONUS', '#fad37d', 'tag', false);
  }

  function damageEnemy(b, e, dmg, isCrit) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.hitFlash = 0.12;
    pushFloat(
      b,
      e.x + (b.rng() - 0.5) * 0.06,
      e.z,
      isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? '#ffe066' : '#fff2dc',
      'dmg',
      isCrit
    );
    if (isCrit) SFX.crit();

    if (e.hp <= 0) {
      const m = getMods(b);
      const killSeeds = Math.round((e.seeds + (b.map.mods.killSeedBonus || 0)) * m.seedGain);
      const killScore = Math.round(e.score * m.scoreMul);
      b.seeds += killSeeds;
      b.score += killScore;
      b.kills += 1;
      pushRing(b, e.x, e.z, e.role === 'boss' ? '#ff6a3d' : '#d6a244', e.role === 'boss' ? 120 : 44);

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

    // Replay playback injection
    if (b.isReplay && b.replayData) {
      const list = b.replayData.inputs || [];
      while (b.replayCursor < list.length && list[b.replayCursor].t <= b.tick) {
        applyCommand(b, list[b.replayCursor]);
        b.replayCursor++;
      }
    }

    b.tick += 1;
    b.time += dt;
    b.remaining = Math.max(0, DATA.GAME_DURATION - b.time);
    b.shake = Math.max(0, b.shake - dt * 2.8);

    const m = getMods(b);
    b.hero.radius = m.heroRadius;

    // Passive sunflower seeds income
    b.seedAccum += m.seedPerSec * dt;
    if (b.seedAccum >= 1) {
      const whole = Math.floor(b.seedAccum);
      b.seeds += whole;
      b.seedAccum -= whole;
    }

    // Automatic Hamster Soldier Spawning
    b.allySpawnTimer -= dt * m.spawnRate;
    if (b.allySpawnTimer <= 0) {
      b.allySpawnTimer = 1.35;
      spawnHamster(b);
    }

    // Enemy Wave Spawning (accelerates over 120s)
    const waveMul = (1 + b.time / 95) * b.mode.spawnMul * (b.map.mods.spawnMul || 1);
    b.enemySpawnTimer -= dt * waveMul;
    if (b.enemySpawnTimer <= 0) {
      b.enemySpawnTimer = Math.max(0.72, 2.1 - b.time * 0.008);
      spawnEnemy(b, pickWeightedEnemy(b));
      if (b.time > 60 && b.rng() < 0.34) {
        spawnEnemy(b, pickWeightedEnemy(b));
      }
    }

    // Midboss Timings (38s Hydra / 76s Blade-Wing Eagle)
    if (!b.midBoss1Spawned && b.time >= 38) {
      b.midBoss1Spawned = true;
      spawnEnemy(b, 'hydra', 0);
      pushFloat(b, 0, 0.82, '双頭の毒蛇王 出現', '#a8e63c', 'tag', true);
      b.shake = 0.55;
      SFX.alert();
    }
    if (!b.midBoss2Spawned && b.time >= 76) {
      b.midBoss2Spawned = true;
      spawnEnemy(b, 'eagle', b.map.lanes.length - 1);
      pushFloat(b, 0, 0.82, '刃羽の大鷲 襲来', '#e85d68', 'tag', true);
      b.shake = 0.65;
      SFX.alert();
    }

    // Non-stop 3-Choice Card Trigger
    if (!b.activeCards) {
      b.cardTimer -= dt;
      if (b.cardTimer <= 0 && b.remaining > 14) {
        b.cardTimer = 25 * (1 - (b.map.mods.cardFaster || 0));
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

    // Emergency Interrupt Trigger
    if (!b.activeAlert) {
      b.alertTimer -= dt;
      if (b.alertTimer <= 0 && b.remaining > 12) {
        b.alertTimer = 27 + b.rng() * 6;
        const tpl = DATA.ALERTS[Math.floor(b.rng() * DATA.ALERTS.length)];
        b.activeAlert = Object.assign({}, tpl, { timeLeft: 3.8 });
        updateAlertBanner();
        SFX.alert();
      }
    } else {
      b.activeAlert.timeLeft -= dt;
      if (b.activeAlert.timeLeft <= 0) {
        // Missed interrupt: Nyaara launches barrage
        b.activeAlert = null;
        b.shake = 0.55;
        b.allies.forEach((a) => { a.hp -= 12; a.hitFlash = 0.14; });
        pushFloat(b, 0, 0.45, '急襲被弾', '#e34f59', 'tag', false);
        updateAlertBanner();
      }
    }

    // Hold Support Rune Effect (continuous heal + attack haste + gentle enemy pushback)
    if (b.holdPos.active) {
      b.holdTick += dt;
      if (b.holdTick >= 0.24) {
        b.holdTick = 0;
        const hx = b.holdPos.x;
        const hz = b.holdPos.z;
        for (let i = 0; i < b.allies.length; i++) {
          const a = b.allies[i];
          const dx = a.x - hx;
          const dz = (a.z - hz) * 1.4;
          if (dx * dx + dz * dz < 0.08) {
            a.hp = Math.min(a.maxHp, a.hp + 4 * m.healMul);
            a.atkCd = Math.max(0, a.atkCd - 0.12);
          }
        }
        for (let i = 0; i < b.enemies.length; i++) {
          const e = b.enemies[i];
          const dx = e.x - hx;
          const dz = (e.z - hz) * 1.4;
          if (dx * dx + dz * dz < 0.075) {
            const dmg = Math.round(7 * m.tapMul * m.foeVuln);
            damageEnemy(b, e, dmg, false);
          }
        }
      }
    }

    // Immovable Hero Capybara Aura & Counter-Wave
    b.hero.healTick += dt;
    if (b.hero.healTick >= 0.8) {
      b.hero.healTick = 0;
      for (let i = 0; i < b.allies.length; i++) {
        const a = b.allies[i];
        const d = Math.hypot(a.x - b.hero.x, (a.z - b.hero.z) * 1.4);
        if (d <= b.hero.radius) {
          a.hp = Math.min(a.maxHp, a.hp + 5 * m.healMul);
        }
      }
    }
    if (b.skin.bonus?.shockwave) {
      b.hero.waveTick += dt;
      if (b.hero.waveTick >= 4.2) {
        b.hero.waveTick = 0;
        pushRing(b, b.hero.x, b.hero.z, b.skin.palette.aura, 84);
        for (let i = 0; i < b.enemies.length; i++) {
          const e = b.enemies[i];
          if (e.z < 0.45) damageEnemy(b, e, 24, false);
        }
      }
    }

    // Cute Hiragana Shouts from Hamsters
    b.shoutTimer -= dt;
    if (b.shoutTimer <= 0 && b.allies.length > 0) {
      b.shoutTimer = 3.2 + b.rng() * 2.4;
      const speaker = b.allies[Math.floor(b.rng() * b.allies.length)];
      const line = DATA.SHOUTS[Math.floor(b.rng() * DATA.SHOUTS.length)];
      pushFloat(b, speaker.x, speaker.z + 0.02, line, '#ffe9b8', 'shout', false);
    }

    // Update Allies (March along Y-branch lane & Fight nearest enemy)
    for (let i = 0; i < b.allies.length; i++) {
      const a = b.allies[i];
      a.hitFlash = Math.max(0, a.hitFlash - dt);
      a.atkCd = Math.max(0, a.atkCd - dt);
      a.engaged = false;

      let target = null;
      let bestDist = 99;
      for (let j = 0; j < b.enemies.length; j++) {
        const e = b.enemies[j];
        if (e.hp <= 0) continue;
        const d = Math.hypot((e.x - a.x) * 0.72, e.z - a.z);
        const reach = e.role === 'boss' ? 0.14 : 0.085;
        if (d < reach && d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (target) {
        a.engaged = true;
        if (a.atkCd <= 0) {
          a.atkCd = 0.68;
          const isCrit = b.rng() < m.critRate;
          const dmg = Math.max(1, Math.round(a.atk * (isCrit ? 1.8 : 1) * m.foeVuln));
          damageEnemy(b, target, dmg, isCrit);
        }
      } else {
        a.z = Math.min(0.89, a.z + a.speed * dt);
        const targetX = RENDER.getLaneX(b.map.lanes[a.laneIdx], a.z) + a.jitter;
        a.x += (targetX - a.x) * Math.min(1, dt * 6);
      }
    }

    // Update Enemies & Boss
    for (let i = 0; i < b.enemies.length; i++) {
      const e = b.enemies[i];
      if (e.hp <= 0) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.atkCd = Math.max(0, e.atkCd - dt);
      e.engaged = false;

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
          e.atkCd = e.role === 'boss' ? 1.35 : (e.role === 'sniper' ? 1.15 : 0.92);
          const dmg = Math.max(1, Math.round(e.atk * (1 - m.allyDef)));
          if (e.range > 0.14) {
            b.projectiles.push({
              x: e.x,
              z: e.z,
              tx: targetAlly.x,
              tz: targetAlly.z,
              speed: 0.72,
              dmg,
              color: e.type === 'nyaara' ? '#ff6a2b' : (e.type === 'whitecat' ? '#b978ff' : '#e34f59'),
              radius: e.type === 'nyaara' ? 6.5 : 4.2
            });
          } else {
            targetAlly.hp -= dmg;
            targetAlly.hitFlash = 0.12;
          }
        }
      } else if (e.role !== 'boss') {
        // March toward Player Nest
        const slow = 1 - m.foeSlow;
        e.z -= e.speed * slow * dt;
        const laneX = RENDER.getLaneX(b.map.lanes[e.laneIdx], Math.max(0, e.z)) + e.jitter;
        e.x += (laneX - e.x) * Math.min(1, dt * 5);

        // Hero intercepts enemies near z <= 0.21
        if (e.z <= 0.21 && Math.abs(e.x - b.hero.x) <= b.hero.radius * 0.85) {
          e.engaged = true;
          if (e.atkCd <= 0) {
            e.atkCd = 0.9;
            // Immovable Capybara reflects damage back!
            damageEnemy(b, e, Math.round(14 * m.allyAtk), false);
            pushRing(b, b.hero.x, b.hero.z, b.skin.palette.aura, 42);
          }
        }

        // Breach into Nest
        if (e.z <= 0.02) {
          b.nestHp = Math.max(0, b.nestHp - (e.role === 'midboss' ? 25 : 10));
          b.shake = 0.65;
          e.hp = 0;
          pushFloat(b, e.x, 0.06, '防壁被弾', '#e34f59', 'tag', false);
          if (b.nestHp <= 0) {
            finishBattle(b, false);
            return;
          }
        }
      } else if (e.role === 'boss' && e.atkCd <= 0 && b.allies.length > 0) {
        // Nyaara long-range dark ember volley
        e.atkCd = 2.6;
        const pick = b.allies[Math.floor(b.rng() * b.allies.length)];
        b.projectiles.push({
          x: e.x,
          z: e.z,
          tx: pick.x,
          tz: pick.z,
          speed: 0.56,
          dmg: Math.max(1, Math.round(e.atk * 0.7 * (1 - m.allyDef))),
          color: '#ff6a2b',
          radius: 6.5
        });
      }
    }

    // Remove fallen units
    b.allies = b.allies.filter((a) => a.hp > 0);
    b.enemies = b.enemies.filter((e) => e.hp > 0);

    // Build Brawl Dust Clouds ("砂煙ぽこぽこ乱戦" & decreasing numeric UI)
    buildBrawlClouds(b);

    // Update Projectiles
    for (let i = b.projectiles.length - 1; i >= 0; i--) {
      const pr = b.projectiles[i];
      const dx = pr.tx - pr.x;
      const dz = pr.tz - pr.z;
      const dist = Math.hypot(dx, dz);
      const step = pr.speed * dt;
      if (dist <= step + 0.02) {
        // Splash impact onto closest ally
        for (let j = 0; j < b.allies.length; j++) {
          const a = b.allies[j];
          if (Math.hypot(a.x - pr.tx, a.z - pr.tz) < 0.09) {
            a.hp -= pr.dmg;
            a.hitFlash = 0.14;
            break;
          }
        }
        b.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / dist) * step;
        pr.z += (dz / dist) * step;
      }
    }

    // Update Rings & Floating Text
    for (let i = b.rings.length - 1; i >= 0; i--) {
      b.rings[i].life -= dt;
      if (b.rings[i].life <= 0) b.rings.splice(i, 1);
    }
    for (let i = b.floats.length - 1; i >= 0; i--) {
      b.floats[i].life -= dt;
      b.floats[i].rise += dt * 36;
      if (b.floats[i].life <= 0) b.floats.splice(i, 1);
    }

    // Time Up Check
    if (b.remaining <= 0 && !b.ended) {
      finishBattle(b, false);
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
  // FINISH BATTLE, SCORING, RANKING & TOP4 REPLAY SAVE
  // ========================================================================
  function finishBattle(b, victory) {
    if (b.ended) return;
    b.ended = true;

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
    const bossDmgBonus = Math.round(bossDamageRatio * 4500 * m.scoreMul);
    const timeBonus = victory ? Math.round(b.remaining * 95 * m.scoreMul) : 0;
    const nestBonus = Math.round((b.nestHp / b.maxNestHp) * 1800 * m.scoreMul);
    const finalScore = Math.round(b.score + bossDmgBonus + timeBonus + nestBonus);
    const rank = DATA.getRank(finalScore);

    // Reward seeds for Gacha
    const seedReward = Math.max(
      25,
      Math.round((finalScore / 140 + (victory ? 45 : 15)) * b.mode.seedRewardMul)
    );
    save.seedBank += seedReward;

    // Mark Map Cleared
    if (victory && !save.clearedMaps.includes(b.map.id)) {
      save.clearedMaps.push(b.map.id);
    }

    // Check TOP4 Ranking & Save Deterministic Replay
    const modeId = b.mode.id;
    const list = save.rankings[modeId] || [];
    const prevBest = list.length ? list[0].score : 0;
    const isNewRecord = finalScore > prevBest;

    const entry = {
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
    };

    list.push(entry);
    list.sort((x, y) => y.score - x.score);
    save.rankings[modeId] = list.slice(0, 4);
    persistSave();

    // Populate Result Screen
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
      `<div class="bd-row"><span>撃破・戦果</span><span class="num">${b.score.toLocaleString()}</span></div>`,
      `<div class="bd-row"><span>NYAARA 削り (${Math.round(bossDamageRatio * 100)}%)</span><span class="num">+${bossDmgBonus.toLocaleString()}</span></div>`,
      `<div class="bd-row"><span>残時間加点</span><span class="num">+${timeBonus.toLocaleString()}</span></div>`,
      `<div class="bd-row"><span>防壁維持</span><span class="num">+${nestBonus.toLocaleString()}</span></div>`
    ].join('');

    updateHomeUi();
    showScreen('result');
  }

  // ========================================================================
  // UI RENDERING & SCREEN NAVIGATION
  // ========================================================================
  function showScreen(name) {
    viewState = name;
    Object.keys(screens).forEach((k) => {
      screens[k].classList.toggle('active', k === name);
    });
    if (name === 'home') updateHomeUi();
  }

  function updateHomeUi() {
    const skin = DATA.getSkin(save.equippedSkin);
    $('home-hero-name').textContent = skin.name;
    $('home-seed-bank').textContent = save.seedBank.toLocaleString();

    for (const modeId of ['casual', 'score', 'hard']) {
      const top = save.rankings[modeId][0];
      const bestEl = $(`best-${modeId}`);
      const rankEl = $(`rank-${modeId}`);
      if (top) {
        bestEl.textContent = top.score.toLocaleString();
        const r = DATA.getRank(top.score);
        rankEl.textContent = r.name;
        rankEl.className = `rank-crest ${r.cls}`;
      } else {
        bestEl.textContent = '0';
        rankEl.textContent = '-';
        rankEl.className = 'rank-crest rank-none';
      }
    }
  }

  function updateBattleHud() {
    if (!battle) return;
    const b = battle;
    const mins = Math.floor(b.remaining / 60);
    const secs = Math.floor(b.remaining % 60);
    const timerEl = $('hud-timer');
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    timerEl.classList.toggle('urgent', b.remaining <= 20);

    const bossPct = Math.max(0, Math.min(100, (b.boss.hp / Math.max(1, b.boss.maxHp)) * 100));
    $('hud-boss-bar').style.width = `${bossPct}%`;
    $('hud-score').textContent = b.score.toLocaleString();
    $('hud-seeds').textContent = Math.floor(b.seeds).toLocaleString();
    $('hud-ally-count').textContent = b.allies.length;
    $('hud-foe-count').textContent = b.enemies.length;

    const m = getMods(b);
    for (const fid of ['nest', 'forge', 'shrine']) {
      const lv = b.fac[fid];
      const btn = $(`btn-fac-${fid}`);
      const lvEl = $(`fac-lv-${fid}`);
      const costEl = $(`fac-cost-${fid}`);
      lvEl.textContent = `LV ${lv}`;
      if (lv >= DATA.MAX_FACILITY_LV) {
        costEl.textContent = 'MAX';
        btn.classList.remove('affordable');
        btn.classList.add('maxed');
      } else {
        const cost = DATA.getFacilityCost(fid, lv, m.facDiscount);
        costEl.textContent = cost;
        btn.classList.remove('maxed');
        btn.classList.toggle('affordable', b.seeds >= cost);
      }
    }

    if (b.activeAlert) {
      $('hud-alert-time').textContent = Math.max(0, b.activeAlert.timeLeft).toFixed(1);
    }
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
  // START BATTLE / REPLAY LAUNCHERS
  // ========================================================================
  function startBattle(modeId, fixedMapId) {
    unlockAudio();
    const mode = DATA.MODES[modeId] || DATA.MODES.casual;
    let mapId = fixedMapId;
    if (!mapId) {
      if (mode.randomMap) {
        mapId = DATA.MAPS[Math.floor(Math.random() * DATA.MAPS.length)].id;
      } else if (modeId === 'hard') {
        mapId = 20;
      } else {
        mapId = 1;
      }
    }

    lastRunConfig = { modeId, mapId };
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    battle = createBattleState(modeId, mapId, save.equippedSkin, seed, null);
    prepareBattleScreen();
  }

  function startReplay(replayData) {
    if (!replayData) return;
    unlockAudio();
    closeAllModals();
    battle = createBattleState(replayData.modeId, replayData.mapId, replayData.skinId, replayData.seed, replayData);
    prepareBattleScreen();
  }

  function prepareBattleScreen() {
    $('hud-mode-tag').textContent = battle.mode.tag;
    $('hud-map-name').textContent = battle.map.name;
    $('overlay-pause').classList.add('hidden');
    $('hud-bottom').classList.toggle('hidden', battle.isReplay);
    $('hud-replay-bar').classList.toggle('hidden', !battle.isReplay);
    $('btn-replay-speed').textContent = '1x';
    updateAlertBanner();
    renderCardTray();
    updateBattleHud();
    showScreen('battle');
  }

  // ========================================================================
  // MODALS: HERO GACHA / 20 MAPS / TOP4 RANKING / ASSETS
  // ========================================================================
  function openModal(name) {
    modals.backdrop.classList.remove('hidden');
    ['hero', 'map', 'ranking', 'assets'].forEach((k) => {
      modals[k].classList.toggle('hidden', k !== name);
    });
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

    const grid = $('hero-skin-grid');
    grid.innerHTML = DATA.HERO_SKINS.map((s) => {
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
    const isNew = !save.unlockedSkins.includes(won.id);
    if (isNew) {
      save.unlockedSkins.push(won.id);
      save.equippedSkin = won.id;
      box.textContent = `[${won.rarity}] ${won.name} — NEW`;
      SFX.win();
    } else {
      save.seedBank += 40;
      box.textContent = `[${won.rarity}] ${won.name} — 重複還元 +40`;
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
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rankTab === activeRankTab);
    });
    const list = save.rankings[activeRankTab] || [];
    const container = $('ranking-list');
    if (!list.length) {
      container.innerHTML = '<div class="empty-state">記録がありません</div>';
      return;
    }

    container.innerHTML = list.map((row, idx) => {
      const map = DATA.getMap(row.mapId);
      const skin = DATA.getSkin(row.skinId);
      const rObj = DATA.getRank(row.score);
      return `
        <div class="rank-row">
          <div class="rank-pos">${idx + 1}</div>
          <div class="rank-info">
            <div class="rank-top">
              <span class="rank-score">${row.score.toLocaleString()}</span>
              <span class="rarity-tag ${rObj.name === 'MAGNUS' ? 'UR' : (rObj.name === 'GOLD' || rObj.name === 'PLATINUM' ? 'SR' : 'R')}">${row.rank}</span>
            </div>
            <div class="rank-meta">${map.name} / ${skin.name}</div>
          </div>
          ${row.replay ? `<button class="iron-btn sm" data-replay-idx="${idx}" type="button">PLAY</button>` : ''}
        </div>
      `;
    }).join('');
  }

  function renderAssetsModal() {
    const container = $('asset-list');
    container.innerHTML = DATA.ASSET_SLOTS.map((slot) => {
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
        // Compress to max 160px square so localStorage stays lightweight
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
  // MULTI-TOUCH CANVAS INPUTS (Swipe Lanes / Tap Volley / Frontline HOLD)
  // ========================================================================
  const pointers = new Map();

  function getCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      sx: ev.clientX - rect.left,
      sy: ev.clientY - rect.top
    };
  }

  function findNearestLane(b, worldX, worldZ) {
    let best = b.activeLane;
    let bestD = 99;
    for (let i = 0; i < b.map.lanes.length; i++) {
      const lx = RENDER.getLaneX(b.map.lanes[i], worldZ);
      const d = Math.abs(worldX - lx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!battle || battle.paused || battle.ended || battle.isReplay || viewState !== 'battle') return;
    unlockAudio();
    canvas.setPointerCapture(ev.pointerId);
    const { sx, sy } = getCanvasCoords(ev);
    const wPos = RENDER.unproject(sx, sy, canvasW, canvasH);
    const pState = {
      id: ev.pointerId,
      startX: sx,
      startY: sy,
      curX: sx,
      curY: sy,
      downTime: performance.now(),
      moved: false,
      holding: false,
      worldX: Number(wPos.x.toFixed(3)),
      worldZ: Number(wPos.z.toFixed(3))
    };
    pointers.set(ev.pointerId, pState);
    battle.swipeTrail = [{ x: sx, y: sy }];
  });

  canvas.addEventListener('pointermove', (ev) => {
    const p = pointers.get(ev.pointerId);
    if (!p || !battle || battle.paused || battle.ended || battle.isReplay) return;
    const { sx, sy } = getCanvasCoords(ev);
    p.curX = sx;
    p.curY = sy;

    const dx = sx - p.startX;
    const dy = sy - p.startY;
    if (Math.hypot(dx, dy) > 22) p.moved = true;

    battle.swipeTrail.push({ x: sx, y: sy });
    if (battle.swipeTrail.length > 10) battle.swipeTrail.shift();

    const wPos = RENDER.unproject(sx, sy, canvasW, canvasH);
    p.worldX = Number(wPos.x.toFixed(3));
    p.worldZ = Number(wPos.z.toFixed(3));

    // Horizontal swipe switches active road lane
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.25 && !p.holding) {
      const targetLane = dx > 0
        ? Math.min(battle.map.lanes.length - 1, battle.activeLane + 1)
        : Math.max(0, battle.activeLane - 1);
      if (targetLane !== battle.activeLane) {
        const cmd = { type: 'lane', lane: targetLane };
        recordInput(battle, cmd);
        applyCommand(battle, cmd);
        p.startX = sx;
      }
    }

    if (p.holding && battle.tick - battle.lastHoldRecordTick >= 4) {
      battle.lastHoldRecordTick = battle.tick;
      const cmd = { type: 'holdMove', x: p.worldX, z: p.worldZ };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    }
  });

  function endPointer(ev) {
    const p = pointers.get(ev.pointerId);
    if (!p) return;
    pointers.delete(ev.pointerId);
    if (!battle || battle.paused || battle.ended || battle.isReplay) return;

    battle.swipeTrail = [];
    if (p.holding) {
      const cmd = { type: 'holdEnd' };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
      return;
    }

    // Quick tap: fire command strike & align lane if tapped near lower road
    if (!p.moved) {
      if (p.worldZ < 0.38) {
        const nearLane = findNearestLane(battle, p.worldX, p.worldZ);
        if (nearLane !== battle.activeLane) {
          const lCmd = { type: 'lane', lane: nearLane };
          recordInput(battle, lCmd);
          applyCommand(battle, lCmd);
        }
      }
      const cmd = { type: 'tap', x: p.worldX, z: p.worldZ };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // Promote held pointers (>160ms) into active HOLD aura
  function pollHeldPointers() {
    if (!battle || battle.paused || battle.ended || battle.isReplay) return;
    const now = performance.now();
    pointers.forEach((p) => {
      if (!p.holding && now - p.downTime >= 160) {
        p.holding = true;
        battle.lastHoldRecordTick = battle.tick;
        const cmd = { type: 'holdStart', x: p.worldX, z: p.worldZ };
        recordInput(battle, cmd);
        applyCommand(battle, cmd);
      }
    });
  }

  // ========================================================================
  // DOM EVENT WIRING
  // ========================================================================
  function bindEvents() {
    // Title -> Home
    const enterHome = () => {
      unlockAudio();
      SFX.tap();
      showScreen('home');
    };
    screens.title.addEventListener('click', enterHome);
    screens.title.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') enterHome();
    });

    // Home 3 Equal Mode Plates
    document.querySelectorAll('.mode-plate').forEach((btn) => {
      btn.addEventListener('click', () => startBattle(btn.dataset.mode));
    });

    // Open Modals
    document.querySelectorAll('[data-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        SFX.tap();
        openModal(btn.dataset.openModal);
      });
    });

    // Close Modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeAllModals);
    });
    modals.backdrop.addEventListener('click', (e) => {
      if (e.target === modals.backdrop) closeAllModals();
    });

    // Hero Gacha & Skin Equip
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

    // 20 Maps Direct Launch
    $('map-list').addEventListener('click', (e) => {
      const card = e.target.closest('[data-launch-map]');
      if (!card) return;
      const mapId = Number(card.dataset.launchMap);
      closeAllModals();
      startBattle('casual', mapId);
    });

    // Ranking Tabs & TOP4 Replay Play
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
      const idx = Number(btn.dataset.replayIdx);
      const entry = save.rankings[activeRankTab]?.[idx];
      if (entry && entry.replay) startReplay(entry.replay);
    });

    // Assets Upload & Reset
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

    // Battle Facility Buttons
    document.querySelectorAll('.fac-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!battle || battle.paused || battle.ended || battle.isReplay) return;
        const cmd = { type: 'fac', id: btn.dataset.fac };
        recordInput(battle, cmd);
        applyCommand(battle, cmd);
      });
    });

    // Battle 3-Choice Cards
    $('hud-cards').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-card-idx]');
      if (!btn || !battle || battle.paused || battle.ended || battle.isReplay) return;
      const cmd = { type: 'card', idx: Number(btn.dataset.cardIdx) };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    });

    // Battle Emergency Interrupt Banner
    $('hud-alert').addEventListener('click', () => {
      if (!battle || battle.paused || battle.ended || battle.isReplay) return;
      const cmd = { type: 'alert' };
      recordInput(battle, cmd);
      applyCommand(battle, cmd);
    });

    // Pause Controls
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
      pointers.clear();
      showScreen('home');
    });

    // Replay Bar Controls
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

    // Result Screen Controls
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
      pollHeldPointers();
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