import * as THREE from 'three';
import { CARD_PRESETS } from '../data/presets';
import {
  MaterialConfig,
  PresetId,
  Ps2Customization,
  ShowcaseLayout,
} from '../types/card';
import { GeneratedCardTextures } from './proceduralTextures';

/**
 * Creates a rounded rectangle THREE.Shape centered at (0, 0).
 */
function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const radius = Math.min(r, w * 0.45, h * 0.45);
  const x = -w / 2;
  const y = -h / 2;
  const shape = new THREE.Shape();

  shape.moveTo(x + radius, y);
  shape.lineTo(x + w - radius, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + radius);
  shape.lineTo(x + w, y + h - radius);
  shape.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  shape.lineTo(x + radius, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);

  return shape;
}

/**
 * Authentic PlayStation 2 (SCPH-10020) Memory Card 2D contour with scalloped
 * 3-wave finger grip notches along BOTH the left and right lower edges (Image 1!).
 */
function createPs2CartridgeShape(w: number, h: number, r: number): THREE.Shape {
  const radius = Math.min(r, w * 0.12, h * 0.12);
  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();

  // Scalloped side grip notch zone (lower-mid region on left & right walls)
  const notchTop = -hh * 0.04;
  const notchBot = -hh * 0.68;
  const notchCount = 3;
  const notchSpan = (notchTop - notchBot) / notchCount;
  const notchDepth = w * 0.026;

  // Start bottom-left after corner radius, trace counter-clockwise
  shape.moveTo(-hw + radius, -hh);
  // Bottom edge
  shape.lineTo(hw - radius, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + radius);

  // Right edge going UP through 3 scalloped thumb-grip notches!
  shape.lineTo(hw, notchBot);
  for (let i = 0; i < notchCount; i++) {
    const y0 = notchBot + i * notchSpan;
    const yMid = y0 + notchSpan * 0.5;
    const y1 = y0 + notchSpan;
    shape.quadraticCurveTo(hw - notchDepth, yMid, hw, y1);
  }
  shape.lineTo(hw, hh - radius);
  shape.quadraticCurveTo(hw, hh, hw - radius, hh);

  // Top edge (slightly chamfered cartridge tip)
  shape.lineTo(-hw + radius, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - radius);

  // Left edge going DOWN through 3 matching scalloped thumb-grip notches!
  shape.lineTo(-hw, notchTop);
  for (let i = 0; i < notchCount; i++) {
    const y0 = notchTop - i * notchSpan;
    const yMid = y0 - notchSpan * 0.5;
    const y1 = y0 - notchSpan;
    shape.quadraticCurveTo(-hw + notchDepth, yMid, -hw, y1);
  }
  shape.lineTo(-hw, -hh + radius);
  shape.quadraticCurveTo(-hw, -hh, -hw + radius, -hh);

  return shape;
}

/**
 * Builds a real glowing 3D recessed hardware LED indicator lamp (machined chrome bezel ring +
 * high-HDR emissive domed lens + subtle real PointLight casting green/red light onto the metal!).
 */
function createGlowingLedLamp(
  isAvailable: boolean,
  radius: number,
  bezelMat: THREE.Material,
  name: string,
  includePointLight = true
): THREE.Group {
  const g = new THREE.Group();
  g.name = name;

  const ledColor = new THREE.Color(isAvailable ? '#22ff66' : '#ff2442');

  // Machined metallic bezel collar around the LED
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.18, radius * 0.24, 14, 28),
    bezelMat
  );
  collar.position.z = radius * 0.1;
  g.add(collar);

  // Glowing domed glass LED lens (`toneMapped: false` drives smooth real UnrealBloomPass halo!)
  const lensMat = new THREE.MeshStandardMaterial({
    color: ledColor,
    emissive: ledColor,
    emissiveIntensity: isAvailable ? 3.4 : 3.8,
    roughness: 0.12,
    metalness: 0.05,
    toneMapped: false,
  });
  const lens = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    lensMat
  );
  lens.name = 'PS2StatusLedLens';
  lens.rotation.x = Math.PI / 2;
  lens.scale.set(1, 0.72, 1);
  lens.position.z = 0.002;
  g.add(lens);

  // Subtle physical PointLight so the lamp actually illuminates the chrome shell around it!
  if (includePointLight) {
    const light = new THREE.PointLight(ledColor, 0.75, 1.45, 2);
    light.name = 'PS2StatusLedLight';
    light.position.set(0, 0, 0.14);
    g.add(light);
  }

  return g;
}

/**
 * Builds authentic 3D PlayStation 2 cartridge hardware:
 * - Recessed top edge connector bay with 8 brushed gold contact pins
 * - 2 countersunk 3D Phillips screws on the top-left & top-right of the back shell
 * - Subtle 3D chamfered metallic lip framing the recessed 2:1 front & back sticker bays
 * - Real 3D glowing green/red Availability Status LED Lamps on Front Header & Back Sticker!
 */
