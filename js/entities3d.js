import * as THREE from 'three';

export const GUN_CATALOG = [
  {
    id: 'pistol',
    name: 'Solar Pistol',
    tier: 'Tier I',
    cost: 0,
    damage: 24,
    cooldown: 0.28,
    speed: 48,
    pellets: 1,
    spread: 0.015,
    color: 0xffd166,
    desc: 'Reliable sun-forged sidearm firing focused solar bolts.',
  },
  {
    id: 'repeater',
    name: 'Sunburst Repeater',
    tier: 'Tier II',
    cost: 120,
    damage: 19,
    cooldown: 0.14,
    speed: 55,
    pellets: 1,
    spread: 0.032,
    color: 0xff9f1c,
    desc: 'Twin-coil carbine with rapid-fire solar plasma bursts.',
  },
  {
    id: 'scatter',
    name: 'Helios Scattercannon',
    tier: 'Tier III',
    cost: 260,
    damage: 20,
    cooldown: 0.44,
    speed: 44,
    pellets: 3,
    spread: 0.11,
    color: 0xff6b35,
    desc: 'Tri-barrel heavy shotgun unleashing a blazing solar spread.',
  },
  {
    id: 'railgun',
    name: 'Dawnbreaker Railgun',
    tier: 'Tier IV',
    cost: 450,
    damage: 62,
    cooldown: 0.46,
    speed: 74,
    pellets: 1,
    spread: 0.004,
    color: 0xfff3b0,
    desc: 'Mythic solar lance firing hyper-velocity sunfire rounds.',
  },
];

export function createGunMesh(gunId) {
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x26212e, metalness: 0.75, roughness: 0.3 });
  const goldMetal = new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.82, roughness: 0.22 });

  const cfg = GUN_CATALOG.find((g) => g.id === gunId) || GUN_CATALOG[0];
  const glowMat = new THREE.MeshBasicMaterial({ color: cfg.color });

  // Grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.12), darkMetal);
  grip.position.set(0, -0.09, 0.06);
  grip.rotation.x = 0.2;
  group.add(grip);

  let muzzleZ = -0.45;

  if (gunId === 'pistol') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.44), goldMetal);
    body.position.set(0, 0.03, -0.1);
    group.add(body);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.26), glowMat);
    core.position.set(0, 0.05, -0.14);
    group.add(core);
    muzzleZ = -0.35;
  } else if (gunId === 'repeater') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.72), darkMetal);
    body.position.set(0, 0.04, -0.22);
    group.add(body);
    const barrelTop = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8), goldMetal);
    barrelTop.rotation.x = Math.PI / 2;
    barrelTop.position.set(0, 0.09, -0.32);
    group.add(barrelTop);
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.45), glowMat);
    coil.position.set(0, 0.04, -0.25);
    group.add(coil);
    muzzleZ = -0.66;
  } else if (gunId === 'scatter') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.64), goldMetal);
    body.position.set(0, 0.04, -0.2);
    group.add(body);
    for (const ox of [-0.05, 0, 0.05]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.48, 8), darkMetal);
      b.rotation.x = Math.PI / 2;
      b.position.set(ox, 0.06, -0.45);
      group.add(b);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), glowMat);
    core.position.set(0, 0.08, -0.2);
    group.add(core);
    muzzleZ = -0.7;
  } else {
    // Dawnbreaker Railgun
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.96), darkMetal);
    body.position.set(0, 0.05, -0.34);
    group.add(body);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.85), goldMetal);
    railL.position.set(-0.07, 0.08, -0.44);
    group.add(railL);
    const railR = railL.clone();
    railR.position.x = 0.07;
    group.add(railR);
    const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.86, 10), glowMat);
    beamCore.rotation.x = Math.PI / 2;
    beamCore.position.set(0, 0.08, -0.44);
    group.add(beamCore);
    muzzleZ = -0.9;
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.05, muzzleZ);
  group.add(muzzleAnchor);
  group.userData.muzzle = muzzleAnchor;

  return group;
}

