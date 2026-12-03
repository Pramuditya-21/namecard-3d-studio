import * as THREE from 'three';

interface RopeNode {
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  pinned: boolean;
}

export interface LanyardPhysicsOptions {
  anchorPos?: THREE.Vector3;
  ropeLength?: number;
  segments?: number;
  ribbonWidth?: number;
  ribbonThickness?: number;
  gravity?: number;
  damping?: number;
  stiffness?: number;
}

/**
 * Self-contained Verlet / Position-Based Dynamics (PBD) hanging lanyard + 360° swivel card solver.
 *
 * - Top node (0) is fixed above the viewport (`anchorPos`).
 * - Intermediate nodes form an inextensible woven/leather ribbon with fabric bending stiffness.
 * - Bottom node (N) attaches directly to the card's swivel clip/slot pivot (`cardAttachY`).
 * - The hanging card swings naturally with pendulum inertia (pitch & roll) AND supports free
 *   360° swivel rotation (`yaw`) so users can grab, pull, toss, AND flip the card front-to-back!
 */
export class LanyardPhysicsSystem {
  public readonly group: THREE.Group;
  public readonly ribbonMesh: THREE.Mesh;
  public readonly cardPivot: THREE.Group;

  private nodes: RopeNode[] = [];
  private segmentLen: number;
  private ribbonWidth: number;
  private ribbonThickness: number;
  private ribbonSampleCount = 44;
  private gravity: number;
  private damping: number;
  private stiffness: number;

  // Dynamic card orientation state (swivel yaw + pendulum pitch/roll)
  private yaw = 0;
  private targetYaw = 0;
  private yawVel = 0;
  private freeSpin = false;

  private pitch = 0;
  private pitchVel = 0;
  private roll = 0;
  private rollVel = 0;

  // Dragging interaction state
  private isDragging = false;
  private dragTarget = new THREE.Vector3();
  private prevBottomPos = new THREE.Vector3();
  private prevVel = new THREE.Vector3();
  private dragOffsetLocal = new THREE.Vector3();
  private dragStartYaw = 0;

  // Scratch vectors to avoid per-frame GC allocations
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();
  private readonly tmpAcc = new THREE.Vector3();
  private readonly tmpTangent = new THREE.Vector3();
  private readonly tmpBinormal = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly prevFrameNormal = new THREE.Vector3(0, 0, 1);

  private ribbonGeo: THREE.BufferGeometry;
  private ribbonMat: THREE.MeshStandardMaterial;

  constructor(
    ribbonMaterial: THREE.MeshStandardMaterial,
    options: LanyardPhysicsOptions = {}
  ) {
    const anchor = options.anchorPos?.clone() ?? new THREE.Vector3(0, 4.4, 0);
    const ropeLength = options.ropeLength ?? 3.1;
    const segments = options.segments ?? 9;

    this.segmentLen = ropeLength / segments;
    this.ribbonWidth = options.ribbonWidth ?? 0.48;
    this.ribbonThickness = options.ribbonThickness ?? 0.032;
    this.gravity = options.gravity ?? -24.0;
    this.damping = options.damping ?? 0.988;
    this.stiffness = options.stiffness ?? 0.22;

    this.group = new THREE.Group();
    this.group.name = 'PhysicsLanyardRig';

    for (let i = 0; i <= segments; i++) {
      const p = new THREE.Vector3(anchor.x, anchor.y - i * this.segmentLen, anchor.z);
      this.nodes.push({
        pos: p.clone(),
        prevPos: p.clone(),
        pinned: i === 0,
      });
    }

    this.prevBottomPos.copy(this.nodes[this.nodes.length - 1].pos);

    this.ribbonMat = ribbonMaterial;
    this.ribbonGeo = this.allocateRibbonGeometry(this.ribbonSampleCount);
    this.ribbonMesh = new THREE.Mesh(this.ribbonGeo, this.ribbonMat);
    this.ribbonMesh.name = 'DynamicLanyardStrap';
    this.ribbonMesh.castShadow = true;
    this.ribbonMesh.frustumCulled = false;
    this.group.add(this.ribbonMesh);

    this.cardPivot = new THREE.Group();
    this.cardPivot.name = 'PhysicsCardPivot';
    this.cardPivot.position.copy(this.nodes[this.nodes.length - 1].pos);
    this.group.add(this.cardPivot);

    this.updateRibbonGeometry();
  }

