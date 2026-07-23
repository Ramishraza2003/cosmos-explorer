import * as THREE from 'three';

/**
 * Seeded pseudo-random number generator (Mulberry32).
 */
export function createRng(seed) {
  let s = hashSeed(seed);
  return function rng() {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed) {
  const str = String(seed);
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h ^ (h >>> 16)) >>> 0 || 1;
}

export function randomSeed() {
  return Math.random().toString(36).slice(2, 10);
}

/** Star spectral classes with color & size ranges */
const STAR_TYPES = [
  { type: 'O', color: 0x9bb0ff, temp: 40000, size: [2.5, 4.5], weight: 0.02 },
  { type: 'B', color: 0xaabfff, temp: 20000, size: [1.8, 3.0], weight: 0.05 },
  { type: 'A', color: 0xcad7ff, temp: 9000,  size: [1.2, 2.2], weight: 0.08 },
  { type: 'F', color: 0xf8f7ff, temp: 7000,  size: [0.9, 1.6], weight: 0.12 },
  { type: 'G', color: 0xfff4ea, temp: 5500,  size: [0.7, 1.3], weight: 0.18 },
  { type: 'K', color: 0xffd2a1, temp: 4000,  size: [0.5, 1.0], weight: 0.25 },
  { type: 'M', color: 0xffcc6f, temp: 3000,  size: [0.3, 0.8], weight: 0.30 },
];

const NEBULA_PALETTES = [
  [0x4de8ff, 0xa855f7, 0x1e1b4b],
  [0xff6b9d, 0xfbbf24, 0x312e81],
  [0x34d399, 0x06b6d4, 0x0f172a],
  [0xf472b6, 0x818cf8, 0x1e1033],
  [0xfbbf24, 0xef4444, 0x1c0a00],
];

