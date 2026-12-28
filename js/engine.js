/* ==========================================================================
   ENERGY QUEST: THE JOURNEY TO POWER CITY
   2D Side-Scrolling Adventure Canvas Engine
   - 7 rich parallax biomes (forest, coast, valley, mountain, cavern, volcano, city)
   - Detailed animated explorer character (walk, jump, ride boat/cable car, celebrate)
   - 16 distinct interactive obstacle & energy-reaction rigs
   - Collectible spinning energy tokens with burst particles
   - Continuous scrolling camera & DPR-crisp rendering
   ========================================================================== */
(function (global) {
  'use strict';

  const STAGE_SPACING = 680; // World px between each encounter station
  const START_X = 180;
  const GROUND_RATIO = 0.77; // Ground Y as fraction of canvas height

  class AdventureEngine {
    constructor(canvas, soundEngine) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sound = soundEngine;
      this.dpr = 1;
      this.width = 1280;
      this.height = 720;
      this.groundY = Math.round(720 * GROUND_RATIO);

      this.world = global.EnergyQuest.WORLDS[0];
      this.mode = 'attract'; // 'attract' | 'play'
      this.paused = false;
      this.time = 0;
      this.lastFrame = 0;
      this.rafId = null;

      // Camera & framing
      this.cameraX = 0;
      this.targetCameraX = 0;
      this.cameraOffsetRatio = 0.22; // Explorer sits at ~22% from left during encounters
      this.cameraShake = 0;

      // Player state
      this.player = {
        x: START_X,
        y: 0, // Offset above ground (0 = on ground, negative = in air)
        vy: 0,
        vx: 0,
        state: 'idle', // 'idle' | 'walk' | 'jump' | 'celebrate' | 'boat' | 'cable'
        walkPhase: 0,
        facing: 1,
        squashX: 1,
        squashY: 1,
        scarfPoints: [],
        onVehicle: null
      };

      // World objects
      this.stations = [];
      this.tokens = [];
      this.particles = [];
      this.ambientParticles = [];
      this.clouds = [];
      this.finishX = START_X + STAGE_SPACING;

      // Travel / encounter animation state machine
      this.travel = null;
      this.onTokenCollect = null;
      this.onTravelComplete = null;
      this.onFinishReached = null;
      this.onStep = null;

      this._initClouds();
      this._initAmbient();
      this.resize();
      this._bindResize();
      this._startLoop();
    }

    _bindResize() {
      this._resizeHandler = () => this.resize();
      global.addEventListener('resize', this._resizeHandler);
    }

    resize() {
      const rect = this.canvas.parentElement
        ? this.canvas.parentElement.getBoundingClientRect()
        : { width: global.innerWidth, height: global.innerHeight };
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.width = Math.max(320, Math.floor(rect.width));
      this.height = Math.max(240, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
      this.groundY = Math.round(this.height * GROUND_RATIO);
    }

    _initClouds() {
      this.clouds = [];
      for (let i = 0; i < 9; i++) {
        this.clouds.push({
          x: i * 240 + Math.random() * 110,
          y: 55 + Math.random() * 150,
          scale: 0.65 + Math.random() * 0.85,
          speed: 10 + Math.random() * 16
        });
      }
    }

    _initAmbient() {
      this.ambientParticles = [];
      for (let i = 0; i < 42; i++) {
        this.ambientParticles.push({
          x: Math.random() * 1600,
          y: Math.random() * 680,
          size: 2.5 + Math.random() * 4.5,
          speedX: -18 - Math.random() * 24,
          speedY: 8 + Math.random() * 24,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.55
        });
      }
    }

    setPaused(val) {
      this.paused = Boolean(val);
    }

    setAttractWorld(world) {
      this.mode = 'attract';
      this.world = world || global.EnergyQuest.WORLDS[0];
      this.stations = [];
      this.tokens = [];
      this.particles = [];
      this.travel = null;
      this.player.state = 'walk';
      this.player.onVehicle = null;
      this.player.y = 0;
      this.player.x = START_X;
      this.cameraX = 0;
    }

    setupLevel(world, encounters, callbacks) {
      this.mode = 'play';
      this.world = world || global.EnergyQuest.WORLDS[0];
      this.onTokenCollect = callbacks && callbacks.onTokenCollect || null;
      this.onTravelComplete = callbacks && callbacks.onTravelComplete || null;
      this.onFinishReached = callbacks && callbacks.onFinishReached || null;
      this.onStep = callbacks && callbacks.onStep || null;

      this.stations = [];
      this.tokens = [];
      this.particles = [];
      this.travel = null;

      this.player.x = START_X;
      this.player.y = 0;
      this.player.vy = 0;
      this.player.vx = 0;
      this.player.state = 'idle';
      this.player.onVehicle = null;
      this.player.squashX = 1;
      this.player.squashY = 1;
      this.player.scarfPoints = [];

      // Create one obstacle/reaction station per vocabulary encounter
      encounters.forEach((vocab, idx) => {
        const stationX = START_X + 210 + idx * STAGE_SPACING;
        this.stations.push({
          index: idx,
          vocab: vocab,
          x: stationX,
          reaction: vocab.reaction || 'solar-gate',
          progress: 0, // 0 = closed/locked, 1 = fully opened/activated
          activated: false,
          vehicleX: stationX - 42,
          cartX: stationX - 95,
          cartSmashed: false,
          fanAngle: 0,
          wheelAngle: 0,
          cablePos: 0,
          glowPulse: 0
        });

        // Place collectible floating energy tokens along the travel road after each obstacle
        const tokenCount = Math.min(3, Math.max(2, vocab.tokens ? Math.round(vocab.tokens / 2) : 2));
        for (let t = 0; t < tokenCount; t++) {
          const isWater = vocab.reaction === 'boat-farm' || vocab.reaction === 'boat-single';
          const tx = stationX + 220 + t * 115;
          const arcY = isWater ? -46 - Math.sin((t + 0.5) * 1.4) * 18 : -54 - (t % 2) * 34;
          this.tokens.push({
            id: idx + '-' + t,
            stationIndex: idx,
            x: tx,
            y: arcY,
            baseY: arcY,
            collected: false,
            collectAnim: 0,
            phase: idx * 0.9 + t * 1.2
          });
        }
      });

      this.finishX = START_X + 210 + encounters.length * STAGE_SPACING + 90;
      this.cameraOffsetRatio = 0.21;
      this.cameraX = Math.max(0, this.player.x - this.width * this.cameraOffsetRatio);
      this.targetCameraX = this.cameraX;
    }

    /**
     * Triggered when a student pronounces the current encounter correctly
     * (or when the teacher clicks Manual Accept).
     */
    activateStationAndAdvance(stationIndex) {
      const station = this.stations[stationIndex];
      if (!station) return;

      station.activated = true;
      station.glowPulse = 1;
      const isLast = stationIndex >= this.stations.length - 1;
      const destX = isLast ? this.finishX - 45 : this.stations[stationIndex + 1].x - 210;

      // Celebrate spark burst immediately on the player and station
      this.spawnBurst(station.x, this.groundY - 78, this.world.palette.accent, 22);
      this.spawnBurst(this.player.x, this.groundY - 58, '#fde047', 14);
      this.cameraShake = 5;

      // Small celebratory hop before moving
      this.player.vy = -245;
      this.player.squashX = 0.85;
      this.player.squashY = 1.18;
      this.player.state = 'celebrate';
      if (this.sound) {
        this.sound.playReaction(station.reaction);
      }

      const vehicleType =
        (station.reaction === 'boat-farm' || station.reaction === 'boat-single')
          ? 'boat'
          : (station.reaction === 'cable-car' ? 'cable' : null);

      this.travel = {
        stationIndex: stationIndex,
        phase: 'activate', // 'activate' -> 'move' -> 'done'
        timer: 0,
        startX: this.player.x,
        destX: destX,
        isLast: isLast,
        vehicleType: vehicleType,
        jumpCooldown: 0.4
      };
      this.cameraOffsetRatio = 0.34; // Pull explorer closer to center while traveling!
    }

    /**
     * Used by Skip button so the teacher can jump cleanly to the next encounter.
     */
    skipToStation(stationIndex) {
      const prev = this.stations[stationIndex - 1];
      if (prev) {
        prev.activated = true;
        prev.progress = 1;
      }
      this.travel = null;
      this.player.onVehicle = null;
      this.player.state = 'idle';
      this.player.y = 0;
      this.player.vy = 0;
      if (stationIndex >= this.stations.length) {
        this.player.x = this.finishX - 45;
      } else {
        this.player.x = this.stations[stationIndex].x - 210;
      }
      this.cameraOffsetRatio = 0.21;
      this.targetCameraX = Math.max(0, this.player.x - this.width * this.cameraOffsetRatio);
      this.cameraX = this.targetCameraX;
    }

    spawnBurst(wx, wy, color, count) {
      const colors = [color, '#fde047', '#ffffff', '#38bdf8'];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 70 + Math.random() * 190;
        this.particles.push({
          x: wx,
          y: wy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 70,
          life: 0.55 + Math.random() * 0.55,
          maxLife: 1.0,
          size: 3.5 + Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          gravity: 340
        });
      }
    }

    spawnConfettiBurst(wx, wy, count) {
      const palette = ['#22c55e', '#38bdf8', '#facc15', '#f472b6', '#a78bfa', '#fb923c', '#ffffff'];
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * (0.1 + Math.random() * 0.8);
        const speed = 130 + Math.random() * 260;
        this.particles.push({
          x: wx + (Math.random() - 0.5) * 80,
          y: wy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 80,
          life: 1.4 + Math.random() * 0.9,
          maxLife: 2.3,
          size: 5 + Math.random() * 6,
          color: palette[Math.floor(Math.random() * palette.length)],
          gravity: 220,
          confetti: true,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10
        });
      }
    }

    spawnWoodDebris(wx, wy) {
      for (let i = 0; i < 16; i++) {
        this.particles.push({
          x: wx,
          y: wy + (Math.random() - 0.5) * 38,
          vx: 110 + Math.random() * 210,
          vy: -140 - Math.random() * 140,
          life: 0.7 + Math.random() * 0.4,
          maxLife: 1.1,
          size: 6 + Math.random() * 7,
          color: i % 2 === 0 ? '#92400e' : '#d97706',
          gravity: 480,
          confetti: true,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 14
        });
      }
    }

    _startLoop() {
      this.lastFrame = performance.now();
      const tick = (now) => {
        const rawDt = (now - this.lastFrame) / 1000;
        this.lastFrame = now;
        const dt = Math.min(rawDt, 0.05);
        if (!this.paused) {
          this.update(dt);
        }
        this.render();
        this.rafId = global.requestAnimationFrame(tick);
      };
      this.rafId = global.requestAnimationFrame(tick);
    }

    update(dt) {
      this.time += dt;

      // Update clouds
      this.clouds.forEach((c) => {
        c.x -= c.speed * dt;
        if (c.x < -220) c.x = this.width + 260;
      });

      // Update ambient particles
      const pType = this.world.palette.particle;
      this.ambientParticles.forEach((p) => {
        p.phase += dt * 2.2;
        if (pType === 'ember' || pType === 'sparkle' || pType === 'mist') {
          p.y -= (18 + Math.abs(p.speedY) * 0.7) * dt;
          p.x += Math.sin(p.phase) * 16 * dt;
          if (p.y < -20) {
            p.y = this.height + 10;
            p.x = Math.random() * this.width;
          }
        } else {
          p.x += (p.speedX + Math.sin(p.phase) * 14) * dt;
          p.y += p.speedY * dt;
          if (p.y > this.height + 20) p.y = -20;
          if (p.x < -20) p.x = this.width + 20;
        }
      });

      // Camera shake decay
      if (this.cameraShake > 0) {
        this.cameraShake = Math.max(0, this.cameraShake - dt * 18);
      }

      // Squash & stretch recovery
      this.player.squashX += (1 - this.player.squashX) * Math.min(1, dt * 10);
      this.player.squashY += (1 - this.player.squashY) * Math.min(1, dt * 10);

      // Update burst particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += pt.gravity * dt;
        if (pt.confetti) pt.rot += pt.vrot * dt;
      }

      // Attract mode auto-walk on Title / Map background
      if (this.mode === 'attract') {
        this.player.x += 120 * dt;
        this.player.walkPhase += dt * 9.5;
        this.player.state = 'walk';
        this.cameraX = this.player.x - this.width * 0.25;
        return;
      }

      // Update stations animations
      this.stations.forEach((st) => {
        const spinBoost = st.activated ? 5.2 : 1.0;
        st.fanAngle += dt * 1.4 * spinBoost;
        st.wheelAngle += dt * (st.activated ? 3.8 : 0.75);
        if (st.glowPulse > 0) st.glowPulse = Math.max(0, st.glowPulse - dt * 1.2);
        if (st.activated && st.progress < 1) {
          st.progress = Math.min(1, st.progress + dt * 1.35);
        }
        if (st.reaction === 'mining-cart' && st.activated) {
          st.cartX += dt * 290;
          if (!st.cartSmashed && st.cartX >= st.x - 10) {
            st.cartSmashed = true;
            this.cameraShake = 8;
            this.spawnWoodDebris(st.x + 10, this.groundY - 26);
          }
        }
      });

      // Player vertical physics
      if (this.player.y < 0 || this.player.vy !== 0) {
        this.player.vy += 980 * dt;
        this.player.y += this.player.vy * dt;
        if (this.player.y >= 0) {
          this.player.y = 0;
          this.player.vy = 0;
          this.player.squashX = 1.18;
          this.player.squashY = 0.84;
        }
      }

      // Travel state machine
      if (this.travel) {
        const st = this.stations[this.travel.stationIndex];
        this.travel.timer += dt;

        if (this.travel.phase === 'activate') {
          // Wait briefly while the obstacle dramatically opens/activates
          if (this.travel.timer >= 0.72) {
            this.travel.phase = 'move';
            this.travel.timer = 0;
            this.player.onVehicle = this.travel.vehicleType;
            this.player.state = this.travel.vehicleType || 'walk';
          }
        } else if (this.travel.phase === 'move') {
          const speed = this.travel.vehicleType === 'boat' ? 275 : (this.travel.vehicleType === 'cable' ? 265 : 290);
          const dx = this.travel.destX - this.player.x;

          if (dx > 6) {
            this.player.x += Math.min(speed * dt, dx);
            this.player.walkPhase += dt * 11.5;

            if (!this.travel.vehicleType && this.player.y === 0) {
              if (this.sound && this.onStep !== false) {
                this.sound.playStep();
              }
              // Auto-jump to collect upcoming tokens dramatically!
              this.travel.jumpCooldown -= dt;
              const upcomingToken = this.tokens.find(
                (t) => !t.collected && t.stationIndex === this.travel.stationIndex && t.x > this.player.x + 15 && t.x < this.player.x + 88 && t.baseY < -62
              );
              if (upcomingToken && this.travel.jumpCooldown <= 0) {
                this.player.vy = -370;
                this.player.squashX = 0.84;
                this.player.squashY = 1.18;
                this.travel.jumpCooldown = 0.52;
                if (this.sound) this.sound.playJump();
              }
            }

            // Update boat/cable vehicle smoothly with player across water/chasm zone
            if (st && this.travel.vehicleType === 'boat') {
              const spanStart = st.x + 5;
              const spanEnd = st.x + 390;
              if (this.player.x >= spanStart && this.player.x <= spanEnd) {
                this.player.state = 'boat';
                this.player.onVehicle = 'boat';
                st.vehicleX = this.player.x;
                this.player.y = Math.sin(this.time * 6) * 4 - 8;
              } else if (this.player.x > spanEnd) {
                this.player.state = 'walk';
                this.player.onVehicle = null;
                this.player.y = 0;
              } else {
                this.player.state = 'walk';
                this.player.onVehicle = null;
              }
            } else if (st && this.travel.vehicleType === 'cable') {
              const spanStart = st.x - 10;
              const spanEnd = st.x + 360;
              if (this.player.x >= spanStart && this.player.x <= spanEnd) {
                const frac = (this.player.x - spanStart) / (spanEnd - spanStart);
                st.cablePos = frac;
                this.player.state = 'cable';
                this.player.onVehicle = 'cable';
                this.player.y = -Math.sin(frac * Math.PI) * 78 - 10;
              } else if (this.player.x > spanEnd) {
                this.player.state = 'walk';
                this.player.onVehicle = null;
                this.player.y = 0;
              } else {
                this.player.state = 'walk';
                this.player.onVehicle = null;
              }
            }
          } else {
            // Reached destination!
            this.player.x = this.travel.destX;
            this.player.y = 0;
            this.player.vy = 0;
            this.player.onVehicle = null;
            this.player.state = this.travel.isLast ? 'celebrate' : 'idle';
            const completed = this.travel;
            this.travel = null;
            this.cameraOffsetRatio = completed.isLast ? 0.36 : 0.21;

            if (completed.isLast) {
              this.spawnConfettiBurst(this.finishX, this.groundY - 120, 48);
              if (this.sound) this.sound.playWorldClear();
              if (typeof this.onFinishReached === 'function') {
                this.onFinishReached();
              }
            } else if (typeof this.onTravelComplete === 'function') {
              this.onTravelComplete(completed.stationIndex + 1);
            }
          }
        }
      }

      // Check token pickups
      this.tokens.forEach((tok) => {
        tok.phase += dt * 4;
        tok.y = tok.baseY + Math.sin(tok.phase) * 7;
        if (tok.collected) {
          tok.collectAnim = Math.min(1, tok.collectAnim + dt * 3);
          return;
        }
        const dist = Math.hypot(this.player.x - tok.x, (this.player.y - 36) - tok.y);
        if (dist < 62) {
          tok.collected = true;
          this.spawnBurst(tok.x, this.groundY + tok.y, '#fde047', 12);
          if (this.sound) this.sound.playToken();
          if (typeof this.onTokenCollect === 'function') {
            this.onTokenCollect(tok);
          }
        }
      });

      // Smooth camera tracking
      this.targetCameraX = Math.max(0, this.player.x - this.width * this.cameraOffsetRatio);
      this.cameraX += (this.targetCameraX - this.cameraX) * Math.min(1, dt * 5.2);
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const gY = this.groundY;
      const pal = this.world.palette;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Subtle screen shake
      if (this.cameraShake > 0.1) {
        ctx.translate(
          (Math.random() - 0.5) * this.cameraShake,
          (Math.random() - 0.5) * this.cameraShake * 0.6
        );
      }

      // 1. Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, gY + 40);
      sky.addColorStop(0, pal.skyTop);
      sky.addColorStop(0.58, pal.skyMid);
      sky.addColorStop(1, pal.skyBot);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 2. Celestial body (sun / glowing crystal moon / city orb)
      this._drawCelestial(ctx, w, gY, pal);

      // 3. Clouds / Cavern ceiling arches
      if (this.world.biome === 'cavern') {
        this._drawCavernCeiling(ctx, w, gY);
      } else {
        this._drawClouds(ctx, pal);
      }

      // 4. Parallax background layers per biome
      this._drawParallaxHills(ctx, w, gY, pal.farHill, 0.12, 175, 290);
      this._drawBiomeBackdrop(ctx, w, gY);
      this._drawParallaxHills(ctx, w, gY, pal.midHill, 0.25, 118, 220);
      this._drawParallaxHills(ctx, w, gY, pal.nearHill, 0.42, 68, 170);

      // 5. World space transform
      ctx.save();
      ctx.translate(-this.cameraX, 0);

      // Ground strip with biomes cutouts / water / tracks
      this._drawGround(ctx, gY, pal);

      // Stations (obstacles & energy-triggered reactions)
      this.stations.forEach((st) => this._drawStation(ctx, st, gY));

      // Finish Power Portal Arch
      if (this.mode === 'play') {
        this._drawFinishPortal(ctx, this.finishX, gY);
      }

      // Collectible Energy Tokens
      this.tokens.forEach((tok) => this._drawToken(ctx, tok, gY));

      // Explorer Character
      this._drawExplorer(ctx, this.player.x, gY + this.player.y);

      // World-space burst particles
      this._drawParticles(ctx);

      ctx.restore();

      // 6. Foreground ambient particles
      this._drawAmbientParticles(ctx, pal);

      ctx.restore();
    }

    _drawCelestial(ctx, w, gY, pal) {
      const cx = w * 0.78;
      const cy = Math.max(84, gY * 0.24);
      const radius = this.world.biome === 'cavern' ? 28 : 44;

      const glow = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 3.4);
      glow.addColorStop(0, pal.sunColor + 'cc');
      glow.addColorStop(0.35, pal.sunColor + '44');
      glow.addColorStop(1, pal.sunColor + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 3.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.sunColor;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawClouds(ctx, pal) {
      ctx.fillStyle = pal.cloudColor;
      ctx.globalAlpha = this.world.biome === 'city' ? 0.25 : 0.85;
      this.clouds.forEach((c) => {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.scale, c.scale);
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.arc(26, -12, 32, 0, Math.PI * 2);
        ctx.arc(58, -4, 25, 0, Math.PI * 2);
        ctx.arc(80, 6, 18, 0, Math.PI * 2);
        ctx.arc(-24, 6, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      ctx.globalAlpha = 1;
    }

    _drawCavernCeiling(ctx, w, gY) {
      ctx.fillStyle = '#0f0c29';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      const offset = (this.cameraX * 0.2) % 140;
      for (let x = w + 140; x >= -140; x -= 70) {
        const idx = Math.floor((x + this.cameraX * 0.2) / 70);
        const drop = 42 + Math.abs(Math.sin(idx * 1.7)) * 58;
        ctx.lineTo(x - offset, drop);
      }
      ctx.closePath();
      ctx.fill();

      // Glowing crystal stalactites
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.65;
      for (let i = 0; i < 8; i++) {
        const sx = ((i * 220 - this.cameraX * 0.25) % (w + 220) + (w + 220)) % (w + 220) - 80;
        const sh = 38 + (i % 3) * 18;
        ctx.beginPath();
        ctx.moveTo(sx - 10, 0);
        ctx.lineTo(sx + 10, 0);
        ctx.lineTo(sx, sh);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      void gY;
    }

    _drawParallaxHills(ctx, w, gY, color, speed, baseHeight, step) {
      ctx.fillStyle = color;
      const offset = (this.cameraX * speed) % (step * 2);
      ctx.beginPath();
      ctx.moveTo(-step, gY + 60);
      for (let x = -step * 2; x <= w + step * 3; x += step) {
        const idx = Math.floor((x + this.cameraX * speed) / step);
        const hVar = Math.sin(idx * 1.37) * 0.35 + Math.cos(idx * 0.8) * 0.25;
        const peakY = gY - baseHeight * (0.8 + hVar * 0.65);
        if (this.world.biome === 'mountain' || this.world.biome === 'volcano') {
          ctx.lineTo(x - offset, peakY);
          ctx.lineTo(x - offset + step * 0.5, gY - baseHeight * 0.35);
        } else {
          ctx.quadraticCurveTo(x - offset + step * 0.5, peakY - 22, x - offset + step, gY - baseHeight * 0.5);
        }
      }
      ctx.lineTo(w + step * 3, gY + 60);
      ctx.closePath();
      ctx.fill();
    }

    _drawBiomeBackdrop(ctx, w, gY) {
      const b = this.world.biome;
      if (b === 'forest') {
        // Pine tree silhouettes
        const spacing = 110;
        const start = -((this.cameraX * 0.34) % spacing);
        for (let x = start - spacing; x < w + spacing; x += spacing) {
          const th = 78 + Math.abs(Math.sin(Math.floor((x + this.cameraX * 0.34) / spacing))) * 44;
          ctx.fillStyle = '#166534';
          ctx.beginPath();
          ctx.moveTo(x, gY - th);
          ctx.lineTo(x - 28, gY - 12);
          ctx.lineTo(x + 28, gY - 12);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x, gY - th - 24);
          ctx.lineTo(x - 22, gY - th * 0.48);
          ctx.lineTo(x + 22, gY - th * 0.48);
          ctx.closePath();
          ctx.fill();
        }
      } else if (b === 'valley') {
        // Tall animated cascading waterfalls on the far cliffs
        const spacing = 420;
        const start = -((this.cameraX * 0.22) % spacing);
        for (let x = start + 140; x < w + spacing; x += spacing) {
          const wfGrad = ctx.createLinearGradient(x, gY - 230, x, gY);
          wfGrad.addColorStop(0, '#bae6fd');
          wfGrad.addColorStop(1, '#38bdf8');
          ctx.fillStyle = wfGrad;
          ctx.globalAlpha = 0.78;
          ctx.fillRect(x - 26, gY - 220, 52, 220);
          // Moving white foam lines
          ctx.fillStyle = '#ffffff';
          for (let f = 0; f < 5; f++) {
            const fy = gY - 210 + ((this.time * 140 + f * 48) % 210);
            ctx.fillRect(x - 20 + (f % 3) * 14, fy, 6, 20);
          }
          ctx.globalAlpha = 1;
        }
      } else if (b === 'volcano') {
        // Distant smoking volcano peak
        const vx = w * 0.56 - ((this.cameraX * 0.08) % (w + 300)) + 120;
        ctx.fillStyle = '#3b1d1d';
        ctx.beginPath();
        ctx.moveTo(vx - 190, gY);
        ctx.lineTo(vx - 38, gY - 245);
        ctx.lineTo(vx + 38, gY - 245);
        ctx.lineTo(vx + 190, gY);
        ctx.closePath();
        ctx.fill();
        // Glowing crater rim
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.ellipse(vx, gY - 244, 38, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        // Smoke puffs
        for (let i = 0; i < 4; i++) {
          const sy = gY - 265 - ((this.time * 24 + i * 32) % 120);
          const sx = vx + Math.sin(this.time + i) * 20;
          ctx.fillStyle = 'rgba(254, 215, 170, ' + (0.45 - (gY - 265 - sy) / 300) + ')';
          ctx.beginPath();
          ctx.arc(sx, sy, 18 + i * 6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (b === 'city') {
        // Glowing futuristic Power City skyline
        const spacing = 95;
        const start = -((this.cameraX * 0.28) % spacing);
        for (let x = start - spacing; x < w + spacing; x += spacing) {
          const idx = Math.abs(Math.floor((x + this.cameraX * 0.28) / spacing));
          const bh = 95 + (idx * 53) % 165;
          const bw = 58 + (idx % 3) * 14;
          ctx.fillStyle = idx % 2 === 0 ? '#1e293b' : '#0f172a';
          ctx.fillRect(x, gY - bh, bw, bh);
          ctx.strokeStyle = idx % 3 === 0 ? '#38bdf8' : '#f472b6';
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.55;
          ctx.strokeRect(x + 1, gY - bh + 1, bw - 2, bh - 2);
          // Windows
          ctx.fillStyle = idx % 2 === 0 ? '#fde047' : '#67e8f9';
          for (let wy = gY - bh + 16; wy < gY - 24; wy += 22) {
            for (let wx = x + 10; wx < x + bw - 14; wx += 16) {
              if ((wx + wy + idx) % 5 !== 0) {
                ctx.fillRect(wx, wy, 7, 10);
              }
            }
          }
          ctx.globalAlpha = 1;
        }
      } else if (b === 'coast') {
        // Sparkling distant sea horizon strip
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, gY - 76, w, 76);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (let i = 0; i < 16; i++) {
          const wx = ((i * 110 + this.time * 26 - this.cameraX * 0.3) % (w + 110) + (w + 110)) % (w + 110) - 40;
          const wy = gY - 62 + (i % 4) * 14;
          ctx.fillRect(wx, wy, 36, 3);
        }
      } else if (b === 'mountain') {
        // Snow caps hint on high peaks
        const spacing = 220;
        const start = -((this.cameraX * 0.12) % spacing);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        for (let x = start - spacing; x < w + spacing; x += spacing) {
          ctx.beginPath();
          ctx.moveTo(x, gY - 190);
          ctx.lineTo(x - 32, gY - 135);
          ctx.lineTo(x - 10, gY - 144);
          ctx.lineTo(x + 8, gY - 130);
          ctx.lineTo(x + 34, gY - 138);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    _drawGround(ctx, gY, pal) {
      const startX = Math.floor((this.cameraX - 120) / 80) * 80;
      const endX = this.cameraX + this.width + 240;
      const groundH = this.height - gY + 60;

      // Base soil/rock
      const gGrad = ctx.createLinearGradient(0, gY, 0, gY + groundH);
      gGrad.addColorStop(0, pal.groundMid);
      gGrad.addColorStop(1, pal.groundBot);
      ctx.fillStyle = gGrad;
      ctx.fillRect(startX, gY, endX - startX, groundH);

      // Vibrant top ledge strip
      ctx.fillStyle = pal.groundTop;
      ctx.fillRect(startX, gY, endX - startX, 18);

      // Decorative grass / track / road details
      for (let x = startX; x < endX; x += 80) {
        if (this.world.biome === 'city') {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillRect(x + 14, gY + 6, 40, 5);
        } else if (this.world.biome === 'cavern') {
          ctx.fillStyle = '#a8a29e';
          ctx.fillRect(x + 8, gY + 3, 28, 8);
          ctx.fillRect(x + 48, gY + 6, 22, 6);
        } else if (this.world.biome === 'forest' || this.world.biome === 'valley') {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.moveTo(x + 10, gY);
          ctx.lineTo(x + 16, gY - 10);
          ctx.lineTo(x + 22, gY);
          ctx.lineTo(x + 28, gY - 13);
          ctx.lineTo(x + 35, gY);
          ctx.fill();
        }
        // Subtle strata stone lines
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + 16, gY + 36, 34, 10);
        ctx.fillRect(x + 44, gY + 62, 26, 8);
      }

      // Small path signposts / pebbles along the ground
      if (this.mode === 'play') {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(START_X - 60, gY + 2);
        ctx.lineTo(this.finishX + 60, gY + 2);
        ctx.stroke();
      }
    }

    _drawStation(ctx, st, gY) {
      const p = st.progress; // 0 = locked, 1 = opened/activated
      const x = st.x;
      const glowAlpha = st.activated ? 0.55 + Math.sin(this.time * 6) * 0.2 : 0.15;

      ctx.save();
      switch (st.reaction) {
        case 'solar-gate':
          this._drawSolarGate(ctx, x, gY, p, st, glowAlpha);
          break;
        case 'wind-fan':
          this._drawWindFanGate(ctx, x, gY, p, st);
          break;
        case 'water-bridge':
          this._drawWaterBridge(ctx, x, gY, p, st);
          break;
        case 'geo-station':
          this._drawGeoStation(ctx, x, gY, p, st);
          break;
        case 'bio-arch':
          this._drawBioArch(ctx, x, gY, p, st);
          break;
        case 'vault-lock':
          this._drawVaultLock(ctx, x, gY, p);
          break;
        case 'fossil-gate':
          this._drawFossilGate(ctx, x, gY, p);
          break;
        case 'mining-cart':
          this._drawMiningCart(ctx, x, gY, p, st);
          break;
        case 'oil-dock':
          this._drawOilDock(ctx, x, gY, p, st);
          break;
        case 'gas-airlock':
          this._drawGasAirlock(ctx, x, gY, p);
          break;
        case 'nuclear-station':
          this._drawNuclearStation(ctx, x, gY, p);
          break;
        case 'boat-farm':
          this._drawBoatCrossing(ctx, x, gY, p, st, true);
          break;
        case 'boat-single':
          this._drawBoatCrossing(ctx, x, gY, p, st, false);
          break;
        case 'cable-car':
          this._drawCableCar(ctx, x, gY, p, st);
          break;
        case 'eco-portal':
          this._drawEcoPortal(ctx, x, gY, p);
          break;
        case 'gear-gate':
        default:
          this._drawGearGate(ctx, x, gY, p, st);
          break;
      }

      // Floating glowing beacon indicator when locked
      if (!st.activated) {
        const by = gY - 178 + Math.sin(this.time * 4 + st.index) * 6;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(x, by + 12);
        ctx.lineTo(x - 10, by - 4);
        ctx.lineTo(x + 10, by - 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawSolarGate(ctx, x, gY, p) {
      // Sunbeams down onto panel when activated
      if (p > 0.05) {
        ctx.fillStyle = 'rgba(253, 224, 71, ' + (0.28 * p) + ')';
        ctx.beginPath();
        ctx.moveTo(x + 70, 0);
        ctx.lineTo(x + 120, 0);
        ctx.lineTo(x + 30, gY - 125);
        ctx.lineTo(x - 30, gY - 125);
        ctx.closePath();
        ctx.fill();
      }
      // Pillars
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 36, gY - 148, 20, 148);
      ctx.fillRect(x + 16, gY - 148, 20, 148);
      // Angled Solar panel roof
      ctx.save();
      ctx.translate(x, gY - 152);
      ctx.rotate(-0.18);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-52, -16, 104, 24);
      ctx.fillStyle = p > 0 ? '#38bdf8' : '#1d4ed8';
      for (let i = -44; i < 42; i += 22) {
        ctx.fillRect(i, -12, 18, 16);
      }
      ctx.restore();
      // Energy gate shield sliding up
      const lift = p * 126;
      ctx.fillStyle = p > 0.1 ? 'rgba(250, 204, 21, 0.72)' : 'rgba(239, 68, 68, 0.78)';
      ctx.fillRect(x - 16, gY - 128 - lift * 0.85, 32, Math.max(0, 128 - lift));
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(x, gY - 144, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawWindFanGate(ctx, x, gY, p, st) {
      // Wind turbine tower
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x - 7, gY - 156, 14, 156);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x - 18, gY - 16, 36, 16);
      // Spinning blades
      ctx.save();
      ctx.translate(x, gY - 154);
      ctx.rotate(st.fanAngle);
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-7, -58);
        ctx.lineTo(5, -52);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Mist / leaf wall blown away on activation
      if (p < 0.98) {
        const push = p * 160;
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(x + 20 + push, gY - 50, 44, 0, Math.PI * 2);
        ctx.arc(x + 36 + push, gY - 90, 36, 0, Math.PI * 2);
        ctx.arc(x + 12 + push, gY - 102, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Wind ribbons
      if (p > 0.05) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 4;
        for (let r = 0; r < 3; r++) {
          const rx = x + ((this.time * 260 + r * 70) % 210);
          ctx.beginPath();
          ctx.moveTo(rx, gY - 60 - r * 32);
          ctx.lineTo(rx + 44, gY - 60 - r * 32);
          ctx.stroke();
        }
      }
    }

    _drawWaterBridge(ctx, x, gY, p, st) {
      // Stone cliff embankments flanking the river
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 22, gY, 16, 92);
      ctx.fillRect(x + 196, gY, 16, 92);
      // River chasm with layered gradient & whitewater ripples
      const rGrad = ctx.createLinearGradient(0, gY, 0, gY + 92);
      rGrad.addColorStop(0, '#38bdf8');
      rGrad.addColorStop(0.35, '#0ea5e9');
      rGrad.addColorStop(1, '#0369a1');
      ctx.fillStyle = rGrad;
      ctx.fillRect(x - 6, gY + 6, 202, 86);
      ctx.fillStyle = 'rgba(224,242,254,0.75)';
      for (let i = 0; i < 6; i++) {
        const wx = x + ((i * 40 + this.time * 55) % 180);
        ctx.fillRect(wx, gY + 14 + (i % 2) * 14, 24, 4);
      }
      // Spinning waterwheel
      ctx.save();
      ctx.translate(x - 18, gY - 24);
      ctx.rotate(st.wheelAngle);
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-3, -40, 6, 80);
      }
      ctx.restore();
      // Drawbridge rotating smoothly from upright (PI/2) down to flat (0)
      ctx.save();
      ctx.translate(x - 8, gY + 2);
      ctx.rotate(-(1 - p) * (Math.PI * 0.48));
      ctx.fillStyle = '#b45309';
      ctx.fillRect(0, -10, 208, 18);
      ctx.fillStyle = p > 0.6 ? '#38bdf8' : '#78350f';
      for (let b = 10; b < 200; b += 26) {
        ctx.fillRect(b, -12, 18, 8);
      }
      ctx.restore();
    }

    _drawGeoStation(ctx, x, gY, p) {
      // Glowing geothermal vent & steam column
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 40, gY - 38, 80, 38);
      ctx.fillStyle = '#14b8a6';
      ctx.fillRect(x - 18, gY - 46, 36, 12);
      // Rising steam puffs
      for (let i = 0; i < 4; i++) {
        const sy = gY - 56 - ((this.time * (p > 0 ? 110 : 40) + i * 28) % 105);
        ctx.fillStyle = p > 0 ? 'rgba(94, 234, 212, 0.7)' : 'rgba(226, 232, 240, 0.45)';
        ctx.beginPath();
        ctx.arc(x + Math.sin(this.time * 4 + i) * 10, sy, 14 + i * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Stone lift barrier lowering into place
      const gateY = gY - 125 - p * 95;
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(x - 24, gateY, 48, 125);
      ctx.fillStyle = '#5eead4';
      ctx.fillRect(x - 10, gateY + 18, 20, 88);
    }

    _drawBioArch(ctx, x, gY, p) {
      // Living wooden arch
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(x, gY - 68, 68, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(x - 79, gY - 68, 22, 68);
      ctx.fillRect(x + 57, gY - 68, 22, 68);
      // Glowing biomass lanterns
      ctx.fillStyle = p > 0 ? '#a3e635' : '#65a30d';
      ctx.beginPath();
      ctx.arc(x - 68, gY - 82, 12, 0, Math.PI * 2);
      ctx.arc(x + 68, gY - 82, 12, 0, Math.PI * 2);
      ctx.arc(x, gY - 136, 15, 0, Math.PI * 2);
      ctx.fill();
      // Vine gate parting to the sides
      const part = p * 56;
      ctx.fillStyle = '#15803d';
      ctx.fillRect(x - 56 - part * 0.4, gY - 118, Math.max(0, 56 - part), 118);
      ctx.fillRect(x + part * 1.4, gY - 118, Math.max(0, 56 - part), 118);
    }

    _drawVaultLock(ctx, x, gY, p) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 42, gY - 150, 84, 150);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x - 28, gY - 128, 56, 128);
      // Retracting brass bars
      const retract = p * 116;
      ctx.fillStyle = '#f59e0b';
      for (let bx = -18; bx <= 18; bx += 18) {
        ctx.fillRect(x + bx - 5, gY - 128, 10, Math.max(0, 126 - retract));
      }
      // Lock core
      ctx.fillStyle = p > 0 ? '#4ade80' : '#ef4444';
      ctx.beginPath();
      ctx.arc(x, gY - 136, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawFossilGate(ctx, x, gY, p) {
      // Heavy industrial stone arch
      ctx.fillStyle = '#57534e';
      ctx.fillRect(x - 48, gY - 146, 96, 146);
      ctx.fillStyle = '#292524';
      ctx.fillRect(x - 30, gY - 122, 60, 122);
      // Lifting amber blast door
      const lift = p * 115;
      ctx.fillStyle = '#d97706';
      ctx.fillRect(x - 30, gY - 122 - lift * 0.65, 60, Math.max(0, 118 - lift * 0.95));
      // Hazard stripes
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(x - 30, gY - 22 - lift * 0.65, 60, Math.max(0, 12 - lift * 0.12));
      ctx.fillStyle = p > 0 ? '#4ade80' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(x - 26, gY - 136, 7, 0, Math.PI * 2);
      ctx.arc(x + 26, gY - 136, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawMiningCart(ctx, x, gY, p, st) {
      // Rails
      ctx.fillStyle = '#78716c';
      ctx.fillRect(x - 130, gY - 5, 290, 6);
      // Tunnel rock frame
      ctx.strokeStyle = '#57534e';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(x + 12, gY - 40, 58, Math.PI, 0);
      ctx.stroke();
      // Wooden barricade before smashed
      if (!st.cartSmashed) {
        ctx.fillStyle = '#92400e';
        ctx.fillRect(x + 4, gY - 82, 14, 82);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(x - 18, gY - 64, 58, 12);
        ctx.fillRect(x - 18, gY - 38, 58, 12);
      }
      // Coal mining cart charging forward!
      const cx = st.cartX;
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.moveTo(cx - 28, gY - 40);
      ctx.lineTo(cx + 28, gY - 40);
      ctx.lineTo(cx + 20, gY - 12);
      ctx.lineTo(cx - 20, gY - 12);
      ctx.closePath();
      ctx.fill();
      // Coal chunks mound
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(cx - 10, gY - 42, 11, 0, Math.PI * 2);
      ctx.arc(cx + 6, gY - 46, 13, 0, Math.PI * 2);
      ctx.arc(cx + 16, gY - 40, 9, 0, Math.PI * 2);
      ctx.fill();
      // Cart wheels
      ctx.fillStyle = '#71717a';
      ctx.beginPath();
      ctx.arc(cx - 14, gY - 9, 8, 0, Math.PI * 2);
      ctx.arc(cx + 14, gY - 9, 8, 0, Math.PI * 2);
      ctx.fill();
      // Headlight beam
      if (st.activated) {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
        ctx.beginPath();
        ctx.moveTo(cx + 26, gY - 30);
        ctx.lineTo(cx + 130, gY - 58);
        ctx.lineTo(cx + 130, gY - 2);
        ctx.closePath();
        ctx.fill();
      }
      void p;
    }

    _drawOilDock(ctx, x, gY, p) {
      // Concrete harbor dock walls framing the dark channel
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 18, gY, 14, 82);
      ctx.fillRect(x + 180, gY, 14, 82);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 20, gY - 3, 18, 8);
      ctx.fillRect(x + 178, gY - 3, 18, 8);
      // Dark channel with subtle animated sheen
      const cGrad = ctx.createLinearGradient(0, gY, 0, gY + 82);
      cGrad.addColorStop(0, '#0f172a');
      cGrad.addColorStop(0.5, '#1e293b');
      cGrad.addColorStop(1, '#09090b');
      ctx.fillStyle = cGrad;
      ctx.fillRect(x - 4, gY + 8, 184, 74);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      for (let i = 0; i < 4; i++) {
        const rx = x + 12 + ((i * 44 + this.time * 24) % 150);
        ctx.fillRect(rx, gY + 18 + (i % 2) * 14, 24, 3);
      }
      // Steel pumpjack silhouette nodding
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x - 42, gY);
      ctx.lineTo(x - 24, gY - 88);
      ctx.lineTo(x - 6, gY);
      ctx.stroke();
      ctx.save();
      ctx.translate(x - 24, gY - 88);
      ctx.rotate(Math.sin(this.time * (p > 0 ? 5.5 : 1.2)) * 0.25);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-38, -6, 76, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(38, 0, 12, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.restore();
      // Sliding dock bridge
      ctx.save();
      ctx.translate(x - 6, gY + 2);
      ctx.rotate(-(1 - p) * (Math.PI * 0.45));
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, -10, 190, 18);
      ctx.fillStyle = p > 0.6 ? '#22c55e' : '#f59e0b';
      ctx.fillRect(10, -14, 170, 6);
      ctx.restore();
    }

    _drawGasAirlock(ctx, x, gY, p) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x - 42, gY - 150, 84, 150);
      // Clean cyan flame inside upper core
      ctx.fillStyle = p > 0 ? '#22d3ee' : '#0284c7';
      ctx.beginPath();
      ctx.moveTo(x, gY - 144 - (p > 0 ? Math.sin(this.time * 18) * 5 : 0));
      ctx.quadraticCurveTo(x + 18, gY - 122, x, gY - 108);
      ctx.quadraticCurveTo(x - 18, gY - 122, x, gY - 144);
      ctx.fill();
      // Pressurized sliding doors
      const spread = p * 34;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x - 28 - spread, gY - 102, 26, 102);
      ctx.fillRect(x + 2 + spread, gY - 102, 26, 102);
    }

    _drawNuclearStation(ctx, x, gY, p) {
      // Twin cooling towers behind the track
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(x - 52, gY);
      ctx.quadraticCurveTo(x - 36, gY - 68, x - 44, gY - 122);
      ctx.lineTo(x + 4, gY - 122);
      ctx.quadraticCurveTo(x - 4, gY - 68, x + 12, gY);
      ctx.closePath();
      ctx.fill();
      // Steam cloud above tower
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      const stY = gY - 138 - (this.time * 22) % 36;
      ctx.beginPath();
      ctx.arc(x - 20, stY, 18, 0, Math.PI * 2);
      ctx.arc(x - 4, stY - 12, 15, 0, Math.PI * 2);
      ctx.fill();
      // Containment cyan ring gate
      ctx.strokeStyle = p > 0 ? '#22d3ee' : '#64748b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(x + 22, gY - 64, 52, 0, Math.PI * 2);
      ctx.stroke();
      // Energy sky-bridge extending forward
      if (p > 0.05) {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.72)';
        ctx.fillRect(x + 22, gY - 8, p * 185, 10);
      } else {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.45)';
        ctx.fillRect(x + 12, gY - 110, 20, 110);
      }
    }

    _drawBoatCrossing(ctx, x, gY, p, st, isFarm) {
      // Sparkling ocean bay extending right
      const waterW = 390;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x + 5, gY, waterW, 92);
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i < 8; i++) {
        const wx = x + 15 + ((i * 52 + this.time * 38) % (waterW - 25));
        ctx.fillRect(wx, gY + 10 + (i % 2) * 14, 28, 4);
      }

      // Offshore wind turbine(s) in the background sea!
      const positions = isFarm ? [x + 100, x + 185, x + 270, x + 345] : [x + 205];
      positions.forEach((tx, idx) => {
        const h = isFarm ? 115 + (idx % 2) * 18 : 148;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(tx - 5, gY - h, 10, h + 16);
        // Orange/yellow foundation base in water
        ctx.fillStyle = '#facc15';
        ctx.fillRect(tx - 9, gY - 14, 18, 22);
        // Blades
        ctx.save();
        ctx.translate(tx, gY - h);
        ctx.rotate(st.fanAngle + idx * 0.9);
        for (let b = 0; b < 3; b++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-5, -42);
          ctx.lineTo(4, -36);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = isFarm ? '#06b6d4' : '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Wooden pier
      ctx.fillStyle = '#92400e';
      ctx.fillRect(x - 28, gY - 6, 42, 16);

      // Explorer Adventure Boat
      const bx = st.activated && this.travel && this.travel.stationIndex === st.index && this.player.state === 'boat'
        ? this.player.x
        : (p >= 1 ? x + 365 : x + 48);
      const bob = Math.sin(this.time * 4.5) * 4;
      ctx.save();
      ctx.translate(bx, gY + bob);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-42, -10);
      ctx.lineTo(44, -10);
      ctx.lineTo(30, 14);
      ctx.lineTo(-30, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-34, -16, 68, 7);
      // Small sail/mast
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-4, -52, 5, 36);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(1, -50);
      ctx.lineTo(26, -26);
      ctx.lineTo(1, -22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawCableCar(ctx, x, gY, p, st) {
      // Onshore hillside wind turbines behind!
      [x + 65, x + 175, x + 285].forEach((tx, idx) => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(tx - 4, gY - 122, 8, 122);
        ctx.save();
        ctx.translate(tx, gY - 122);
        ctx.rotate(st.fanAngle + idx * 1.1);
        for (let b = 0; b < 3; b++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-4, -36);
          ctx.lineTo(3, -32);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Overhead cable wire
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - 10, gY - 135);
      ctx.quadraticCurveTo(x + 175, gY - 188, x + 360, gY - 135);
      ctx.stroke();

      // Tower pylons
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 16, gY - 140, 12, 140);
      ctx.fillRect(x + 354, gY - 140, 12, 140);

      // Gondola car
      const frac = st.cablePos;
      const cx = x - 10 + frac * 370;
      const cy = gY - 135 - Math.sin(frac * Math.PI) * 26;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - 2, cy, 4, 34);
      ctx.fillStyle = p > 0 ? '#22c55e' : '#eab308';
      ctx.fillRect(cx - 28, cy + 32, 56, 42);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(cx - 20, cy + 40, 40, 18);
    }

    _drawEcoPortal(ctx, x, gY, p) {
      // Rainbow beacon bridge
      const colors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];
      colors.forEach((col, i) => {
        ctx.strokeStyle = col;
        ctx.globalAlpha = p > 0 ? 0.92 : 0.35;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(x, gY, 74 - i * 8, Math.PI, 0);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      // Energy gate shield
      if (p < 0.95) {
        ctx.fillStyle = 'rgba(74, 222, 128, ' + (0.65 * (1 - p)) + ')';
        ctx.fillRect(x - 10, gY - 72, 20, 72);
      }
    }

    _drawGearGate(ctx, x, gY, p, st) {
      // Citadel pillars
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 52, gY - 150, 22, 150);
      ctx.fillRect(x + 30, gY - 150, 22, 150);
      // Giant rotating gear above
      ctx.save();
      ctx.translate(x, gY - 144);
      ctx.rotate(st.wheelAngle * (p > 0 ? 1.6 : 0.2));
      ctx.fillStyle = '#f59e0b';
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-6, -34, 12, 14);
      }
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Twin opening doors
      const spread = p * 32;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x - 30 - spread, gY - 118, 28, 118);
      ctx.fillRect(x + 2 + spread, gY - 118, 28, 118);
    }

    _drawFinishPortal(ctx, x, gY) {
      // Grand Power City arrival portal arch
      const grad = ctx.createRadialGradient(x, gY - 90, 12, x, gY - 90, 110);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.8)');
      grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, gY - 90, 110, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(x, gY, 92, Math.PI, 0);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(x, gY, 76, Math.PI, 0);
      ctx.stroke();

      // Banner sign
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 74, gY - 134, 148, 34);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 74, gY - 134, 148, 34);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 16px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NEXT ZONE!', x, gY - 117);
    }

    _drawToken(ctx, tok, gY) {
      if (tok.collected && tok.collectAnim >= 1) return;
      ctx.save();
      const scale = tok.collected ? 1 + tok.collectAnim * 0.9 : 1;
      const alpha = tok.collected ? 1 - tok.collectAnim : 1;
      ctx.translate(tok.x, gY + tok.y - (tok.collected ? tok.collectAnim * 48 : 0));
      ctx.scale(scale * (0.75 + Math.abs(Math.cos(tok.phase)) * 0.25), scale);
      ctx.globalAlpha = alpha;

      // Halo
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      // Hexagon energy gem
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        const px = Math.cos(a) * 14;
        const py = Math.sin(a) * 14;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lightning bolt icon inside gem
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(2, -8);
      ctx.lineTo(-5, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-2, 8);
      ctx.lineTo(5, -1);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawExplorer(ctx, x, groundY) {
      const p = this.player;
      const walking = p.state === 'walk';
      const celebrating = p.state === 'celebrate';
      const riding = p.state === 'boat' || p.state === 'cable';
      const legSwing = walking ? Math.sin(p.walkPhase) * 15 : 0;
      const armSwing = walking ? -Math.sin(p.walkPhase) * 14 : (celebrating ? -38 : 0);
      const bob = walking ? Math.abs(Math.sin(p.walkPhase)) * -5 : Math.sin(this.time * 3.5) * -2.2;

      ctx.save();
      ctx.translate(x, groundY);

      // Soft ground shadow
      if (!riding) {
        const shadowScale = Math.max(0.45, 1 + this.player.y / 220);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(0, -this.player.y + 3, 24 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(0, bob);
      ctx.scale(p.squashX, p.squashY);

      // Fluttering scarf behind shoulders
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -48);
      ctx.quadraticCurveTo(
        -26, -46 + Math.sin(this.time * 9) * 8,
        -42 - (walking ? 10 : 0), -40 + Math.cos(this.time * 7) * 9
      );
      ctx.stroke();

      // Adventure backpack with glowing energy gauge
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(-24, -52, 16, 26);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-24, -52, 16, 26);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-20, -47, 8, 12);

      // Legs & boots
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      // Back leg
      ctx.beginPath();
      ctx.moveTo(-4, -26);
      ctx.lineTo(-4 - legSwing, -6);
      ctx.stroke();
      // Front leg
      ctx.beginPath();
      ctx.moveTo(6, -26);
      ctx.lineTo(6 + legSwing, -6);
      ctx.stroke();
      // Boots
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-10 - legSwing, -10, 16, 9);
      ctx.fillRect(0 + legSwing, -10, 16, 9);

      // Explorer jacket torso
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(-14, -56, 28, 34, 8);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Jacket belt
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-14, -33, 28, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -43, 5, 0, Math.PI * 2);
      ctx.fill();

      // Arms
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(8, -48);
      ctx.lineTo(18 + (celebrating ? 6 : armSwing * 0.6), celebrating ? -78 : -32 + armSwing * 0.4);
      ctx.stroke();
      // Hand
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(18 + (celebrating ? 6 : armSwing * 0.6), celebrating ? -78 : -32 + armSwing * 0.4, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, -72, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Rosy cheek & smile
      ctx.fillStyle = '#fb7185';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(9, -68, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(7, -73, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, -74, 1.0, 0, Math.PI * 2);
      ctx.fill();
      // Happy mouth
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(6, -67, 5, 0.15, Math.PI * 0.72);
      ctx.stroke();

      // Hair / Explorer cap with glowing emblem
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(0, -76, 19, Math.PI * 1.02, -0.02);
      ctx.closePath();
      ctx.fill();
      // Cap visor
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(0, -80, 26, 6);
      // Goggles on cap
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(7, -84, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    _drawParticles(ctx) {
      this.particles.forEach((pt) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
        ctx.fillStyle = pt.color;
        ctx.translate(pt.x, pt.y);
        if (pt.confetti) {
          ctx.rotate(pt.rot);
          ctx.fillRect(-pt.size / 2, -pt.size / 3, pt.size, pt.size * 0.65);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
    }

    _drawAmbientParticles(ctx, pal) {
      const pType = pal.particle;
      this.ambientParticles.forEach((p) => {
        ctx.save();
        ctx.globalAlpha = p.alpha * (0.65 + Math.sin(p.phase) * 0.35);
        if (pType === 'leaf') {
          ctx.fillStyle = '#86efac';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 1.2, p.size * 0.6, p.phase, 0, Math.PI * 2);
          ctx.fill();
        } else if (pType === 'ember') {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        } else if (pType === 'snow') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else if (pType === 'sparkle' || pType === 'citylight') {
          ctx.fillStyle = pType === 'sparkle' ? '#38bdf8' : '#fde047';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
    }

    destroy() {
      if (this.rafId) global.cancelAnimationFrame(this.rafId);
      if (this._resizeHandler) global.removeEventListener('resize', this._resizeHandler);
    }
  }

  global.EnergyQuest = global.EnergyQuest || {};
  global.EnergyQuest.AdventureEngine = AdventureEngine;
})(window);
