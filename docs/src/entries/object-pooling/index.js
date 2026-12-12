// #27 counts projectile objects created after setup. Frame intervals include all browser work.
import { clamp } from "../../gl-utils.js";
import { createStudioRenderer, pushBox, projectToScreen, drawWorldPill, drawMobilePill } from "../../studio-gl.js";
import { getLagMeshes } from "../../lag-mesh.js";
import { getQuadMeshes } from "../../quad-mesh.js";

const POOL_SIZE = 140;
const ARENA_RAD = 4.65;
const RACK_X0 = 5.45;
const RACK_Z0 = -3.35;

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const studio = createStudioRenderer(gl, {
    skyTop: [0.025, 0.028, 0.068],
    skyMid: [0.055, 0.052, 0.115],
    skyBot: [0.095, 0.072, 0.135],
    lightDir: [0.34, 0.88, 0.34],
  });
  const lm = getLagMeshes();
  const qm = getQuadMeshes();
  const turretGpu = studio.uploadMesh(lm.sniper);
  const orbGpu = studio.uploadMesh(qm.drone);

  // Build Circular Bullet-Hell Firing Floor + Right-Side Pre-Allocated Pool Magazine Rack!
  const wBuf = [];
  // Main Arena Deck
  pushBox(wBuf, -5.2, 4.9, -0.45, 0.0, -5.0, 5.0, [0.16, 0.19, 0.28], 0);
  // Center Turret Pedestal
  pushBox(wBuf, -1.0, 1.0, 0.0, 0.12, -1.0, 1.0, [0.26, 0.30, 0.42], 1);
  // Right-Side Pre-Allocated Object Pool Magazine Rack (clearly separated memory tray!)
  pushBox(wBuf, 5.15, 7.65, -0.35, 0.14, -4.1, 4.1, [0.20, 0.24, 0.34], 1);
  pushBox(wBuf, 5.15, 7.65, 0.14, 0.20, -4.1, -3.95, [0.96, 0.70, 0.14], 2);
  pushBox(wBuf, 5.15, 7.65, 0.14, 0.20,  3.95,  4.1, [0.96, 0.70, 0.14], 2);
  studio.setWorldData(wBuf);

  const defaultCam = { yaw: 0.0, pitch: 0.86, dist: 17.5, targetX: 0.95, targetY: 0.3, targetZ: 0.0, fovDeg: 40 };

  let time = 0;
  let poolOn = true;
  let stormOn = false; // [V] Bullet Storm (2.5x fire rate!)

  let turretYaw = 0;
  let fireAcc = 0;
  let allocsTotal = 0;
  let recycledTotal = 0;

  const frameHistory = new Float32Array(64);
  let histIdx = 0, lastFrameMs = 0;
  function sampleFrame(ms) {
    lastFrameMs = ms;
    frameHistory[histIdx] = ms;
    histIdx = (histIdx + 1) % frameHistory.length;
  }

  function makeOrb(i) {
    return {
      active: false, x: 0, z: 0, vx: 0, vz: 0,
      rackX: RACK_X0 + (i % 4) * 0.56,
      rackZ: RACK_Z0 + (Math.floor(i / 4) % 16) * 0.44,
      recycleFlash: 0,
    };
  }
  // The slot array is shared, but only pooled mode retains inactive objects.
  const pool = Array.from({ length: POOL_SIZE }, (_, i) => makeOrb(i));
  const bullets = new Array(POOL_SIZE);
  let activeCount = 0;
  let recycleBeams = []; // Brief golden beams zipping recycled bullets back into the Pool Rack!

  function reset() {
    time = 0; turretYaw = 0; fireAcc = 0;
    allocsTotal = recycledTotal = lastFrameMs = histIdx = 0;
    frameHistory.fill(0);
    for (let i = 0; i < POOL_SIZE; i++) {
      pool[i].active = false;
      pool[i].recycleFlash = 0;
      bullets[i] = poolOn ? pool[i] : null;
    }
    recycleBeams = [];
    activeCount = 0;
    // Pre-warm a half-second spiral so Frame 1 is immediately vibrant & kinetic!
    for (let i = 0; i < 22; i++) stepSim(0.03);
  }

  function spawnBullet(ang) {
    const index = bullets.findIndex(b => !b?.active);
    if (index < 0) return;
    if (!poolOn) {
      bullets[index] = makeOrb(index);
      allocsTotal++;
    }
    const slot = bullets[index];
    slot.active = true;
    slot.x = Math.sin(ang) * 1.05;
    slot.z = Math.cos(ang) * 1.05;
    const sp = stormOn ? 4.4 : 3.4;
    slot.vx = Math.sin(ang) * sp;
    slot.vz = Math.cos(ang) * sp;
    slot.recycleFlash = 0;

  }

  function stepSim(dt) {
    time += dt;

    turretYaw += dt * (stormOn ? 3.2 : 1.9);
    const rate = stormOn ? 62 : 28;
    fireAcc += dt * rate;
    while (fireAcc >= 1.0) {
      fireAcc -= 1.0;
      spawnBullet(turretYaw);
      spawnBullet(turretYaw + Math.PI);
    }

    activeCount = 0;
    for (let i = 0; i < POOL_SIZE; i++) {
      const b = bullets[i];
      if (!b) continue;
      if (b.recycleFlash > 0) b.recycleFlash = Math.max(0, b.recycleFlash - dt * 2.8);
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (Math.hypot(b.x, b.z) > ARENA_RAD) {
        b.active = false;
        if (poolOn) {
          recycledTotal++;
          b.recycleFlash = 1.0;
          if (recycleBeams.length < 10) {
            recycleBeams.push({ sx: b.x, sz: b.z, ex: b.rackX, ez: b.rackZ, life: 0.22, maxLife: 0.22 });
          }
        } else {
          bullets[i] = null;
        }
      } else {
        activeCount++;
      }
    }
    for (let i = recycleBeams.length - 1; i >= 0; i--) {
      recycleBeams[i].life -= dt;
      if (recycleBeams[i].life <= 0) recycleBeams.splice(i, 1);
    }
  }

  reset();

  function drawOscilloscope(ctx, px, py, bw, bh) {
    ctx.fillStyle = "rgba(8, 12, 22, 0.92)";
    ctx.strokeStyle = "rgba(100, 116, 139, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(px, py, bw, bh, 5); ctx.fill(); ctx.stroke();

    // 16.6ms (60 FPS) dashed budget line
    const y60 = py + bh - (16.6 / 100) * bh - 4;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.beginPath(); ctx.moveTo(px + 2, y60); ctx.lineTo(px + bw - 2, y60); ctx.stroke();

    // Plot live frame-time samples!
    const stepW = (bw - 8) / frameHistory.length;
    for (let i = 0; i < frameHistory.length; i++) {
      const idx = (histIdx + i) % frameHistory.length;
      const ms = frameHistory[idx];
      if (!ms) continue;
      const h = clamp((ms / 100) * (bh - 6), 2, bh - 6);
      ctx.fillStyle = ms > 40 ? "#ef4444" : (poolOn ? "#22c55e" : "#f59e0b");
      ctx.fillRect(px + 4 + i * stepW, py + bh - 3 - h, Math.max(2, stepW - 0.8), h);
    }
    ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`LIVE · rAF ${lastFrameMs.toFixed(1)} ms · 0–100 ms`, px + 6, py + 12, bw - 10);
  }

  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    ctx.clearRect(0, 0, cssW, cssH);
    const isPl = lang === "pl";
    const isCompact = cssW < 640;

    if (viewProj) {
      // Label 1: Pool Magazine Rack (anchored cleanly at front edge below the top-right HUD box!)
      const rp = projectToScreen(viewProj, 6.35, 0.65, 4.15, cssW, cssH);
      if (rp) {
        const txt = poolOn
          ? (isPl ? `PULA OBIEKTÓW (${POOL_SIZE - activeCount} GOTOWYCH ✓)` : `OBJECT POOL RACK (${POOL_SIZE - activeCount} READY ✓)`)
          : (isPl ? "PULA WYŁĄCZONA" : "POOL OFF");
        drawWorldPill(ctx, rp.x, rp.y, txt, poolOn ? "#facc15" : "#f87171", cssW, cssH, isCompact ? 8.5 : 9.5);
      }

    }

    if (!document.body.classList.contains("no-hud")) {
      if (isCompact) {
        drawMobilePill(
          ctx,
          `${poolOn ? "POOL" : "NEW"} · +${allocsTotal} · ↻ ${recycledTotal} · ${lastFrameMs.toFixed(1)} ms`,
          poolOn ? "#f59e0b" : "#f87171",
          cssW
        );
      } else {
        const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
        const py = Math.max(54, Math.round(hdrBottom) + 6);
        const pad = 14, panelW = 326, panelH = 196, px = cssW - panelW - pad;
        const bw = panelW - 24;
        ctx.save();
        ctx.fillStyle = "rgba(10, 14, 26, 0.90)";
        ctx.strokeStyle = (poolOn ? "rgba(245, 158, 11, 0.84)" : "rgba(248, 113, 113, 0.84)");
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(px, py, panelW, panelH, 10); ctx.fill(); ctx.stroke();

        ctx.font = "800 11px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = poolOn ? "#fbbf24" : "#f87171";
        ctx.fillText(poolOn ? `POOL · ${POOL_SIZE}` : "NEW · 1 / ORB", px + 12, py + 20, bw);

        // Live Frame-Time Oscilloscope!
        drawOscilloscope(ctx, px + 12, py + 30, bw, 56);

        ctx.fillStyle = "#94a3b8";
        ctx.fillText(isPl ? "Odstęp klatek całej strony · brak pomiaru GC" : "Whole-page frame interval · GC not measured", px + 12, py + 105, bw);
        ctx.fillStyle = "#fde047";
        ctx.fillText((isPl ? "Nowe obiekty po starcie " : "New orbs since start ") + allocsTotal, px + 12, py + 127, bw);
        ctx.fillStyle = "#67e8f9";
        ctx.fillText((isPl ? "Zwrócone do puli " : "Returned to pool ") + recycledTotal, px + 12, py + 150, bw);
        ctx.fillText((isPl ? "Aktywne " : "Active ") + activeCount + "/" + POOL_SIZE, px + 12, py + 173, bw);
        ctx.restore();
      }
    }
  }

  return {
    defaultCam,
    reset,
    getActions(lang) {
      const pl = lang === "pl";
      return [
        { id: "toggle-pool", label: poolOn ? (pl ? "Pula [T]" : "Pool [T]") : (pl ? "Nowe obiekty [T]" : "New objects [T]"), pressed: poolOn },
        { id: "storm", label: stormOn ? (pl ? "Burza 2.2×: WŁ [V]" : "Bullet Storm: ON [V]") : (pl ? "Burza Pocisków [V]" : "Bullet Storm [V]"), pressed: stormOn },
      ];
    },
    onAction(id) {
      if (id === "toggle-pool") {
        poolOn = !poolOn;
        audio?.ruleSwitch?.(poolOn);
        reset();
      } else if (id === "storm") {
        stormOn = !stormOn;
        audio?.ruleSwitch?.(stormOn);
      }
      requestHudRefresh?.();
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      if (code === "KeyT") this.onAction("toggle-pool");
      else if (code === "KeyV") this.onAction("storm");
    },
    sampleFrame,
    update: stepSim,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      const meshes = [
        { gpu: turretGpu, x: 0, y: 0.12, z: 0, yaw: turretYaw, scale: 1.15, animMode: 1, animA: 0.08 * Math.sin(time * 24) },
      ];
      for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        if (b?.active) {
          meshes.push({
            gpu: orbGpu, x: b.x, y: 0.42, z: b.z, yaw: 0, scale: 0.56, animMode: 0,
            tint: (poolOn ? [0.16, 0.94, 1.0, 0.55] : [1.0, 0.54, 0.18, 0.60]),
          });
        } else if (poolOn && i < 64) {
          // Dormant recycled orbs resting cleanly inside the golden Pool Magazine Rack!
          meshes.push({
            gpu: orbGpu, x: b.rackX, y: 0.22, z: b.rackZ, yaw: 0, scale: 0.44, animMode: 0,
            tint: b.recycleFlash > 0.05 ? [1.0, 0.92, 0.26, 0.92] : [0.94, 0.68, 0.18, 0.72],
          });
        }
      }

      const { viewProj } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        buildFx(fx) {
          fx.ringXZ(0, 0.07, 0, ARENA_RAD, (poolOn ? [0.18, 0.92, 1.0, 0.65] : [1.0, 0.54, 0.18, 0.65]));
          for (const rb of recycleBeams) {
            const a = clamp(rb.life / rb.maxLife, 0, 1);
            fx.beam(rb.sx, 0.45, rb.sz, rb.ex, 0.35, rb.ez, 0.09, [1.0, 0.84, 0.18, a * 0.85], 0);
          }
        },
      });
      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      return { poolOn, stormOn, activeCount, recycledTotal, allocsTotal, lastFrameMs };
    },
  };
}
