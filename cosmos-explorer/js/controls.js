import * as THREE from 'three';

/**
 * First-person flight controls with pointer lock.
 */
export class FlightControls {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this.moveForward = false;
    this.moveBackward = false;
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
    this.boost = false;
    this.brake = false;

    this.baseSpeed = 30;
    this.boostMultiplier = 3.5;
    this.damping = 0.92;
    this.brakeDamping = 0.75;
    this.maxSpeed = 200;

    this.isLocked = false;
    this.enabled = false;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onClick = this._onClick.bind(this);
  }

  connect() {
    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    this.domElement.addEventListener('click', this._onClick);
  }

  disconnect() {
    document.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    this.domElement.removeEventListener('click', this._onClick);
    this.unlock();
  }

  lock() {
    this.domElement.requestPointerLock();
  }

  unlock() {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }
  }

  _onPointerLockChange() {
    this.isLocked = document.pointerLockElement === this.domElement;
    document.body.classList.toggle('flying', this.isLocked && this.enabled);
  }

  _onClick() {
    if (this.enabled && !this.isLocked) {
      this.lock();
    }
  }

  _onKeyDown(e) {
    if (!this.enabled) return;
    switch (e.code) {
      case 'KeyW': case 'ArrowUp':    this.moveForward  = true; break;
      case 'KeyS': case 'ArrowDown':  this.moveBackward = true; break;
      case 'KeyA': case 'ArrowLeft':  this.moveLeft     = true; break;
      case 'KeyD': case 'ArrowRight': this.moveRight    = true; break;
      case 'Space': this.brake = true; e.preventDefault(); break;
      case 'ShiftLeft': case 'ShiftRight': this.boost = true; break;
    }
  }

  _onKeyUp(e) {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp':    this.moveForward  = false; break;
      case 'KeyS': case 'ArrowDown':  this.moveBackward = false; break;
      case 'KeyA': case 'ArrowLeft':  this.moveLeft     = false; break;
      case 'KeyD': case 'ArrowRight': this.moveRight    = false; break;
      case 'Space': this.brake = false; break;
      case 'ShiftLeft': case 'ShiftRight': this.boost = false; break;
    }
  }

  _onMouseMove(e) {
    if (!this.isLocked || !this.enabled) return;

    const sensitivity = 0.002;
    this.euler.setFromQuaternion(this.camera.quaternion);
    this.euler.y -= e.movementX * sensitivity;
    this.euler.x -= e.movementY * sensitivity;
    this.euler.x = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.euler.x));
    this.camera.quaternion.setFromEuler(this.euler);
  }

  update(delta) {
    if (!this.enabled) return;

    const speed = this.baseSpeed * (this.boost ? this.boostMultiplier : 1);
    this.direction.set(0, 0, 0);

    if (this.moveForward)  this.direction.z -= 1;
    if (this.moveBackward) this.direction.z += 1;
    if (this.moveLeft)     this.direction.x -= 1;
    if (this.moveRight)    this.direction.x += 1;

    if (this.direction.lengthSq() > 0) {
      this.direction.normalize();
      this.direction.applyQuaternion(this.camera.quaternion);
      this.velocity.addScaledVector(this.direction, speed * delta);
    }

    const damp = this.brake ? this.brakeDamping : this.damping;
    this.velocity.multiplyScalar(damp);

    if (this.velocity.length() > this.maxSpeed) {
      this.velocity.setLength(this.maxSpeed);
    }

    this.camera.position.addScaledVector(this.velocity, delta);
  }

  getSpeed() {
    return this.velocity.length();
  }
}