  public getBottomPosition(): THREE.Vector3 {
    return this.nodes[this.nodes.length - 1].pos;
  }

  public getAnchorPosition(): THREE.Vector3 {
    return this.nodes[0].pos;
  }

  public isCardDragged(): boolean {
    return this.isDragging;
  }

  /**
   * Gives the hanging card a lively entrance sway/twist impulse when activated.
   */
  public applyEntranceImpulse() {
    const n = this.nodes.length - 1;
    this.nodes[n].prevPos.x -= 0.14;
    this.nodes[n].prevPos.z -= 0.06;
    this.nodes[Math.max(1, n - 1)].prevPos.x -= 0.08;
    this.yawVel += 2.2;
    this.rollVel += 0.85;
  }

  /**
   * Smoothly flips the hanging card 180° around its swivel clasp (bolak-balik!)
   * with a tactile physical spin & tiny pendulum kick!
   */
  public flipCard180() {
    this.freeSpin = false;
    this.targetYaw = Math.round(this.targetYaw / Math.PI) * Math.PI + Math.PI;
    // Slight realistic physical sway kick on the clasp when flipping
    this.yawVel += 3.2;
    this.rollVel += 0.55;
    const tip = this.nodes[this.nodes.length - 1];
    tip.prevPos.z -= 0.035;
  }

  /**
   * Snaps swivel cleanly to Front (0) or Back (PI).
   */
  public setSwivelFace(face: 'front' | 'back') {
    this.freeSpin = false;
    const baseTurns = Math.round(this.yaw / (Math.PI * 2)) * (Math.PI * 2);
    this.targetYaw = face === 'front' ? baseTurns : baseTurns + Math.PI;
  }

