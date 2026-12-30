/* ==========================================================================
   HAMOBBING — 64bit 3D Perspective Renderer (Wheel / 6 Towers / Gates / VFX)
   Depends on : window.HAM_DATA
   Exports    : window.HAM_RENDER
   Text Policy: English + Hiragana only on Canvas
   ========================================================================== */

window.HAM_RENDER = (() => {
  'use strict';

  const DATA = window.HAM_DATA;

  // Perspective camera constants (z = 0 near/bottom, z = 1 far/horizon)
  const CAM = {
    horizonRatio: 0.20,
    nearRatio: 0.80,
    nearHalfWidth: 0.46,
    farHalfWidth: 0.19,
    nearScale: 1.24,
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

  function getLaneX(lane, z) {
    const u = Math.max(0, Math.min(1, z));
    const inv = 1 - u;
    return inv * inv * lane[0] + 2 * inv * u * lane[1] + u * u * lane[2];
  }

  function hash01(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // ========================================================================
  // BACKGROUND, 3D GROUND, ROADS & COPPER POWER GRID
  // ========================================================================
  function drawSkyAndCastle(ctx, w, h, map, time) {
    const c = map.colors;
    const horY = h * CAM.horizonRatio;

    const sky = ctx.createLinearGradient(0, 0, 0, horY + 30);
    sky.addColorStop(0, c.skyTop);
    sky.addColorStop(1, c.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horY + 34);

    const glowR = w * 0.44;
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
      ctx.arc(w * 0.76, horY * 0.46, Math.min(w, h) * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Distant Dark Castle Silhouette
    ctx.fillStyle = '#0c0d14';
    ctx.beginPath();
    ctx.moveTo(0, horY + 12);
    ctx.lineTo(0, horY - 34);
    ctx.lineTo(w * 0.14, horY - 34);
    ctx.lineTo(w * 0.14, horY - 58);
    ctx.lineTo(w * 0.22, horY - 72);
    ctx.lineTo(w * 0.28, horY - 58);
    ctx.lineTo(w * 0.28, horY - 40);
    ctx.lineTo(w * 0.37, horY - 40);
    ctx.lineTo(w * 0.37, horY - 78);
    ctx.lineTo(w * 0.50, horY - 96);
    ctx.lineTo(w * 0.63, horY - 78);
    ctx.lineTo(w * 0.63, horY - 40);
    ctx.lineTo(w * 0.72, horY - 40);
    ctx.lineTo(w * 0.72, horY - 58);
    ctx.lineTo(w * 0.78, horY - 72);
    ctx.lineTo(w * 0.86, horY - 58);
    ctx.lineTo(w * 0.86, horY - 34);
    ctx.lineTo(w, horY - 34);
    ctx.lineTo(w, horY + 12);
    ctx.closePath();
    ctx.fill();

    const flick = 0.75 + Math.sin(time * 7.3) * 0.25;
    ctx.fillStyle = c.accent;
    ctx.globalAlpha = 0.55 * flick;
    const winPos = [0.21, 0.44, 0.50, 0.56, 0.79];
    for (let i = 0; i < winPos.length; i++) {
      ctx.fillRect(w * winPos[i] - 3, horY - (i === 2 ? 62 : 46), 6, 10);
    }
    ctx.globalAlpha = 1;
  }

  function drawGroundAndRoads(ctx, w, h, map, activeLaneIdx, time, fever) {
    const c = map.colors;
    const horY = h * CAM.horizonRatio;

    const gGrad = ctx.createLinearGradient(0, horY, 0, h);
    gGrad.addColorStop(0, c.groundFar);
    gGrad.addColorStop(0.55, c.groundNear);
    gGrad.addColorStop(1, '#0c0d13');
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, horY, w, h - horY);

    // 3D Stone Grid
    ctx.save();
    ctx.strokeStyle = fever ? 'rgba(255, 224, 115, 0.11)' : 'rgba(255, 240, 210, 0.055)';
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
      const nearIn = project(side * 0.94, 0, w, h);
      const farIn = project(side * 0.94, 1, w, h);
      const farOut = project(side * 1.18, 1, w, h);

      ctx.fillStyle = '#11121a';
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

    // Y-branching Road Lanes
    const lanes = map.lanes;
    const steps = 18;
    for (let li = 0; li < lanes.length; li++) {
      const lane = lanes[li];
      const isSelected = li === activeLaneIdx;
      const roadHalf = lanes.length === 3 ? 0.145 : 0.19;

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
      ctx.strokeStyle = isSelected ? c.accent : c.roadEdge + '80';
      ctx.lineWidth = isSelected ? 2.2 : 1.2;
      ctx.stroke();

      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = c.accent;
        for (let k = 0; k < 5; k++) {
          const z = ((k * 0.2 + time * 0.24) % 0.90) + 0.05;
          const lx = getLaneX(lane, z);
          const p = project(lx, z, w, h);
          const cw = 11 * p.scale;
          const ch = 5 * p.scale;
          ctx.globalAlpha = 0.22 + 0.34 * (1 - z);
          ctx.lineWidth = Math.max(1.2, 2 * p.scale);
          ctx.beginPath();
          ctx.moveTo(p.sx - cw, p.sy + ch);
          ctx.lineTo(p.sx, p.sy - ch);
          ctx.lineTo(p.sx + cw, p.sy + ch);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Horizon fog
    const fog = ctx.createLinearGradient(0, horY - 12, 0, horY + h * 0.14);
    fog.addColorStop(0, c.fog);
    fog.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, horY - 12, w, h * 0.16);

    // Enemy Castle Gate at z = 0.98
    const gate = project(0, 0.98, w, h);
    const gw = 96 * gate.scale;
    const gh = 84 * gate.scale;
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

    // Player Sunflower Nest Barricade at z = 0.01
    const nest = project(0, 0.01, w, h);
    ctx.save();
    ctx.fillStyle = '#241e1a';
    ctx.strokeStyle = '#735737';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(nest.sx, nest.sy + 14, w * 0.38, 18, 0, Math.PI, 0, false);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Copper power cables from the Hamster Wheel to every built tower
  function drawPowerCables(ctx, w, h, wheel, pedestals, time, turbo) {
    if (!wheel || !pedestals) return;
    const wp = project(wheel.x, wheel.z, w, h);

    ctx.save();
    for (let i = 0; i < pedestals.length; i++) {
      const ped = pedestals[i];
      if (!ped.tower) continue;
      const tp = project(ped.x, ped.z, w, h);
      const rankInfo = DATA.getTowerRankInfo(ped.tower.rank);

      // Base copper conduit along ground
      const midX = (wp.sx + tp.sx) * 0.5 + (ped.x < 0 ? -18 : 18);
      const midY = (wp.sy + tp.sy) * 0.5 + 8;

      ctx.strokeStyle = 'rgba(138, 92, 48, 0.52)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(wp.sx, wp.sy - 4);
      ctx.quadraticCurveTo(midX, midY, tp.sx, tp.sy);
      ctx.stroke();

      // Animated electric pulse bead racing along cable
      const speed = turbo ? 1.8 : 0.9;
      const u = (time * speed + i * 0.27) % 1;
      const inv = 1 - u;
      const bx = inv * inv * wp.sx + 2 * inv * u * midX + u * u * tp.sx;
      const by = inv * inv * (wp.sy - 4) + 2 * inv * u * midY + u * u * tp.sy;

      ctx.fillStyle = turbo ? '#ffe478' : (rankInfo.rank >= 4 ? rankInfo.ring : '#6ce4ff');
      ctx.shadowColor = '#5ce1ff';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(bx, by, turbo ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ========================================================================
  // HAMSTER WHEEL GENERATOR (Self-Base Power Plant)
  // ========================================================================
  function drawHamsterWheel(ctx, wheel, w, h, time) {
    const p = project(wheel.x, wheel.z, w, h);
    const s = p.scale;
    const isTurbo = wheel.turbo > 0;
    const isBoosted = wheel.heroBoost;

    ctx.save();
    ctx.translate(p.sx, p.sy);

    // Electric ground halo
    const glowR = (30 + (isTurbo ? 12 : 0) + (isBoosted ? 6 : 0)) * s;
    const halo = ctx.createRadialGradient(0, -10 * s, 3, 0, -10 * s, glowR);
    halo.addColorStop(0, isTurbo ? 'rgba(255, 224, 102, 0.45)' : 'rgba(92, 225, 255, 0.30)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -10 * s, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Base shadow
    ctx.fillStyle = 'rgba(4, 5, 10, 0.6)';
    ctx.beginPath();
    ctx.ellipse(0, 3 * s, 22 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Forged Iron A-Frame Stand
    ctx.strokeStyle = '#505870';
    ctx.lineWidth = Math.max(2, 3.2 * s);
    ctx.beginPath();
    ctx.moveTo(-14 * s, 2 * s);
    ctx.lineTo(0, -22 * s);
    ctx.lineTo(14 * s, 2 * s);
    ctx.stroke();

    // Dynamo Coil Box on side
    ctx.fillStyle = '#252a38';
    ctx.strokeStyle = isTurbo ? '#ffe073' : '#5ce1ff';
    ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.fillRect(10 * s, -12 * s, 11 * s, 12 * s);
    ctx.strokeRect(10 * s, -12 * s, 11 * s, 12 * s);

    // Spinning Wheel Rim & Spokes
    const r = 19 * s;
    const cy = -21 * s;
    ctx.save();
    ctx.translate(0, cy);
    ctx.rotate(wheel.angle || time * 6);

    ctx.strokeStyle = isTurbo ? '#ffe478' : '#b8945a';
    ctx.lineWidth = Math.max(2, 3 * s);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#707994';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();

    // Tiny Hamster Sprinting Inside Wheel
    const stride = Math.sin((wheel.angle || time * 8) * 3) * 2.5 * s;
    ctx.fillStyle = '#d69755';
    ctx.beginPath();
    ctx.ellipse(0, cy + r * 0.48 - Math.abs(stride) * 0.4, 7.5 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2dfc0';
    ctx.beginPath();
    ctx.arc(-5 * s, cy + r * 0.48, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9c632d';
    ctx.beginPath();
    ctx.arc(4 * s, cy + r * 0.25, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();

    // Electric Sparks when running fast / turbo / hero boosting
    if (isTurbo || isBoosted || wheel.rate >= 10) {
      ctx.strokeStyle = isTurbo ? '#ffe885' : '#7ae9ff';
      ctx.lineWidth = Math.max(1.2, 1.8 * s);
      for (let sp = 0; sp < 3; sp++) {
        const ang = time * 9 + sp * 2.1;
        const sx1 = Math.cos(ang) * (r + 2 * s);
        const sy1 = cy + Math.sin(ang) * (r + 2 * s);
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx1 + Math.cos(ang + 0.4) * 7 * s, sy1 + Math.sin(ang - 0.3) * 7 * s);
        ctx.stroke();
      }
    }

    // Power Rate Badge above wheel
    const rateLabel = isTurbo ? `TURBO +${Math.round(wheel.rate)}W` : `+${Math.round(wheel.rate)}W/s`;
    ctx.font = `700 ${Math.max(10, Math.round(11 * s))}px "Oswald", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.9)';
    ctx.strokeText(rateLabel, 0, cy - r - 8 * s);
    ctx.fillStyle = isTurbo ? '#ffe478' : '#8ef0ff';
    ctx.fillText(rateLabel, 0, cy - r - 8 * s);

    ctx.restore();
  }

  // ========================================================================
  // 6 TOWER PEDESTALS & 5-RANK EVOLVED TOWERS
  // ========================================================================
  function drawPedestalAndTower(ctx, ped, w, h, time, selectedId, rankCap, dancingPedId) {
    const p = project(ped.x, ped.z, w, h);
    const s = p.scale;
    const isSel = ped.id === selectedId;
    const isDancing = ped.id === dancingPedId;

    ctx.save();
    ctx.translate(p.sx, p.sy);

    // Range preview ring when selected or dancing
    if (ped.tower && (isSel || isDancing)) {
      const def = DATA.TOWERS[ped.tower.type];
      const rankInfo = DATA.getTowerRankInfo(ped.tower.rank);
      const radPx = def.range * w * 0.44 * s;
      ctx.strokeStyle = rankInfo.ring + 'aa';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 0, radPx, radPx * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Empty Ancient Stump / Iron Socket Pedestal
    if (!ped.tower) {
      drawShadow(ctx, 0, 2 * s, 16 * s, 7 * s);
      ctx.fillStyle = isSel ? '#4f3e26' : '#2e2620';
      ctx.strokeStyle = isSel ? '#fad37d' : '#73604a';
      ctx.lineWidth = isSel ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.ellipse(0, -2 * s, 15 * s, 7.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner wood rings / build plus sign
      ctx.strokeStyle = isSel ? '#ffe7a3' : 'rgba(226, 164, 59, 0.55)';
      ctx.lineWidth = Math.max(1.4, 2 * s);
      ctx.beginPath();
      ctx.moveTo(-5 * s, -2 * s);
      ctx.lineTo(5 * s, -2 * s);
      ctx.moveTo(0, -6 * s);
      ctx.lineTo(0, 2 * s);
      ctx.stroke();

      ctx.restore();
      return;
    }

    // Built Tower
    const t = ped.tower;
    const def = DATA.TOWERS[t.type];
    const rInfo = DATA.getTowerRankInfo(t.rank);
    const pulse = Math.sin(time * 5 + ped.id) * 1.2 * s;
    const recoil = (t.fireAnim || 0) * 4 * s;

    // Ground Rank Ring
    drawShadow(ctx, 0, 3 * s, 18 * s, 8 * s);
    ctx.strokeStyle = rInfo.ring;
    ctx.lineWidth = isSel ? 2.8 : 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Base Stone Plinth tinted by Rank Color (White -> Green -> Blue -> Purple -> Black)
    ctx.fillStyle = rInfo.color;
    ctx.strokeStyle = rInfo.ring;
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.beginPath();
    ctx.roundRect(-13 * s, -14 * s, 26 * s, 14 * s, 4 * s);
    ctx.fill();
    ctx.stroke();

    // Distinct 64bit Top Structure per Tower Type
    if (t.type === 'drum') {
      // War Drum Tower (たいこやぐら)
      ctx.fillStyle = '#5c341d';
      ctx.fillRect(-10 * s, -30 * s, 20 * s, 17 * s);
      ctx.fillStyle = '#f2dec0';
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.ellipse(0, -23 * s, (9 + recoil * 0.4) * s, (7 + recoil * 0.3) * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Soundwave crest
      ctx.strokeStyle = '#ffb866';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.arc(0, -23 * s, (12 + (time * 18) % 8) * s, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();

    } else if (t.type === 'onsen') {
      // Healing Hot-Spring Bathhouse (おゆどの)
      ctx.fillStyle = '#594230';
      ctx.beginPath();
      ctx.ellipse(0, -16 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5ee8c4';
      ctx.beginPath();
      ctx.ellipse(0, -17 * s, 10.5 * s, 4.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Rising steam wisps
      ctx.strokeStyle = 'rgba(220, 255, 245, 0.72)';
      ctx.lineWidth = 1.8 * s;
      for (let st = -1; st <= 1; st++) {
        const syOff = ((time * 16 + st * 7) % 14) * s;
        ctx.beginPath();
        ctx.moveTo(st * 5 * s, -19 * s - syOff);
        ctx.quadraticCurveTo((st * 5 + 3) * s, -24 * s - syOff, st * 5 * s, -29 * s - syOff);
        ctx.stroke();
      }

    } else if (t.type === 'clone') {
      // Multiplication Torii Gate (ふえのもん)
      ctx.fillStyle = '#99242d';
      ctx.fillRect(-11 * s, -34 * s, 4 * s, 21 * s);
      ctx.fillRect(7 * s, -34 * s, 4 * s, 21 * s);
      ctx.fillStyle = '#f2c74b';
      ctx.fillRect(-15 * s, -36 * s, 30 * s, 4.5 * s);
      ctx.fillRect(-12 * s, -29 * s, 24 * s, 3 * s);
      // Shimmering portal inside gate
      ctx.fillStyle = 'rgba(250, 211, 125, 0.45)';
      ctx.fillRect(-7 * s, -26 * s, 14 * s, 12 * s);

    } else if (t.type === 'arrow') {
      // Rapid Crossbow Turret (れんしゃとう)
      ctx.fillStyle = '#364159';
      ctx.fillRect(-7 * s, -32 * s, 14 * s, 19 * s);
      ctx.strokeStyle = '#9bd4ff';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(-12 * s, -27 * s + recoil);
      ctx.quadraticCurveTo(0, -35 * s + recoil, 12 * s, -27 * s + recoil);
      ctx.stroke();
      ctx.fillStyle = '#e0f4ff';
      ctx.fillRect(-1.5 * s, -38 * s + recoil, 3 * s, 14 * s);

    } else if (t.type === 'cannon') {
      // Heavy Siege Cannon (おおづつ)
      ctx.fillStyle = '#252733';
      ctx.strokeStyle = '#d4636a';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.roundRect(-8 * s, -36 * s + recoil, 16 * s, 24 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8c42';
      ctx.beginPath();
      ctx.ellipse(0, -36 * s + recoil, 6 * s, 3.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();

    } else if (t.type === 'ice') {
      // Frost Crystal Spire (こおりとう)
      ctx.fillStyle = '#7ee6ff';
      ctx.strokeStyle = '#e5fbff';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(0, -42 * s - pulse);
      ctx.lineTo(10 * s, -24 * s);
      ctx.lineTo(0, -13 * s);
      ctx.lineTo(-10 * s, -24 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Rank Pips (1..5 stars/diamonds above tower)
    const pipY = -44 * s;
    const pipGap = 5.4 * s;
    const startX = -((t.rank - 1) * pipGap) * 0.5;
    for (let rk = 0; rk < t.rank; rk++) {
      ctx.fillStyle = rInfo.rank === 5 ? '#ffe073' : rInfo.ring;
      ctx.beginPath();
      ctx.arc(startX + rk * pipGap, pipY, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dance XP Progress Bar (shown when gaining XP or dancing)
    if (t.rank < 5 && (t.xp > 0 || isDancing)) {
      const nextNeed = rInfo.danceXp || 100;
      const locked = t.rank >= rankCap;
      const ratio = Math.max(0, Math.min(1, t.xp / nextNeed));
      const bw = 28 * s;
      const by = 8 * s;
      ctx.fillStyle = 'rgba(10, 12, 18, 0.88)';
      ctx.fillRect(-bw * 0.5 - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = locked ? '#78756e' : '#5ce1ff';
      ctx.fillRect(-bw * 0.5, by, bw * ratio, 4);

      if (locked && isDancing) {
        ctx.font = `700 ${Math.max(9, Math.round(10 * s))}px "Oswald", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff9866';
        ctx.fillText('NEED W', 0, by + 13);
      }
    }

    ctx.restore();
  }

  // ========================================================================
  // ORE-TSUEE GATES (Red -> Blue) & NUMERIC BARRELS
  // ========================================================================
  function drawGate(ctx, g, w, h, time) {
    const p = project(g.x, g.z, w, h);
    const s = p.scale;
    const positive = g.val > 0;
    const gw = 38 * s;
    const gh = 36 * s;

    ctx.save();
    ctx.translate(p.sx, p.sy);

    const flash = g.hitFlash > 0;
    const fillCol = flash
      ? 'rgba(255, 250, 220, 0.72)'
      : (positive ? 'rgba(38, 134, 214, 0.56)' : 'rgba(196, 42, 54, 0.58)');
    const edgeCol = positive ? '#7ce2ff' : '#ff7b82';

    // Iron side posts
    ctx.fillStyle = '#252a38';
    ctx.fillRect(-gw - 3 * s, -gh, 4.5 * s, gh);
    ctx.fillRect(gw - 1.5 * s, -gh, 4.5 * s, gh);

    // Translucent energy barrier
    ctx.fillStyle = fillCol;
    ctx.fillRect(-gw, -gh + 2 * s, gw * 2, gh - 3 * s);
    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = Math.max(1.4, 2.2 * s);
    ctx.strokeRect(-gw, -gh + 2 * s, gw * 2, gh - 3 * s);

    // Subtle shimmer scanline
    const scanY = -gh + 4 * s + ((time * 42 + g.id * 13) % Math.max(6, gh - 6 * s));
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-gw + 2, scanY, gw * 2 - 4, 2);

    // Gate value label
    let text = '';
    if (g.kind === 'add') text = g.val >= 0 ? `+${g.val}` : `${g.val}`;
    else if (g.kind === 'mul') text = g.val > 1 ? `x${g.val}` : (g.val >= 0 ? `+${g.val}` : `${g.val}`);
    else if (g.kind === 'rapid') text = g.val >= 0 ? `ATK+${g.val}` : `ATK${g.val}`;
    else if (g.kind === 'power') text = g.val >= 0 ? `+${g.val}W` : `${g.val}W`;

    ctx.font = `700 ${Math.max(12, Math.round(17 * s))}px "Oswald", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.92)';
    ctx.strokeText(text, 0, -gh * 0.52);
    ctx.fillStyle = positive ? '#e8fbff' : '#ffe3e5';
    ctx.fillText(text, 0, -gh * 0.52);

    ctx.restore();
  }

  function drawBarrel(ctx, br, w, h, time) {
    const p = project(br.x, br.z, w, h);
    const s = p.scale;
    const roll = Math.sin(time * 9 + br.id) * 2 * s;
    drawShadow(ctx, p.sx, p.sy, 16 * s, 6.5 * s);

    ctx.save();
    ctx.translate(p.sx, p.sy - Math.abs(roll));
    const fl = br.hitFlash > 0;

    // Iron-banded barrel body
    ctx.fillStyle = fl ? '#fff2c2' : '#7c4e26';
    ctx.strokeStyle = br.reward.color || '#f5c654';
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.beginPath();
    ctx.roundRect(-14 * s, -28 * s, 28 * s, 26 * s, 7 * s);
    ctx.fill();
    ctx.stroke();

    // Iron hoops
    ctx.fillStyle = '#2d3345';
    ctx.fillRect(-14 * s, -22 * s, 28 * s, 3.2 * s);
    ctx.fillRect(-14 * s, -10 * s, 28 * s, 3.2 * s);

    // Big HP number painted on barrel
    ctx.font = `700 ${Math.max(11, Math.round(14 * s))}px "Oswald", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.95)';
    const hpTxt = `${Math.max(1, Math.ceil(br.hp))}`;
    ctx.strokeText(hpTxt, 0, -15 * s);
    ctx.fillStyle = '#ffe999';
    ctx.fillText(hpTxt, 0, -15 * s);

    // Reward hint tag above barrel
    ctx.font = `700 ${Math.max(9, Math.round(10 * s))}px "Oswald", sans-serif`;
    ctx.strokeText(br.reward.text, 0, -34 * s);
    ctx.fillStyle = br.reward.color;
    ctx.fillText(br.reward.text, 0, -34 * s);

    ctx.restore();
  }

  // ========================================================================
  // DROPPED SUNFLOWER SEEDS & GOLDEN TURBO SEEDS
  // ========================================================================
  function drawDrop(ctx, d, w, h, time) {
    const p = project(d.x, d.z, w, h);
    const s = p.scale;
    const bob = Math.sin(time * 7 + d.id) * 3.5 * s;
    const isGold = d.kind === 'golden';

    ctx.save();
    ctx.translate(p.sx, p.sy - 8 * s - bob);

    if (isGold) {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 14 * s);
      g.addColorStop(0, 'rgba(255, 232, 110, 0.72)');
      g.addColorStop(1, 'rgba(255, 232, 110, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 14 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = isGold ? '#ffdc5c' : '#252630';
    ctx.strokeStyle = isGold ? '#fff8d6' : '#e8dfc9';
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.beginPath();
    ctx.ellipse(0, 0, (isGold ? 5.6 : 4.2) * s, (isGold ? 8 : 6.2) * s, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // ========================================================================
  // TORCHES & CHARACTER MODELS
  // ========================================================================
  function drawTorch(ctx, x, z, w, h, time, accent) {
    const p = project(x, z, w, h);
    const s = p.scale;
    const flick = Math.sin(time * 13 + x * 9 + z * 11) * 0.14;

    const r = (50 + flick * 16) * s;
    const light = ctx.createRadialGradient(p.sx, p.sy - 20 * s, 2, p.sx, p.sy - 10 * s, r);
    light.addColorStop(0, 'rgba(255, 196, 92, 0.30)');
    light.addColorStop(0.55, 'rgba(226, 118, 36, 0.10)');
    light.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy - 12 * s, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1b1d26';
    ctx.fillRect(p.sx - 2.4 * s, p.sy - 24 * s, 4.8 * s, 24 * s);
    ctx.fillStyle = accent || '#ff8b2b';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy - (29 + flick * 7) * s, 4.6 * s, (7.5 + flick * 4) * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff0a6';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy - (27 + flick * 4) * s, 2.4 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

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

  // Back-facing Hamster Soldier (Normal & Giant + Drum/Onsen Buff Aura)
  function drawHamster(ctx, a, sx, sy, baseS, time, customImg) {
    const s = baseS * (a.giant ? 1.55 : 1.0);
    const hop = Math.abs(Math.sin((time + a.phase) * 10)) * 4 * s;
    drawShadow(ctx, sx, sy, 10 * s, 4.2 * s);

    if (a.giant || a.buffed) {
      ctx.save();
      ctx.strokeStyle = a.giant ? '#ffe066' : '#ff9f4d';
      ctx.lineWidth = a.giant ? 2.2 : 1.3;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, 12 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (customImg) {
      drawCustomSprite(ctx, customImg, sx, sy, 28 * s, hop, a.hitFlash);
      return;
    }

    ctx.save();
    ctx.translate(sx, sy - hop);
    const bodyCol = a.hitFlash > 0 ? '#ffffff' : (a.giant ? '#e8a848' : '#d69755');
    const shadeCol = a.hitFlash > 0 ? '#ffe5cc' : (a.giant ? '#a8691e' : '#9c632d');
    const creamCol = a.hitFlash > 0 ? '#ffffff' : '#f2dfc0';

    // Mini seed-blaster / spear on right
    ctx.fillStyle = '#4f5870';
    ctx.fillRect(6.5 * s, -18 * s, 4 * s, 12 * s);
    ctx.fillStyle = '#fad37d';
    ctx.fillRect(7.5 * s, -20 * s, 2 * s, 3 * s);

    // Chubby round body (back view)
    const g = ctx.createRadialGradient(-3 * s, -13 * s, 2 * s, 0, -10 * s, 13 * s);
    g.addColorStop(0, bodyCol);
    g.addColorStop(1, shadeCol);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -10 * s, 10.5 * s, 10.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cream stripe & stub tail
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

    // Forged iron helmet (gold trim if giant)
    ctx.fillStyle = a.giant ? '#8f242b' : '#474f63';
    ctx.beginPath();
    ctx.arc(0, -17.5 * s, 7.6 * s, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = a.giant ? '#ffe073' : '#7e89a3';
    ctx.fillRect(-5 * s, -19.5 * s, 4 * s, 1.8 * s);

    // Sunflower seed pack
    ctx.fillStyle = '#25262e';
    ctx.beginPath();
    ctx.ellipse(-4.5 * s, -10 * s, 2.8 * s, 4.2 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8dfc9';
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.stroke();

    ctx.restore();
  }

  // Movable & Dancing Hero Capybara (11 Skins + Steamy Dance Animation)
  function drawCapybaraHero(ctx, hero, sx, sy, s, skin, time, radiusPx, customImg) {
    const pal = skin.palette;
    const isDancing = !!hero.dancing;
    const isMoving = !!hero.moving;
    const bounce = isDancing
      ? Math.abs(Math.sin(time * 13)) * 7 * s
      : (isMoving ? Math.abs(Math.sin(time * 10)) * 3.5 * s : Math.sin(time * 2.8) * 1.2 * s);
    const wiggle = isDancing ? Math.sin(time * 13) * 0.14 : 0;

    // Ground aura ring
    ctx.save();
    ctx.strokeStyle = isDancing ? '#7eeeff' : pal.aura + '77';
    ctx.lineWidth = isDancing ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, radiusPx, radiusPx * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();

    const auraFill = ctx.createRadialGradient(sx, sy + 2, 4, sx, sy + 2, radiusPx);
    auraFill.addColorStop(0, isDancing ? 'rgba(92, 225, 255, 0.28)' : pal.aura + '1e');
    auraFill.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraFill;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, radiusPx, radiusPx * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawShadow(ctx, sx, sy, 20 * s, 8 * s);

    if (customImg) {
      drawCustomSprite(ctx, customImg, sx, sy, 58 * s, bounce, 0);
    } else {
      ctx.save();
      ctx.translate(sx, sy - bounce);
      ctx.rotate(wiggle);

      // Cape
      ctx.fillStyle = pal.cloak;
      ctx.beginPath();
      ctx.moveTo(-14 * s, -30 * s);
      ctx.lineTo(14 * s, -30 * s);
      ctx.lineTo(19 * s, -3 * s);
      ctx.quadraticCurveTo(0, 1 * s, -19 * s, -3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.trim;
      ctx.lineWidth = Math.max(1.2, 2 * s);
      ctx.stroke();

      // Body
      const bg = ctx.createLinearGradient(-14 * s, -42 * s, 14 * s, -8 * s);
      bg.addColorStop(0, pal.fur);
      bg.addColorStop(1, pal.furDark);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(-14 * s, -40 * s, 28 * s, 30 * s, 10 * s);
      ctx.fill();

      // Head
      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.roundRect(-11.5 * s, -54 * s, 23 * s, 19 * s, 8 * s);
      ctx.fill();

      // Ears
      ctx.fillStyle = pal.furDark;
      ctx.beginPath();
      ctx.ellipse(-9 * s, -52 * s, 3.6 * s, 4 * s, -0.3, 0, Math.PI * 2);
      ctx.ellipse(9 * s, -52 * s, 3.6 * s, 4 * s, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Skin Prop
      if (pal.prop === 'crown') {
        ctx.fillStyle = '#ffd65c';
        ctx.beginPath();
        ctx.moveTo(-7 * s, -53 * s);
        ctx.lineTo(-5 * s, -61 * s);
        ctx.lineTo(0, -56 * s);
        ctx.lineTo(5 * s, -61 * s);
        ctx.lineTo(7 * s, -53 * s);
        ctx.closePath();
        ctx.fill();
      } else if (pal.prop === 'halo' || pal.prop === 'eclipse') {
        ctx.strokeStyle = pal.aura;
        ctx.lineWidth = Math.max(1.5, 2.2 * s);
        ctx.beginPath();
        ctx.arc(0, -62 * s, 9 * s, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pal.prop === 'bucket') {
        ctx.fillStyle = '#c48f47';
        ctx.fillRect(-6 * s, -60 * s, 12 * s, 7 * s);
        ctx.fillStyle = '#f5d24c';
        ctx.beginPath();
        ctx.arc(0, -62 * s, 3.6 * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#313747';
        ctx.strokeStyle = pal.trim;
        ctx.lineWidth = Math.max(1.2, 1.8 * s);
        ctx.beginPath();
        ctx.roundRect(-21 * s, -38 * s, 10 * s, 22 * s, 4 * s);
        ctx.fill();
        ctx.stroke();
      }

      // Emblem on cape
      ctx.fillStyle = pal.trim;
      ctx.beginPath();
      ctx.arc(0, -20 * s, 3.8 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Dance Music Notes & Steam Effects when upgrading a tower or boosting wheel
    if (isDancing) {
      ctx.save();
      ctx.font = `700 ${Math.max(12, Math.round(14 * s))}px "Shippori Mincho", serif`;
      ctx.textAlign = 'center';
      const noteY = sy - 64 * s - ((time * 26) % 16) * s;
      ctx.fillStyle = '#ffe588';
      ctx.fillText('♪', sx - 14 * s, noteY);
      ctx.fillStyle = '#7eeeff';
      ctx.fillText('♪', sx + 14 * s, noteY - 6 * s);
      ctx.restore();
    }
  }

  // Front-facing Enemies (Snake, Crow, Whitecat, Hydra, Blade-Wing Eagle, Nyaara)
  function drawEnemy(ctx, e, sx, sy, s, time, customImg) {
    const frozen = e.freezeTimer > 0;
    const slowed = e.slowTimer > 0 || frozen;
    const hop = frozen ? 0 : Math.abs(Math.sin(time * 7 + e.id)) * 3.5 * s;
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
      ctx.strokeStyle = fl ? '#ffffff' : (slowed ? '#569cb8' : '#2d6e4c');
      ctx.lineWidth = 7 * size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10 * size, -4 * size);
      ctx.bezierCurveTo(-12 * size, -15 * size, 12 * size, -15 * size, 0, -25 * size);
      ctx.stroke();
      ctx.fillStyle = fl ? '#ffffff' : (slowed ? '#82d8f5' : '#3ea36d');
      ctx.beginPath();
      ctx.ellipse(0, -26 * size, 8.5 * size, 6.5 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe35c';
      ctx.fillRect(-4.5 * size, -28 * size, 2.8 * size, 2.8 * size);
      ctx.fillRect(1.7 * size, -28 * size, 2.8 * size, 2.8 * size);

    } else if (e.type === 'crow') {
      const flap = frozen ? 0 : Math.sin(time * 14 + e.id) * 5 * size;
      ctx.fillStyle = fl ? '#ffffff' : (slowed ? '#385470' : '#1b1d29');
      ctx.beginPath();
      ctx.ellipse(0, -22 * size, 9 * size, 11 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8 * size, -24 * size);
      ctx.lineTo(-20 * size, -28 * size + flap);
      ctx.lineTo(-10 * size, -14 * size);
      ctx.moveTo(8 * size, -24 * size);
      ctx.lineTo(20 * size, -28 * size + flap);
      ctx.lineTo(10 * size, -14 * size);
      ctx.fill();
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
      ctx.fillStyle = fl ? '#ffffff' : (slowed ? '#4b688a' : '#3a2d5c');
      ctx.beginPath();
      ctx.moveTo(-11 * size, -3 * size);
      ctx.lineTo(11 * size, -3 * size);
      ctx.lineTo(7 * size, -22 * size);
      ctx.lineTo(-7 * size, -22 * size);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = fl ? '#ffffff' : '#eceaf2';
      ctx.beginPath();
      ctx.arc(0, -24 * size, 8 * size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#251c40';
      ctx.beginPath();
      ctx.moveTo(-12 * size, -29 * size);
      ctx.lineTo(12 * size, -29 * size);
      ctx.lineTo(0, -44 * size);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(-4.2 * size, -25 * size, 2.5 * size, 2.8 * size);
      ctx.fillRect(1.7 * size, -25 * size, 2.5 * size, 2.8 * size);

    } else if (e.type === 'hydra') {
      ctx.fillStyle = fl ? '#ffffff' : '#283d2e';
      ctx.beginPath();
      ctx.ellipse(0, -14 * size, 17 * size, 12 * size, 0, 0, Math.PI * 2);
      ctx.fill();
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

    } else if (e.type === 'eagle') {
      ctx.fillStyle = fl ? '#ffffff' : '#2f2936';
      ctx.beginPath();
      ctx.ellipse(0, -22 * size, 12 * size, 16 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c4d0e0';
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.moveTo(8 * size, (-28 + b * 5) * size);
        ctx.lineTo((26 - b * 2) * size, (-34 + b * 7) * size);
        ctx.lineTo(10 * size, (-22 + b * 5) * size);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#dce6f2';
      ctx.beginPath();
      ctx.moveTo(-14 * size, -20 * size);
      ctx.lineTo(-2 * size, -32 * size);
      ctx.lineTo(-6 * size, -24 * size);
      ctx.lineTo(-18 * size, -12 * size);
      ctx.closePath();
      ctx.fill();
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

    } else if (e.type === 'nyaara') {
      const hover = Math.sin(time * 4.5) * 3 * size;
      ctx.translate(0, hover);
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

      ctx.fillStyle = fl ? '#ffffff' : '#181820';
      ctx.beginPath();
      ctx.ellipse(0, -13 * size, 13 * size, 11 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -28 * size, 13.5 * size, 11 * size, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-12 * size, -34 * size);
      ctx.lineTo(-13 * size, -45 * size);
      ctx.lineTo(-4 * size, -37 * size);
      ctx.moveTo(12 * size, -34 * size);
      ctx.lineTo(13 * size, -45 * size);
      ctx.lineTo(4 * size, -37 * size);
      ctx.fill();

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

      ctx.fillStyle = '#ffb82e';
      ctx.beginPath();
      ctx.ellipse(-5.2 * size, -28 * size, 3.6 * size, 2.5 * size, 0.15, 0, Math.PI * 2);
      ctx.ellipse(5.2 * size, -28 * size, 3.6 * size, 2.5 * size, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#120d14';
      ctx.fillRect(-5.6 * size, -30 * size, 1.4 * size, 4 * size);
      ctx.fillRect(4.2 * size, -30 * size, 1.4 * size, 4 * size);
    }

    if (frozen) {
      ctx.fillStyle = 'rgba(130, 232, 255, 0.36)';
      ctx.strokeStyle = '#c4f6ff';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-13 * size, -36 * size, 26 * size, 34 * size);
      ctx.strokeRect(-13 * size, -36 * size, 26 * size, 34 * size);
    }

    ctx.restore();
    drawHpBar(ctx, sx, sy - (e.type === 'nyaara' ? 56 : 42) * size - hop, (e.type === 'nyaara' ? 52 : 28) * size, e.hp / e.maxHp, false);
  }

  // ========================================================================
  // BRAWL DUST CLOUDS & ENVIRONMENT FX
  // ========================================================================
  function drawBrawlCloud(ctx, cloud, w, h, time) {
    const p = project(cloud.x, cloud.z, w, h);
    const s = p.scale;
    const baseR = (18 + Math.min(18, cloud.intensity * 2.8)) * s;

    ctx.save();
    ctx.translate(p.sx, p.sy - 14 * s);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + time * 2.2;
      const pulse = 0.78 + Math.sin(time * 12 + i * 1.9) * 0.25;
      const px = Math.cos(ang) * baseR * 0.56;
      const py = Math.sin(ang) * baseR * 0.36;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(214, 198, 174, 0.74)' : 'rgba(168, 152, 132, 0.70)';
      ctx.beginPath();
      ctx.arc(px, py, baseR * 0.5 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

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

  function drawEnvironment(ctx, w, h, map, time) {
    const env = map.env;
    const accent = map.colors.accent;
    ctx.save();

    if (env === 'rain') {
      ctx.strokeStyle = 'rgba(165, 210, 245, 0.32)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 36; i++) {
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
      for (let i = 0; i < 28; i++) {
        const px = (hash01(i) * w + Math.sin(time * 1.4 + i) * 26 + w) % w;
        const py = (hash01(i + 30) * h + time * (env === 'snow' ? 42 : 28)) % h;
        ctx.beginPath();
        ctx.arc(px, py, 1.6 + hash01(i + 90) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (env === 'lightning') {
      const flash = Math.sin(time * 3.7) * Math.sin(time * 11.3);
      if (flash > 0.92) {
        ctx.fillStyle = 'rgba(235, 240, 255, 0.16)';
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      const count = env === 'hellfire' || env === 'magma' ? 32 : 22;
      for (let i = 0; i < count; i++) {
        const px = (hash01(i) * w + Math.sin(time * 2.1 + i) * 18 + w) % w;
        const speed = env === 'firefly' ? 18 : 48;
        const py = h - ((hash01(i + 40) * h + time * speed) % h);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(time * 3 + i));
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + hash01(i + 77) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ========================================================================
  // MAIN FRAME RENDERER
  // ========================================================================
  function renderFrame(ctx, w, h, state) {
    const time = state.time || 0;
    const map = state.map || DATA.MAPS[0];
    const assets = state.customAssets || {};
    const fever = (state.feverTimer || 0) > 0;

    ctx.save();
    if (state.shake > 0.01) {
      ctx.translate((Math.random() - 0.5) * state.shake * 10, (Math.random() - 0.5) * state.shake * 10);
    }

    drawSkyAndCastle(ctx, w, h, map, time);
    drawGroundAndRoads(ctx, w, h, map, state.activeLane, time, fever);

    // Power cables underneath units & towers
    if (state.wheel && state.pedestals) {
      drawPowerCables(ctx, w, h, state.wheel, state.pedestals, time, state.wheel.turbo > 0 || fever);
    }

    // Focus Fire Target Reticle
    if (state.focusTarget && state.focusTarget.life > 0) {
      const fp = project(state.focusTarget.x, state.focusTarget.z, w, h);
      const r = 24 * fp.scale;
      ctx.save();
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(fp.sx, fp.sy, r, r * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Z-sorted render queue (far z=1 -> near z=0)
    const drawables = [];

    const torchZs = [0.22, 0.56, 0.84];
    for (let i = 0; i < torchZs.length; i++) {
      drawables.push({ z: torchZs[i], kind: 'torch', x: -0.96 });
      drawables.push({ z: torchZs[i], kind: 'torch', x:  0.96 });
    }

    if (state.wheel) {
      drawables.push({ z: state.wheel.z, kind: 'wheel', obj: state.wheel });
    }

    const peds = state.pedestals || [];
    for (let i = 0; i < peds.length; i++) {
      drawables.push({ z: peds[i].z, kind: 'ped', obj: peds[i] });
    }

    const drops = state.drops || [];
    for (let i = 0; i < drops.length; i++) {
      drawables.push({ z: drops[i].z, kind: 'drop', obj: drops[i] });
    }

    const gates = state.gates || [];
    for (let i = 0; i < gates.length; i++) {
      drawables.push({ z: gates[i].z, kind: 'gate', obj: gates[i] });
    }

    const barrels = state.barrels || [];
    for (let i = 0; i < barrels.length; i++) {
      drawables.push({ z: barrels[i].z, kind: 'barrel', obj: barrels[i] });
    }

    if (state.hero) {
      drawables.push({ z: state.hero.z, kind: 'hero', obj: state.hero });
    }

    const allies = state.allies || [];
    for (let i = 0; i < allies.length; i++) {
      drawables.push({ z: allies[i].z, kind: 'ally', obj: allies[i] });
    }

    const enemies = state.enemies || [];
    for (let i = 0; i < enemies.length; i++) {
      drawables.push({ z: enemies[i].z, kind: 'enemy', obj: enemies[i] });
    }

    const clouds = state.brawlClouds || [];
    for (let i = 0; i < clouds.length; i++) {
      drawables.push({ z: clouds[i].z - 0.005, kind: 'cloud', obj: clouds[i] });
    }

    drawables.sort((a, b) => b.z - a.z);

    const skin = DATA.getSkin(state.skinId);
    const rankCap = state.rankCap || 1;

    for (let i = 0; i < drawables.length; i++) {
      const item = drawables[i];
      if (item.kind === 'torch') {
        drawTorch(ctx, item.x, item.z, w, h, time, map.colors.accent);
      } else if (item.kind === 'wheel') {
        drawHamsterWheel(ctx, item.obj, w, h, time);
      } else if (item.kind === 'ped') {
        drawPedestalAndTower(ctx, item.obj, w, h, time, state.selectedPedId, rankCap, state.dancingPedId);
      } else if (item.kind === 'drop') {
        drawDrop(ctx, item.obj, w, h, time);
      } else if (item.kind === 'gate') {
        drawGate(ctx, item.obj, w, h, time);
      } else if (item.kind === 'barrel') {
        drawBarrel(ctx, item.obj, w, h, time);
      } else if (item.kind === 'hero') {
        const p = project(item.obj.x, item.obj.z, w, h);
        const radPx = item.obj.radius * w * 0.44 * p.scale;
        drawCapybaraHero(ctx, item.obj, p.sx, p.sy, p.scale, skin, time, radPx, assets.hero);
      } else if (item.kind === 'ally') {
        const a = item.obj;
        const p = project(a.x, a.z, w, h);
        drawHamster(ctx, a, p.sx, p.sy, p.scale, time, assets.hamster);
        drawHpBar(ctx, p.sx, p.sy - (a.giant ? 44 : 29) * p.scale, (a.giant ? 28 : 18) * p.scale, a.hp / a.maxHp, true);
      } else if (item.kind === 'enemy') {
        const e = item.obj;
        const p = project(e.x, e.z, w, h);
        drawEnemy(ctx, e, p.sx, p.sy, p.scale, time, assets[e.type]);
      } else if (item.kind === 'cloud') {
        drawBrawlCloud(ctx, item.obj, w, h, time);
      }
    }

    // Projectiles (Seed Barrage + Tower Shots + Enemy Shots)
    const projs = state.projectiles || [];
    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      const p = project(pr.x, pr.z, w, h);
      ctx.save();
      ctx.fillStyle = pr.color || '#ffe49e';
      if (pr.glow) {
        ctx.shadowColor = pr.color;
        ctx.shadowBlur = 7;
      }
      const r = (pr.radius || 3.4) * p.scale;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy - 13 * p.scale, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Shockwave / Impact Rings
    const rings = state.rings || [];
    for (let i = 0; i < rings.length; i++) {
      const rg = rings[i];
      const p = project(rg.x, rg.z, w, h);
      const prog = 1 - rg.life / rg.maxLife;
      const rr = (10 + prog * (rg.maxR || 56)) * p.scale;
      ctx.save();
      ctx.strokeStyle = rg.color || '#fad37d';
      ctx.globalAlpha = Math.max(0, 1 - prog);
      ctx.lineWidth = Math.max(1.2, 3 * (1 - prog));
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, rr, rr * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawEnvironment(ctx, w, h, map, time);

    // Floating Damage / Tags / Hiragana Shouts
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
        ctx.font = `900 ${Math.max(12, Math.round(14 * p.scale))}px "Cinzel", "Shippori Mincho", serif`;
      } else {
        ctx.font = `700 ${Math.max(12, Math.round((f.crit ? 18 : 13) * p.scale))}px "Oswald", sans-serif`;
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(8, 9, 14, 0.9)';
      const drawY = p.sy - (28 + f.rise) * p.scale;
      ctx.strokeText(f.text, p.sx, drawY);
      ctx.fillStyle = f.color || '#fff4d6';
      ctx.fillText(f.text, p.sx, drawY);
      ctx.restore();
    }

    ctx.restore();
  }

  function generateDefaultThumb(key, skinId) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0e1017';
    ctx.fillRect(0, 0, 64, 64);

    if (key === 'hamster') {
      drawHamster(ctx, { phase: 0, hitFlash: 0, giant: false }, 32, 54, 1.5, 0, null);
    } else if (key === 'hero') {
      drawCapybaraHero(ctx, { dancing: false, moving: false }, 32, 58, 0.72, DATA.getSkin(skinId || 'default'), 0, 18, null);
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