function createPs2HardwareDetails(
  w: number,
  h: number,
  faceW: number,
  faceH: number,
  depth: number,
  actualHalfZ: number,
  material: MaterialConfig,
  ps2?: Ps2Customization,
  forExport = false,
  liveFrontStickerTex: THREE.Texture | null = null
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PS2CartridgeHardware';

  const metalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(material.baseColor).multiplyScalar(0.92),
    metalness: Math.max(0.85, material.metalness),
    roughness: Math.min(0.28, material.roughness + 0.04),
    clearcoat: 0.25,
  });

  const darkCavityMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#090a0d'),
    metalness: 0.25,
    roughness: 0.72,
  });

  const goldPinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e6b94c'),
    metalness: 0.98,
    roughness: 0.16,
  });

  // 1. Top Edge Cartridge Connector Slot + 8 Gold Contact Pins
  if (material.showHardware) {
    const slotW = w * 0.74;
    const slotDepth = depth * 0.44;
    const connectorHousing = new THREE.Mesh(
      new THREE.BoxGeometry(slotW, 0.045, slotDepth),
      darkCavityMat
    );
    connectorHousing.name = 'PS2TopConnectorSlot';
    connectorHousing.position.set(0, h * 0.5 - 0.008, 0);
    group.add(connectorHousing);

    const pinCount = 8;
    const pinSpan = slotW * 0.84;
    for (let i = 0; i < pinCount; i++) {
      const px = -pinSpan * 0.5 + (i / (pinCount - 1)) * pinSpan;
      const pin = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.048, slotDepth * 0.42),
        goldPinMat
      );
      pin.name = `GoldPin_${i + 1}`;
      pin.position.set(px, h * 0.5 - 0.006, 0);
      group.add(pin);
    }

    // Subtle 3D Machined Perimeter Frame Walls around the Front & Back 2:1 Sticker Bays
    const bayW = w * 0.865;
    const bayH = bayW * 0.5;
    const bayY = -0.16325 * h;
    const frameOuter = createRoundedRectShape(bayW + 0.04, bayH + 0.04, 0.06);
    const frameInner = createRoundedRectShape(bayW - 0.01, bayH - 0.01, 0.045);
    frameOuter.holes.push(frameInner);

    const lipGeo = new THREE.ExtrudeGeometry(frameOuter, {
      depth: 0.014,
      bevelEnabled: true,
      bevelSize: 0.007,
      bevelThickness: 0.007,
      bevelSegments: 2,
      curveSegments: 16,
    });

    const frontLip = new THREE.Mesh(lipGeo, metalMat);
    frontLip.name = 'PS2FrontStickerBezel';
    frontLip.position.set(0, bayY, actualHalfZ - 0.004);
    group.add(frontLip);

    const backLip = new THREE.Mesh(lipGeo, metalMat);
    backLip.name = 'PS2BackStickerBezel';
    backLip.rotation.y = Math.PI;
    backLip.position.set(0, bayY, -actualHalfZ + 0.004);
    group.add(backLip);
  }

  // Live 60fps Animated MP4 / GIF Front Sticker Screen seated flush inside the 2:1 front bezel!
  if (liveFrontStickerTex && !forExport) {
    const liveW = w * 0.856;
    const liveH = liveW * 0.5;
    const liveY = -0.16325 * h;
    const stickerShape = createRoundedRectShape(liveW, liveH, 0.044);
    const stickerGeo = new THREE.ShapeGeometry(stickerShape, 18);
    assignPlanarUVs(stickerGeo, liveW, liveH);

    const glossy = ps2?.stickerGlossy ?? true;
    const stickerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      map: liveFrontStickerTex,
      roughness: glossy ? 0.16 : 0.62,
      metalness: 0.0,
      clearcoat: glossy ? 0.88 : 0.08,
      clearcoatRoughness: 0.12,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: liveFrontStickerTex,
      emissiveIntensity: 0.16,
    });

    const liveStickerMesh = new THREE.Mesh(stickerGeo, stickerMat);
    liveStickerMesh.name = 'PS2LiveFrontSticker';
    liveStickerMesh.position.set(0, liveY, actualHalfZ + 0.0024);
    group.add(liveStickerMesh);
  }

  // 2. Two 3D Countersunk Phillips Head Screws on Back Face (Image 1 back!)
  if (material.showRivets) {
    const screwPositions: [number, number][] = [
      [-w * 0.39, h * 0.382],
      [w * 0.39, h * 0.382],
    ];
    screwPositions.forEach(([sx, sy], idx) => {
      const screwGroup = new THREE.Group();
      screwGroup.name = `PS2BackScrew_${idx + 1}`;

      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.095, 0.018, 12, 28),
        metalMat
      );
      screwGroup.add(collar);

      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.082, 0.082, 0.024, 24),
        metalMat
      );
      head.rotation.x = Math.PI / 2;
      head.position.z = -0.004;
      screwGroup.add(head);

      const slotH = new THREE.Mesh(
        new THREE.BoxGeometry(0.095, 0.022, 0.014),
        darkCavityMat
      );
      slotH.position.z = 0.007;
      screwGroup.add(slotH);

      const slotV = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.095, 0.014),
        darkCavityMat
      );
      slotV.position.z = 0.007;
      screwGroup.add(slotV);

      screwGroup.rotation.y = Math.PI;
      screwGroup.position.set(sx, sy, -actualHalfZ - 0.004);
      group.add(screwGroup);
    });
  }

  // 3. Real 3D Glowing Green/Red Availability Status LED Lamps!
  const isAvailable = (ps2?.availabilityStatus ?? 'available') !== 'unavailable';

  // Front Top-Left Status Lamp (aligned exactly with canvas `u = 0.195, cy = 0.142`)
  if (ps2?.showFrontStatusLamp) {
    const frontLed = createGlowingLedLamp(
      isAvailable,
      0.068,
      metalMat,
      'PS2FrontStatusLamp',
      !forExport
    );
    frontLed.position.set(
      (0.195 - 0.5) * faceW,
      (0.5 - 0.142) * faceH,
      actualHalfZ + 0.001
    );
    group.add(frontLed);
  }

  // Back Bottom-Right Sticker Status Lamp (aligned exactly with canvas `u = 0.455, cy = 0.766`)
  if (ps2?.showBackStatusLamp && !ps2?.backStickerUrl) {
    const backLed = createGlowingLedLamp(
      isAvailable,
      0.052,
      metalMat,
      'PS2BackStatusLamp',
      !forExport
    );
    backLed.rotation.y = Math.PI;
    backLed.position.set(
      (0.5 - 0.455) * faceW,
      (0.5 - 0.766) * faceH,
      -actualHalfZ - 0.001
    );
    group.add(backLed);
  }

  return group;
}

function createCapsuleHolePath(cx: number, cy: number, slotW: number, slotH: number): THREE.Path {
  const r = slotH / 2;
  const halfInner = Math.max(0.001, slotW / 2 - r);
  const path = new THREE.Path();

  path.absarc(cx - halfInner, cy, r, Math.PI * 0.5, Math.PI * 1.5, false);
  path.lineTo(cx + halfInner, cy - r);
  path.absarc(cx + halfInner, cy, r, -Math.PI * 0.5, Math.PI * 0.5, false);
  path.lineTo(cx - halfInner, cy + r);
  return path;
}

function createCircleHolePath(cx: number, cy: number, radius: number): THREE.Path {
  const path = new THREE.Path();
  path.absarc(cx, cy, radius, 0, Math.PI * 2, false);
  return path;
}

/**
 * Organic irregular Opal stone silhouette for A24 Opal Tin cutout (Inspo #6).
 */
