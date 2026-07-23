import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  generateUniverse,
  buildSceneObjects,
  updateUniverse,
  findNearest,
  randomSeed,
} from './universe.js';
import { SpatialAudio } from './audio.js';
import { FlightControls } from './controls.js';

// ── DOM refs ──
const canvas = document.getElementById('canvas');
const startScreen = document.getElementById('start-screen');
const menuScreen = document.getElementById('menu-screen');
const hud = document.getElementById('hud');
const seedInput = document.getElementById('seed-input');
const menuSeedInput = document.getElementById('menu-seed-input');
const hudVelocity = document.getElementById('hud-velocity');
const hudSector = document.getElementById('hud-sector');
const hudSeed = document.getElementById('hud-seed');
const hudPosition = document.getElementById('hud-position');
const hudNearest = document.getElementById('hud-nearest');

// ── Three.js setup ──
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030508);
scene.fog = new THREE.FogExp2(0x030508, 0.0008);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.position.set(0, 20, 80);

// Post-processing bloom
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.6, 0.4, 0.85
);
composer.addPass(bloomPass);

// ── State ──
let universe = null;
let universeGroup = null;
let starMeshes = [];
let ambientLight = null;
let controls = null;
let audio = null;
let flying = false;
let clock = new THREE.Clock();

// ── Universe loading ──
function loadUniverse(seed) {
  if (universeGroup) {
    scene.remove(universeGroup);
    universeGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  universe = generateUniverse(scene, seed);
  const built = buildSceneObjects(universe);
  universeGroup = built.group;
  starMeshes = built.starMeshes;
  scene.add(universeGroup);

  // Subtle ambient for planet visibility
  if (!ambientLight) {
    ambientLight = new THREE.AmbientLight(0x111122, 0.3);
    scene.add(ambientLight);
  }

  if (audio) {
    audio.setupSources(universe.audioSources);
  }

  hudSector.textContent = universe.sectorName;
  hudSeed.textContent = universe.seed;
  menuSeedInput.value = universe.seed;
  seedInput.value = universe.seed;

  camera.position.set(0, 20, 80);
  camera.lookAt(0, 0, 0);
  if (controls) controls.velocity.set(0, 0, 0);
}

// ── Launch / menu ──
async function launch(seed) {
  const finalSeed = seed?.trim() || randomSeed();
  startScreen.classList.add('hidden');
  menuScreen.classList.add('hidden');
  hud.classList.remove('hidden');

  if (!audio) {
    audio = new SpatialAudio();
    await audio.init();
  } else {
    audio.resume();
  }

  if (!controls) {
    controls = new FlightControls(camera, canvas);
    controls.connect();
  }

  controls.enabled = true;
  flying = true;
  loadUniverse(finalSeed);

  controls.lock();
}

function pause() {
  flying = false;
  controls.enabled = false;
  controls.unlock();
  audio?.suspend();
  menuScreen.classList.remove('hidden');
  document.body.classList.remove('flying');
}

function resume() {
  menuScreen.classList.add('hidden');
  controls.enabled = true;
  flying = true;
  audio?.resume();
  controls.lock();
}

// ── Event listeners ──
document.getElementById('btn-launch').addEventListener('click', () => launch(seedInput.value));
document.getElementById('btn-random-seed').addEventListener('click', () => {
  seedInput.value = randomSeed();
});
document.getElementById('btn-resume').addEventListener('click', resume);
document.getElementById('btn-regenerate').addEventListener('click', () => {
  const seed = menuSeedInput.value.trim() || randomSeed();
  loadUniverse(seed);
  resume();
});

document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (flying) pause();
    else if (!menuScreen.classList.contains('hidden')) resume();
  }
  if (e.code === 'KeyR' && flying) {
    loadUniverse(randomSeed());
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ── Render loop ──
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  if (flying && controls) {
    controls.update(delta);
    updateUniverse(starMeshes, elapsed);

    const speed = controls.getSpeed();
    hudVelocity.textContent = speed.toFixed(1);
    const p = camera.position;
    hudPosition.textContent = `${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}`;
    hudNearest.textContent = findNearest(universe.stars, p);

    audio?.update(camera, controls.velocity);

    // Subtle camera roll when boosting
    if (controls.boost && speed > 10) {
      const roll = Math.sin(elapsed * 3) * 0.02 * (speed / 100);
      camera.rotation.z = roll;
    } else {
      camera.rotation.z *= 0.9;
    }
  }

  composer.render();
}

animate();