function pickWeighted(rng, items) {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Build a complete procedural universe into a Three.js scene.
 */
export function generateUniverse(scene, seed) {
  const rng = createRng(seed);
  const objects = { stars: [], planets: [], nebulae: [], audioSources: [] };

  // Background star field (distant points)
  const bgCount = 12000;
  const bgPositions = new Float32Array(bgCount * 3);
  const bgColors = new Float32Array(bgCount * 3);
  const bgSizes = new Float32Array(bgCount);

  for (let i = 0; i < bgCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const r = lerp(800, 4000, rng());
    const idx = i * 3;
    bgPositions[idx]     = r * Math.sin(phi) * Math.cos(theta);
    bgPositions[idx + 1] = r * Math.sin(phi) * Math.sin(theta);
    bgPositions[idx + 2] = r * Math.cos(phi);

    const brightness = lerp(0.3, 1.0, rng());
    bgColors[idx]     = brightness;
    bgColors[idx + 1] = brightness * lerp(0.85, 1.0, rng());
    bgColors[idx + 2] = brightness;
    bgSizes[i] = lerp(0.4, 1.8, rng());
  }

  // Nebulae (volumetric-ish particle clouds)
  const nebulaCount = Math.floor(lerp(4, 8, rng()));
  for (let n = 0; n < nebulaCount; n++) {
    const palette = NEBULA_PALETTES[Math.floor(rng() * NEBULA_PALETTES.length)];
    const cx = lerp(-600, 600, rng());
    const cy = lerp(-300, 300, rng());
    const cz = lerp(-600, 600, rng());
    const spread = lerp(80, 220, rng());
    const particleCount = Math.floor(lerp(800, 2500, rng()));

    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);

    const c1 = new THREE.Color(palette[0]);
    const c2 = new THREE.Color(palette[1]);
    const c3 = new THREE.Color(palette[2]);

    for (let i = 0; i < particleCount; i++) {
      const idx = i * 3;
      // Gaussian-ish distribution
      const gx = (rng() + rng() + rng() - 1.5) * spread * 0.5;
      const gy = (rng() + rng() + rng() - 1.5) * spread * 0.35;
      const gz = (rng() + rng() + rng() - 1.5) * spread * 0.5;
      positions[idx]     = cx + gx;
      positions[idx + 1] = cy + gy;
      positions[idx + 2] = cz + gz;

      const t = rng();
      const col = t < 0.5 ? c1.clone().lerp(c2, t * 2) : c2.clone().lerp(c3, (t - 0.5) * 2);
      colors[idx]     = col.r;
      colors[idx + 1] = col.g;
      colors[idx + 2] = col.b;
      sizes[i] = lerp(1.5, 6, rng());
    }

    objects.nebulae.push({
      position: { x: cx, y: cy, z: cz },
      spread,
      palette,
      particleCount,
    });
  }

  // Star systems
  const systemCount = Math.floor(lerp(60, 120, rng()));
  for (let s = 0; s < systemCount; s++) {
    const starType = pickWeighted(rng, STAR_TYPES);
    const x = lerp(-500, 500, rng());
    const y = lerp(-200, 200, rng());
    const z = lerp(-500, 500, rng());
    const size = lerp(starType.size[0], starType.size[1], rng());
    const hasPlanets = rng() > 0.45;
    const planetCount = hasPlanets ? Math.floor(lerp(1, 5, rng())) : 0;

    const star = {
      type: starType.type,
      position: { x, y, z },
      color: starType.color,
      size,
      temp: starType.temp,
      planets: [],
    };

    for (let p = 0; p < planetCount; p++) {
      const orbitRadius = lerp(8, 40, rng()) + p * lerp(6, 14, rng());
      const planetSize = lerp(0.3, 2.5, rng());
      const hue = rng();
      const planetColor = new THREE.Color().setHSL(hue, lerp(0.2, 0.7, rng()), lerp(0.3, 0.6, rng())).getHex();

      star.planets.push({
        orbitRadius,
        size: planetSize,
        color: planetColor,
        speed: lerp(0.05, 0.4, rng()) * (rng() > 0.5 ? 1 : -1),
        phase: rng() * Math.PI * 2,
        tilt: lerp(0, 0.4, rng()),
      });
    }

    objects.stars.push(star);
    objects.audioSources.push({
      position: { x, y, z },
      type: 'star',
      intensity: size / 4,
      freq: starType.temp / 100,
    });
  }

  // Pulsar / anomaly (rare bright beacon)
  if (rng() > 0.3) {
    const px = lerp(-400, 400, rng());
    const py = lerp(-150, 150, rng());
    const pz = lerp(-400, 400, rng());
    objects.stars.push({
      type: 'PULSAR',
      position: { x: px, y: py, z: pz },
      color: 0xffffff,
      size: 1.2,
      temp: 50000,
      planets: [],
      pulsar: true,
      pulseSpeed: lerp(2, 6, rng()),
    });
    objects.audioSources.push({
      position: { x: px, y: py, z: pz },
      type: 'pulsar',
      intensity: 1.5,
      freq: 8,
    });
  }

  return {
    seed,
    bgCount,
    bgPositions,
    bgColors,
    bgSizes,
    nebulae: objects.nebulae,
    stars: objects.stars,
    audioSources: objects.audioSources,
    sectorName: generateSectorName(rng),
  };
}

function generateSectorName(rng) {
  const prefixes = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Theta', 'Sigma', 'Omega', 'Nova'];
  const cores = ['Centauri', 'Draconis', 'Orion', 'Lyra', 'Cygnus', 'Vega', 'Sirius', 'Kepler', 'Hubble', 'Cassiopeia'];
  const suffixes = ['Prime', 'Minor', 'Major', 'Reach', 'Expanse', 'Void', 'Nebula', 'Cluster', 'Rift', 'Gate'];
  const p = prefixes[Math.floor(rng() * prefixes.length)];
  const c = cores[Math.floor(rng() * cores.length)];
  const s = suffixes[Math.floor(rng() * suffixes.length)];
  const num = Math.floor(rng() * 900) + 100;
  return `${p} ${c} ${s}-${num}`;
}

/**
 * Instantiate Three.js objects from universe data.
 */