function getOpalContourPoints(cx: number, cy: number, scale = 1): THREE.Vector2[] {
  const raw: [number, number][] = [
    [-0.08, 0.72],
    [0.14, 0.76],
    [0.32, 0.62],
    [0.42, 0.36],
    [0.48, 0.14],
    [0.42, -0.14],
    [0.32, -0.44],
    [0.16, -0.72],
    [-0.06, -0.82],
    [-0.28, -0.66],
    [-0.44, -0.34],
    [-0.4, -0.02],
    [-0.31, 0.24],
    [-0.36, 0.48],
    [-0.22, 0.66],
  ];
  const pts = raw.map(([x, y]) => new THREE.Vector2(cx + x * scale, cy + y * scale));
  const curve = new THREE.SplineCurve([...pts, pts[0]]);
  return curve.getPoints(56);
}

function createOpalPath(cx: number, cy: number, scale = 1): THREE.Path {
  const pts = getOpalContourPoints(cx, cy, scale);
  const path = new THREE.Path();
  pts.forEach((p, i) => {
    if (i === 0) path.moveTo(p.x, p.y);
    else path.lineTo(p.x, p.y);
  });
  path.closePath();
  return path;
}

function createOpalShape(cx: number, cy: number, scale = 1): THREE.Shape {
  const pts = getOpalContourPoints(cx, cy, scale);
  const shape = new THREE.Shape();
  pts.forEach((p, i) => {
    if (i === 0) shape.moveTo(p.x, p.y);
    else shape.lineTo(p.x, p.y);
  });
  shape.closePath();
  return shape;
}

function assignPlanarUVs(geometry: THREE.BufferGeometry, w: number, h: number) {
  const pos = geometry.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uvs[i * 2] = (x + w / 2) / w;
    uvs[i * 2 + 1] = (y + h / 2) / h;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function assignBoxNormalizedUVs(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const sizeX = Math.max(0.001, bb.max.x - bb.min.x);
  const sizeY = Math.max(0.001, bb.max.y - bb.min.y);
  const pos = geometry.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getX(i) - bb.min.x) / sizeX;
    uvs[i * 2 + 1] = (pos.getY(i) - bb.min.y) / sizeY;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function createHardwareFastener(
  style: 'torx-screw' | 'steel-rivet',
  metalMat: THREE.Material,
  darkRecessMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.name = style === 'torx-screw' ? 'TorxScrew' : 'SteelRivet';

  if (style === 'torx-screw') {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.022, 24), metalMat);
    head.rotation.x = Math.PI / 2;
    g.add(head);

    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.025, 6), darkRecessMat);
    socket.rotation.x = Math.PI / 2;
    socket.position.z = 0.002;
    g.add(socket);
  } else {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.024, 24), metalMat);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      metalMat
    );
    dome.rotation.x = Math.PI / 2;
    dome.scale.set(1, 0.45, 1);
    dome.position.z = 0.008;
    g.add(dome);
  }
  return g;
}

/**
 * Builds a real sculpted 3D flat ribbon mesh swept along a 3D CatmullRomCurve3
 * with crisp woven-friendly UVs (used for ESCO's flowing S-curve lanyard!).
 */
function buildSweptRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  width: number,
  thickness: number,
  segments = 72
): THREE.BufferGeometry {
  const points = curve.getPoints(segments);
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    tangents.push(curve.getTangent(i / segments).normalize());
  }

  // Cross-section rectangle (4 edges = 8 vertices per ring for sharp flat ribbon edges)
  const hw = width / 2;
  const ht = thickness / 2;
  const profile: [number, number][] = [
    [-hw, ht],
    [hw, ht],
    [hw, -ht],
    [-hw, -ht],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const upHint = new THREE.Vector3(0, 0, 1);
  const prevNormal = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= segments; i++) {
    const p = points[i];
    const t = tangents[i];

    // Smoothly parallel-transport ribbon normal so it flows like real fabric without sudden flips
    let binormal = new THREE.Vector3().crossVectors(t, prevNormal);
    if (binormal.lengthSq() < 0.001) {
      binormal = new THREE.Vector3().crossVectors(t, upHint);
    }
    binormal.normalize();
    const normal = new THREE.Vector3().crossVectors(binormal, t).normalize();
    prevNormal.copy(normal);

    const vCoord = i / segments;

    // 4 faces around cross-section (duplicated corners for flat normals)
    const ringIndices: number[] = [];
    for (let k = 0; k < 4; k++) {
      const [px, py] = profile[k];
      const vx = p.x + binormal.x * px + normal.x * py;
      const vy = p.y + binormal.y * px + normal.y * py;
      const vz = p.z + binormal.z * px + normal.z * py;
      ringIndices.push(positions.length / 3);
      positions.push(vx, vy, vz);
      uvs.push(k === 0 || k === 3 ? 0 : 1, vCoord);
    }

    if (i > 0) {
      const prevBase = (i - 1) * 4;
      const currBase = i * 4;
      for (let k = 0; k < 4; k++) {
        const nextK = (k + 1) % 4;
        const a = prevBase + k;
        const b = prevBase + nextK;
        const c = currBase + nextK;
        const d = currBase + k;
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ESCO's matte dark-grey molded snap-clip, sculpted S-curve woven orange lanyard,
 * and strap slider buckle (Inspo #2!). When `claspOnly` is true (Hang Physics mode),
 * keeps the matte clip & bail so the dynamic physics ribbon connects cleanly to it.
 */
function createEscoCurvedLanyard(
  slotY: number,
  textures: GeneratedCardTextures,
  claspOnly = false
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'EscoCurvedLanyard';

  const mattePlasticMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6b7078'),
    metalness: 0.08,
    roughness: 0.62,
  });

  const darkClipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4a4e55'),
    metalness: 0.12,
    roughness: 0.56,
  });

  // 1. Matte grey snap-hook clipping into top slot
  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.042, 12, 24),
    darkClipMat
  );
  hook.name = 'EscoSlotHook';
  hook.rotation.y = Math.PI / 2;
  hook.position.set(0, slotY + 0.06, 0);
  group.add(hook);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.07, 0.24, 20),
    mattePlasticMat
  );
  neck.position.set(0, slotY + 0.24, 0);
  group.add(neck);

  const bailBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.1), mattePlasticMat);
  bailBar.position.set(0, slotY + 0.48, 0);
  group.add(bailBar);

  const bailLeft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.22, 14),
    mattePlasticMat
  );
  bailLeft.position.set(-0.22, slotY + 0.37, 0);
  bailLeft.rotation.z = -0.35;
  group.add(bailLeft);

  const bailRight = bailLeft.clone();
  bailRight.position.x = 0.22;
  bailRight.rotation.z = 0.35;
  group.add(bailRight);

  if (claspOnly) return group;

  // 2. Sculptural S-curve flowing woven orange nylon lanyard ribbon!
  const strapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: textures.lanyardMap,
    normalMap: textures.lanyardNormalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const sCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, slotY + 0.48, 0.01),
    new THREE.Vector3(-0.18, slotY + 1.15, 0.14),
    new THREE.Vector3(-0.34, slotY + 1.82, 0.06),
    new THREE.Vector3(-0.08, slotY + 1.98, -0.24),
    new THREE.Vector3(0.45, slotY + 1.18, -0.38),
    new THREE.Vector3(0.86, slotY + 0.62, -0.22),
    new THREE.Vector3(1.06, slotY + 1.38, -0.04),
    new THREE.Vector3(1.24, slotY + 2.55, 0.08),
  ]);

  const ribbonGeo = buildSweptRibbonGeometry(sCurve, 0.46, 0.026, 84);
  const ribbonMesh = new THREE.Mesh(ribbonGeo, strapMat);
  ribbonMesh.name = 'EscoCurvedStrap';
  ribbonMesh.castShadow = true;
  group.add(ribbonMesh);

  // 3. Matte grey rectangular strap slider buckle seated on the rising right leg (Inspo #2!)
  const buckleGroup = new THREE.Group();
  buckleGroup.name = 'StrapAdjusterBuckle';
  const buckleShape = createRoundedRectShape(0.62, 0.42, 0.1);
  const buckleHole = createRoundedRectShape(0.44, 0.24, 0.04);
  buckleShape.holes.push(buckleHole);

  const buckleGeo = new THREE.ExtrudeGeometry(buckleShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    bevelSegments: 3,
    curveSegments: 14,
  });
  buckleGeo.center();
  const buckleMesh = new THREE.Mesh(buckleGeo, mattePlasticMat);
  buckleGroup.add(buckleMesh);
  buckleGroup.position.set(1.12, slotY + 1.66, 0.01);
  buckleGroup.rotation.z = -0.14;
  buckleGroup.rotation.y = -0.22;
  group.add(buckleGroup);

  return group;
}