export class SolisHero {
  constructor(scene) {
    this.group = new THREE.Group();
    this.radius = 0.65;
    this.recoil = 0;
    this.walkTime = 0;

    const armorMat = new THREE.MeshStandardMaterial({ color: 0xd48c28, metalness: 0.62, roughness: 0.34 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.78, roughness: 0.25 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x6b1d1d, roughness: 0.82 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a074, roughness: 0.65 });

    // Legs
    this.leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.56, 6, 10), armorMat);
    this.leftLeg.position.set(-0.2, 0.48, 0);
    this.leftLeg.castShadow = true;
    this.group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.56, 6, 10), armorMat);
    this.rightLeg.position.set(0.2, 0.48, 0);
    this.rightLeg.castShadow = true;
    this.group.add(this.rightLeg);

    // Torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.82, 10), armorMat);
    torso.position.y = 1.24;
    torso.castShadow = true;
    this.group.add(torso);

    // Glowing Sun Emblem on Back (visible in over-the-shoulder view!)
    this.backEmblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe48f })
    );
    this.backEmblem.position.set(0, 1.32, 0.33);
    this.backEmblem.scale.set(1, 1, 0.35);
    this.group.add(this.backEmblem);

    const emblemRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.035, 8, 20),
      trimMat
    );
    emblemRing.position.set(0, 1.32, 0.32);
    this.group.add(emblemRing);

    // Waist Cape / Sash
    const sash = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.75, 8, 1, true), clothMat);
    sash.position.set(0, 0.72, 0.06);
    this.group.add(sash);

    // Pauldrons
    for (const sx of [-0.46, 0.46]) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 10), trimMat);
      p.position.set(sx, 1.56, 0);
      p.scale.set(1.1, 0.75, 1.0);
      p.castShadow = true;
      this.group.add(p);
    }

    // Head + Solar Crown
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), skinMat);
    head.position.y = 1.9;
    head.castShadow = true;
    this.group.add(head);

    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      trimMat
    );
    helm.position.y = 1.92;
    this.group.add(helm);

    // Left Arm
    this.leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.45, 6, 8), armorMat);
    this.leftArm.position.set(-0.46, 1.24, 0.02);
    this.leftArm.rotation.z = 0.22;
    this.group.add(this.leftArm);

    // Right Arm Pivot + 3D Gun Mount
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.45, 1.44, 0);
    this.group.add(this.rightArmPivot);

    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.45, 6, 8), armorMat);
    rightArm.rotation.x = Math.PI / 2;
    rightArm.position.set(0, -0.05, -0.22);
    this.rightArmPivot.add(rightArm);

    this.gunMount = new THREE.Group();
    this.gunMount.position.set(0, -0.04, -0.46);
    this.rightArmPivot.add(this.gunMount);

    this.gunMesh = null;
    this.equipGun('pistol');

    // Hero local solar light
    this.heroLight = new THREE.PointLight(0xffcb6b, 1.4, 9);
    this.heroLight.position.set(0, 1.6, 0.2);
    this.group.add(this.heroLight);

    scene.add(this.group);
  }

  equipGun(gunId) {
    if (this.gunMesh) {
      this.gunMount.remove(this.gunMesh);
    }
    this.gunMesh = createGunMesh(gunId);
    this.gunMount.add(this.gunMesh);
  }

  getMuzzleWorldPos() {
    const out = new THREE.Vector3();
    if (this.gunMesh && this.gunMesh.userData.muzzle) {
      this.gunMesh.userData.muzzle.getWorldPosition(out);
    } else {
      this.group.getWorldPosition(out);
      out.y += 1.4;
    }
    return out;
  }

  triggerRecoil() {
    this.recoil = 1;
  }

  updateVisuals(dt, isMoving, isDashing, pitchAngle) {
    this.backEmblem.rotation.z += dt * 1.4;
    this.rightArmPivot.rotation.x = THREE.MathUtils.clamp(pitchAngle * 0.7, -0.45, 0.45);

    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 8);
      this.gunMount.position.z = -0.46 + this.recoil * 0.14;
      this.rightArmPivot.rotation.x += this.recoil * 0.18;
    } else {
      this.gunMount.position.z = -0.46;
    }

    if (isMoving) {
      this.walkTime += dt * (isDashing ? 18 : 10);
      const swing = Math.sin(this.walkTime) * 0.48;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.6;
    } else {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, dt * 10);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, dt * 10);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, dt * 10);
    }
  }
}