export function buildSceneObjects(universe) {
  const group = new THREE.Group();
  group.name = 'universe';

  // Background stars
  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute('position', new THREE.BufferAttribute(universe.bgPositions, 3));
  bgGeo.setAttribute('color', new THREE.BufferAttribute(universe.bgColors, 3));
  bgGeo.setAttribute('size', new THREE.BufferAttribute(universe.bgSizes, 1));

  const bgMat = new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: `
      attribute float size;
      attribute vec3 color;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (300.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.1, d);
        gl_FragColor = vec4(vColor, alpha * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  group.add(new THREE.Points(bgGeo, bgMat));

  // Nebulae
  for (const nebula of universe.nebulae) {
    const count = nebula.particleCount;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    const c1 = new THREE.Color(nebula.palette[0]);
    const c2 = new THREE.Color(nebula.palette[1]);
    const c3 = new THREE.Color(nebula.palette[2]);
    const rng = createRng(universe.seed + 'nebula' + nebula.position.x);

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const gx = (rng() + rng() + rng() - 1.5) * nebula.spread * 0.5;
      const gy = (rng() + rng() + rng() - 1.5) * nebula.spread * 0.35;
      const gz = (rng() + rng() + rng() - 1.5) * nebula.spread * 0.5;
      positions[idx]     = nebula.position.x + gx;
      positions[idx + 1] = nebula.position.y + gy;
      positions[idx + 2] = nebula.position.z + gz;

      const t = rng();
      const col = t < 0.5 ? c1.clone().lerp(c2, t * 2) : c2.clone().lerp(c3, (t - 0.5) * 2);
      colors[idx] = col.r;
      colors[idx + 1] = col.g;
      colors[idx + 2] = col.b;
      sizes[i] = lerp(1.5, 6, rng());
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (200.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.0, d) * 0.35;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    group.add(new THREE.Points(geo, mat));
  }

  // Star systems
  const starMeshes = [];
  for (const star of universe.stars) {
    const starGroup = new THREE.Group();
    starGroup.position.set(star.position.x, star.position.y, star.position.z);
    starGroup.userData = { star };

    // Glow
    const glowGeo = new THREE.SphereGeometry(star.size * 2.5, 16, 16);
    const glowMat = new THREE.MeshBasicMaterial({
      color: star.color,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
    });
    starGroup.add(new THREE.Mesh(glowGeo, glowMat));

    // Core
    const coreGeo = new THREE.SphereGeometry(star.size, 24, 24);
    const coreMat = new THREE.MeshBasicMaterial({ color: star.color });
    const core = new THREE.Mesh(coreGeo, coreMat);
    starGroup.add(core);

    // Point light
    const light = new THREE.PointLight(star.color, star.pulsar ? 2 : 0.6, star.size * 80);
    starGroup.add(light);

    // Planets
    for (const planet of star.planets) {
      const planetGeo = new THREE.SphereGeometry(planet.size, 16, 16);
      const planetMat = new THREE.MeshStandardMaterial({
        color: planet.color,
        roughness: 0.85,
        metalness: 0.1,
      });
      const planetMesh = new THREE.Mesh(planetGeo, planetMat);
      planetMesh.userData = { planet, starGroup: starGroup };
      starGroup.add(planetMesh);
    }

    group.add(starGroup);
    starMeshes.push(starGroup);
  }

  return { group, starMeshes };
}

/**
 * Animate orbiting planets and pulsar effects.
 */
export function updateUniverse(starMeshes, elapsed) {
  for (const starGroup of starMeshes) {
    const { star } = starGroup.userData;

    if (star.pulsar) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * star.pulseSpeed * Math.PI);
      const core = starGroup.children[1];
      core.scale.setScalar(0.8 + pulse * 0.4);
      starGroup.children[2].intensity = 1 + pulse * 2;
    }

    for (const child of starGroup.children) {
      if (child.userData.planet) {
        const { planet } = child.userData;
        const angle = planet.phase + elapsed * planet.speed;
        child.position.set(
          Math.cos(angle) * planet.orbitRadius,
          Math.sin(angle * planet.tilt) * planet.orbitRadius * 0.15,
          Math.sin(angle) * planet.orbitRadius
        );
      }
    }
  }
}

/**
 * Find nearest significant object to camera.
 */
export function findNearest(stars, position) {
  let nearest = null;
  let minDist = Infinity;

  for (const star of stars) {
    const dx = star.position.x - position.x;
    const dy = star.position.y - position.y;
    const dz = star.position.z - position.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < minDist) {
      minDist = dist;
      nearest = star;
    }
  }

  if (!nearest) return 'Deep space — no objects detected';
  const label = nearest.pulsar ? 'Pulsar' : `${nearest.type}-class star`;
  return `${label} · ${minDist.toFixed(1)} AU`;
}