/**
 * Builds Beyond's woven ribbon lanyard looping cleanly through the CNC milled slot (Inspo #3).
 */
function createBeyondLanyard(
  slotY: number,
  cardThickness: number,
  accentColor: string,
  textures: GeneratedCardTextures
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'LanyardHardware';

  const strapW = 0.58;
  const strapT = 0.028;

  const strapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: textures.lanyardMap,
    normalMap: textures.lanyardNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.78,
    metalness: 0.02,
  });

  const frontRibbon = new THREE.Mesh(new THREE.BoxGeometry(strapW, 1.95, strapT), strapMat);
  frontRibbon.name = 'LanyardFrontStrap';
  frontRibbon.position.set(0, slotY + 0.98, cardThickness * 0.44);
  frontRibbon.rotation.x = -0.02;
  group.add(frontRibbon);

  const backMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentColor).multiplyScalar(0.72),
    map: textures.lanyardMap,
    normalMap: textures.lanyardNormalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.82,
    metalness: 0.02,
  });
  const backRibbon = new THREE.Mesh(new THREE.BoxGeometry(strapW * 0.98, 1.95, strapT), backMat);
  backRibbon.name = 'LanyardBackStrap';
  backRibbon.position.set(-0.02, slotY + 0.98, -cardThickness * 0.44);
  backRibbon.rotation.x = 0.02;
  group.add(backRibbon);

  const loopGeo = new THREE.CylinderGeometry(
    cardThickness * 0.55,
    cardThickness * 0.55,
    strapW,
    24,
    1,
    false,
    0,
    Math.PI
  );
  loopGeo.rotateZ(Math.PI / 2);
  loopGeo.rotateX(Math.PI);
  const loopMesh = new THREE.Mesh(loopGeo, strapMat);
  loopMesh.name = 'LanyardSlotLoop';
  loopMesh.position.set(0, slotY + 0.02, 0);
  group.add(loopMesh);

  return group;
}

/**
 * Builds M22's gunmetal swivel lobster clasp, D-ring, and black leather strap (Inspo #1).
 * When `claspOnly` is true (Hang Physics mode), keeps the metal swivel clasp & D-ring
 * while omitting the static strap so the live physics leather strap drives it cleanly.
 */
function createM22ClaspHardware(
  holeY: number,
  textures: GeneratedCardTextures,
  claspOnly = false
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'LanyardHardware';

  const chromeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2d3036'),
    metalness: 0.96,
    roughness: 0.16,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1c20'),
    metalness: 0.9,
    roughness: 0.24,
  });

  const grommet = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 16, 32), chromeMat);
  grommet.name = 'HoleGrommet';
  grommet.position.set(0, holeY, 0);
  group.add(grommet);

  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, holeY - 0.04, 0.06),
    new THREE.Vector3(0, holeY + 0.08, 0.09),
    new THREE.Vector3(0, holeY + 0.34, 0.05),
    new THREE.Vector3(0, holeY + 0.62, 0),
    new THREE.Vector3(0, holeY + 0.32, -0.07),
    new THREE.Vector3(0, holeY + 0.04, -0.07),
    new THREE.Vector3(0, holeY - 0.04, 0.02),
  ]);
  const hookGeo = new THREE.TubeGeometry(hookCurve, 36, 0.042, 14, false);
  const hookMesh = new THREE.Mesh(hookGeo, chromeMat);
  hookMesh.name = 'SwivelHook';
  group.add(hookMesh);

  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.09), darkMetalMat);
  latch.position.set(0.065, holeY + 0.35, 0.02);
  latch.rotation.z = -0.18;
  group.add(latch);

  const collar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.14, 24), chromeMat);
  collar1.name = 'SwivelCollar';
  collar1.position.set(0, holeY + 0.72, 0);
  group.add(collar1);

  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 14, 28), darkMetalMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, holeY + 0.8, 0);
  group.add(collarRing);

  const dRingCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, holeY + 0.84, 0),
      new THREE.Vector3(-0.28, holeY + 0.96, 0),
      new THREE.Vector3(-0.34, holeY + 1.18, 0),
      new THREE.Vector3(0, holeY + 1.24, 0),
      new THREE.Vector3(0.34, holeY + 1.18, 0),
      new THREE.Vector3(0.28, holeY + 0.96, 0),
    ],
    true
  );
  const dRing = new THREE.Mesh(new THREE.TubeGeometry(dRingCurve, 44, 0.036, 14, true), chromeMat);
  dRing.name = 'DRing';
  group.add(dRing);

  if (claspOnly) return group;

  const leatherMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#25272b'),
    map: textures.lanyardMap,
    normalMap: textures.lanyardNormalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.76,
    metalness: 0.05,
  });

  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.35, 0.09), leatherMat);
  strap.name = 'LeatherStrap';
  strap.position.set(0, holeY + 1.84, 0);
  group.add(strap);

  const studFront = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 14), chromeMat);
  studFront.scale.set(1, 1, 0.45);
  studFront.position.set(0, holeY + 1.48, 0.05);
  group.add(studFront);

  const studBack = studFront.clone();
  studBack.position.z = -0.05;
  group.add(studBack);

  return group;
}

