/* ==========================================================================
   HAMOBBING — 64bit 3D Perspective Renderer & VFX Engine
   Depends on : window.HAM_DATA
   Exports    : window.HAM_RENDER
   ========================================================================== */

window.HAM_RENDER = (() => {
  'use strict';

  const DATA = window.HAM_DATA;

  // Perspective camera constants (z = 0 near/bottom, z = 1 far/horizon)
  const CAM = {
    horizonRatio: 0.21,
    nearRatio: 0.81,
    nearHalfWidth: 0.46,
    farHalfWidth: 0.19,
    nearScale: 1.28,
    farScale: 0.40,
    depthPower: 1.42
  };

  function depthT(z) {
    const cz = Math.max(0, Math.min(1.08, z));
    return 1 - Math.pow(Math.max(0, 1 - Math.min(1, cz)), CAM.depthPower);
  }

  function project(x, z, w, h) {
    const t = depthT(z);
    const sy = h * (CAM.nearRatio - (CAM.nearRatio - CAM.horizonRatio) * t);
    const halfW = w * (CAM.nearHalfWidth - (CAM.nearHalfWidth - CAM.farHalfWidth) * t);
    const sx = w * 0.5 + x * halfW;
    const scale = CAM.nearScale - (CAM.nearScale - CAM.farScale) * t;
    return { sx, sy, scale, t, halfW };
  }

  function unproject(sx, sy, w, h) {
    const nearY = h * CAM.nearRatio;
    const farY = h * CAM.horizonRatio;
    const t = Math.max(0, Math.min(1, (nearY - sy) / Math.max(1, nearY - farY)));
    const z = 1 - Math.pow(1 - t, 1 / CAM.depthPower);
    const halfW = w * (CAM.nearHalfWidth - (CAM.nearHalfWidth - CAM.farHalfWidth) * t);
    const x = Math.max(-1.15, Math.min(1.15, (sx - w * 0.5) / Math.max(1, halfW)));
    return { x, z };
  }

  // Quadratic Bezier interpolation along a map lane [nearX, midX, farX]
  function getLaneX(lane, z) {
    const u = Math.max(0, Math.min(1, z));
    const inv = 1 - u;
    return inv * inv * lane[0] + 2 * inv * u * lane[1] + u * u * lane[2];
  }

  // Deterministic pseudo-random for ambient particles & stone bricks
  function hash01(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // ========================================================================
  // BACKGROUND, 3D GROUND, ROADS & TORCHES
  // ========================================================================
  function drawSkyAndCastle(ctx, w, h, map, time) {
    const c = map.colors;
    const horY = h * CAM.horizonRatio;

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, horY + 30);
    sky.addColorStop(0, c.skyTop);
    sky.addColorStop(1, c.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horY + 34);

    // Moon / eclipse / atmospheric glow behind castle
    const glowR = w * 0.42;
    const glow = ctx.createRadialGradient(w * 0.5, horY * 0.72, 6, w * 0.5, horY * 0.72, glowR);
    glow.addColorStop(0, c.accent + '44');
    glow.addColorStop(0.55, c.accent + '14');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, horY + 40);

    if (map.env === 'moon' || map.env === 'star' || map.env === 'void') {
      ctx.save();
      ctx.fillStyle = map.env === 'void' ? '#3d1c5e' : '#e8eeff';
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(w * 0.76, horY * 0.46, Math.min(w, h) * 0.048, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Distant 64bit Dark Castle Silhouette
    ctx.fillStyle = '#0c0d14';
    ctx.beginPath();
    ctx.moveTo(0, horY + 12);
    ctx.lineTo(0, horY - 36);
    ctx.lineTo(w * 0.14, horY - 36);
    ctx.lineTo(w * 0.14, horY - 62);
    ctx.lineTo(w * 0.22, horY - 76);
    ctx.lineTo(w * 0.28, horY - 62);
    ctx.lineTo(w * 0.28, horY - 42);
    ctx.lineTo(w * 0.37, horY - 42);
    ctx.lineTo(w * 0.37, horY - 82);
    ctx.lineTo(w * 0.50, horY - 102);
    ctx.lineTo(w * 0.63, horY - 82);
    ctx.lineTo(w * 0.63, horY - 42);
    ctx.lineTo(w * 0.72, horY - 42);
    ctx.lineTo(w * 0.72, horY - 62);
    ctx.lineTo(w * 0.78, horY - 76);
    ctx.lineTo(w * 0.86, horY - 62);
    ctx.lineTo(w * 0.86, horY - 36);
    ctx.lineTo(w, horY - 36);
    ctx.lineTo(w, horY + 12);
    ctx.closePath();
    ctx.fill();

    // Lit castle windows
    const flick = 0.75 + Math.sin(time * 7.3) * 0.25;
    ctx.fillStyle = c.accent;
    ctx.globalAlpha = 0.55 * flick;
    const winPos = [0.21, 0.44, 0.50, 0.56, 0.79];
    for (let i = 0; i < winPos.length; i++) {
      ctx.fillRect(w * winPos[i] - 3, horY - (i === 2 ? 66 : 48), 6, 11);
    }
    ctx.globalAlpha = 1;
  }

  function drawGroundAndRoads(ctx, w, h, map, activeLaneIdx, time) {
    const c = map.colors;
    const horY = h * CAM.horizonRatio;

    // Ground plane gradient
    const gGrad = ctx.createLinearGradient(0, horY, 0, h);
    gGrad.addColorStop(0, c.groundFar);
    gGrad.addColorStop(0.55, c.groundNear);
    gGrad.addColorStop(1, '#0c0d13');
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, horY, w, h - horY);

    // 3D Perspective Stone Grid Lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.055)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 12; i++) {
      const p = project(0, i / 12, w, h);
      ctx.beginPath();
      ctx.moveTo(0, p.sy);
      ctx.lineTo(w, p.sy);
      ctx.stroke();
    }
    for (let gx = -1.2; gx <= 1.21; gx += 0.3) {
      const p0 = project(gx, 0, w, h);
      const p1 = project(gx, 1, w, h);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy + 40);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
    }
    ctx.restore();

    // Flanking stone parapet walls
    for (const side of [-1, 1]) {
      const nearOut = project(side * 1.18, 0, w, h);
      const nearIn = project(side * 0.92, 0, w, h);
      const farIn = project(side * 0.92, 1, w, h);
      const farOut = project(side * 1.18, 1, w, h);

      ctx.fillStyle = '#12131b';
      ctx.beginPath();
      ctx.moveTo(nearOut.sx, h);
      ctx.lineTo(nearIn.sx, h);
      ctx.lineTo(farIn.sx, horY);
      ctx.lineTo(farOut.sx, horY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = c.roadEdge + '66';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(nearIn.sx, h);
      ctx.lineTo(farIn.sx, horY);
      ctx.stroke();
    }

    // Draw each Y-branching road lane
    const lanes = map.lanes;
    const steps = 18;
    for (let li = 0; li < lanes.length; li++) {
      const lane = lanes[li];
      const isSelected = li === activeLaneIdx;
      const roadHalf = lanes.length === 3 ? 0.16 : 0.21;

      // Road polygon from z=0 to z=1
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const z = s / steps;
        const lx = getLaneX(lane, z);
        const p = project(lx - roadHalf, z, w, h);
        if (s === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      for (let s = steps; s >= 0; s--) {
        const z = s / steps;
        const lx = getLaneX(lane, z);
        const p = project(lx + roadHalf, z, w, h);
        ctx.lineTo(p.sx, p.sy);
      }
      ctx.closePath();

      ctx.fillStyle = c.road;
      ctx.fill();
      ctx.strokeStyle = isSelected ? c.accent : c.roadEdge + '88';
      ctx.lineWidth = isSelected ? 2.4 : 1.3;
      ctx.stroke();

      // Active lane animated march chevrons
      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = c.accent;
        for (let k = 0; k < 5; k++) {
          const z = ((k * 0.2 + time * 0.22) % 0.92) + 0.04;
          const lx = getLaneX(lane, z);
          const p = project(lx, z, w, h);
          const cw = 13 * p.scale;
          const ch = 6 * p.scale;
          ctx.globalAlpha = 0.25 + 0.35 * (1 - z);
          ctx.lineWidth = Math.max(1.2, 2.2 * p.scale);
          ctx.beginPath();
          ctx.moveTo(p.sx - cw, p.sy + ch);
          ctx.lineTo(p.sx, p.sy - ch);
          ctx.lineTo(p.sx + cw, p.sy + ch);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Horizon atmospheric fog strip
    const fog = ctx.createLinearGradient(0, horY - 12, 0, horY + h * 0.14);
    fog.addColorStop(0, c.fog);
    fog.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, horY - 12, w, h * 0.16);

    // Enemy Castle Gate Archway at z = 0.98
    const gate = project(0, 0.98, w, h);
    const gw = 98 * gate.scale;
    const gh = 86 * gate.scale;
    ctx.save();
    ctx.fillStyle = '#14131c';
    ctx.strokeStyle = c.roadEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gate.sx - gw, gate.sy);
    ctx.lineTo(gate.sx - gw, gate.sy - gh * 0.65);
    ctx.quadraticCurveTo(gate.sx, gate.sy - gh * 1.25, gate.sx + gw, gate.sy - gh * 0.65);
    ctx.lineTo(gate.sx + gw, gate.sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner crimson portal glow
    const pg = ctx.createRadialGradient(gate.sx, gate.sy - gh * 0.35, 2, gate.sx, gate.sy - gh * 0.35, gw * 0.75);
    pg.addColorStop(0, '#c82a34aa');
    pg.addColorStop(1, '#12080d00');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(gate.sx, gate.sy - gh * 0.28, gw * 0.66, gh * 0.45, 0, Math.PI, 0, false);
    ctx.lineTo(gate.sx + gw * 0.66, gate.sy);
    ctx.lineTo(gate.sx - gw * 0.66, gate.sy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Player Sunflower Nest Barricade at z = 0.02
    const nest = project(0, 0.01, w, h);
    ctx.save();
    ctx.fillStyle = '#241e1a';
    ctx.strokeStyle = '#735737';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(nest.sx, nest.sy + 14, w * 0.36, 18, 0, Math.PI, 0, false);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTorch(ctx, x, z, w, h, time, accent) {
    const p = project(x, z, w, h);
    const s = p.scale;
    const flick = Math.sin(time * 13 + x * 9 + z * 11) * 0.14;

    // Warm torchlight pool on ground
    const r = (54 + flick * 18) * s;
    const light = ctx.createRadialGradient(p.sx, p.sy - 20 * s, 2, p.sx, p.sy - 10 * s, r);
    light.addColorStop(0, 'rgba(255, 196, 92, 0.34)');
    light.addColorStop(0.55, 'rgba(226, 118, 36, 0.12)');
    light.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy - 12 * s, r, 0, Math.PI * 2);
    ctx.fill();

    // Iron brazier post
    ctx.fillStyle = '#1b1d26';
    ctx.fillRect(p.sx - 2.5 * s, p.sy - 26 * s, 5 * s, 26 * s);
    ctx.fillStyle = '#383d4f';
    ctx.beginPath();
    ctx.moveTo(p.sx - 7 * s, p.sy - 26 * s);
    ctx.lineTo(p.sx + 7 * s, p.sy - 26 * s);
    ctx.lineTo(p.sx + 4 * s, p.sy - 20 * s);
    ctx.lineTo(p.sx - 4 * s, p.sy - 20 * s);
    ctx.closePath();
    ctx.fill();

    // Flame
    ctx.fillStyle = accent || '#ff8b2b';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy - (31 + flick * 8) * s, 5 * s, (8 + flick * 5) * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff0a6';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy - (29 + flick * 5) * s, 2.6 * s, 4.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ========================================================================
  // 64BIT SHADED CHARACTER MODELS (Allies Back-View / Enemies Front-View)
  // ========================================================================
  function drawShadow(ctx, sx, sy, rx, ry) {
    ctx.fillStyle = 'rgba(4, 5, 10, 0.56)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHpBar(ctx, sx, sy, width, ratio, isAlly) {
    if (ratio >= 0.995) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = 'rgba(10, 11, 16, 0.85)';
    ctx.fillRect(sx - width * 0.5 - 1, sy - 1, width + 2, 5);
    ctx.fillStyle = isAlly ? '#5bd18f' : '#e34852';
    ctx.fillRect(sx - width * 0.5, sy, width * clamped, 3);
  }

  function drawCustomSprite(ctx, img, sx, sy, baseSize, hop, hitFlash) {
    const h = baseSize;
    const aspect = img.width && img.height ? img.width / img.height : 1;
    const w = h * aspect;
    ctx.save();
    ctx.translate(sx, sy - hop);
    if (hitFlash > 0) ctx.filter = 'brightness(2.2)';
    ctx.drawImage(img, -w * 0.5, -h, w, h);
    ctx.restore();
  }

  // Back-facing Hamster Soldier (chubby back, ears, tail, iron cap, seed pouch)
  function drawHamster(ctx, sx, sy, s, phase, hitFlash, customImg) {
    const hop = Math.abs(Math.sin(phase * 9)) * 4.5 * s;
    drawShadow(ctx, sx, sy, 10 * s, 4.2 * s);
    if (customImg) {
      drawCustomSprite(ctx, customImg, sx, sy, 28 * s, hop, hitFlash);
      return;
    }

    ctx.save();
    ctx.translate(sx, sy - hop);
    const bodyCol = hitFlash > 0 ? '#ffffff' : '#d69755';
    const shadeCol = hitFlash > 0 ? '#ffe5cc' : '#9c632d';
    const creamCol = hitFlash > 0 ? '#ffffff' : '#f2dfc0';

    // Tiny spear pointing forward/up-right
    ctx.strokeStyle = '#6e4f34';
    ctx.lineWidth = Math.max(1.2, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(8 * s, -4 * s);
    ctx.lineTo(13 * s, -22 * s);
    ctx.stroke();
    ctx.fillStyle = '#cfd8e6';
    ctx.beginPath();
    ctx.moveTo(13 * s, -26 * s);
    ctx.lineTo(10.5 * s, -19 * s);
    ctx.lineTo(15.5 * s, -19 * s);
    ctx.closePath();
    ctx.fill();

    // Round body (back view)
    const g = ctx.createRadialGradient(-3 * s, -13 * s, 2 * s, 0, -10 * s, 13 * s);
    g.addColorStop(0, bodyCol);
    g.addColorStop(1, shadeCol);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -10 * s, 10.5 * s, 10.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cream stripe on back & cute stub tail
    ctx.fillStyle = creamCol;
    ctx.beginPath();
    ctx.ellipse(0, -8 * s, 4.5 * s, 6.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -3.5 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();

    // Round ears
    ctx.fillStyle = shadeCol;
    ctx.beginPath();
    ctx.arc(-6.5 * s, -19 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.arc(6.5 * s, -19 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();

    // Forged iron mini-helmet
    ctx.fillStyle = '#474f63';
    ctx.beginPath();
    ctx.arc(0, -17.5 * s, 7.6 * s, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7e89a3';
    ctx.fillRect(-5 * s, -19.5 * s, 4 * s, 1.8 * s);

    // Sunflower seed backpack on back
    ctx.fillStyle = '#25262e';
    ctx.beginPath();
    ctx.ellipse(-4.5 * s, -10 * s, 2.8 * s, 4.2 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8dfc9';
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.stroke();

    ctx.restore();
  }

  // Immovable Hero Capybara (Back/3-Quarter view with 11 Skin Variants)
  function drawCapybaraHero(ctx, sx, sy, s, skin, time, radiusPx, holding, customImg) {
    const pal = skin.palette;
    const breath = Math.sin(time * 2.8) * 1.4 * s;

    // Ground aura ring
    ctx.save();
    ctx.strokeStyle = pal.aura + (holding ? 'cc' : '66');
    ctx.lineWidth = holding ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, radiusPx, radiusPx * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();

    const auraFill = ctx.createRadialGradient(sx, sy + 2, 4, sx, sy + 2, radiusPx);
    auraFill.addColorStop(0, pal.aura + (holding ? '38' : '1a'));
    auraFill.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraFill;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, radiusPx, radiusPx * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawShadow(ctx, sx, sy, 22 * s, 9 * s);

    if (customImg) {
      drawCustomSprite(ctx, customImg, sx, sy, 64 * s, breath * 0.5, 0);
      return;
    }

    ctx.save();
    ctx.translate(sx, sy - breath);

    // Heroic Cape flowing down back
    ctx.fillStyle = pal.cloak;
    ctx.beginPath();
    ctx.moveTo(-16 * s, -34 * s);
    ctx.lineTo(16 * s, -34 * s);
    ctx.lineTo(22 * s, -4 * s);
    ctx.quadraticCurveTo(0, 1 * s, -22 * s, -4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = Math.max(1.2, 2.2 * s);
    ctx.stroke();

    // Heavy rectangular-round Capybara body
    const bg = ctx.createLinearGradient(-16 * s, -46 * s, 16 * s, -8 * s);
    bg.addColorStop(0, pal.fur);
    bg.addColorStop(1, pal.furDark);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-16 * s, -44 * s, 32 * s, 34 * s, 12 * s);
    ctx.fill();

    // Broad calm head (back/3-quarter view)
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.roundRect(-13 * s, -59 * s, 26 * s, 21 * s, 9 * s);
    ctx.fill();

    // Small rounded ears
    ctx.fillStyle = pal.furDark;
    ctx.beginPath();
    ctx.ellipse(-10 * s, -57 * s, 4 * s, 4.5 * s, -0.3, 0, Math.PI * 2);
    ctx.ellipse(10 * s, -57 * s, 4 * s, 4.5 * s, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Skin-specific crest / prop
    if (pal.prop === 'crown') {
      ctx.fillStyle = '#ffd65c';
      ctx.beginPath();
      ctx.moveTo(-8 * s, -58 * s);
      ctx.lineTo(-6 * s, -67 * s);
      ctx.lineTo(0, -61 * s);
      ctx.lineTo(6 * s, -67 * s);
      ctx.lineTo(8 * s, -58 * s);
      ctx.closePath();
      ctx.fill();
    } else if (pal.prop === 'halo' || pal.prop === 'eclipse') {
      ctx.strokeStyle = pal.aura;
      ctx.lineWidth = Math.max(1.5, 2.5 * s);
      ctx.beginPath();
      ctx.arc(0, -68 * s, 10 * s, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pal.prop === 'bucket') {
      // Classic onsen yuzu / wooden tub cap
      ctx.fillStyle = '#c48f47';
      ctx.fillRect(-7 * s, -66 * s, 14 * s, 8 * s);
      ctx.fillStyle = '#f5d24c';
      ctx.beginPath();
      ctx.arc(0, -68 * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (pal.prop === 'lantern') {
      ctx.fillStyle = '#ffcb52';
      ctx.beginPath();
      ctx.arc(20 * s, -36 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (pal.prop === 'greatsword' || pal.prop === 'halberd') {
      ctx.strokeStyle = '#d8dfeb';
      ctx.lineWidth = Math.max(2, 3.2 * s);
      ctx.beginPath();
      ctx.moveTo(15 * s, -12 * s);
      ctx.lineTo(22 * s, -64 * s);
      ctx.stroke();
    } else {
      // Forged tower shield on left flank
      ctx.fillStyle = '#313747';
      ctx.strokeStyle = pal.trim;
      ctx.lineWidth = Math.max(1.4, 2 * s);
      ctx.beginPath();
      ctx.roundRect(-24 * s, -42 * s, 12 * s, 26 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
    }

    // Immovable golden yuzu emblem on cape center
    ctx.fillStyle = pal.trim;
    ctx.beginPath();
    ctx.arc(0, -22 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Front-facing Enemies (Snake, Crow, Whitecat, Hydra, Blade-Wing Eagle, Nyaara)
  function drawEnemy(ctx, e, sx, sy, s, time, customImg) {
    const hop = Math.abs(Math.sin(time * 7 + e.id)) * 3.5 * s;
    const size = e.size * s;
    drawShadow(ctx, sx, sy, 13 * size, 5.2 * size);

    if (customImg) {
      drawCustomSprite(ctx, customImg, sx, sy, 36 * size, hop, e.hitFlash);
      drawHpBar(ctx, sx, sy - 40 * size - hop, 28 * size, e.hp / e.maxHp, false);
      return;
    }

    ctx.save();
    ctx.translate(sx, sy - hop);
    const fl = e.hitFlash > 0;

    if (e.type === 'snake') {
      // Coiled Dark Serpent
      ctx.strokeStyle = fl ? '#ffffff' : '#2d6e4c';
      ctx.lineWidth = 7 * size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10 * size, -4 * size);
      ctx.bezierCurveTo(-12 * size, -15 * size, 12 * size, -15 * size, 0, -25 * size);
      ctx.stroke();

      ctx.fillStyle = fl ? '#ffffff' : '#3ea36d';
      ctx.beginPath();
      ctx.ellipse(0, -26 * size, 8.5 * size, 6.5 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glowing yellow eyes & crimson forked tongue
      ctx.fillStyle = '#ffe35c';
      ctx.fillRect(-4.5 * size, -28 * size, 2.8 * size, 2.8 * size);
      ctx.fillRect(1.7 * size, -28 * size, 2.8 * size, 2.8 * size);
      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = 1.6 * size;
      ctx.beginPath();
      ctx.moveTo(0, -21 * size);
      ctx.lineTo(0, -16 * size);
      ctx.stroke();

    } else if (e.type === 'crow') {
      // Hooded Sniper Crow
      const flap = Math.sin(time * 14 + e.id) * 5 * size;
      ctx.fillStyle = fl ? '#ffffff' : '#1b1d29';
      ctx.beginPath();
      ctx.ellipse(0, -22 * size, 9 * size, 11 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      // Wings
      ctx.beginPath();
      ctx.moveTo(-8 * size, -24 * size);
      ctx.lineTo(-20 * size, -28 * size + flap);
      ctx.lineTo(-10 * size, -14 * size);
      ctx.moveTo(8 * size, -24 * size);
      ctx.lineTo(20 * size, -28 * size + flap);
      ctx.lineTo(10 * size, -14 * size);
      ctx.fill();
      // Sharp gold beak & red sniper eye
      ctx.fillStyle = '#d9a441';
      ctx.beginPath();
      ctx.moveTo(-2.5 * size, -22 * size);
      ctx.lineTo(2.5 * size, -22 * size);
      ctx.lineTo(0, -15 * size);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff4b55';
      ctx.fillRect(-5 * size, -26 * size, 2.6 * size, 2.6 * size);
      ctx.fillRect(2.4 * size, -26 * size, 2.6 * size, 2.6 * size);

    } else if (e.type === 'whitecat') {
      // Arcane White Mage Cat
      ctx.fillStyle = fl ? '#ffffff' : '#3a2d5c';
      ctx.beginPath();
      ctx.moveTo(-11 * size, -3 * size);
      ctx.lineTo(11 * size, -3 * size);
      ctx.lineTo(7 * size, -22 * size);
      ctx.lineTo(-7 * size, -22 * size);
      ctx.closePath();
      ctx.fill();
      // White head + ears
      ctx.fillStyle = fl ? '#ffffff' : '#eceaf2';
      ctx.beginPath();
      ctx.arc(0, -24 * size, 8 * size, 0, Math.PI * 2);
      ctx.fill();
      // Witch hat
      ctx.fillStyle = '#251c40';
      ctx.beginPath();
      ctx.moveTo(-12 * size, -29 * size);
      ctx.lineTo(12 * size, -29 * size);
      ctx.lineTo(0, -44 * size);
      ctx.closePath();
      ctx.fill();
      // Violet eyes + floating orb
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(-4.2 * size, -25 * size, 2.5 * size, 2.8 * size);
      ctx.fillRect(1.7 * size, -25 * size, 2.5 * size, 2.8 * size);
      const orbY = -22 * size + Math.sin(time * 8 + e.id) * 3 * size;
      ctx.fillStyle = '#c490ff';
      ctx.beginPath();
      ctx.arc(13 * size, orbY, 4 * size, 0, Math.PI * 2);
      ctx.fill();

    } else if (e.type === 'hydra') {
      // Midboss 1: Twin-Headed Venom Serpent King
      ctx.fillStyle = fl ? '#ffffff' : '#283d2e';
      ctx.beginPath();
      ctx.ellipse(0, -14 * size, 17 * size, 12 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      // Two necks & heads
      for (const side of [-1, 1]) {
        ctx.strokeStyle = fl ? '#ffffff' : '#356b48';
        ctx.lineWidth = 6 * size;
        ctx.beginPath();
        ctx.moveTo(side * 6 * size, -16 * size);
        ctx.quadraticCurveTo(side * 15 * size, -26 * size, side * 10 * size, -34 * size);
        ctx.stroke();

        ctx.fillStyle = fl ? '#ffffff' : '#4fa364';
        ctx.beginPath();
        ctx.ellipse(side * 10 * size, -36 * size, 7.5 * size, 6 * size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d9ff42';
        ctx.fillRect((side * 10 - 3) * size, -37 * size, 2.4 * size, 2.4 * size);
        ctx.fillRect((side * 10 + 1) * size, -37 * size, 2.4 * size, 2.4 * size);
      }
      // Crown jewel
      ctx.fillStyle = '#a8e63c';
      ctx.beginPath();
      ctx.arc(0, -24 * size, 3.6 * size, 0, Math.PI * 2);
      ctx.fill();

    } else if (e.type === 'eagle') {
      // Midboss 2: Blade-Wing Great Eagle (one wing raised near mouth/beak)
      ctx.fillStyle = fl ? '#ffffff' : '#2f2936';
      ctx.beginPath();
      ctx.ellipse(0, -22 * size, 12 * size, 16 * size, 0, 0, Math.PI * 2);
      ctx.fill();

      // Right spread blade wing
      ctx.fillStyle = '#c4d0e0';
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.moveTo(8 * size, (-28 + b * 5) * size);
        ctx.lineTo((26 - b * 2) * size, (-34 + b * 7) * size);
        ctx.lineTo(10 * size, (-22 + b * 5) * size);
        ctx.closePath();
        ctx.fill();
      }
      // Left knife wing gracefully raised near beak/mouth
      ctx.fillStyle = '#dce6f2';
      ctx.beginPath();
      ctx.moveTo(-14 * size, -20 * size);
      ctx.lineTo(-2 * size, -32 * size);
      ctx.lineTo(-6 * size, -24 * size);
      ctx.lineTo(-18 * size, -12 * size);
      ctx.closePath();
      ctx.fill();

      // Fierce Eagle Head + Golden Beak
      ctx.fillStyle = fl ? '#ffffff' : '#e8e2d5';
      ctx.beginPath();
      ctx.arc(0, -37 * size, 8.5 * size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e5a93c';
      ctx.beginPath();
      ctx.moveTo(-3 * size, -35 * size);
      ctx.lineTo(3 * size, -35 * size);
      ctx.lineTo(0, -28 * size);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff424e';
      ctx.fillRect(-5 * size, -39 * size, 3 * size, 2.2 * size);
      ctx.fillRect(2 * size, -39 * size, 3 * size, 2.2 * size);

    } else if (e.type === 'nyaara') {
      // Final Boss: Demon Black Cat NYAARA (Front-facing crown, crimson cape, twin flames)
      const hover = Math.sin(time * 4.5) * 3 * size;
      ctx.translate(0, hover);

      // Twin floating flames
      for (const side of [-1, 1]) {
        const fy = -26 * size + Math.sin(time * 9 + side) * 3 * size;
        ctx.fillStyle = '#ff6a1a';
        ctx.beginPath();
        ctx.ellipse(side * 22 * size, fy, 5 * size, 8 * size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe57a';
        ctx.beginPath();
        ctx.ellipse(side * 22 * size, fy + 1.5 * size, 2.6 * size, 4.4 * size, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crimson Demon Cape
      ctx.fillStyle = fl ? '#ffffff' : '#8f1922';
      ctx.beginPath();
      ctx.moveTo(-14 * size, -22 * size);
      ctx.lineTo(14 * size, -22 * size);
      ctx.lineTo(22 * size, -2 * size);
      ctx.lineTo(-22 * size, -2 * size);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e8b343';
      ctx.lineWidth = Math.max(1.2, 1.8 * size);
      ctx.stroke();

      // Round Black Cat Body & Head
      ctx.fillStyle = fl ? '#ffffff' : '#181820';
      ctx.beginPath();
      ctx.ellipse(0, -13 * size, 13 * size, 11 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -28 * size, 13.5 * size, 11 * size, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pointed Cat Ears
      ctx.beginPath();
      ctx.moveTo(-12 * size, -34 * size);
      ctx.lineTo(-13 * size, -45 * size);
      ctx.lineTo(-4 * size, -37 * size);
      ctx.moveTo(12 * size, -34 * size);
      ctx.lineTo(13 * size, -45 * size);
      ctx.lineTo(4 * size, -37 * size);
      ctx.fill();

      // Jagged Gold Crown
      ctx.fillStyle = '#f2be44';
      ctx.beginPath();
      ctx.moveTo(-7.5 * size, -38 * size);
      ctx.lineTo(-6 * size, -47 * size);
      ctx.lineTo(-2.5 * size, -41 * size);
      ctx.lineTo(0, -49 * size);
      ctx.lineTo(2.5 * size, -41 * size);
      ctx.lineTo(6 * size, -47 * size);
      ctx.lineTo(7.5 * size, -38 * size);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d62839';
      ctx.fillRect(-1.5 * size, -43 * size, 3 * size, 3 * size);

      // Glowing Amber Eyes & Mischievous Grin
      ctx.fillStyle = '#ffb82e';
      ctx.beginPath();
      ctx.ellipse(-5.2 * size, -28 * size, 3.6 * size, 2.5 * size, 0.15, 0, Math.PI * 2);
      ctx.ellipse(5.2 * size, -28 * size, 3.6 * size, 2.5 * size, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#120d14';
      ctx.fillRect(-5.6 * size, -30 * size, 1.4 * size, 4 * size);
      ctx.fillRect(4.2 * size, -30 * size, 1.4 * size, 4 * size);

      // Skull Clasp
      ctx.fillStyle = '#e8dfd1';
      ctx.beginPath();
      ctx.arc(0, -20 * size, 2.4 * size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    drawHpBar(ctx, sx, sy - (e.type === 'nyaara' ? 56 : 42) * size - hop, (e.type === 'nyaara' ? 52 : 28) * size, e.hp / e.maxHp, false);
  }

  // ========================================================================
  // BRAWL DUST CLOUDS ("砂煙ぽこぽこ乱戦") & COUNTDOWN NUMBERS
  // ========================================================================
  function drawBrawlCloud(ctx, cloud, w, h, time) {
    const p = project(cloud.x, cloud.z, w, h);
    const s = p.scale;
    const baseR = (20 + Math.min(18, cloud.intensity * 3)) * s;

    ctx.save();
    ctx.translate(p.sx, p.sy - 14 * s);

    // Popping overlapping dust puffs ("ぽこぽこ")
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + time * 2.2;
      const pulse = 0.78 + Math.sin(time * 12 + i * 1.9) * 0.25;
      const px = Math.cos(ang) * baseR * 0.56;
      const py = Math.sin(ang) * baseR * 0.36;
      const r = baseR * 0.52 * pulse;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(214, 198, 174, 0.76)' : 'rgba(168, 152, 132, 0.72)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Impact comic spark bursts inside dust
    ctx.strokeStyle = '#ffdf85';
    ctx.lineWidth = Math.max(1.2, 2 * s);
    for (let k = 0; k < 3; k++) {
      const a = time * 15 + k * 2.1;
      const rx = Math.cos(a) * baseR * 0.7;
      const ry = Math.sin(a) * baseR * 0.45;
      ctx.beginPath();
      ctx.moveTo(rx - 4 * s, ry);
      ctx.lineTo(rx + 4 * s, ry);
      ctx.moveTo(rx, ry - 4 * s);
      ctx.lineTo(rx, ry + 4 * s);
      ctx.stroke();
    }

    // Clear numeric duel counter pill above brawl (Ally vs Foe decreasing UI)
    const pillY = -baseR - 10 * s;
    const fontSize = Math.max(11, Math.round(13 * s));
    ctx.font = `700 ${fontSize}px "Oswald", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const label = `${cloud.allyCount} vs ${cloud.foeCount}`;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(14, 16, 23, 0.88)';
    ctx.strokeStyle = '#d9a032';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-tw * 0.5, pillY - fontSize * 0.65, tw, fontSize * 1.3, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe599';
    ctx.fillText(label, 0, pillY);
    ctx.restore();
  }

  // ========================================================================
  // ENVIRONMENTAL PARTICLES (All 20 Maps)
  // ========================================================================
  function drawEnvironment(ctx, w, h, map, time) {
    const env = map.env;
    const accent = map.colors.accent;
    ctx.save();

    if (env === 'rain') {
      ctx.strokeStyle = 'rgba(165, 210, 245, 0.32)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 38; i++) {
        const rx = ((hash01(i) * w + time * 110) % (w + 40)) - 20;
        const ry = ((hash01(i + 50) * h + time * 520) % (h + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 20);
        ctx.stroke();
      }
    } else if (env === 'snow' || env === 'ash' || env === 'dust' || env === 'spore' || env === 'petal') {
      const col = env === 'snow' ? 'rgba(230,245,255,0.68)'
        : env === 'petal' ? 'rgba(242,107,130,0.65)'
        : env === 'spore' ? 'rgba(164,230,90,0.55)'
        : 'rgba(218,204,186,0.42)';
      ctx.fillStyle = col;
      for (let i = 0; i < 30; i++) {
        const px = (hash01(i) * w + Math.sin(time * 1.4 + i) * 26 + w) % w;
        const py = (hash01(i + 30) * h + time * (env === 'snow' ? 42 : 28)) % h;
        const r = 1.6 + hash01(i + 90) * 2.4;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (env === 'gear') {
      ctx.strokeStyle = 'rgba(229, 170, 70, 0.14)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const gx = w * (0.18 + i * 0.32);
        const gy = h * (0.14 + (i % 2) * 0.06);
        const gr = 24 + i * 8;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(time * (i % 2 === 0 ? 0.5 : -0.4));
        ctx.beginPath();
        ctx.arc(0, 0, gr, 0, Math.PI * 2);
        ctx.stroke();
        for (let t = 0; t < 8; t++) {
          const a = (t / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * gr, Math.sin(a) * gr);
          ctx.lineTo(Math.cos(a) * (gr + 7), Math.sin(a) * (gr + 7));
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (env === 'lightning') {
      const flash = Math.sin(time * 3.7) * Math.sin(time * 11.3);
      if (flash > 0.92) {
        ctx.fillStyle = 'rgba(235, 240, 255, 0.16)';
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      // Rising embers / fireflies / stars / hellfire / torch sparks
      const count = env === 'hellfire' || env === 'magma' ? 34 : 24;
      for (let i = 0; i < count; i++) {
        const px = (hash01(i) * w + Math.sin(time * 2.1 + i) * 18 + w) % w;
        const speed = env === 'firefly' ? 18 : 48;
        const py = h - ((hash01(i + 40) * h + time * speed) % h);
        const alpha = 0.35 + 0.5 * Math.abs(Math.sin(time * 3 + i));
        ctx.fillStyle = accent;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + hash01(i + 77) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // ========================================================================
  // MAIN FRAME RENDERER (Battle & Live Title/Home Diorama)
  // ========================================================================
  function renderFrame(ctx, w, h, state) {
    const time = state.time || 0;
    const map = state.map || DATA.MAPS[0];
    const assets = state.customAssets || {};

    ctx.save();
    // Screen shake on big hits / alerts
    if (state.shake > 0.01) {
      const dx = (Math.random() - 0.5) * state.shake * 10;
      const dy = (Math.random() - 0.5) * state.shake * 10;
      ctx.translate(dx, dy);
    }

    drawSkyAndCastle(ctx, w, h, map, time);
    drawGroundAndRoads(ctx, w, h, map, state.activeLane, time);

    // Hold support rune circle on battlefield
    if (state.holdPos && state.holdPos.active) {
      const hp = project(state.holdPos.x, state.holdPos.z, w, h);
      const hr = 48 * hp.scale;
      ctx.save();
      ctx.strokeStyle = '#fad37d';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(hp.sx, hp.sy, hr, hr * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `700 ${Math.round(11 * hp.scale)}px "Cinzel", serif`;
      ctx.fillStyle = '#ffe599';
      ctx.textAlign = 'center';
      ctx.fillText('HOLD', hp.sx, hp.sy - hr * 0.55);
      ctx.restore();
    }

    // Build Z-sorted render queue (far z=1 -> near z=0)
    const drawables = [];

    // Flanking torches
    const torchZs = [0.22, 0.54, 0.84];
    for (let i = 0; i < torchZs.length; i++) {
      const tz = torchZs[i];
      drawables.push({ z: tz, kind: 'torch', x: -0.94 });
      drawables.push({ z: tz, kind: 'torch', x: 0.94 });
    }

    // Hero Capybara
    if (state.hero) {
      drawables.push({ z: state.hero.z, kind: 'hero', obj: state.hero });
    }

    // Allied Hamsters
    const allies = state.allies || [];
    for (let i = 0; i < allies.length; i++) {
      drawables.push({ z: allies[i].z, kind: 'ally', obj: allies[i] });
    }

    // Enemies + Boss
    const enemies = state.enemies || [];
    for (let i = 0; i < enemies.length; i++) {
      drawables.push({ z: enemies[i].z, kind: 'enemy', obj: enemies[i] });
    }

    // Brawl dust clouds
    const clouds = state.brawlClouds || [];
    for (let i = 0; i < clouds.length; i++) {
      drawables.push({ z: clouds[i].z - 0.005, kind: 'cloud', obj: clouds[i] });
    }

    drawables.sort((a, b) => b.z - a.z);

    const skin = DATA.getSkin(state.skinId);

    for (let i = 0; i < drawables.length; i++) {
      const item = drawables[i];
      if (item.kind === 'torch') {
        drawTorch(ctx, item.x, item.z, w, h, time, map.colors.accent);
      } else if (item.kind === 'hero') {
        const p = project(item.obj.x, item.obj.z, w, h);
        const radPx = item.obj.radius * w * 0.45 * p.scale;
        drawCapybaraHero(ctx, p.sx, p.sy, p.scale, skin, time, radPx, !!(state.holdPos && state.holdPos.active), assets.hero);
      } else if (item.kind === 'ally') {
        const a = item.obj;
        const p = project(a.x, a.z, w, h);
        drawHamster(ctx, p.sx, p.sy, p.scale, time + a.phase, a.hitFlash, assets.hamster);
        drawHpBar(ctx, p.sx, p.sy - 29 * p.scale, 18 * p.scale, a.hp / a.maxHp, true);
      } else if (item.kind === 'enemy') {
        const e = item.obj;
        const p = project(e.x, e.z, w, h);
        drawEnemy(ctx, e, p.sx, p.sy, p.scale, time, assets[e.type]);
      } else if (item.kind === 'cloud') {
        drawBrawlCloud(ctx, item.obj, w, h, time);
      }
    }

    // Projectiles
    const projs = state.projectiles || [];
    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      const p = project(pr.x, pr.z, w, h);
      ctx.save();
      ctx.fillStyle = pr.color || '#ff6b4a';
      ctx.shadowColor = pr.color || '#ff6b4a';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy - 14 * p.scale, (pr.radius || 4.5) * p.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Tap / Shockwave ripples
    const rings = state.rings || [];
    for (let i = 0; i < rings.length; i++) {
      const rg = rings[i];
      const p = project(rg.x, rg.z, w, h);
      const prog = 1 - rg.life / rg.maxLife;
      const rr = (12 + prog * (rg.maxR || 56)) * p.scale;
      ctx.save();
      ctx.strokeStyle = rg.color || '#fad37d';
      ctx.globalAlpha = Math.max(0, 1 - prog);
      ctx.lineWidth = Math.max(1.2, 3 * (1 - prog));
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, rr, rr * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Environmental FX overlay
    drawEnvironment(ctx, w, h, map, time);

    // Floating Damage / Labels / Hiragana Shouts
    const texts = state.floats || [];
    for (let i = 0; i < texts.length; i++) {
      const f = texts[i];
      const p = project(f.x, f.z, w, h);
      const alpha = Math.min(1, f.life / 0.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (f.kind === 'shout') {
        ctx.font = `700 ${Math.max(11, Math.round(12 * p.scale))}px "Shippori Mincho", serif`;
      } else if (f.kind === 'tag') {
        ctx.font = `900 ${Math.max(12, Math.round(14 * p.scale))}px "Cinzel", serif`;
      } else {
        ctx.font = `700 ${Math.max(13, Math.round((f.crit ? 19 : 14) * p.scale))}px "Oswald", sans-serif`;
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(8, 9, 14, 0.9)';
      const drawY = p.sy - (28 + f.rise) * p.scale;
      ctx.strokeText(f.text, p.sx, drawY);
      ctx.fillStyle = f.color || '#fff4d6';
      ctx.fillText(f.text, p.sx, drawY);
      ctx.restore();
    }

    // Swipe trail indicator
    if (state.swipeTrail && state.swipeTrail.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 211, 125, 0.72)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < state.swipeTrail.length; i++) {
        const pt = state.swipeTrail[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // Generate crisp preview thumbnails for the Assets modal
  function generateDefaultThumb(key, skinId) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0e1017';
    ctx.fillRect(0, 0, 64, 64);

    if (key === 'hamster') {
      drawHamster(ctx, 32, 54, 1.5, 0, 0, null);
    } else if (key === 'hero') {
      drawCapybaraHero(ctx, 32, 58, 0.72, DATA.getSkin(skinId || 'default'), 0, 18, false, null);
    } else {
      const def = DATA.ENEMIES[key] || DATA.ENEMIES.snake;
      const sc = key === 'nyaara' ? 0.56 : (def.size > 1.4 ? 0.65 : 1.15);
      drawEnemy(ctx, { type: key, id: 1, size: def.size, hp: 100, maxHp: 100, hitFlash: 0 }, 32, 56, sc, 0, null);
    }
    return c.toDataURL('image/png');
  }

  return {
    project,
    unproject,
    getLaneX,
    renderFrame,
    generateDefaultThumb
  };
})();