  /**
   * Returns true if the card is currently mostly facing backward.
   */
  public isShowingBack(): boolean {
    const norm = ((this.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return norm > Math.PI * 0.5 && norm < Math.PI * 1.5;
  }

  /**
   * Begins dragging the card from a 3D world hit point.
   */
  public beginDrag(worldHitPoint: THREE.Vector3) {
    this.isDragging = true;
    const tip = this.nodes[this.nodes.length - 1].pos;
    // Offset from the card's pivot (top clasp) to where the user actually grabbed the card
    this.dragOffsetLocal.copy(worldHitPoint).sub(tip);
    this.dragTarget.copy(tip);
    this.dragStartYaw = this.yaw;
  }

  /**
   * Moves the dragged card toward the cursor's 3D world drag target,
   * applying realistic lateral twist torque when pulling off-center!
   */
  public updateDrag(worldPointOnDragPlane: THREE.Vector3) {
    if (!this.isDragging) return;
    const desiredTip = this.tmpA.copy(worldPointOnDragPlane).sub(this.dragOffsetLocal);

    // Softly constrain maximum pull radius to ~1.18x rope length so it feels taut yet responsive
    const anchor = this.nodes[0].pos;
    const maxPull = this.segmentLen * (this.nodes.length - 1) * 1.16;
    const delta = this.tmpB.copy(desiredTip).sub(anchor);
    const dist = delta.length();
    if (dist > maxPull) {
      delta.multiplyScalar(maxPull / dist);
      desiredTip.copy(anchor).add(delta);
    }

    // Lateral velocity while pulling applies natural swivel twist torque
    const moveDx = desiredTip.x - this.dragTarget.x;
    this.yawVel += THREE.MathUtils.clamp(moveDx * 2.8, -1.8, 1.8);

    this.dragTarget.copy(desiredTip);
  }

  /**
   * Releases the dragged card — preserving momentum so it swings, twists, and settles naturally!
   */
  public endDrag() {
    if (!this.isDragging) return;
    this.isDragging = false;
    // Snap targetYaw to whichever face (front or back) is closest to where the spin ended
    // OR let strong flicks spin freely into the next half-turn!
    const projectedYaw = this.yaw + this.yawVel * 0.22;
    this.targetYaw = Math.round(projectedYaw / Math.PI) * Math.PI;
    this.freeSpin = false;
  }

  /**
   * Advances physics simulation by dt seconds (clamped & substepped for rock-solid stability).
   */
  public step(deltaSec: number, pointerWindX = 0, pointerWindY = 0) {
    const clampedDt = Math.min(0.033, Math.max(0.001, deltaSec));
    const substeps = 3;
    const dt = clampedDt / substeps;
    const dtSq = dt * dt;
    const lastIdx = this.nodes.length - 1;

    for (let s = 0; s < substeps; s++) {
      // 1. Verlet integration
      for (let i = 1; i <= lastIdx; i++) {
        const node = this.nodes[i];
        if (node.pinned) continue;

        const vx = (node.pos.x - node.prevPos.x) * this.damping;
        const vy = (node.pos.y - node.prevPos.y) * this.damping;
        const vz = (node.pos.z - node.prevPos.z) * this.damping;

        node.prevPos.copy(node.pos);

        // Heavier weight at bottom card node makes rope stay nicely taut!
        const weightScale = i === lastIdx ? 1.55 : 1.0;
        node.pos.x += vx + pointerWindX * 2.2 * dtSq;
        node.pos.y += vy + this.gravity * weightScale * dtSq;
        node.pos.z += vz + pointerWindY * 1.4 * dtSq;
      }

      // If user is actively pulling the card, smoothly pull the attachment node toward cursor target
      if (this.isDragging) {
        const tip = this.nodes[lastIdx];
        tip.pos.lerp(this.dragTarget, 0.58);
      }

      // 2. Constraint relaxation (inextensible strap + gentle fabric bending stiffness)
      const iterations = 14;
      for (let iter = 0; iter < iterations; iter++) {
        // Re-pin top anchor
        this.nodes[0].pos.copy(this.nodes[0].prevPos);

        // Distance constraints along strap
        for (let i = 0; i < lastIdx; i++) {
          const a = this.nodes[i];
          const b = this.nodes[i + 1];
          this.tmpA.subVectors(b.pos, a.pos);
          const dist = this.tmpA.length();
          if (dist < 1e-6) continue;
          const diff = (dist - this.segmentLen) / dist;

          if (a.pinned) {
            b.pos.addScaledVector(this.tmpA, -diff);
          } else if (i + 1 === lastIdx && this.isDragging) {
            // Let dragged card pull upper rope strongly while keeping strap taut
            a.pos.addScaledVector(this.tmpA, diff * 0.72);
            b.pos.addScaledVector(this.tmpA, -diff * 0.28);
          } else {
            // Card node has larger effective mass than lightweight cloth segments
            const wA = 0.55;
            const wB = i + 1 === lastIdx ? 0.32 : 0.45;
            const wSum = wA + wB;
            a.pos.addScaledVector(this.tmpA, diff * (wA / wSum));
            b.pos.addScaledVector(this.tmpA, -diff * (wB / wSum));
          }
        }

        // Fabric bending resistance between skip-1 neighbors (gives clean smooth strap curve)
        for (let i = 0; i < lastIdx - 1; i++) {
          const a = this.nodes[i];
          const c = this.nodes[i + 2];
          this.tmpA.subVectors(c.pos, a.pos);
          const dist = this.tmpA.length();
          const minBendDist = this.segmentLen * 1.88;
          if (dist < minBendDist && dist > 1e-5) {
            const corr = ((minBendDist - dist) / dist) * this.stiffness * 0.15;
            if (!a.pinned) a.pos.addScaledVector(this.tmpA, -corr);
            c.pos.addScaledVector(this.tmpA, corr);
          }
        }
      }
    }

    // 3. Compute rigid-body hanging card swing (pitch & roll) from attachment acceleration & rope tangent
    const tipPos = this.nodes[lastIdx].pos;
    const upperPos = this.nodes[lastIdx - 1].pos;

    this.tmpVel.subVectors(tipPos, this.prevBottomPos).divideScalar(clampedDt);
    this.tmpAcc.subVectors(this.tmpVel, this.prevVel).divideScalar(clampedDt);
    this.prevBottomPos.copy(tipPos);
    this.prevVel.copy(this.tmpVel);

    // Rope entry angle at the clasp
    const ropeDir = this.tmpA.subVectors(tipPos, upperPos).normalize();
    const targetRoll = THREE.MathUtils.clamp(
      Math.atan2(ropeDir.x, -ropeDir.y) * 0.78 - this.tmpAcc.x * 0.0085,
      -0.88,
      0.88
    );
    const targetPitch = THREE.MathUtils.clamp(
      Math.atan2(-ropeDir.z, -ropeDir.y) * 0.72 + this.tmpAcc.z * 0.0085,
      -0.78,
      0.78
    );

    // Under-damped spring pendulum physics for juicy realistic card swing!
    const swingStiff = this.isDragging ? 52 : 34;
    const swingDamp = this.isDragging ? 7.8 : 5.2;

    this.rollVel += ((targetRoll - this.roll) * swingStiff - this.rollVel * swingDamp) * clampedDt;
    this.roll += this.rollVel * clampedDt;

    this.pitchVel +=
      ((targetPitch - this.pitch) * swingStiff - this.pitchVel * swingDamp) * clampedDt;
    this.pitch += this.pitchVel * clampedDt;

    // 4. 360° Swivel Yaw Physics ("Bolak-Balik")
    if (!this.isDragging && !this.freeSpin) {
      const yawErr = this.targetYaw - this.yaw;
      const yawStiff = 26;
      const yawDamp = 5.4;
      this.yawVel += (yawErr * yawStiff - this.yawVel * yawDamp) * clampedDt;
    } else {
      // Gentle swivel bearing friction while dragging or spinning freely
      this.yawVel *= Math.exp(-3.2 * clampedDt);
    }
    this.yaw += this.yawVel * clampedDt;

    // Apply live transform to hanging card pivot!
    this.cardPivot.position.copy(tipPos);
    this.cardPivot.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');

    // Update 3D woven ribbon geometry along live rope nodes
    this.updateRibbonGeometry();
  }

  private allocateRibbonGeometry(samples: number): THREE.BufferGeometry {
    const vertCount = (samples + 1) * 4;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const v = i / samples;
      const base = i * 4;
      uvs[(base + 0) * 2] = 0;
      uvs[(base + 0) * 2 + 1] = v;
      uvs[(base + 1) * 2] = 1;
      uvs[(base + 1) * 2 + 1] = v;
      uvs[(base + 2) * 2] = 1;
      uvs[(base + 2) * 2 + 1] = v;
      uvs[(base + 3) * 2] = 0;
      uvs[(base + 3) * 2 + 1] = v;

      if (i > 0) {
        const prev = (i - 1) * 4;
        for (let k = 0; k < 4; k++) {
          const nk = (k + 1) % 4;
          indices.push(prev + k, prev + nk, base + nk, prev + k, base + nk, base + k);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  private updateRibbonGeometry() {
    const curve = new THREE.CatmullRomCurve3(
      this.nodes.map((n) => n.pos),
      false,
      'centripetal',
      0.5
    );

    const posAttr = this.ribbonGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const samples = this.ribbonSampleCount;
    const hw = this.ribbonWidth * 0.5;
    const ht = this.ribbonThickness * 0.5;

    const profile: [number, number][] = [
      [-hw, ht],
      [hw, ht],
      [hw, -ht],
      [-hw, -ht],
    ];

    // Gentle subtle twist on lower strap following swivel torque (clamped so strap never kinks!)
    const subtleStrapTwist = Math.sin(this.yaw) * 0.24 + this.roll * 0.35;
    this.prevFrameNormal.set(0, 0, 1);

    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const p = curve.getPoint(u, this.tmpA);
      curve.getTangent(u, this.tmpTangent).normalize();

      // Parallel-transport frame with subtle bottom swivel twist
      const twist = subtleStrapTwist * u * u;
      this.tmpNormal.set(Math.sin(twist), 0, Math.cos(twist));
      this.tmpBinormal.crossVectors(this.tmpTangent, this.tmpNormal);
      if (this.tmpBinormal.lengthSq() < 1e-4) {
        this.tmpBinormal.set(1, 0, 0);
      } else {
        this.tmpBinormal.normalize();
      }
      this.tmpNormal.crossVectors(this.tmpBinormal, this.tmpTangent).normalize();

      const base = i * 4;
      for (let k = 0; k < 4; k++) {
        const [px, py] = profile[k];
        const idx = (base + k) * 3;
        arr[idx] = p.x + this.tmpBinormal.x * px + this.tmpNormal.x * py;
        arr[idx + 1] = p.y + this.tmpBinormal.y * px + this.tmpNormal.y * py;
        arr[idx + 2] = p.z + this.tmpBinormal.z * px + this.tmpNormal.z * py;
      }
    }

    posAttr.needsUpdate = true;
    this.ribbonGeo.computeVertexNormals();
  }

  public dispose() {
    this.ribbonGeo.dispose();
    this.ribbonMat.dispose();
  }
}