/**
 * Builds Prism's raised machined anodized metallic medallion coin (Inspo #4).
 */
function createPrismMedallion(
  cardThickness: number,
  material: MaterialConfig,
  textures: GeneratedCardTextures
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PrismMedallion';

  const coinR = 0.84;
  const coinH = 0.095;

  const profile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(coinR, 0),
    new THREE.Vector2(coinR, coinH * 0.72),
    new THREE.Vector2(coinR - 0.032, coinH),
    new THREE.Vector2(0, coinH),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 64);
  bodyGeo.rotateX(Math.PI / 2);

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(material.accentColor),
    metalness: 0.88,
    roughness: 0.24,
  });
  const coinBody = new THREE.Mesh(bodyGeo, rimMat);
  coinBody.name = 'MedallionRim';
  coinBody.castShadow = true;
  group.add(coinBody);

  const faceGeo = new THREE.CircleGeometry(coinR - 0.03, 64);
  const faceMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: textures.coinMap,
    normalMap: textures.coinNormalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    metalness: 0.86,
    roughness: 0.26,
  });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.name = 'MedallionFace';
  faceMesh.position.z = coinH + 0.002;
  group.add(faceMesh);

  const backDisc = new THREE.Mesh(new THREE.CircleGeometry(coinR * 0.98, 48), rimMat);
  backDisc.rotation.y = Math.PI;
  backDisc.position.z = -0.004;
  group.add(backDisc);

  group.position.set(0, 0.56, cardThickness * 0.5 - 0.035);
  return group;
}

/**
 * Builds A24's recessed iridescent fire-opal stone inlay & chamfered metallic bezel (Inspo #6).
 */
function createA24OpalInlay(
  frontZ: number,
  material: MaterialConfig,
  textures: GeneratedCardTextures
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'A24OpalInlay';

  const cx = 0.78;
  const cy = -0.02;

  // 1. Chamfered brushed aluminum bezel ring framing the organic die-cut window
  const outerBezelShape = createOpalShape(cx, cy, 1.045);
  outerBezelShape.holes.push(createOpalPath(cx, cy, 0.955));
  const bezelGeo = new THREE.ExtrudeGeometry(outerBezelShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 3,
    curveSegments: 24,
  });
  const bezelMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(material.baseColor).multiplyScalar(1.03),
    metalness: 0.96,
    roughness: 0.18,
    anisotropy: material.anisotropy,
  });
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.name = 'OpalBezelRim';
  bezelMesh.position.z = frontZ - 0.004;
  group.add(bezelMesh);

  // 2. Iridescent Ethiopian Fire-Opal stone seated cleanly inside the die-cut window!
  const stoneShape = createOpalShape(cx, cy, 0.985);
  const stoneGeo = new THREE.ShapeGeometry(stoneShape, 24);
  assignBoxNormalizedUVs(stoneGeo);

  const stoneMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: textures.opalMap,
    normalMap: textures.opalNormalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.92,
    clearcoatRoughness: 0.09,
    iridescence: 0.85,
    iridescenceIOR: 1.48,
    iridescenceThicknessRange: [180, 560],
  });
  const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
  stoneMesh.name = 'OpalGemStone';
  stoneMesh.position.z = frontZ + 0.002;
  group.add(stoneMesh);

  return group;
}

/**
 * Sleek machined gunmetal magnetic top clamp + swivel bail so non-punched cards
 * (Quantum, Ross, Prism, A24, Kairos) can also dangle cleanly in Hang Physics mode!
 */
function createUniversalTopClamp(topY: number, cardThickness: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'MagneticTopClamp';

  const metalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c2f36'),
    metalness: 0.94,
    roughness: 0.22,
  });
  const pinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9ca3af'),
    metalness: 0.96,
    roughness: 0.16,
  });

  // Low-profile U-clamp gripping top edge of card
  const jawThickness = Math.max(0.11, cardThickness + 0.07);
  const clampBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.22, jawThickness),
    metalMat
  );
  clampBody.position.set(0, topY + 0.02, 0);
  group.add(clampBody);

  // Subtle metallic rivet pin on front & back of clamp
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, jawThickness + 0.014, 18),
    pinMat
  );
  pin.rotation.x = Math.PI / 2;
  pin.position.set(0, topY + 0.01, 0);
  group.add(pin);

  // Swivel barrel collar
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.08, 0.16, 20),
    metalMat
  );
  barrel.position.set(0, topY + 0.2, 0);
  group.add(barrel);

  // Wide ribbon bail loop
  const bail = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.07), metalMat);
  bail.position.set(0, topY + 0.42, 0);
  group.add(bail);

  const sideL = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.19, 12), metalMat);
  sideL.position.set(-0.22, topY + 0.33, 0);
  sideL.rotation.z = -0.35;
  group.add(sideL);

  const sideR = sideL.clone();
  sideR.position.x = 0.22;
  sideR.rotation.z = 0.35;
  group.add(sideR);

  return group;
}

/**
 * Returns the exact local attachment Y coordinate & ribbon material for Hang Physics mode!
 */