export class LyraAlly {
  constructor(scene) {
    this.group = new THREE.Group();
    this.task = 'guard'; // 'guard' | 'heal'
    this.fireCooldown = 0;
    this.healTick = 0;
    this.time = 0;

    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x1e6b4c, roughness: 0.7 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, metalness: 0.65, roughness: 0.3 });
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0x4ef09c });

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.35, 10), cloakMat);
    body.position.y = 0.7;
    body.castShadow = true;
    this.group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), trimMat);
    head.position.y = 1.56;
    this.group.add(head);

    // Floating spirit staff
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.7, 6), trimMat);
    staff.position.set(0.36, 1.0, -0.1);
    this.group.add(staff);

    this.orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), crystalMat);
    this.orb.position.set(0.36, 1.98, -0.1);
    this.group.add(this.orb);

    this.auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.06;
    this.group.add(this.auraRing);

    // Healing tether beam (only visible in heal mode)
    const beamGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 8);
    beamGeo.rotateX(Math.PI / 2);
    this.healTether = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: 0x4ef09c, transparent: true, opacity: 0.55 })
    );
    this.healTether.visible = false;
    scene.add(this.healTether);

    scene.add(this.group);
  }

  setTask(task) {
    this.task = task;
    if (task === 'heal') {
      this.auraRing.material.color.setHex(0x2ecc71);
      this.orb.material.color.setHex(0x6effa8);
    } else {
      this.auraRing.material.color.setHex(0x38bdf8);
      this.orb.material.color.setHex(0x67e8f9);
      this.healTether.visible = false;
    }
  }

  updateVisuals(dt, solisPos, isHealingActive) {
    this.time += dt;
    this.orb.rotation.y += dt * 2.5;
    this.orb.position.y = 1.98 + Math.sin(this.time * 3) * 0.08;
    this.auraRing.rotation.z += dt * 1.1;

    if (this.task === 'heal' && isHealingActive) {
      const start = this.group.position.clone().add(new THREE.Vector3(0, 1.4, 0));
      const end = solisPos.clone().add(new THREE.Vector3(0, 1.2, 0));
      const dist = start.distanceTo(end);
      if (dist < 12 && dist > 0.2) {
        this.healTether.visible = true;
        this.healTether.position.copy(start).lerp(end, 0.5);
        this.healTether.scale.set(1, 1, dist);
        this.healTether.lookAt(end);
      } else {
        this.healTether.visible = false;
      }
    } else {
      this.healTether.visible = false;
    }
  }
}

