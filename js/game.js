import * as THREE from 'three';
import { World3D, WORLD_LOCATIONS } from './world3d.js';
import {
  GUN_CATALOG,
  SolisHero,
  LyraAlly,
  VaelkorBoss,
  ShadowThrall,
  VFXManager,
} from './entities3d.js';
import { SolarPuzzle } from './puzzle.js';
import { SoundEngine } from './audio.js';

const LEVEL_TIME_SECONDS = 180; // 3:00 countdown

const VAELKOR_LINES = [
  'The sun bleeds... and the Canopy will drown in purple night.',
  'Run to your little cave, Solis. My Shadow Kingdom consumes all.',
  'Feel the eclipse tighten around your heart!',
  'Your borrowed light cannot stop the Sun-Eater!',
];

class SunfallGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.world = new World3D(this.canvas);
    this.sound = new SoundEngine();
    this.vfx = new VFXManager(this.world.scene);

    this.solis = new SolisHero(this.world.scene);
    this.lyra = new LyraAlly(this.world.scene);
    this.boss = null;
    this.thralls = [];

    // Persistent progression
    this.coins = 0;
    this.unlockedGuns = new Set(['pistol']);
    this.equippedGunId = 'pistol';
    this.solisLevel = 1;
    this.stageLevel = 1;

    this._loadProgress();
    this.solis.equipGun(this.equippedGunId);

    // Game State
    this.state = 'TITLE'; // TITLE | PLAYING | PUZZLE | PAUSED | VICTORY | GAMEOVER
    this.modalReturnState = 'TITLE';
    this.elapsed = 0;
    this.timeRemaining = LEVEL_TIME_SECONDS;
    this.corruption = 0;
    this.altarSolved = false;

    // Player stats & cooldowns
    this.maxHp = 100;
    this.hp = 100;
    this.shootCd = 0;
    this.dashCd = 0;
    this.dashActive = 0;
    this.invulnTimer = 0;
    this.beamCd = 0;
    this.novaCd = 0;
    this.heartbeatCd = 0;
    this.thrallSpawnCd = 8;

    // Camera / Input
    this.yaw = 0;
    this.pitch = 0.12;
    this.keys = {};
    this.isFiring = false;
    this.isDraggingLook = false;
    this.lastMouse = { x: 0, y: 0 };
    this.joyVec = { x: 0, y: 0 };

    // Tutorial & Subtitle timers
    this.tutorialDismissed = false;
    this.tutorialStep = 0;
    this.tutorialFadeTimer = 0;
    this.subtitleTimer = 0;
    this.toastTimer = 0;
    this.vignetteTimer = 0;
    this.healFlashTimer = 0;
    this.vaelkorLineIndex = 0;
    this.nextTauntAt = 155;

    this._cacheDOM();
    this._initPuzzle();
    this._bindEvents();
    this._refreshArmoryUI();
    this._syncSettingsUI();

    // Start title background orbit
    this.solis.group.position.copy(WORLD_LOCATIONS.SPAWN);
    this.lyra.group.position.set(WORLD_LOCATIONS.SPAWN.x - 2.2, 0, WORLD_LOCATIONS.SPAWN.z + 1.2);
    this._spawnLevelEntities(1);

    this.lastFrameTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _cacheDOM() {
    this.dom = {
      titleScreen: document.getElementById('title-screen'),
      hud: document.getElementById('hud'),
      crosshair: document.getElementById('crosshair'),
      damageVignette: document.getElementById('damage-vignette'),
      healVignette: document.getElementById('heal-vignette'),
      corruptionVignette: document.getElementById('corruption-vignette'),

      // HUD Top-Left
      hudLevel: document.getElementById('hud-level'),
      hudCoins: document.getElementById('hud-coins'),
      hudWeaponName: document.getElementById('hud-weapon-name'),
      hpFill: document.getElementById('hp-fill'),
      hpText: document.getElementById('hp-text'),
      btnPowerGun: document.getElementById('btn-power-gun'),
      btnPowerBeam: document.getElementById('btn-power-beam'),
      btnPowerNova: document.getElementById('btn-power-nova'),
      lockBeam: document.getElementById('lock-beam'),
      lockNova: document.getElementById('lock-nova'),
      cdBeam: document.getElementById('cd-beam'),
      cdNova: document.getElementById('cd-nova'),

      // HUD Top-Center
      hudTimer: document.getElementById('hud-timer'),
      hudCorruption: document.getElementById('hud-corruption'),
      hudEclipseShadow: document.getElementById('hud-eclipse-shadow'),
      sunProgressFill: document.getElementById('sun-progress-fill'),
      hudLocation: document.getElementById('hud-location'),

      // HUD Top-Right
      btnLyraTask: document.getElementById('btn-lyra-task'),
      lyraTaskLabel: document.getElementById('lyra-task-label'),

      // Dynamic Overlays
      bossHud: document.getElementById('boss-hud'),
      bossHpText: document.getElementById('boss-hp-text'),
      bossHpFill: document.getElementById('boss-hp-fill'),
      tutorialBanner: document.getElementById('tutorial-banner'),
      tutorialText: document.getElementById('tutorial-text'),
      tutorialBadge: document.querySelector('.tutorial-badge'),
      vaelkorSubtitle: document.getElementById('vaelkor-subtitle'),
      subtitleSpeaker: document.getElementById('subtitle-speaker'),
      subtitleLine: document.getElementById('subtitle-line'),
      interactPrompt: document.getElementById('interact-prompt'),
      interactText: document.getElementById('interact-text'),
      toastBanner: document.getElementById('toast-banner'),

      // Mobile touch
      touchBeam: document.getElementById('touch-beam'),
      touchNova: document.getElementById('touch-nova'),
      touchDash: document.getElementById('touch-dash'),
      touchShoot: document.getElementById('touch-shoot'),
      joystickZone: document.getElementById('joystick-zone'),
      joystickKnob: document.getElementById('joystick-knob'),

      // Modals
      modalPuzzle: document.getElementById('modal-puzzle'),
      modalArmory: document.getElementById('modal-armory'),
      modalSettings: document.getElementById('modal-settings'),
      modalHowto: document.getElementById('modal-howto'),
      modalEndgame: document.getElementById('modal-endgame'),

      armoryCoins: document.getElementById('armory-coins'),
      armoryGrid: document.getElementById('armory-grid'),
      toggleMusic: document.getElementById('toggle-music'),
      toggleSfx: document.getElementById('toggle-sfx'),

      endgameBadge: document.getElementById('endgame-badge'),
      endgameTitle: document.getElementById('endgame-title'),
      endgameSubtitle: document.getElementById('endgame-subtitle'),
      endgameStats: document.getElementById('endgame-stats'),
      statTime: document.getElementById('stat-time'),
      statCoins: document.getElementById('stat-coins'),
      statCorruption: document.getElementById('stat-corruption'),
      btnEndResume: document.getElementById('btn-end-resume'),
      btnEndNext: document.getElementById('btn-end-next'),
      btnEndArmory: document.getElementById('btn-end-armory'),
      btnEndReplay: document.getElementById('btn-end-replay'),
      btnEndTitle: document.getElementById('btn-end-title'),
    };
  }

  _initPuzzle() {
    this.puzzle = new SolarPuzzle({
      gridEl: document.getElementById('puzzle-grid'),
      sealTopEl: document.getElementById('seal-status-top'),
      sealBlEl: document.getElementById('seal-status-bl'),
      sealBrEl: document.getElementById('seal-status-br'),
      onTileRotate: () => this.sound.playPuzzleRotate(),
      onSolved: () => this._handlePuzzleSolved(),
    });
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.world.resize(window.innerWidth, window.innerHeight);
    });

    // Title Buttons
    document.getElementById('btn-start').addEventListener('click', () => {
      this.sound.ensureContext();
      this.sound.startMusic();
      this.startNewRun(1);
    });
    document.getElementById('btn-title-armory').addEventListener('click', () => this._openArmory('TITLE'));
    document.getElementById('btn-title-settings').addEventListener('click', () => this._openSettings('TITLE'));
    document.getElementById('btn-title-howto').addEventListener('click', () => this._openHowTo('TITLE'));

    // HUD Buttons
    this.dom.btnLyraTask.addEventListener('click', () => this.toggleLyraTask());
    document.getElementById('btn-hud-armory').addEventListener('click', () => this._openArmory('PLAYING'));
    document.getElementById('btn-hud-settings').addEventListener('click', () => this._openSettings('PLAYING'));
    document.getElementById('btn-hud-pause').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-skip-tutorial').addEventListener('click', () => {
      this.tutorialDismissed = true;
      this.dom.tutorialBanner.classList.add('hidden');
      this._showToast('Timer started! Head to the Blue Dot or hunt Vaelkor!');
    });

    this.dom.btnPowerGun.addEventListener('click', () => this.fireGun());
    this.dom.btnPowerBeam.addEventListener('click', () => this.castSolarBeam());
    this.dom.btnPowerNova.addEventListener('click', () => this.castSolarNova());
    this.dom.interactPrompt.addEventListener('click', () => this.triggerInteract());

    // Modals Close / Controls
    document.getElementById('btn-close-puzzle').addEventListener('click', () => this._closePuzzle());
    document.getElementById('btn-reset-puzzle').addEventListener('click', () => this.puzzle.generate());
    document.getElementById('btn-close-armory').addEventListener('click', () => this._closeModal(this.dom.modalArmory));
    document.getElementById('btn-close-settings').addEventListener('click', () => this._closeModal(this.dom.modalSettings));
    document.getElementById('btn-settings-done').addEventListener('click', () => this._closeModal(this.dom.modalSettings));
    document.getElementById('btn-close-howto').addEventListener('click', () => this._closeModal(this.dom.modalHowto));
    document.getElementById('btn-howto-close').addEventListener('click', () => this._closeModal(this.dom.modalHowto));

    // Settings Toggles
    this.dom.toggleMusic.addEventListener('click', () => {
      this.sound.ensureContext();
      this.sound.setMusicEnabled(!this.sound.musicEnabled);
      this._syncSettingsUI();
      this._saveProgress();
    });
    this.dom.toggleSfx.addEventListener('click', () => {
      this.sound.ensureContext();
      this.sound.setSfxEnabled(!this.sound.sfxEnabled);
      this._syncSettingsUI();
      this._saveProgress();
    });

    // Endgame / Pause Buttons
    this.dom.btnEndResume.addEventListener('click', () => this.togglePause());
    this.dom.btnEndNext.addEventListener('click', () => this.startNewRun(this.stageLevel + 1));
    this.dom.btnEndArmory.addEventListener('click', () => this._openArmory(this.state));
    this.dom.btnEndReplay.addEventListener('click', () => this.startNewRun(this.stageLevel));
    this.dom.btnEndTitle.addEventListener('click', () => this.returnToTitle());

    // Keyboard Controls
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys[code] = true;

      if (code === 'Escape') {
        if (!this.dom.modalPuzzle.classList.contains('hidden')) {
          this._closePuzzle();
          return;
        }
        if (!this.dom.modalArmory.classList.contains('hidden')) {
          this._closeModal(this.dom.modalArmory);
          return;
        }
        if (!this.dom.modalSettings.classList.contains('hidden')) {
          this._closeModal(this.dom.modalSettings);
          return;
        }
        if (!this.dom.modalHowto.classList.contains('hidden')) {
          this._closeModal(this.dom.modalHowto);
          return;
        }
        if (this.state === 'PLAYING' || this.state === 'PAUSED') {
          this.togglePause();
        }
        return;
      }

      if (this.state !== 'PLAYING') return;

      if (code === 'Space') {
        e.preventDefault();
        this.isFiring = true;
        this.fireGun();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        this.triggerDash();
      } else if (code === 'KeyE') {
        this.triggerInteract();
      } else if (code === 'KeyF') {
        this.castSolarBeam();
      } else if (code === 'KeyQ') {
        this.castSolarNova();
      } else if (code === 'KeyT') {
        this.toggleLyraTask();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'Space') this.isFiring = false;
    });

    // Mouse Controls on 3D Canvas
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'PLAYING') return;
      this.sound.ensureContext();
      if (e.button === 2) {
        this.isFiring = true;
        this.fireGun();
      } else if (e.button === 0) {
        this.isDraggingLook = true;
        this.lastMouse = { x: e.clientX, y: e.clientY };
        if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
          try {
            this.canvas.requestPointerLock();
          } catch (_) {
            // Fallback drag look handles environments without pointer lock
          }
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.isFiring = false;
      if (e.button === 0) this.isDraggingLook = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.state !== 'PLAYING') return;
      if (document.pointerLockElement === this.canvas) {
        this.yaw -= e.movementX * 0.0024;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0018, -0.35, 0.55);
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse = { x: e.clientX, y: e.clientY };
        this.yaw -= dx * 0.004;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.003, -0.35, 0.55);
      }
    });

    // Mobile Touch Controls
    this._bindTouchControls();
  }

  _bindTouchControls() {
    let joyTouchId = null;
    const maxR = 36;

    const updateJoy = (clientX, clientY) => {
      const rect = this.dom.joystickZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.dom.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyVec.x = dx / maxR;
      this.joyVec.y = dy / maxR;
    };

    this.dom.joystickZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      joyTouchId = t.identifier;
      updateJoy(t.clientX, t.clientY);
    });
    this.dom.joystickZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) updateJoy(t.clientX, t.clientY);
      }
    });
    const resetJoy = () => {
      joyTouchId = null;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      this.dom.joystickKnob.style.transform = 'translate(0px, 0px)';
    };
    this.dom.joystickZone.addEventListener('touchend', resetJoy);
    this.dom.joystickZone.addEventListener('touchcancel', resetJoy);

    // Touch camera drag on canvas
    let lookTouchId = null;
    let lastTouch = { x: 0, y: 0 };
    this.canvas.addEventListener('touchstart', (e) => {
      if (this.state !== 'PLAYING') return;
      const t = e.changedTouches[0];
      lookTouchId = t.identifier;
      lastTouch = { x: t.clientX, y: t.clientY };
    });
    this.canvas.addEventListener('touchmove', (e) => {
      if (this.state !== 'PLAYING') return;
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) {
          const dx = t.clientX - lastTouch.x;
          const dy = t.clientY - lastTouch.y;
          lastTouch = { x: t.clientX, y: t.clientY };
          this.yaw -= dx * 0.0055;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -0.35, 0.55);
        }
      }
    });

    this.dom.touchShoot.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.isFiring = true;
      this.fireGun();
    });
    this.dom.touchShoot.addEventListener('touchend', () => {
      this.isFiring = false;
    });
    this.dom.touchDash.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.triggerDash();
    });
    this.dom.touchBeam.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.castSolarBeam();
    });
    this.dom.touchNova.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.castSolarNova();
    });
  }

  // ==================== PERSISTENCE ====================

  _loadProgress() {
    try {
      const raw = localStorage.getItem('sunfall_save_v1');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.coins === 'number') this.coins = data.coins;
      if (Array.isArray(data.unlockedGuns)) this.unlockedGuns = new Set(['pistol', ...data.unlockedGuns]);
      if (typeof data.equippedGunId === 'string' && this.unlockedGuns.has(data.equippedGunId)) {
        this.equippedGunId = data.equippedGunId;
      }
      if (typeof data.solisLevel === 'number') this.solisLevel = Math.max(1, data.solisLevel);
      if (typeof data.musicEnabled === 'boolean') this.sound.musicEnabled = data.musicEnabled;
      if (typeof data.sfxEnabled === 'boolean') this.sound.sfxEnabled = data.sfxEnabled;
    } catch (_) {
      // Ignore storage errors
    }
  }

  _saveProgress() {
    try {
      localStorage.setItem(
        'sunfall_save_v1',
        JSON.stringify({
          coins: this.coins,
          unlockedGuns: Array.from(this.unlockedGuns),
          equippedGunId: this.equippedGunId,
          solisLevel: this.solisLevel,
          musicEnabled: this.sound.musicEnabled,
          sfxEnabled: this.sound.sfxEnabled,
        })
      );
    } catch (_) {}
  }

  // ==================== RUN & ENTITY MANAGEMENT ====================

  startNewRun(level = 1) {
    this.stageLevel = level;
    this.state = 'PLAYING';
    this.timeRemaining = LEVEL_TIME_SECONDS;
    this.corruption = 0;
    this.altarSolved = false;

    this.maxHp = 100 + (this.solisLevel - 1) * 15;
    this.hp = this.maxHp;
    this.shootCd = 0;
    this.dashCd = 0;
    this.dashActive = 0;
    this.invulnTimer = 0;
    this.beamCd = 0;
    this.novaCd = 0;
    this.vaelkorLineIndex = 0;
    this.nextTauntAt = 160;
    this.thrallSpawnCd = 7;

    this.vfx.clearAll();
    this.world.setZone('canopy');
    this.solis.group.position.copy(WORLD_LOCATIONS.SPAWN);
    this.solis.group.position.y = this.world.getTerrainHeight(WORLD_LOCATIONS.SPAWN.x, WORLD_LOCATIONS.SPAWN.z);
    this.yaw = 0.35; // Gently angled toward Magical Cave & Canopy center
    this.pitch = 0.14;

    this.lyra.group.position.set(WORLD_LOCATIONS.SPAWN.x - 2.2, 0, WORLD_LOCATIONS.SPAWN.z + 1.2);
    this.lyra.setTask('guard');

    this._spawnLevelEntities(level);
    this.puzzle.generate(level - 1);

    // Tutorial state
    this.tutorialDismissed = level > 1;
    this.tutorialStep = 0;
    this.tutorialFadeTimer = 0;

    // UI visibility
    this.dom.titleScreen.classList.add('hidden');
    this.dom.modalEndgame.classList.add('hidden');
    this.dom.modalArmory.classList.add('hidden');
    this.dom.modalSettings.classList.add('hidden');
    this.dom.modalPuzzle.classList.add('hidden');
    this.dom.hud.classList.remove('hidden');
    this.dom.crosshair.classList.remove('hidden');

    this._updatePowerLockUI();
    this._updateHUD();
    this._updateTutorialBanner();

    this._showSubtitle('VAELKOR', 'The sun dims... come face the Shadow Kingdom, Solis!');
    this.sound.playMonsterRoar();
  }

  _spawnLevelEntities(level) {
    if (this.boss) {
      this.world.scene.remove(this.boss.group);
    }
    for (const t of this.thralls) {
      this.world.scene.remove(t.group);
    }
    this.thralls = [];

    const bossHp = 900 + (level - 1) * 350;
    this.boss = new VaelkorBoss(this.world.scene, bossHp);
    this.boss.group.position.copy(WORLD_LOCATIONS.VAELKOR_ARENA);
    this.boss.group.position.y = this.world.getTerrainHeight(
      WORLD_LOCATIONS.VAELKOR_ARENA.x,
      WORLD_LOCATIONS.VAELKOR_ARENA.z
    );

    // Spawn patrol Shadow Thralls
    const thrallOffsets = [
      [-6, -6], [10, -14], [28, -14], [14, -32], [-12, -14],
    ];
    const count = Math.min(thrallOffsets.length, 3 + level);
    for (let i = 0; i < count; i++) {
      const [tx, tz] = thrallOffsets[i];
      this.thralls.push(new ShadowThrall(this.world.scene, tx, tz, 55 + level * 15));
    }
  }

  returnToTitle() {
    this._exitPointerLock();
    this.state = 'TITLE';
    this.dom.modalEndgame.classList.add('hidden');
    this.dom.hud.classList.add('hidden');
    this.dom.crosshair.classList.add('hidden');
    this.dom.titleScreen.classList.remove('hidden');
    this.world.setZone('canopy');
  }

  // ==================== ACTIONS & COMBAT ====================

  _getCurrentGun() {
    return GUN_CATALOG.find((g) => g.id === this.equippedGunId) || GUN_CATALOG[0];
  }

  _getDamageMultiplier() {
    return 1 + (this.solisLevel - 1) * 0.12;
  }

  _getAimDirection() {
    const dir = new THREE.Vector3();
    this.world.camera.getWorldDirection(dir);
    return dir.normalize();
  }

  fireGun() {
    if (this.state !== 'PLAYING' || this.shootCd > 0) return;
    const gun = this._getCurrentGun();
    this.shootCd = gun.cooldown;
    this.solis.triggerRecoil();
    this.sound.playGunshot(gun.id);

    const muzzle = this.solis.getMuzzleWorldPos();
    const camDir = this._getAimDirection();
    const targetPoint = this.world.camera.position.clone().addScaledVector(camDir, 40);
    const baseDir = targetPoint.sub(muzzle).normalize();

    const dmg = Math.round(gun.damage * this._getDamageMultiplier());

    for (let i = 0; i < gun.pellets; i++) {
      const d = baseDir.clone();
      d.x += (Math.random() - 0.5) * gun.spread;
      d.y += (Math.random() - 0.5) * gun.spread * 0.5;
      d.z += (Math.random() - 0.5) * gun.spread;
      d.normalize();

      this.vfx.spawnProjectile({
        origin: muzzle,
        dir: d,
        speed: gun.speed,
        damage: dmg,
        color: gun.color,
        fromPlayer: true,
        radius: gun.id === 'railgun' ? 0.28 : 0.18,
      });
    }
  }

  triggerDash() {
    if (this.state !== 'PLAYING' || this.dashCd > 0) return;
    this.dashCd = 1.6;
    this.dashActive = 0.22;
    this.invulnTimer = 0.35;
    this.sound.playDash();
    this.vfx.spawnBurst(this.solis.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xffd166, 8, 6);
  }

  castSolarBeam() {
    if (this.state !== 'PLAYING') return;
    if (!this.altarSolved) {
      this._showToast('Solve the Solar Conduit Altar in the Magical Cave to unlock Solar Beam!');
      return;
    }
    if (this.beamCd > 0) return;

    this.beamCd = 6.0;
    this.sound.playSolarBeam();
    this.sound.playHeroVoice('battle');

    const origin = this.solis.getMuzzleWorldPos();
    const dir = this._getAimDirection();
    const beamLen = 30;
    this.vfx.triggerBeam(origin, dir, beamLen);

    // Line-segment damage check against Vaelkor & Thralls
    const dmg = Math.round(145 * this._getDamageMultiplier());
    if (this.world.zone === 'canopy') {
      const checkHit = (targetPos, targetRadius) => {
        const toTarget = targetPos.clone().add(new THREE.Vector3(0, 1.5, 0)).sub(origin);
        const proj = toTarget.dot(dir);
        if (proj < 0 || proj > beamLen) return false;
        const closest = origin.clone().addScaledVector(dir, proj);
        return closest.distanceTo(targetPos.clone().add(new THREE.Vector3(0, 1.5, 0))) <= targetRadius + 1.1;
      };

      if (this.boss && this.boss.alive && checkHit(this.boss.group.position, this.boss.radius)) {
        this._damageBoss(dmg);
        this.vfx.spawnBurst(this.boss.group.position.clone().add(new THREE.Vector3(0, 3.2, 0)), 0xffe07d, 14, 10);
      }

      for (const t of this.thralls) {
        if (t.alive && checkHit(t.group.position, t.radius)) {
          this._damageThrall(t, dmg);
        }
      }
    }
  }

  castSolarNova() {
    if (this.state !== 'PLAYING') return;
    if (!this.altarSolved) {
      this._showToast('Solve the Solar Conduit Altar in the Magical Cave to unlock Solar Nova!');
      return;
    }
    if (this.novaCd > 0) return;

    this.novaCd = 10.0;
    this.sound.playSolarNova();
    this.sound.playHeroVoice('battle');

    const center = this.solis.group.position.clone().add(new THREE.Vector3(0, 1.2, 0));
    this.vfx.triggerNova(center);

    // AoE damage within radius 13
    const dmg = Math.round(210 * this._getDamageMultiplier());
    if (this.world.zone === 'canopy') {
      if (this.boss && this.boss.alive && this.boss.group.position.distanceTo(this.solis.group.position) < 13.5) {
        this._damageBoss(dmg);
      }
      for (const t of this.thralls) {
        if (t.alive && t.group.position.distanceTo(this.solis.group.position) < 13.5) {
          this._damageThrall(t, dmg);
        }
      }
    }
  }

  toggleLyraTask() {
    if (this.state !== 'PLAYING') return;
    const next = this.lyra.task === 'guard' ? 'heal' : 'guard';
    this.lyra.setTask(next);
    this.sound.playHeroVoice('lyra');
    this.dom.lyraTaskLabel.textContent = next === 'guard' ? 'Lyra: Guard' : 'Lyra: Heal';
    this.dom.btnLyraTask.classList.toggle('lyra-heal', next === 'heal');
    this._showToast(
      next === 'guard' ? 'Lyra switched to GUARD (attacking enemies)' : 'Lyra switched to HEAL (restoring Solis HP)'
    );
  }

  triggerInteract() {
    if (this.state !== 'PLAYING') return;
    const target = this.world.getInteractTarget(this.solis.group.position, this.world.zone, this.altarSolved);
    if (!target) return;

    if (target.type === 'enter_cave') {
      this.world.setZone('cave');
      this.solis.group.position.copy(WORLD_LOCATIONS.CAVE_INTERIOR_SPAWN);
      this.lyra.group.position.set(-2, 0, 12);
      this.yaw = 0; // Face the Solar Conduit Altar
      this.vfx.clearAll();
      this.dom.hudLocation.textContent = 'Magical Cave';
      if (this.tutorialStep === 0) this.tutorialStep = 1;
      this._updateTutorialBanner();
      this._showToast('Entered the Magical Cave');
    } else if (target.type === 'exit_cave') {
      this.world.setZone('canopy');
      this.solis.group.position.copy(WORLD_LOCATIONS.CAVE_RETURN_SPAWN);
      this.solis.group.position.y = this.world.getTerrainHeight(
        WORLD_LOCATIONS.CAVE_RETURN_SPAWN.x,
        WORLD_LOCATIONS.CAVE_RETURN_SPAWN.z
      );
      this.lyra.group.position.set(
        WORLD_LOCATIONS.CAVE_RETURN_SPAWN.x - 2,
        this.solis.group.position.y,
        WORLD_LOCATIONS.CAVE_RETURN_SPAWN.z + 1
      );
      this.vfx.clearAll();
      this.dom.hudLocation.textContent = 'The Last Canopy';
      if (this.altarSolved && this.tutorialStep === 2) {
        this.tutorialStep = 3;
        this.tutorialFadeTimer = 6.5;
      }
      this._updateTutorialBanner();
      this._showToast('Returned to The Last Canopy');
    } else if (target.type === 'altar') {
      this._openPuzzle();
    }
  }

  _openPuzzle() {
    this._exitPointerLock();
    this.state = 'PUZZLE';
    this.dom.modalPuzzle.classList.remove('hidden');
  }

  _closePuzzle() {
    this.dom.modalPuzzle.classList.add('hidden');
    if (this.state === 'PUZZLE') {
      this.state = 'PLAYING';
    }
  }

  _handlePuzzleSolved() {
    this.altarSolved = true;
    this.sound.playPuzzleSolved();
    this.sound.playHeroVoice('battle');
    this.dom.modalPuzzle.classList.add('hidden');
    this.state = 'PLAYING';

    this._updatePowerLockUI();
    this.tutorialStep = 2;
    this._updateTutorialBanner();

    this.coins += 60;
    this._saveProgress();
    this._showToast('SOLAR CONDUITS ALIGNED! Solar Beam [F] & Solar Nova [Q] Awakened! (+60 Coins)');
    this._showSubtitle('SOLIS', 'The ancient light answers! Now Vaelkor falls!');
  }

  _damageBoss(amount) {
    if (!this.boss || !this.boss.alive) return;
    this.sound.playHit();
    const killed = this.boss.takeDamage(amount);
    if (killed) {
      this.sound.playSolarNova();
      this.vfx.spawnBurst(this.boss.group.position.clone().add(new THREE.Vector3(0, 3, 0)), 0xffd166, 36, 16);
      setTimeout(() => this._handleVictory(), 900);
    }
  }

  _damageThrall(thrall, amount) {
    if (!thrall.alive) return;
    this.sound.playHit();
    const killed = thrall.takeDamage(amount);
    if (killed) {
      this.vfx.spawnBurst(thrall.group.position, 0xa855f7, 14, 9);
      this.vfx.spawnCoin(thrall.group.position, 18);
    }
  }

  _damageSolis(amount) {
    if (this.invulnTimer > 0 || this.state !== 'PLAYING') return;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.25;
    this.vignetteTimer = 0.35;
    this.sound.playHit();
    if (this.hp <= 0) {
      this._handleGameOver('Solis fell beneath the Shadow Kingdom.');
    }
  }

  _handleVictory() {
    if (this.state === 'VICTORY') return;
    this._exitPointerLock();
    this.state = 'VICTORY';

    const timeBonus = Math.floor(this.timeRemaining) * 2;
    const clearBonus = 100 + this.stageLevel * 40;
    const totalEarned = timeBonus + clearBonus;
    this.coins += totalEarned;
    this.solisLevel += 1;
    this._saveProgress();

    this.dom.endgameBadge.textContent = `LEVEL ${this.stageLevel} VICTORY`;
    this.dom.endgameBadge.className = 'endgame-badge victory';
    this.dom.endgameTitle.textContent = 'THE SUN REIGNITES!';
    this.dom.endgameSubtitle.textContent = `Vaelkor is defeated! Solis reached LVL ${this.solisLevel}.`;
    this.dom.endgameStats.classList.remove('hidden');
    this.dom.statTime.textContent = this._formatTime(this.timeRemaining);
    this.dom.statCoins.textContent = `+${totalEarned}`;
    this.dom.statCorruption.textContent = `${Math.round(this.corruption * 100)}%`;

    this.dom.btnEndResume.classList.add('hidden');
    this.dom.btnEndNext.classList.remove('hidden');
    this.dom.modalEndgame.classList.remove('hidden');
  }

  _handleGameOver(reason) {
    if (this.state === 'GAMEOVER') return;
    this._exitPointerLock();
    this.state = 'GAMEOVER';

    this.dom.endgameBadge.textContent = 'SUNFALL';
    this.dom.endgameBadge.className = 'endgame-badge gameover';
    this.dom.endgameTitle.textContent = 'THE CANOPY FELL TO SHADOW';
    this.dom.endgameSubtitle.textContent = reason;
    this.dom.endgameStats.classList.remove('hidden');
    this.dom.statTime.textContent = this._formatTime(this.timeRemaining);
    this.dom.statCoins.textContent = '+0';
    this.dom.statCorruption.textContent = `${Math.round(this.corruption * 100)}%`;

    this.dom.btnEndResume.classList.add('hidden');
    this.dom.btnEndNext.classList.add('hidden');
    this.dom.modalEndgame.classList.remove('hidden');
  }

  togglePause() {
    if (this.state === 'PLAYING') {
      this._exitPointerLock();
      this.state = 'PAUSED';
      this.dom.endgameBadge.textContent = 'PAUSED';
      this.dom.endgameBadge.className = 'endgame-badge';
      this.dom.endgameTitle.textContent = 'THE CANOPY WAITS';
      this.dom.endgameSubtitle.textContent = 'Take a breath before returning to the eclipse.';
      this.dom.endgameStats.classList.add('hidden');
      this.dom.btnEndResume.classList.remove('hidden');
      this.dom.btnEndNext.classList.add('hidden');
      this.dom.modalEndgame.classList.remove('hidden');
    } else if (this.state === 'PAUSED') {
      this.dom.modalEndgame.classList.add('hidden');
      this.state = 'PLAYING';
    }
  }

  // ==================== MODALS: ARMORY, SETTINGS, HOWTO ====================

  _openArmory(returnState) {
    this._exitPointerLock();
    this.modalReturnState = returnState;
    if (returnState === 'PLAYING') this.state = 'PAUSED';
    this._refreshArmoryUI();
    this.dom.modalArmory.classList.remove('hidden');
  }

  _openSettings(returnState) {
    this._exitPointerLock();
    this.modalReturnState = returnState;
    if (returnState === 'PLAYING') this.state = 'PAUSED';
    this._syncSettingsUI();
    this.dom.modalSettings.classList.remove('hidden');
  }

  _openHowTo(returnState) {
    this._exitPointerLock();
    this.modalReturnState = returnState;
    if (returnState === 'PLAYING') this.state = 'PAUSED';
    this.dom.modalHowto.classList.remove('hidden');
  }

  _closeModal(modalEl) {
    modalEl.classList.add('hidden');
    if (this.modalReturnState === 'PLAYING') {
      this.state = 'PLAYING';
    } else if (this.modalReturnState === 'PAUSED' || this.modalReturnState === 'VICTORY' || this.modalReturnState === 'GAMEOVER') {
      this.state = this.modalReturnState;
    }
  }

  _refreshArmoryUI() {
    this.dom.armoryCoins.textContent = String(this.coins);
    this.dom.armoryGrid.innerHTML = '';

    for (const gun of GUN_CATALOG) {
      const unlocked = this.unlockedGuns.has(gun.id);
      const equipped = this.equippedGunId === gun.id;

      const card = document.createElement('div');
      card.className = `gun-card${equipped ? ' equipped' : ''}`;
      card.innerHTML = `
        <div class="gun-top">
          <span class="gun-name">${gun.name}</span>
          <span class="gun-tier">${gun.tier}</span>
        </div>
        <p class="gun-desc">${gun.desc}</p>
        <div class="gun-stats">
          <span>Damage: <b>${gun.damage}${gun.pellets > 1 ? ` x${gun.pellets}` : ''}</b></span>
          <span>Rate: <b>${(1 / gun.cooldown).toFixed(1)}/s</b></span>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      if (equipped) {
        btn.className = 'btn btn-ghost';
        btn.textContent = 'Equipped';
        btn.disabled = true;
      } else if (unlocked) {
        btn.className = 'btn btn-secondary';
        btn.textContent = 'Equip Weapon';
        btn.addEventListener('click', () => {
          this.equippedGunId = gun.id;
          this.solis.equipGun(gun.id);
          this._saveProgress();
          this._refreshArmoryUI();
          this._updateHUD();
        });
      } else {
        btn.className = 'btn btn-primary';
        btn.textContent = `Unlock (${gun.cost} Coins)`;
        btn.disabled = this.coins < gun.cost;
        btn.addEventListener('click', () => {
          if (this.coins < gun.cost) return;
          this.coins -= gun.cost;
          this.unlockedGuns.add(gun.id);
          this.equippedGunId = gun.id;
          this.solis.equipGun(gun.id);
          this.sound.playPuzzleSolved();
          this._saveProgress();
          this._refreshArmoryUI();
          this._updateHUD();
        });
      }
      card.appendChild(btn);
      this.dom.armoryGrid.appendChild(card);
    }
  }

  _syncSettingsUI() {
    this.dom.toggleMusic.textContent = this.sound.musicEnabled ? 'ON' : 'OFF';
    this.dom.toggleMusic.classList.toggle('on', this.sound.musicEnabled);
    this.dom.toggleMusic.setAttribute('aria-pressed', String(this.sound.musicEnabled));

    this.dom.toggleSfx.textContent = this.sound.sfxEnabled ? 'ON' : 'OFF';
    this.dom.toggleSfx.classList.toggle('on', this.sound.sfxEnabled);
    this.dom.toggleSfx.setAttribute('aria-pressed', String(this.sound.sfxEnabled));
  }

  _exitPointerLock() {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch (_) {}
    }
  }

  // ==================== MAIN GAME LOOP ====================

  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.elapsed += dt;

    if (this.state === 'TITLE') {
      // Gentle cinematic camera orbit on Title Screen
      const a = this.elapsed * 0.14;
      this.world.camera.position.set(Math.sin(a) * 18, 9.5, 22 + Math.cos(a) * 8);
      this.world.camera.lookAt(8, 3.5, -12);
      this.world.update(dt, this.elapsed, 0.25 + Math.sin(this.elapsed * 0.3) * 0.1, false);
      if (this.boss) this.boss.updateVisuals(dt, this.solis.group.position);
      this.world.render();
      requestAnimationFrame((t) => this._loop(t));
      return;
    }

    if (this.state === 'PLAYING') {
      this._updatePlaying(dt);
    }

    this.world.render();
    requestAnimationFrame((t) => this._loop(t));
  }

  _isTimerPausedByTutorial() {
    return !this.tutorialDismissed && this.tutorialStep <= 1;
  }

  _updatePlaying(dt) {
    // Cooldowns
    this.shootCd = Math.max(0, this.shootCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.dashActive = Math.max(0, this.dashActive - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.beamCd = Math.max(0, this.beamCd - dt);
    this.novaCd = Math.max(0, this.novaCd - dt);

    if (this.isFiring && this.shootCd <= 0) {
      this.fireGun();
    }

    // Timer & Spreading Shadow Kingdom Corruption
    if (!this._isTimerPausedByTutorial()) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      this.corruption = 1 - this.timeRemaining / LEVEL_TIME_SECONDS;
      this.sound.setTension(this.corruption);

      if (this.timeRemaining <= this.nextTauntAt && this.boss && this.boss.alive) {
        const line = VAELKOR_LINES[this.vaelkorLineIndex % VAELKOR_LINES.length];
        this.vaelkorLineIndex++;
        this.nextTauntAt -= 42;
        this._showSubtitle('VAELKOR', line);
        this.sound.playMonsterRoar();
      }

      if (this.timeRemaining <= 0) {
        this._handleGameOver('Vaelkor devoured the Sun before time ran out.');
        return;
      }
    }

    // Heartbeat audio when HP is low or timer < 30s
    if (this.hp < this.maxHp * 0.35 || this.timeRemaining < 30) {
      this.heartbeatCd -= dt;
      if (this.heartbeatCd <= 0) {
        this.sound.playHeartbeat();
        this.heartbeatCd = this.timeRemaining < 15 ? 0.7 : 1.05;
      }
    }

    // Player Movement (WASD / Arrows + Mobile Joystick)
    if (this.keys['ArrowLeft']) this.yaw += dt * 2.1;
    if (this.keys['ArrowRight']) this.yaw -= dt * 2.1;

    let moveForward = 0;
    let moveRight = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveForward += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveForward -= 1;
    if (this.keys['KeyD']) moveRight += 1;
    if (this.keys['KeyA']) moveRight -= 1;

    if (Math.abs(this.joyVec.x) > 0.08 || Math.abs(this.joyVec.y) > 0.08) {
      moveRight += this.joyVec.x;
      moveForward -= this.joyVec.y;
    }

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const moveVec = new THREE.Vector3()
      .addScaledVector(forward, moveForward)
      .addScaledVector(right, moveRight);

    const isMoving = moveVec.lengthSq() > 0.01;
    if (isMoving) moveVec.normalize();

    const speed = this.dashActive > 0 ? 22 : 9.2;
    this.solis.group.position.addScaledVector(moveVec, speed * dt);
    this.world.resolveMovement(this.solis.group.position, this.solis.radius, this.world.zone);

    // Orient Solis along camera yaw (TPS style)
    this.solis.group.rotation.y = this.yaw;
    this.solis.updateVisuals(dt, isMoving, this.dashActive > 0, this.pitch);

    // Smooth Over-the-Shoulder Third-Person Camera
    const camOffset = new THREE.Vector3(0.95, 2.55 + this.pitch * 2.0, 5.4);
    camOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const desiredCamPos = this.solis.group.position.clone().add(camOffset);
    desiredCamPos.y = Math.max(desiredCamPos.y, this.world.getTerrainHeight(desiredCamPos.x, desiredCamPos.z) + 1.1);
    this.world.camera.position.lerp(desiredCamPos, Math.min(1, dt * 14));

    const lookTarget = this.solis.group.position
      .clone()
      .add(new THREE.Vector3(0, 1.85 - this.pitch * 3.0, 0))
      .addScaledVector(forward, 10);
    this.world.camera.lookAt(lookTarget);

    // Update Lyra Ally AI
    this._updateLyra(dt);

    // Update Boss & Thralls (in Canopy)
    if (this.world.zone === 'canopy') {
      this._updateBossAndThralls(dt);
    } else if (this.boss) {
      this.boss.group.visible = false;
    }

    // Update Projectiles & Collisions
    this._updateProjectiles(dt);
    this._updateCoinPickups(dt);

    // Update World & VFX
    this.world.update(dt, this.elapsed, this.corruption, this.altarSolved);
    this.vfx.update(dt);

    // Overlays & Tutorial fade
    this._updateOverlays(dt);
    this._updateHUD();
    this._renderMinimap();
  }

  _updateLyra(dt) {
    const solisPos = this.solis.group.position;
    const offsetAngle = this.yaw + 2.2;
    const desiredPos = new THREE.Vector3(
      solisPos.x + Math.sin(offsetAngle) * 2.6,
      0,
      solisPos.z + Math.cos(offsetAngle) * 2.6
    );
    this.world.resolveMovement(desiredPos, 0.5, this.world.zone);
    this.lyra.group.position.lerp(desiredPos, Math.min(1, dt * 4.5));
    this.lyra.group.position.y = this.world.getTerrainHeight(
      this.lyra.group.position.x,
      this.lyra.group.position.z
    );

    let isHealingActive = false;
    if (this.lyra.task === 'heal') {
      if (this.hp < this.maxHp) {
        isHealingActive = true;
        this.lyra.healTick += dt;
        if (this.lyra.healTick >= 0.45) {
          this.lyra.healTick = 0;
          this.hp = Math.min(this.maxHp, this.hp + 4);
          this.healFlashTimer = 0.25;
        }
      }
    } else if (this.world.zone === 'canopy') {
      // Guard task: attack nearest enemy
      this.lyra.fireCooldown -= dt;
      if (this.lyra.fireCooldown <= 0) {
        let target = null;
        let bestDist = 24;
        for (const t of this.thralls) {
          if (!t.alive) continue;
          const d = t.group.position.distanceTo(this.lyra.group.position);
          if (d < bestDist) {
            bestDist = d;
            target = t.group.position.clone();
          }
        }
        if (!target && this.boss && this.boss.alive) {
          const d = this.boss.group.position.distanceTo(this.lyra.group.position);
          if (d < 28) target = this.boss.group.position.clone().add(new THREE.Vector3(0, 2.5, 0));
        }

        if (target) {
          this.lyra.fireCooldown = 0.95;
          const origin = this.lyra.group.position.clone().add(new THREE.Vector3(0, 1.6, 0));
          const dir = target.sub(origin).normalize();
          this.vfx.spawnProjectile({
            origin,
            dir,
            speed: 34,
            damage: 14 + this.solisLevel * 2,
            color: 0x4ef09c,
            fromPlayer: true,
            radius: 0.2,
          });
        }
      }
    }

    this.lyra.updateVisuals(dt, solisPos, isHealingActive);
  }

  _updateBossAndThralls(dt) {
    if (!this.boss) return;
    this.boss.group.visible = this.boss.alive || this.boss.group.scale.x > 0.05;
    this.boss.updateVisuals(dt, this.solis.group.position);

    const solisPos = this.solis.group.position;
    if (this.boss.alive) {
      const dist = this.boss.group.position.distanceTo(solisPos);

      // Boss engages when player comes within range 36 or after altar is solved
      if (dist < 38 || this.altarSolved) {
        // Slowly stalk toward player if far from rift
        if (dist > 9 && dist < 34) {
          const step = solisPos.clone().sub(this.boss.group.position).setY(0).normalize();
          this.boss.group.position.addScaledVector(step, dt * (1.8 + this.stageLevel * 0.25));
          this.boss.group.position.y = this.world.getTerrainHeight(
            this.boss.group.position.x,
            this.boss.group.position.z
          );
        }

        // Shadow Orb Volley
        this.boss.attackTimer -= dt;
        if (this.boss.attackTimer <= 0 && dist < 34) {
          this.boss.attackTimer = Math.max(1.2, 2.4 - this.stageLevel * 0.18);
          const origin = this.boss.group.position.clone().add(new THREE.Vector3(0, 3.8, 0));
          const toHero = solisPos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(origin).normalize();

          for (const angleOffset of [-0.14, 0, 0.14]) {
            const d = toHero.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angleOffset);
            this.vfx.spawnProjectile({
              origin,
              dir: d,
              speed: 19 + this.stageLevel * 1.5,
              damage: 11 + this.stageLevel * 2,
              color: 0xc04dff,
              fromPlayer: false,
              radius: 0.36,
              life: 2.6,
            });
          }
        }

        // Telegraphed Shadow Rift Slam
        this.boss.slamTimer -= dt;
        if (this.boss.slamTimer <= 0 && dist < 24) {
          this.boss.slamTimer = 5.2;
          const strikePos = solisPos.clone();
          this.vfx.spawnTelegraphedRing(strikePos, 4.2, 1.15, (pos, rad) => {
            if (this.world.zone === 'canopy' && this.solis.group.position.distanceTo(pos) <= rad) {
              this._damageSolis(18 + this.stageLevel * 3);
            }
          });
        }
      }
    }

    // Shadow Thralls patrol & chase
    for (const t of this.thralls) {
      if (!t.alive) continue;
      t.updateVisuals(dt, this.elapsed);
      const d = t.group.position.distanceTo(solisPos);
      if (d < 22 && d > 2.0) {
        const dir = solisPos.clone().sub(t.group.position).setY(0).normalize();
        t.group.position.addScaledVector(dir, dt * 4.2);
        t.group.position.y =
          this.world.getTerrainHeight(t.group.position.x, t.group.position.z) +
          1.15 +
          Math.sin(this.elapsed * 4 + t.seed) * 0.22;
      }
      if (d < 16) {
        t.attackCd -= dt;
        if (t.attackCd <= 0) {
          t.attackCd = 2.2;
          const origin = t.group.position.clone();
          const dir = solisPos.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(origin).normalize();
          this.vfx.spawnProjectile({
            origin,
            dir,
            speed: 16,
            damage: 8 + this.stageLevel,
            color: 0xa855f7,
            fromPlayer: false,
            radius: 0.22,
            life: 2.0,
          });
        }
      }
    }
  }

  _updateProjectiles(dt) {
    const projs = this.vfx.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      let hit = false;
      if (p.fromPlayer && this.world.zone === 'canopy') {
        if (this.boss && this.boss.alive) {
          const bossCenter = this.boss.group.position.clone().add(new THREE.Vector3(0, 3.0, 0));
          if (p.mesh.position.distanceTo(bossCenter) < this.boss.radius + 0.9) {
            this._damageBoss(p.damage);
            this.vfx.spawnBurst(p.mesh.position, 0xffd166, 6, 7);
            hit = true;
          }
        }
        if (!hit) {
          for (const t of this.thralls) {
            if (t.alive && p.mesh.position.distanceTo(t.group.position) < t.radius + 0.5) {
              this._damageThrall(t, p.damage);
              this.vfx.spawnBurst(p.mesh.position, 0xffd166, 5, 6);
              hit = true;
              break;
            }
          }
        }
      } else if (!p.fromPlayer) {
        const heroCenter = this.solis.group.position.clone().add(new THREE.Vector3(0, 1.1, 0));
        if (p.mesh.position.distanceTo(heroCenter) < this.solis.radius + p.radius + 0.25) {
          this._damageSolis(p.damage);
          this.vfx.spawnBurst(p.mesh.position, 0xc04dff, 6, 6);
          hit = true;
        }
      }

      if (hit || p.life <= 0) {
        this.world.scene.remove(p.mesh);
        projs.splice(i, 1);
      }
    }
  }

  _updateCoinPickups(dt) {
    const coins = this.vfx.coins;
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      if (c.mesh.position.distanceTo(this.solis.group.position) < 2.2) {
        this.coins += c.value;
        this.sound.playCoin();
        this._saveProgress();
        this._showToast(`+${c.value} Solar Coins`);
        this.world.scene.remove(c.mesh);
        coins.splice(i, 1);
      }
    }
  }

  // ==================== HUD, OVERLAYS & MINIMAP ====================

  _updatePowerLockUI() {
    const unlocked = this.altarSolved;
    this.dom.btnPowerBeam.classList.toggle('locked', !unlocked);
    this.dom.btnPowerNova.classList.toggle('locked', !unlocked);
    this.dom.lockBeam.classList.toggle('hidden', unlocked);
    this.dom.lockNova.classList.toggle('hidden', unlocked);
    this.dom.touchBeam.classList.toggle('locked', !unlocked);
    this.dom.touchNova.classList.toggle('locked', !unlocked);
  }

  _updateTutorialBanner() {
    if (this.tutorialDismissed) {
      this.dom.tutorialBanner.classList.add('hidden');
      return;
    }

    this.dom.tutorialBanner.classList.remove('hidden');
    if (this.tutorialStep === 0) {
      this.dom.tutorialBadge.textContent = 'GUIDED OBJECTIVE (TIMER PAUSED)';
      this.dom.tutorialText.textContent =
        'Follow the Blue Dot on your minimap to reach the Magical Cave, then press E to enter.';
    } else if (this.tutorialStep === 1) {
      this.dom.tutorialBadge.textContent = 'GUIDED OBJECTIVE (TIMER PAUSED)';
      this.dom.tutorialText.textContent =
        'Approach the golden Solar Conduit Altar ahead and press E to align all 3 Power Seals.';
    } else if (this.tutorialStep === 2) {
      this.dom.tutorialBadge.textContent = 'SOLAR POWERS AWAKENED';
      this.dom.tutorialText.textContent =
        'Solar Beam [F] & Solar Nova [Q] unlocked! Exit the cave and follow the Red Dot to Vaelkor!';
    } else {
      this.dom.tutorialBadge.textContent = 'FINAL STAND';
      this.dom.tutorialText.textContent =
        'Defeat Vaelkor before 00:00! Shoot [Space/R-Click], Beam [F], Nova [Q], Dash [Shift], Lyra [T].';
    }
  }

  _updateOverlays(dt) {
    // Interact Prompt
    const interact = this.world.getInteractTarget(this.solis.group.position, this.world.zone, this.altarSolved);
    if (interact) {
      this.dom.interactText.textContent = interact.label;
      this.dom.interactPrompt.classList.remove('hidden');
    } else {
      this.dom.interactPrompt.classList.add('hidden');
    }

    // Vignettes
    if (this.vignetteTimer > 0) {
      this.vignetteTimer -= dt;
      this.dom.damageVignette.classList.remove('hidden');
    } else {
      this.dom.damageVignette.classList.add('hidden');
    }

    if (this.healFlashTimer > 0) {
      this.healFlashTimer -= dt;
      this.dom.healVignette.classList.remove('hidden');
    } else {
      this.dom.healVignette.classList.add('hidden');
    }

    this.dom.corruptionVignette.style.opacity = String((this.corruption * 0.65).toFixed(2));

    // Subtitle & Toast timers
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) this.dom.vaelkorSubtitle.classList.add('hidden');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.dom.toastBanner.classList.add('hidden');
    }
    if (this.tutorialFadeTimer > 0) {
      this.tutorialFadeTimer -= dt;
      if (this.tutorialFadeTimer <= 0) {
        this.tutorialDismissed = true;
        this.dom.tutorialBanner.classList.add('hidden');
      }
    }
  }

  _updateHUD() {
    const gun = this._getCurrentGun();
    this.dom.hudLevel.textContent = `LVL ${this.solisLevel}`;
    this.dom.hudCoins.textContent = String(this.coins);
    this.dom.hudWeaponName.textContent = gun.name;

    const hpPct = Math.max(0, Math.min(100, (this.hp / this.maxHp) * 100));
    this.dom.hpFill.style.width = `${hpPct}%`;
    this.dom.hpText.textContent = `${Math.ceil(this.hp)} / ${this.maxHp}`;

    // Cooldown labels
    this.dom.cdBeam.textContent = this.altarSolved && this.beamCd > 0 ? `${Math.ceil(this.beamCd)}s` : '';
    this.dom.cdNova.textContent = this.altarSolved && this.novaCd > 0 ? `${Math.ceil(this.novaCd)}s` : '';
    this.dom.btnPowerBeam.classList.toggle('on-cooldown', this.beamCd > 0);
    this.dom.btnPowerNova.classList.toggle('on-cooldown', this.novaCd > 0);

    // Timer & Eclipsing Sun
    this.dom.hudTimer.textContent = this._formatTime(this.timeRemaining);
    this.dom.hudTimer.classList.toggle('urgent', this.timeRemaining < 30);

    const corrPct = Math.round(this.corruption * 100);
    this.dom.hudCorruption.textContent = `Shadow Kingdom: ${corrPct}%`;
    this.dom.sunProgressFill.style.width = `${100 - corrPct}%`;

    // Eclipse shadow slides from +52px (uncovered) to 0px (total eclipse)
    const shadowX = THREE.MathUtils.lerp(52, 0, this.corruption);
    this.dom.hudEclipseShadow.style.transform = `translateX(${shadowX.toFixed(1)}px)`;

    // Boss HP Bar
    if (this.world.zone === 'canopy' && this.boss && this.boss.alive) {
      this.dom.bossHud.classList.remove('hidden');
      this.dom.bossHpFill.style.width = `${(this.boss.hp / this.boss.maxHp) * 100}%`;
      this.dom.bossHpText.textContent = `${Math.ceil(this.boss.hp)} / ${this.boss.maxHp}`;
    } else {
      this.dom.bossHud.classList.add('hidden');
    }
  }

  _renderMinimap() {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;  // 120
    const h = this.minimapCanvas.height; // 84
    ctx.clearRect(0, 0, w, h);

    if (this.world.zone === 'cave') {
      ctx.fillStyle = '#0e1726';
      ctx.fillRect(0, 0, w, h);

      // Cave circular outline
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
      ctx.stroke();

      const mapCave = (p) => ({
        x: w / 2 + (p.x / 20) * 34,
        y: h / 2 + (p.z / 20) * 34,
      });

      // Altar (Gold Dot)
      const altarP = mapCave(WORLD_LOCATIONS.SOLAR_ALTAR);
      ctx.fillStyle = this.altarSolved ? '#ffe48f' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(altarP.x, altarP.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Exit (Cyan square)
      const exitP = mapCave(WORLD_LOCATIONS.CAVE_EXIT);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(exitP.x - 3, exitP.y - 3, 6, 6);

      // Solis
      const heroP = mapCave(this.solis.group.position);
      this._drawPlayerCone(ctx, heroP.x, heroP.y, this.yaw);
      return;
    }

    // Overworld Canopy Background
    ctx.fillStyle = '#122216';
    ctx.fillRect(0, 0, w, h);

    const mapX = (wx) => ((wx + 58) / 116) * w;
    const mapY = (wz) => ((wz + 58) / 116) * h;

    // Spreading Purple Shadow Kingdom Aura on Minimap
    const bx = mapX(WORLD_LOCATIONS.VAELKOR_ARENA.x);
    const by = mapY(WORLD_LOCATIONS.VAELKOR_ARENA.z);
    const spreadRadius = 8 + this.corruption * 88;
    const grad = ctx.createRadialGradient(bx, by, 2, bx, by, spreadRadius);
    grad.addColorStop(0, 'rgba(155, 77, 255, 0.72)');
    grad.addColorStop(1, 'rgba(90, 20, 140, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Blue Dot: Magical Cave
    const cx = mapX(WORLD_LOCATIONS.CAVE_ENTRANCE.x);
    const cy = mapY(WORLD_LOCATIONS.CAVE_ENTRANCE.z);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Red Dot: Vaelkor
    if (this.boss && this.boss.alive) {
      ctx.fillStyle = '#ff3b3b';
      ctx.beginPath();
      ctx.arc(bx, by, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Green Dot: Lyra
    const lx = mapX(this.lyra.group.position.x);
    const ly = mapY(this.lyra.group.position.z);
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.arc(lx, ly, 3, 0, Math.PI * 2);
    ctx.fill();

    // Solis + View Cone
    const px = mapX(this.solis.group.position.x);
    const py = mapY(this.solis.group.position.z);
    this._drawPlayerCone(ctx, px, py, this.yaw);
  }

  _drawPlayerCone(ctx, px, py, yaw) {
    // Camera forward vector is (-sin(yaw), -cos(yaw)) in XZ
    const dirAngle = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    ctx.fillStyle = 'rgba(255, 224, 130, 0.28)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 16, dirAngle - 0.45, dirAngle + 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffd97d';
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  _showSubtitle(speaker, line) {
    this.dom.subtitleSpeaker.textContent = speaker;
    this.dom.subtitleLine.textContent = line;
    this.dom.vaelkorSubtitle.classList.remove('hidden');
    this.subtitleTimer = 4.2;
  }

  _showToast(msg) {
    this.dom.toastBanner.textContent = msg;
    this.dom.toastBanner.classList.remove('hidden');
    this.toastTimer = 3.0;
  }

  _formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__sunfallGame = new SunfallGame();
});