export function getPhysicsLanyardConfig(
  presetId: PresetId,
  material: MaterialConfig,
  textures: GeneratedCardTextures
): {
  attachY: number;
  ribbonWidth: number;
  ribbonThickness: number;
  ropeLength: number;
  ribbonMaterial: THREE.MeshStandardMaterial;
} {
  const { height: h } = CARD_PRESETS[presetId].dimensions;

  const isLeather = presetId === 'm22';
  const ribbonMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: textures.lanyardMap,
    normalMap: textures.lanyardNormalMap,
    normalScale: new THREE.Vector2(isLeather ? 0.75 : 0.9, isLeather ? 0.75 : 0.9),
    roughness: isLeather ? 0.74 : 0.82,
    metalness: isLeather ? 0.06 : 0.02,
    side: THREE.DoubleSide,
  });

  if (presetId === 'beyond') {
    return {
      attachY: h * 0.5 - 0.18,
      ribbonWidth: 0.56,
      ribbonThickness: 0.032,
      ropeLength: 2.95,
      ribbonMaterial,
    };
  }
  if (presetId === 'm22') {
    return {
      attachY: h * 0.5 - 0.28 + 1.22,
      ribbonWidth: 0.48,
      ribbonThickness: 0.055,
      ropeLength: 2.45,
      ribbonMaterial,
    };
  }
  if (presetId === 'esco') {
    return {
      attachY: h * 0.5 - 0.22 + 0.48,
      ribbonWidth: 0.46,
      ribbonThickness: 0.032,
      ropeLength: 2.85,
      ribbonMaterial,
    };
  }
  return {
    attachY: h * 0.5 + 0.42,
    ribbonWidth: 0.44,
    ribbonThickness: 0.03,
    ropeLength: 2.75,
    ribbonMaterial,
  };
}

/**
 * Builds a single physical 3D card hierarchy for the active preset.
 * When `forPhysicsMode` is true, omits static rising straps and adds clean attachment hardware.
 */