export class VaelkorBoss {
  constructor(scene, maxHp = 1000) {
    this.group = new THREE.Group();
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.radius = 2.4;
    this.alive = true;
    this.hitFlash = 0;
    this.attackTimer = 2.2;
    this.slamTimer = 5.5;
    this.time = 0;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1c0f2b,
      roughness: 0.55,
      metalness: 0.35,
    });
    this.bodyMat = bodyMat;

    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x2f134a,
      emissive: 0x3b0d6b,
      emissiveIntensity: 0.5,
      roughness: 0.4,
    });

    const fireMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c });

    // Lower shadowy vortex skirt
    const lower = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.2, 10), bodyMat);
    lower.position.y = 1.8;
    lower.rotation.x = Math.PI;
    lower.castShadow = true;
    this.group.add(lower);

    // Massive chest
    const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), armorMat);
    chest.position.y = 4.0;
    chest.scale.set(1.25, 1.15, 0.9);
    chest.castShadow = true;
    this.group.add(chest);

    // Devoured Sun Core glowing inside Vaelkor's chest!
    this.sunCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 1), fireMat);
    this.sunCore.position.set(0, 4.0, 1.15);
    this.group.add(this.sunCore);

    // Horned Head
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), bodyMat);
    head.position.set(0, 5.9, 0.25);
    this.group.add(head);

    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.55, 6), armorMat);
      horn.position.set(sx * 0.65, 6.6, 0.1);
      horn.rotation.z = -sx * 0.52;
      horn.rotation.x = -0.2;
      this.group.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      eye.position.set(sx * 0.28, 5.98, 0.86);
      this.group.add(eye);
    }

    // Jagged Pauldrons & Clawed Arms
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-2.1, 4.5, 0);
    const armGeo = new THREE.BoxGeometry(0.85, 2.5, 0.85);
    const lArmMesh = new THREE.Mesh(armGeo, armorMat);
    lArmMesh.position.y = -1.1;
    this.leftArm.add(lArmMesh);
    this.group.add(this.leftArm);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(2.1, 4.5, 0);
    const rArmMesh = new THREE.Mesh(armGeo, armorMat);
    rArmMesh.position.y = -1.1;
    this.rightArm.add(rArmMesh);
    this.group.add(this.rightArm);

    // Shadow Wings / Spines
    this.wings = [];
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const spine = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.8 - i * 0.4, 5), armorMat);
        spine.position.set(sx * (1.8 + i * 0.65), 4.8 - i * 0.55, -1.1);
        spine.rotation.z = -sx * (0.75 + i * 0.22);
        spine.rotation.x = -0.35;
        this.group.add(spine);
        this.wings.push(spine);
      }
    }

    this.bossLight = new THREE.PointLight(0xb24dff, 3.2, 18);
    this.bossLight.position.set(0, 4.5, 1.5);
    this.group.add(this.bossLight);

    scene.add(this.group);
  }

  takeDamage(amount) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 0.14;
    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  updateVisuals(dt, targetPos) {
    this.time += dt;
    if (!this.alive) {
      this.group.scale.multiplyScalar(Math.max(0.01, 1 - dt * 2.2));
      this.group.rotation.y += dt * 4;
      if (this.group.scale.x < 0.05) this.group.visible = false;
      return;
    }

    // Hover & pulse core
    this.sunCore.rotation.y += dt * 2.2;
    this.sunCore.scale.setScalar(1 + Math.sin(this.time * 5) * 0.1);
    this.leftArm.rotation.x = Math.sin(this.time * 2.4) * 0.28;
    this.rightArm.rotation.x = -Math.sin(this.time * 2.4) * 0.28;

    // Face toward Solis
    const angle = Math.atan2(
      targetPos.x - this.group.position.x,
      targetPos.z - this.group.position.z
    );
    this.group.rotation.y = angle;

    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.bodyMat.emissive.setHex(0xffffff);
      this.bodyMat.emissiveIntensity = 0.55;
    } else {
      this.bodyMat.emissive.setHex(0x000000);
      this.bodyMat.emissiveIntensity = 0;
    }
  }
}

export class ShadowThrall {
  constructor(scene, x, z, maxHp = 65) {
    this.group = new THREE.Group();
    this.group.position.set(x, 1.1, z);
    this.hp = maxHp;
    this.maxHp = maxHp;
    this.radius = 0.65;
    this.alive = true;
    this.attackCd = 1.6;
    this.hitFlash = 0;
    this.seed = Math.random() * 10;

    this.mat = new THREE.MeshStandardMaterial({
      color: 0x2a0f44,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.85,
      roughness: 0.4,
    });
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), this.mat);
    body.scale.set(0.9, 1.35, 0.9);
    body.castShadow = true;
    this.group.add(body);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d });
    for (const ex of [-0.18, 0.18]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
      eye.position.set(ex, 0.2, 0.45);
      this.group.add(eye);
    }

    scene.add(this.group);
  }

  takeDamage(amount) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hitFlash = 0.12;
    if (this.hp <= 0) {
      this.alive = false;
      this.group.visible = false;
      return true;
    }
    return false;
  }

  updateVisuals(dt, elapsed) {
    if (!this.alive) return;
    this.group.rotation.y += dt * 1.8;
    this.group.position.y = 1.15 + Math.sin(elapsed * 4 + this.seed) * 0.22;
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.mat.emissive.setHex(0xffffff);
    } else {
      this.mat.emissive.setHex(0x6b21a8);
    }
  }
}

