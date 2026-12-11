import * as THREE from 'three';

// Deterministic pseudo-random helper for repeatable lush jungle placement
function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const WORLD_LOCATIONS = {
  SPAWN: new THREE.Vector3(0, 0, 26),
  CAVE_ENTRANCE: new THREE.Vector3(-24, 0, 2),
  CAVE_RETURN_SPAWN: new THREE.Vector3(-20, 0, 5),
  VAELKOR_ARENA: new THREE.Vector3(22, 0, -24),
  CAVE_INTERIOR_SPAWN: new THREE.Vector3(0, 0, 11),
  CAVE_EXIT: new THREE.Vector3(0, 0, 15.5),
  SOLAR_ALTAR: new THREE.Vector3(0, 0, -4),
};

export class World3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.zone = 'canopy';
    this.lastCorruptionStep = -1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x130e1c);
    this.scene.fog = new THREE.FogExp2(0x1a1524, 0.014);

    this.camera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / window.innerHeight,
      0.1,
      260
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.canopyGroup = new THREE.Group();
    this.caveGroup = new THREE.Group();
    this.caveGroup.visible = false;
    this.scene.add(this.canopyGroup);
    this.scene.add(this.caveGroup);

    this.canopyObstacles = [];
    this.caveObstacles = [];
    this.corruptionClusters = [];
    this.foliageMaterials = [];
    this.altarRings = [];
    this.sporePoints = null;

    this._setupLighting();
    this._buildSkyEclipse();
    this._buildCanopyWorld();
    this._buildMagicalCave();
    this._updateGroundCorruption(0);
  }

  _setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xffdca8, 0x1b2b1e, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf82, 2.0);
    this.sunLight.position.set(28, 42, -36);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Purple aura light emanating from Vaelkor's rift
    this.riftLight = new THREE.PointLight(0xa040ff, 3.2, 42, 1.5);
    this.riftLight.position.set(WORLD_LOCATIONS.VAELKOR_ARENA.x, 4.5, WORLD_LOCATIONS.VAELKOR_ARENA.z);
    this.canopyGroup.add(this.riftLight);

    // Cyan cave portal beacon light
    this.portalLight = new THREE.PointLight(0x38bdf8, 3.4, 24, 1.5);
    this.portalLight.position.set(WORLD_LOCATIONS.CAVE_ENTRANCE.x, 3.2, WORLD_LOCATIONS.CAVE_ENTRANCE.z);
    this.canopyGroup.add(this.portalLight);
  }

  _buildSkyEclipse() {
    this.skyGroup = new THREE.Group();
    this.skyGroup.position.set(34, 46, -78);
    this.canopyGroup.add(this.skyGroup);

    // Glowing solar sphere
    const sunGeo = new THREE.SphereGeometry(9.5, 28, 28);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffc65c });
    this.skySunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.skyGroup.add(this.skySunMesh);

    // Corona halo
    const coronaGeo = new THREE.RingGeometry(9.5, 16.5, 48);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: 0xff8c24,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    this.skyCorona = new THREE.Mesh(coronaGeo, coronaMat);
    this.skyGroup.add(this.skyCorona);

    // Encroaching dark shadow moon
    const moonGeo = new THREE.SphereGeometry(9.2, 28, 28);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0x0a0412 });
    this.skyMoonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.skyMoonMesh.position.set(14, 0, 2.5);
    this.skyGroup.add(this.skyMoonMesh);
  }

  getTerrainHeight(x, z) {
    if (this.zone === 'cave') return 0;
    // Keep cave entrance & boss arena relatively flat for smooth combat/interaction
    const distCave = Math.hypot(x - WORLD_LOCATIONS.CAVE_ENTRANCE.x, z - WORLD_LOCATIONS.CAVE_ENTRANCE.z);
    const distBoss = Math.hypot(x - WORLD_LOCATIONS.VAELKOR_ARENA.x, z - WORLD_LOCATIONS.VAELKOR_ARENA.z);
    const distSpawn = Math.hypot(x - WORLD_LOCATIONS.SPAWN.x, z - WORLD_LOCATIONS.SPAWN.z);
    const flatten = Math.min(
      1,
      Math.max(0, (Math.min(distCave, distBoss, distSpawn) - 5) / 8)
    );
    const wave =
      Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.75 +
      Math.sin((x + z) * 0.14) * 0.35;
    return wave * flatten;
  }

  _buildCanopyWorld() {
    const rng = seededRandom(4207);

    // Ground mesh with vertex colors for spreading purple Shadow Kingdom corruption
    const segs = 60;
    const size = 136;
    const groundGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    groundGeo.rotateX(-Math.PI / 2);

    const posAttr = groundGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    this.groundBaseMeta = [];

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = this.getTerrainHeight(vx, vz);
      posAttr.setY(i, vy);

      // Compute dirt trail proximity (Spawn -> Cave, Spawn -> Boss)
      const dPathCave = this._distToSegment(
        vx, vz,
        WORLD_LOCATIONS.SPAWN.x, WORLD_LOCATIONS.SPAWN.z,
        WORLD_LOCATIONS.CAVE_ENTRANCE.x, WORLD_LOCATIONS.CAVE_ENTRANCE.z
      );
      const dPathBoss = this._distToSegment(
        vx, vz,
        WORLD_LOCATIONS.SPAWN.x, WORLD_LOCATIONS.SPAWN.z,
        WORLD_LOCATIONS.VAELKOR_ARENA.x, WORLD_LOCATIONS.VAELKOR_ARENA.z
      );
      const isTrail = Math.min(dPathCave, dPathBoss) < 3.4;
      const dRift = Math.hypot(vx - WORLD_LOCATIONS.VAELKOR_ARENA.x, vz - WORLD_LOCATIONS.VAELKOR_ARENA.z);
      this.groundBaseMeta.push({ isTrail, dRift, noise: rng() });

      colors[i * 3] = 0.12;
      colors[i * 3 + 1] = 0.24;
      colors[i * 3 + 2] = 0.11;
    }

    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();
    this.groundGeo = groundGeo;

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.canopyGroup.add(this.groundMesh);

    // Build Magical Cave Temple Portal (Blue Dot)
    this._buildCaveEntrancePortal();

    // Build Vaelkor's Shadow Rift Arena (Red Dot)
    this._buildShadowRiftArena();

    // Build Ancient Canopy Trees, Jungle Flora & Ruins
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.9 });
    const leafColors = [0x1c4a27, 0x245e30, 0x163b21];
    this.foliageMaterials = leafColors.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 })
    );
    this.foliageBaseColors = leafColors.map((c) => new THREE.Color(c));

    // Perimeter wall of giant trees
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2;
      const rad = 57 + (rng() - 0.5) * 4;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      this._spawnTree(tx, tz, 1.35 + rng() * 0.55, trunkMat, rng, false);
    }

    // Interior Jungle Trees (avoiding spawn, paths, cave entrance, boss arena)
    let placedTrees = 0;
    let attempts = 0;
    while (placedTrees < 44 && attempts < 350) {
      attempts++;
      const tx = (rng() - 0.5) * 98;
      const tz = (rng() - 0.5) * 98;
      if (Math.hypot(tx, tz) > 51) continue;
      if (Math.hypot(tx - WORLD_LOCATIONS.SPAWN.x, tz - WORLD_LOCATIONS.SPAWN.z) < 9) continue;
      if (Math.hypot(tx - WORLD_LOCATIONS.CAVE_ENTRANCE.x, tz - WORLD_LOCATIONS.CAVE_ENTRANCE.z) < 10) continue;
      if (Math.hypot(tx - WORLD_LOCATIONS.VAELKOR_ARENA.x, tz - WORLD_LOCATIONS.VAELKOR_ARENA.z) < 14) continue;

      const dTrail1 = this._distToSegment(
        tx, tz,
        WORLD_LOCATIONS.SPAWN.x, WORLD_LOCATIONS.SPAWN.z,
        WORLD_LOCATIONS.CAVE_ENTRANCE.x, WORLD_LOCATIONS.CAVE_ENTRANCE.z
      );
      const dTrail2 = this._distToSegment(
        tx, tz,
        WORLD_LOCATIONS.SPAWN.x, WORLD_LOCATIONS.SPAWN.z,
        WORLD_LOCATIONS.VAELKOR_ARENA.x, WORLD_LOCATIONS.VAELKOR_ARENA.z
      );
      if (dTrail1 < 4.5 || dTrail2 < 4.5) continue;

      // Avoid overlap with existing obstacles
      if (this.canopyObstacles.some((o) => Math.hypot(o.x - tx, o.z - tz) < 4.8)) continue;

      this._spawnTree(tx, tz, 0.85 + rng() * 0.65, trunkMat, rng, true);
      placedTrees++;
    }

    // Bioluminescent jungle flora & ruins
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x2a6e38, roughness: 0.7 });
    const glowShroomMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x1680c4,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });

    for (let i = 0; i < 65; i++) {
      const fx = (rng() - 0.5) * 96;
      const fz = (rng() - 0.5) * 96;
      const fy = this.getTerrainHeight(fx, fz);
      if (rng() > 0.35) {
        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.65 + rng() * 0.6, 0),
          fernMat
        );
        bush.position.set(fx, fy + 0.3, fz);
        bush.scale.set(1.2, 0.65, 1.2);
        this.canopyGroup.add(bush);
      } else {
        const shroom = new THREE.Mesh(
          new THREE.ConeGeometry(0.32 + rng() * 0.25, 0.45, 7),
          glowShroomMat
        );
        shroom.position.set(fx, fy + 0.28, fz);
        this.canopyGroup.add(shroom);
      }
    }

    // Growing Shadow Kingdom Corruption Crystals/Tendrils spread across the jungle
    const corruptMat = new THREE.MeshStandardMaterial({
      color: 0x5c18a8,
      emissive: 0x8b2eff,
      emissiveIntensity: 1.1,
      roughness: 0.35,
    });

    for (let i = 0; i < 64; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = 6 + rng() * 68;
      const cx = WORLD_LOCATIONS.VAELKOR_ARENA.x + Math.cos(angle) * dist;
      const cz = WORLD_LOCATIONS.VAELKOR_ARENA.z + Math.sin(angle) * dist;
      if (Math.abs(cx) > 54 || Math.abs(cz) > 54) continue;

      const cy = this.getTerrainHeight(cx, cz);
      const cluster = new THREE.Group();
      cluster.position.set(cx, cy, cz);

      const spikes = 2 + Math.floor(rng() * 3);
      for (let s = 0; s < spikes; s++) {
        const h = 1.0 + rng() * 2.2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.28 + rng() * 0.22, h, 5), corruptMat);
        spike.position.set((rng() - 0.5) * 0.8, h * 0.45, (rng() - 0.5) * 0.8);
        spike.rotation.set((rng() - 0.5) * 0.45, rng() * Math.PI, (rng() - 0.5) * 0.45);
        cluster.add(spike);
      }

      const threshold = Math.min(0.95, Math.max(0.02, dist / 76));
      cluster.scale.setScalar(0.001);
      cluster.visible = false;
      this.canopyGroup.add(cluster);
      this.corruptionClusters.push({ mesh: cluster, threshold, maxScale: 0.75 + rng() * 0.65 });
    }

    // Floating jungle embers / spores
    const sporeCount = 220;
    const sporePos = new Float32Array(sporeCount * 3);
    for (let i = 0; i < sporeCount; i++) {
      sporePos[i * 3] = (rng() - 0.5) * 105;
      sporePos[i * 3 + 1] = 0.8 + rng() * 11;
      sporePos[i * 3 + 2] = (rng() - 0.5) * 105;
    }
    const sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
    const sporeMat = new THREE.PointsMaterial({
      color: 0xffd578,
      size: 0.22,
      transparent: true,
      opacity: 0.75,
    });
    this.sporePoints = new THREE.Points(sporeGeo, sporeMat);
    this.canopyGroup.add(this.sporePoints);
  }

  _spawnTree(x, z, scale, trunkMat, rng, registerObstacle) {
    const y = this.getTerrainHeight(x, z);
    const tree = new THREE.Group();
    tree.position.set(x, y, z);

    const trunkH = 6.5 * scale;
    const trunkR = 0.68 * scale;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(trunkR * 0.65, trunkR * 1.25, trunkH, 8),
      trunkMat
    );
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const leafMat = this.foliageMaterials[Math.floor(rng() * this.foliageMaterials.length)];
    for (let c = 0; c < 3; c++) {
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry((2.7 - c * 0.45) * scale, 1),
        leafMat
      );
      crown.position.set(
        (rng() - 0.5) * 1.1 * scale,
        trunkH + c * 1.1 * scale,
        (rng() - 0.5) * 1.1 * scale
      );
      crown.scale.y = 0.68;
      crown.castShadow = true;
      tree.add(crown);
    }

    this.canopyGroup.add(tree);
    if (registerObstacle) {
      this.canopyObstacles.push({ x, z, radius: trunkR * 1.3 });
    }
  }

  _buildCaveEntrancePortal() {
    const pos = WORLD_LOCATIONS.CAVE_ENTRANCE;
    const y = this.getTerrainHeight(pos.x, pos.z);
    const gate = new THREE.Group();
    gate.position.set(pos.x, y, pos.z);
    gate.rotation.y = Math.PI * 0.35;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.85 });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
    });

    // Left & Right Stone Pillars
    const pillarGeo = new THREE.BoxGeometry(1.5, 5.2, 1.8);
    const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
    leftPillar.position.set(-2.4, 2.6, 0);
    leftPillar.castShadow = true;
    gate.add(leftPillar);

    const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
    rightPillar.position.set(2.4, 2.6, 0);
    rightPillar.castShadow = true;
    gate.add(rightPillar);

    // Lintel arch
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.4, 2.1), stoneMat);
    lintel.position.set(0, 5.4, 0);
    lintel.castShadow = true;
    gate.add(lintel);

    // Back rock mound
    const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(4.4, 1), stoneMat);
    mound.position.set(0, 2.2, -2.5);
    mound.scale.set(1.3, 1.1, 0.9);
    gate.add(mound);

    // Glowing Blue Portal Core
    const portalGeo = new THREE.PlaneGeometry(3.4, 4.5);
    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });
    this.cavePortalPlane = new THREE.Mesh(portalGeo, portalMat);
    this.cavePortalPlane.position.set(0, 2.3, 0);
    gate.add(this.cavePortalPlane);

    // Floating rune crest on lintel
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), runeMat);
    crest.position.set(0, 6.7, 0);
    gate.add(crest);
    this.caveBeacon = crest;

    this.canopyGroup.add(gate);
  }

  _buildShadowRiftArena() {
    const pos = WORLD_LOCATIONS.VAELKOR_ARENA;
    const y = this.getTerrainHeight(pos.x, pos.z);
    const arena = new THREE.Group();
    arena.position.set(pos.x, y, pos.z);

    const daisMat = new THREE.MeshStandardMaterial({ color: 0x20152e, roughness: 0.78 });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.6, 0.5, 24), daisMat);
    dais.position.y = 0.2;
    dais.receiveShadow = true;
    arena.add(dais);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x9b4dff, side: THREE.DoubleSide });
    const riftRing = new THREE.Mesh(new THREE.RingGeometry(7.2, 7.8, 40), ringMat);
    riftRing.rotation.x = -Math.PI / 2;
    riftRing.position.y = 0.48;
    arena.add(riftRing);

    const obeliskMat = new THREE.MeshStandardMaterial({
      color: 0x160c24,
      emissive: 0x4b138c,
      emissiveIntensity: 0.6,
      roughness: 0.5,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ox = Math.cos(a) * 10.5;
      const oz = Math.sin(a) * 10.5;
      const ob = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5.5, 5), obeliskMat);
      ob.position.set(ox, 2.7, oz);
      ob.castShadow = true;
      arena.add(ob);
      this.canopyObstacles.push({ x: pos.x + ox, z: pos.z + oz, radius: 1.0 });
    }

    this.canopyGroup.add(arena);
  }

  _buildMagicalCave() {
    const rng = seededRandom(9901);

    // Stone cavern floor
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x19202e, roughness: 0.85 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(21, 36), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.caveGroup.add(floor);

    // Runic golden circle around altar
    const runeCircle = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.55, 48),
      new THREE.MeshBasicMaterial({ color: 0xf5b041, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    runeCircle.rotation.x = -Math.PI / 2;
    runeCircle.position.set(WORLD_LOCATIONS.SOLAR_ALTAR.x, 0.04, WORLD_LOCATIONS.SOLAR_ALTAR.z);
    this.caveGroup.add(runeCircle);

    // Cavern dome walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1e2230,
      roughness: 0.92,
      side: THREE.BackSide,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), wallMat);
    dome.position.y = -1;
    this.caveGroup.add(dome);

    // Crystal clusters & cavern pillars
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const goldCrystalMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = 16.5 + (rng() - 0.5) * 2.2;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(0.7 + rng() * 0.6, 3.2 + rng() * 2.5, 5),
        i % 3 === 0 ? goldCrystalMat : crystalMat
      );
      shard.position.set(cx, 1.4, cz);
      shard.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.3);
      this.caveGroup.add(shard);
    }

    // 4 Carved Stone Pillars inside cave
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x2d3244, roughness: 0.8 });
    const pillarCoords = [
      [-8, -6], [8, -6], [-8, 6], [8, 6],
    ];
    for (const [px, pz] of pillarCoords) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 8.5, 8), pillarMat);
      p.position.set(px, 4.2, pz);
      this.caveGroup.add(p);
      this.caveObstacles.push({ x: px, z: pz, radius: 1.15 });
    }

    // Solar Conduit Altar (Centerpiece)
    const altar = new THREE.Group();
    altar.position.copy(WORLD_LOCATIONS.SOLAR_ALTAR);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 2.2, 1.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b3346, roughness: 0.7 })
    );
    base.position.y = 0.65;
    altar.add(base);
    this.caveObstacles.push({ x: WORLD_LOCATIONS.SOLAR_ALTAR.x, z: WORLD_LOCATIONS.SOLAR_ALTAR.z, radius: 2.1 });

    this.altarCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfff0b3,
        emissive: 0xf5b041,
        emissiveIntensity: 1.6,
      })
    );
    this.altarCore.position.y = 2.4;
    altar.add(this.altarCore);

    for (let r = 0; r < 2; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.05 + r * 0.32, 0.06, 8, 32),
        new THREE.MeshBasicMaterial({ color: r === 0 ? 0xffd97d : 0xf59e0b })
      );
      ring.position.y = 2.4;
      altar.add(ring);
      this.altarRings.push(ring);
    }

    this.altarLight = new THREE.PointLight(0xffbe42, 3.8, 22, 1.4);
    this.altarLight.position.set(0, 3.2, 0);
    altar.add(this.altarLight);
    this.caveGroup.add(altar);

    // Cave Exit Portal
    const exitGroup = new THREE.Group();
    exitGroup.position.copy(WORLD_LOCATIONS.CAVE_EXIT);
    const exitGate = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.22, 10, 28, Math.PI),
      pillarMat
    );
    exitGate.position.y = 1.6;
    exitGroup.add(exitGate);

    this.caveExitPlane = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    this.caveExitPlane.position.y = 1.8;
    exitGroup.add(this.caveExitPlane);

    const exitLight = new THREE.PointLight(0x38bdf8, 2.8, 16);
    exitLight.position.set(0, 2.2, -0.5);
    exitGroup.add(exitLight);
    this.caveGroup.add(exitGroup);

    // Ambient cave fill light
    this.caveAmbient = new THREE.PointLight(0x38bdf8, 2.0, 34);
    this.caveAmbient.position.set(0, 7, 0);
    this.caveGroup.add(this.caveAmbient);
  }

  _distToSegment(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq === 0) return Math.hypot(px - x1, pz - z1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
    return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
  }

  _updateGroundCorruption(corruption) {
    const posAttr = this.groundGeo.attributes.position;
    const colAttr = this.groundGeo.attributes.color;
    const maxReach = 10 + corruption * 82;

    const grassR = 0.12, grassG = 0.27, grassB = 0.11;
    const trailR = 0.24, trailG = 0.19, trailB = 0.13;
    const corrR = 0.34, corrG = 0.08, corrB = 0.56;

    for (let i = 0; i < posAttr.count; i++) {
      const meta = this.groundBaseMeta[i];
      const baseR = meta.isTrail ? trailR : grassR;
      const baseG = meta.isTrail ? trailG : grassG;
      const baseB = meta.isTrail ? trailB : grassB;

      // Irregular edge using stored vertex noise
      const edge = maxReach + (meta.noise - 0.5) * 14;
      const t = Math.max(0, Math.min(1, (edge - meta.dRift) / 10));

      const shade = 0.85 + meta.noise * 0.28;
      colAttr.setXYZ(
        i,
        THREE.MathUtils.lerp(baseR, corrR, t) * shade,
        THREE.MathUtils.lerp(baseG, corrG, t) * shade,
        THREE.MathUtils.lerp(baseB, corrB, t) * shade
      );
    }
    colAttr.needsUpdate = true;

    // Tint foliage slightly toward dark violet as corruption spreads
    const purpleTint = new THREE.Color(0x3a185c);
    this.foliageMaterials.forEach((mat, idx) => {
      mat.color.copy(this.foliageBaseColors[idx]).lerp(purpleTint, corruption * 0.65);
    });
  }

  setZone(zoneName) {
    this.zone = zoneName;
    if (zoneName === 'cave') {
      this.canopyGroup.visible = false;
      this.caveGroup.visible = true;
      this.scene.background = new THREE.Color(0x090d16);
      this.scene.fog = new THREE.FogExp2(0x0b1220, 0.025);
      this.sunLight.intensity = 0.35;
      this.hemiLight.intensity = 0.75;
    } else {
      this.canopyGroup.visible = true;
      this.caveGroup.visible = false;
    }
  }

  resolveMovement(pos, radius = 0.65, zone = this.zone) {
    if (zone === 'cave') {
      const dist = Math.hypot(pos.x, pos.z);
      const maxR = 17.5 - radius;
      if (dist > maxR) {
        pos.x = (pos.x / dist) * maxR;
        pos.z = (pos.z / dist) * maxR;
      }
      for (const obs of this.caveObstacles) {
        const dx = pos.x - obs.x;
        const dz = pos.z - obs.z;
        const d = Math.hypot(dx, dz);
        const minD = obs.radius + radius;
        if (d < minD && d > 0.0001) {
          pos.x = obs.x + (dx / d) * minD;
          pos.z = obs.z + (dz / d) * minD;
        }
      }
      pos.y = 0;
      return;
    }

    // Overworld bounds
    const bound = 53 - radius;
    pos.x = Math.max(-bound, Math.min(bound, pos.x));
    pos.z = Math.max(-bound, Math.min(bound, pos.z));

    for (const obs of this.canopyObstacles) {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const d = Math.hypot(dx, dz);
      const minD = obs.radius + radius;
      if (d < minD && d > 0.0001) {
        pos.x = obs.x + (dx / d) * minD;
        pos.z = obs.z + (dz / d) * minD;
      }
    }
    pos.y = this.getTerrainHeight(pos.x, pos.z);
  }

  getInteractTarget(pos, zone = this.zone, altarSolved = false) {
    if (zone === 'canopy') {
      const dist = Math.hypot(
        pos.x - WORLD_LOCATIONS.CAVE_ENTRANCE.x,
        pos.z - WORLD_LOCATIONS.CAVE_ENTRANCE.z
      );
      if (dist < 4.5) {
        return { type: 'enter_cave', label: 'Enter Magical Cave', dist };
      }
    } else {
      const distAltar = Math.hypot(
        pos.x - WORLD_LOCATIONS.SOLAR_ALTAR.x,
        pos.z - WORLD_LOCATIONS.SOLAR_ALTAR.z
      );
      if (distAltar < 4.4 && !altarSolved) {
        return { type: 'altar', label: 'Activate Solar Conduit Altar', dist: distAltar };
      }
      const distExit = Math.hypot(
        pos.x - WORLD_LOCATIONS.CAVE_EXIT.x,
        pos.z - WORLD_LOCATIONS.CAVE_EXIT.z
      );
      if (distExit < 3.6) {
        return { type: 'exit_cave', label: 'Exit to The Last Canopy', dist: distExit };
      }
    }
    return null;
  }

  update(dt, elapsed, corruption, isAltarSolved) {
    // Animate portals & altar
    if (this.cavePortalPlane) {
      this.cavePortalPlane.material.opacity = 0.68 + Math.sin(elapsed * 3.5) * 0.14;
    }
    if (this.caveBeacon) {
      this.caveBeacon.rotation.y += dt * 1.4;
      this.caveBeacon.position.y = 6.7 + Math.sin(elapsed * 2.4) * 0.18;
    }
    if (this.altarCore) {
      this.altarCore.rotation.y += dt * (isAltarSolved ? 2.4 : 0.9);
      this.altarCore.position.y = 2.4 + Math.sin(elapsed * 2.2) * 0.14;
      this.altarCore.material.emissiveIntensity = isAltarSolved ? 2.2 : 1.1;
      this.altarRings.forEach((ring, idx) => {
        ring.rotation.x += dt * (idx === 0 ? 1.1 : -0.8);
        ring.rotation.y += dt * (idx === 0 ? 0.6 : 1.3);
      });
    }
    if (this.caveExitPlane) {
      this.caveExitPlane.material.opacity = 0.65 + Math.sin(elapsed * 3.0) * 0.15;
    }

    // Float spores
    if (this.sporePoints && this.zone === 'canopy') {
      this.sporePoints.rotation.y += dt * 0.025;
      this.sporePoints.material.color.setHSL(
        THREE.MathUtils.lerp(0.11, 0.77, corruption),
        0.9,
        0.68
      );
    }

    // Animate growing Shadow Kingdom crystals
    for (const c of this.corruptionClusters) {
      if (corruption >= c.threshold) {
        c.mesh.visible = true;
        const progress = Math.min(1, (corruption - c.threshold) / 0.08);
        const s = THREE.MathUtils.lerp(0.01, c.maxScale, progress);
        c.mesh.scale.setScalar(s);
      } else {
        c.mesh.visible = false;
      }
    }

    // Update ground vertex colors & atmosphere when corruption shifts noticeably
    const step = Math.round(corruption * 50);
    if (step !== this.lastCorruptionStep) {
      this.lastCorruptionStep = step;
      this._updateGroundCorruption(corruption);
    }

    if (this.zone === 'canopy') {
      // Slide Moon over Sun from offset x=14 down to x=0
      if (this.skyMoonMesh) {
        this.skyMoonMesh.position.x = THREE.MathUtils.lerp(15.5, 0.2, corruption);
      }
      if (this.skyCorona) {
        this.skyCorona.material.opacity = THREE.MathUtils.lerp(0.45, 0.18, corruption);
      }

      // Shift sky, fog & sunlight from warm solar gold to ominous shadow purple
      const warmSky = new THREE.Color(0x1b1528);
      const darkSky = new THREE.Color(0x0d0417);
      this.scene.background.copy(warmSky).lerp(darkSky, corruption);

      const warmFog = new THREE.Color(0x211b2b);
      const darkFog = new THREE.Color(0x1b0830);
      this.scene.fog.color.copy(warmFog).lerp(darkFog, corruption);
      this.scene.fog.density = THREE.MathUtils.lerp(0.011, 0.022, corruption);

      const warmSun = new THREE.Color(0xffd285);
      const darkSun = new THREE.Color(0x9048d4);
      this.sunLight.color.copy(warmSun).lerp(darkSun, corruption);
      this.sunLight.intensity = THREE.MathUtils.lerp(2.1, 0.85, corruption);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.45, corruption);
      this.riftLight.intensity = 2.8 + corruption * 4.2 + Math.sin(elapsed * 4) * 0.4;
    }
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