export function buildCardGroup(
  presetId: PresetId,
  material: MaterialConfig,
  textures: GeneratedCardTextures,
  forPhysicsMode = false,
  ps2?: Ps2Customization,
  forExport = false,
  liveFrontStickerTex: THREE.Texture | null = null
): THREE.Group {
  const preset = CARD_PRESETS[presetId];
  const { width: w, height: h } = preset.dimensions;
  const depth = Math.max(0.025, material.thickness);
  const bevel = presetId === 'ps2' ? Math.min(depth * 0.18, 0.044) : Math.min(depth * 0.28, 0.028);
  const coreDepth = Math.max(0.01, depth - bevel * 2);
  const radius = material.cornerRadius;

  const root = new THREE.Group();
  root.name = `Namecard_${presetId}`;

  const isPs2 = presetId === 'ps2';
  const bodyShape = isPs2
    ? createPs2CartridgeShape(w, h, radius)
    : createRoundedRectShape(w, h, radius);
  const faceW = w - bevel * 0.5;
  const faceH = h - bevel * 0.5;
  const faceShape = isPs2
    ? createPs2CartridgeShape(faceW, faceH, Math.max(0.01, radius - bevel * 0.3))
    : createRoundedRectShape(faceW, faceH, Math.max(0.01, radius - bevel * 0.3));
  const frontFaceShape = isPs2
    ? createPs2CartridgeShape(faceW, faceH, Math.max(0.01, radius - bevel * 0.3))
    : createRoundedRectShape(faceW, faceH, Math.max(0.01, radius - bevel * 0.3));

  const m22HoleY = h * 0.5 - 0.28;
  const beyondSlotY = h * 0.5 - 0.22;
  const escoSlotY = h * 0.5 - 0.22;

  if (presetId === 'm22') {
    bodyShape.holes.push(createCircleHolePath(0, m22HoleY, 0.11));
    faceShape.holes.push(createCircleHolePath(0, m22HoleY, 0.11));
    frontFaceShape.holes.push(createCircleHolePath(0, m22HoleY, 0.11));
  } else if (presetId === 'beyond') {
    bodyShape.holes.push(createCapsuleHolePath(0, beyondSlotY, 1.08, 0.16));
    faceShape.holes.push(createCapsuleHolePath(0, beyondSlotY, 1.08, 0.16));
    frontFaceShape.holes.push(createCapsuleHolePath(0, beyondSlotY, 1.08, 0.16));
  } else if (presetId === 'esco') {
    bodyShape.holes.push(createCapsuleHolePath(0, escoSlotY, 0.44, 0.13));
    faceShape.holes.push(createCapsuleHolePath(0, escoSlotY, 0.44, 0.13));
    frontFaceShape.holes.push(createCapsuleHolePath(0, escoSlotY, 0.44, 0.13));
  } else if (presetId === 'a24' && material.showHardware) {
    // Organic opal window cutout on the front lid!
    frontFaceShape.holes.push(createOpalPath(0.78, -0.02, 0.96));
  }

  // Optical Anisotropy factor (real Three.js brushed metallic sheen!)
  const anisoVal =
    material.finish === 'frosted-acrylic' ? 0 : Math.min(1, Math.max(0, material.anisotropy));

  let bodyMat: THREE.Material;
  if (presetId === 'prism' || material.finish === 'frosted-acrylic') {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(material.baseColor),
      metalness: 0.02,
      roughness: Math.max(0.24, material.roughness),
      transmission: 0.72,
      thickness: 0.85,
      ior: 1.49,
      attenuationColor: new THREE.Color('#eef2f8'),
      attenuationDistance: 1.8,
      clearcoat: 0.12,
      clearcoatRoughness: 0.38,
    });
  } else {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(material.baseColor).multiplyScalar(0.95),
      metalness: material.metalness,
      roughness: Math.max(0.12, material.roughness * 0.82),
      anisotropy: anisoVal * 0.6,
      clearcoat: material.clearcoat,
      clearcoatRoughness: 0.22,
    });
  }

  const extrudeDepth = presetId === 'beyond' ? coreDepth * 0.55 : coreDepth;
  const extrudeBevel = presetId === 'beyond' ? bevel * 0.5 : bevel;

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: extrudeBevel,
    bevelThickness: extrudeBevel,
    curveSegments: 24,
  });
  bodyGeo.center();

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.name = 'CardBody';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  const isPrism = presetId === 'prism' || material.finish === 'frosted-acrylic';
  const isQuantum = presetId === 'quantum';
  const isBeyond = presetId === 'beyond';

  const frontMat = isPrism
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: textures.frontMap,
        normalMap: textures.frontNormalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.35,
        metalness: 0.05,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ffffff'),
        map: textures.frontMap,
        normalMap: textures.frontNormalMap,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughnessMap: textures.frontRoughnessMap,
        metalnessMap: textures.frontMetalnessMap ?? null,
        roughness: 1.0,
        metalness: isBeyond ? 0.06 : material.metalness,
        anisotropy: isBeyond ? 0 : anisoVal,
        anisotropyRotation: 0,
        clearcoat: isBeyond ? 0.05 : material.clearcoat,
        clearcoatRoughness: 0.22,
      });

  const backMat = isQuantum
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: textures.backMap,
        normalMap: textures.backNormalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        roughnessMap: textures.backRoughnessMap,
        roughness: 1.0,
        metalness: 0.0,
      })
    : isPrism
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color('#ffffff'),
          map: textures.backMap,
          normalMap: textures.backNormalMap,
          normalScale: new THREE.Vector2(0.35, 0.35),
          roughness: 0.4,
          metalness: 0.04,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#ffffff'),
          map: textures.backMap,
          normalMap: textures.backNormalMap,
          normalScale: new THREE.Vector2(1.15, 1.15),
          roughnessMap: textures.backRoughnessMap,
          metalnessMap: textures.backMetalnessMap ?? null,
          roughness: 1.0,
          metalness: isBeyond ? 0.75 : material.metalness,
          anisotropy: isBeyond ? 0.2 : anisoVal * 0.85,
          anisotropyRotation: 0,
          clearcoat: material.clearcoat * 0.8,
          clearcoatRoughness: 0.25,
        });

  const actualHalfZ = extrudeDepth / 2 + extrudeBevel + 0.0012;

  const frontGeo = new THREE.ShapeGeometry(frontFaceShape, 24);
  assignPlanarUVs(frontGeo, faceW, faceH);
  const frontMesh = new THREE.Mesh(frontGeo, frontMat);
  frontMesh.name = 'CardFrontFace';
  frontMesh.position.z = actualHalfZ;
  frontMesh.receiveShadow = true;
  root.add(frontMesh);

  const backGeo = new THREE.ShapeGeometry(faceShape, 24);
  assignPlanarUVs(backGeo, faceW, faceH);
  backGeo.rotateY(Math.PI);
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.name = 'CardBackFace';
  backMesh.position.z = -actualHalfZ;
  backMesh.receiveShadow = true;
  root.add(backMesh);

  // =========================================================================
  // PRESET-SPECIFIC 3D HARDWARE & ATTACHMENTS
  // =========================================================================

  if (presetId === 'beyond') {
    const frameW = w + 0.16;
    const frameH = h + 0.16;
    const frameShape = createRoundedRectShape(frameW, frameH, radius + 0.05);

    const winW = w - 0.14;
    const winH = h - 0.56;
    const winCenterY = -0.19;
    const winPath = new THREE.Path();
    const wx = -winW / 2;
    const wy = winCenterY - winH / 2;
    const wr = 0.04;
    winPath.moveTo(wx + wr, wy);
    winPath.lineTo(wx + winW - wr, wy);
    winPath.quadraticCurveTo(wx + winW, wy, wx + winW, wy + wr);
    winPath.lineTo(wx + winW, wy + winH - wr);
    winPath.quadraticCurveTo(wx + winW, wy + winH, wx + winW - wr, wy + winH);
    winPath.lineTo(wx + wr, wy + winH);
    winPath.quadraticCurveTo(wx, wy + winH, wx, wy + winH - wr);
    winPath.lineTo(wx, wy + wr);
    winPath.quadraticCurveTo(wx, wy, wx + wr, wy);
    frameShape.holes.push(winPath);
    frameShape.holes.push(createCapsuleHolePath(0, beyondSlotY, 1.08, 0.16));

    const cncMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(material.baseColor),
      metalness: Math.max(0.82, material.metalness),
      roughness: Math.min(0.32, material.roughness),
      clearcoat: 0.22,
      clearcoatRoughness: 0.18,
    });

    const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: depth * 0.85,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize: 0.032,
      bevelThickness: 0.032,
      curveSegments: 24,
    });
    frameGeo.center();
    const frameMesh = new THREE.Mesh(frameGeo, cncMat);
    frameMesh.name = 'CNCAluminumFrame';
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    root.add(frameMesh);

    if (material.showRivets) {
      const screwMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#9ca3af'),
        metalness: 0.94,
        roughness: 0.24,
      });
      const socketMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#141418'),
        metalness: 0.5,
        roughness: 0.7,
      });
      const screwZ = depth * 0.425 + 0.028;
      const topScrewPositions: [number, number][] = [
        [-frameW * 0.415, beyondSlotY],
        [frameW * 0.415, beyondSlotY],
      ];
      topScrewPositions.forEach(([sx, sy]) => {
        const scF = createHardwareFastener('torx-screw', screwMat, socketMat);
        scF.position.set(sx, sy, screwZ);
        root.add(scF);

        const scB = createHardwareFastener('torx-screw', screwMat, socketMat);
        scB.rotation.y = Math.PI;
        scB.position.set(sx, sy, -screwZ);
        root.add(scB);
      });
    }

    if (material.showHardware && !forPhysicsMode) {
      root.add(createBeyondLanyard(beyondSlotY, depth + 0.05, material.accentColor, textures));
    } else if (forPhysicsMode) {
      // Clean orange fabric wrap loop around the bottom of the milled slot where physics strap joins
      const wrapMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: textures.lanyardMap,
        normalMap: textures.lanyardNormalMap,
        roughness: 0.8,
        metalness: 0.02,
      });
      const loopGeo = new THREE.CylinderGeometry(
        (depth + 0.05) * 0.54,
        (depth + 0.05) * 0.54,
        0.56,
        24,
        1,
        false,
        0,
        Math.PI
      );
      loopGeo.rotateZ(Math.PI / 2);
      loopGeo.rotateX(Math.PI);
      const loopMesh = new THREE.Mesh(loopGeo, wrapMat);
      loopMesh.name = 'PhysicsSlotLoop';
      loopMesh.position.set(0, beyondSlotY + 0.02, 0);
      root.add(loopMesh);
    }
  }

  if (presetId === 'm22') {
    if (material.showHardware || forPhysicsMode) {
      root.add(createM22ClaspHardware(m22HoleY, textures, forPhysicsMode));
    }

    if (material.showBackCard) {
      const backCardShape = createRoundedRectShape(w * 0.97, h * 0.97, radius);
      const backCardGeo = new THREE.ExtrudeGeometry(backCardShape, {
        depth: coreDepth * 0.85,
        bevelEnabled: true,
        bevelSegments: 4,
        steps: 1,
        bevelSize: bevel * 0.85,
        bevelThickness: bevel * 0.85,
        curveSegments: 20,
      });
      backCardGeo.center();

      const brassMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(material.secondaryColor || '#c7a775'),
        metalness: 0.94,
        roughness: 0.24,
        anisotropy: 0.55,
        clearcoat: 0.16,
        clearcoatRoughness: 0.22,
      });

      const backCardMesh = new THREE.Mesh(backCardGeo, brassMat);
      backCardMesh.name = 'BrassBackingCard';
      backCardMesh.position.set(-0.46, -0.06, -depth - 0.08);
      backCardMesh.rotation.z = -0.42;
      backCardMesh.rotation.y = 0.06;
      backCardMesh.castShadow = true;
      root.add(backCardMesh);
    }
  }

  if (presetId === 'ps2') {
    root.add(
      createPs2HardwareDetails(
        w,
        h,
        faceW,
        faceH,
        depth,
        actualHalfZ,
        material,
        ps2,
        forExport,
        liveFrontStickerTex
      )
    );
  }

  if (presetId === 'prism' && material.showHardware) {
    root.add(createPrismMedallion(depth, material, textures));
  }

  if (presetId === 'a24' && material.showHardware) {
    root.add(createA24OpalInlay(actualHalfZ, material, textures));
  }

  if (presetId === 'esco' && (material.showHardware || forPhysicsMode)) {
    root.add(createEscoCurvedLanyard(escoSlotY, textures, forPhysicsMode));
  }

  if (
    forPhysicsMode &&
    presetId !== 'beyond' &&
    presetId !== 'm22' &&
    presetId !== 'esco'
  ) {
    root.add(createUniversalTopClamp(h * 0.5, depth));
  }

  if (presetId === 'kairos' && material.showRivets) {
    const rivetMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d4d8de'),
      metalness: 0.98,
      roughness: 0.18,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b' });
    const rx = w * 0.5 - 0.17;
    const ry = h * 0.5 - 0.17;
    const rz = actualHalfZ + 0.005;

    const corners: [number, number][] = [
      [-rx, ry],
      [rx, ry],
      [-rx, -ry],
      [rx, -ry],
    ];
    corners.forEach(([cx, cy]) => {
      const rf = createHardwareFastener('steel-rivet', rivetMat, darkMat);
      rf.position.set(cx, cy, rz);
      root.add(rf);

      const rb = createHardwareFastener('steel-rivet', rivetMat, darkMat);
      rb.rotation.y = Math.PI;
      rb.position.set(cx, cy, -rz);
      root.add(rb);
    });
  }

  return root;
}