export class VFXManager {
  constructor(scene) {
    this.scene = scene;
    this.projectiles = [];
    this.particles = [];
    this.rings = [];
    this.coins = [];
    this.beamActiveTimer = 0;

    // Solar Beam Mesh (F)
    this.beamGroup = new THREE.Group();
    const coreGeo = new THREE.CylinderGeometry(0.28, 0.28, 1, 12);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, -0.5);
    this.beamCore = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff8d6 })
    );
    this.beamGroup.add(this.beamCore);

    const outerGeo = new THREE.CylinderGeometry(0.62, 0.52, 1, 12);
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, -0.5);
    this.beamOuter = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({ color: 0xf5b041, transparent: true, opacity: 0.45 })
    );
    this.beamGroup.add(this.beamOuter);
    this.beamGroup.visible = false;
    this.scene.add(this.beamGroup);

    // Solar Nova Mesh (Q)
    this.novaSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1, 22, 18),
      new THREE.MeshBasicMaterial({ color: 0xffcf5c, transparent: true, opacity: 0.55, wireframe: false })
    );
    this.novaSphere.visible = false;
    this.scene.add(this.novaSphere);
    this.novaTimer = 0;
  }

  spawnProjectile({ origin, dir, speed, damage, color, fromPlayer, radius = 0.22, life = 1.8 }) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 8, 8),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.clone().normalize().multiplyScalar(speed),
      damage,
      fromPlayer,
      radius,
      life,
    });
  }

  spawnBurst(pos, color, count = 10, speed = 8) {
    const geo = new THREE.SphereGeometry(0.11, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4 + 0.2,
        (Math.random() - 0.5) * 2
      )
        .normalize()
        .multiplyScalar(speed * (0.5 + Math.random() * 0.7));
      this.scene.add(m);
      this.particles.push({ mesh: m, vel, life: 0.45 + Math.random() * 0.25 });
    }
  }

  spawnTelegraphedRing(pos, maxRadius, duration, onDetonate) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(maxRadius * 0.82, maxRadius, 32),
      new THREE.MeshBasicMaterial({ color: 0xd946ef, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.14, pos.z);
    ring.scale.setScalar(0.15);
    this.scene.add(ring);
    this.rings.push({
      mesh: ring,
      pos: pos.clone(),
      maxRadius,
      elapsed: 0,
      duration,
      onDetonate,
    });
  }

  spawnCoin(pos, value = 15) {
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd75e })
    );
    coin.rotation.x = Math.PI / 2;
    coin.position.set(pos.x, pos.y + 0.85, pos.z);
    this.scene.add(coin);
    this.coins.push({ mesh: coin, value, life: 25 });
  }

  triggerBeam(origin, dir, length = 26) {
    this.beamActiveTimer = 0.55;
    this.beamGroup.visible = true;
    this.beamGroup.position.copy(origin);
    this.beamGroup.lookAt(origin.clone().add(dir));
    this.beamGroup.scale.set(1, 1, length);
  }

  triggerNova(center) {
    this.novaTimer = 0.55;
    this.novaSphere.visible = true;
    this.novaSphere.position.copy(center);
    this.novaSphere.scale.setScalar(0.5);
    this.spawnBurst(center, 0xffd166, 24, 14);
  }

  clearAll() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    for (const r of this.rings) this.scene.remove(r.mesh);
    for (const c of this.coins) this.scene.remove(c.mesh);
    this.projectiles = [];
    this.particles = [];
    this.rings = [];
    this.coins = [];
    this.beamGroup.visible = false;
    this.novaSphere.visible = false;
  }

  update(dt) {
    // Beam fade
    if (this.beamActiveTimer > 0) {
      this.beamActiveTimer -= dt;
      const pulse = 0.75 + Math.sin(this.beamActiveTimer * 40) * 0.25;
      this.beamOuter.scale.set(pulse, pulse, 1);
      if (this.beamActiveTimer <= 0) this.beamGroup.visible = false;
    }

    // Nova expansion
    if (this.novaTimer > 0) {
      this.novaTimer -= dt;
      const t = 1 - this.novaTimer / 0.55;
      this.novaSphere.scale.setScalar(1 + t * 11.5);
      this.novaSphere.material.opacity = (1 - t) * 0.55;
      if (this.novaTimer <= 0) this.novaSphere.visible = false;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vel.y -= dt * 16;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 2));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Telegraphed ground rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.elapsed += dt;
      const progress = Math.min(1, r.elapsed / r.duration);
      r.mesh.scale.setScalar(0.15 + progress * 0.85);
      r.mesh.material.opacity = 0.4 + progress * 0.5;
      if (r.elapsed >= r.duration) {
        if (r.onDetonate) r.onDetonate(r.pos, r.maxRadius);
        this.spawnBurst(r.pos, 0xb84dff, 16, 11);
        this.scene.remove(r.mesh);
        this.rings.splice(i, 1);
      }
    }

    // Floating coins
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.life -= dt;
      c.mesh.rotation.z += dt * 3.5;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }
  }
}