/**
 * Builds either a Single centered card OR a dramatic Dual-Card Showcase (Front + Back simultaneously!)
 * inspired by editorial dual-card layouts (ROSSMASON / Quantum!).
 */
export function buildShowcaseGroup(
  presetId: PresetId,
  material: MaterialConfig,
  textures: GeneratedCardTextures,
  layoutMode: ShowcaseLayout,
  ps2?: Ps2Customization,
  forExport = false,
  liveFrontStickerTex: THREE.Texture | null = null
): THREE.Group {
  if (layoutMode === 'single') {
    return buildCardGroup(
      presetId,
      material,
      textures,
      false,
      ps2,
      forExport,
      liveFrontStickerTex
    );
  }

  const container = new THREE.Group();
  container.name = `NamecardDualShowcase_${presetId}`;

  const preset = CARD_PRESETS[presetId];
  const frontCard = buildCardGroup(
    presetId,
    material,
    textures,
    false,
    ps2,
    forExport,
    liveFrontStickerTex
  );
  frontCard.name = `FrontCard_${presetId}`;

  const backMatCfg: MaterialConfig =
    presetId === 'm22' ? { ...material, showBackCard: false } : material;
  const backCard = buildCardGroup(
    presetId,
    backMatCfg,
    textures,
    false,
    ps2,
    forExport,
    liveFrontStickerTex
  );
  backCard.name = `BackCard_${presetId}`;

  if (preset.aspect === 'horizontal') {
    // Stacked floating editorial pair (like Quantum #9 & Rossmason #8!)
    frontCard.position.set(-0.62, 0.96, 0.18);
    frontCard.rotation.set(0.05, 0.09, -0.04);

    backCard.position.set(0.62, -0.96, -0.18);
    backCard.rotation.set(-0.04, Math.PI - 0.09, 0.04);
  } else if (preset.aspect === 'square') {
    frontCard.position.set(-1.55, 0.14, 0.22);
    frontCard.rotation.set(0.03, 0.18, 0.03);

    backCard.position.set(1.55, -0.14, -0.22);
    backCard.rotation.set(-0.03, Math.PI - 0.18, -0.03);
  } else {
    // Vertical badges side-by-side floating gallery pair
    frontCard.position.set(-1.38, 0.08, 0.24);
    frontCard.rotation.set(0.02, 0.16, 0.03);

    backCard.position.set(1.38, -0.08, -0.24);
    backCard.rotation.set(-0.02, Math.PI - 0.16, -0.03);
  }

  container.add(frontCard);
  container.add(backCard);
  return container;
}

export function disposeCardGroup(group: THREE.Group) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      geos.add(obj.geometry);
      if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
      else mats.add(obj.material);
    }
  });

  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export function computeGroupStats(
  group: THREE.Group,
  presetId: PresetId,
  thickness: number
) {
  let triangles = 0;
  let meshes = 0;

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes++;
      const geo = obj.geometry;
      if (geo.index) {
        triangles += Math.round(geo.index.count / 3);
      } else if (geo.attributes.position) {
        triangles += Math.round(geo.attributes.position.count / 3);
      }
    }
  });

  const dims = CARD_PRESETS[presetId].dimensions;
  return {
    triangles,
    meshes,
    widthMm: Math.round(dims.width * 25),
    heightMm: Math.round(dims.height * 25),
    thicknessMm: Number((thickness * 25).toFixed(2)),
  };
}
