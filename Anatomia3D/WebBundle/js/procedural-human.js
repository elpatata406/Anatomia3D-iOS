/**
 * Procedural 3D Human Anatomy Generator (Skeleton & Superficial Muscles)
 * Fallback model used automatically until real Z-Anatomy / BodyParts3D .glb files
 * are placed in /assets/models/skeleton.glb and /assets/models/muscles.glb.
 *
 * Units: meters, standing figure ~1.76m tall, feet resting at y = 0, facing +Z.
 * Anatomical left is +X, anatomical right is -X (matches Z-Anatomy convention).
 */
import * as THREE from 'three';

function createBoneMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xdccfb4,
    roughness: 0.56,
    metalness: 0.04,
  });
}

function createCartilageMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x9aa9b2,
    roughness: 0.45,
    metalness: 0.02,
    transparent: true,
    opacity: 0.55,
  });
}

function createMuscleMaterial(hueShift = 0) {
  const base = new THREE.Color(0x9a3d37);
  base.offsetHSL(hueShift * 0.012, hueShift * 0.02, hueShift * 0.03);
  return new THREE.MeshStandardMaterial({
    color: base,
    roughness: 0.62,
    metalness: 0.05,
  });
}

function createTendonMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xc8c0b0,
    roughness: 0.5,
    metalness: 0.04,
    transparent: true,
    opacity: 0.88,
  });
}

function tagMesh(mesh, anatomyId, system, side = null) {
  mesh.userData.anatomyId = anatomyId;
  mesh.userData.system = system;
  mesh.userData.side = side;
  mesh.userData.isProcedural = true;
  const suffix = side === 'left' ? '.l' : side === 'right' ? '.r' : '';
  mesh.name = `${anatomyId}${suffix}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeCapsuleBetween(a, b, rTop, rBot, segs = 12) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, segs, 1, false);
  const mesh = new THREE.Mesh(geo);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function makeTaperedLimb(a, b, rTop, rMid, rBot, segs = 14) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const pts = [
    new THREE.Vector2(0.001, -len / 2),
    new THREE.Vector2(rBot, -len * 0.44),
    new THREE.Vector2(rBot * 0.88, -len * 0.25),
    new THREE.Vector2(rMid, 0),
    new THREE.Vector2(rTop * 0.92, len * 0.30),
    new THREE.Vector2(rTop, len * 0.44),
    new THREE.Vector2(0.001, len / 2),
  ];
  const geo = new THREE.LatheGeometry(pts, segs);
  const mesh = new THREE.Mesh(geo);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function makeTube(points, radius, tubularSegments = 20, radialSegments = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  return new THREE.Mesh(geo);
}

function makeEllipsoid(rx, ry, rz, pos, rot = [0, 0, 0], segs = 16) {
  const geo = new THREE.SphereGeometry(1, segs, Math.max(10, Math.floor(segs * 0.75)));
  const mesh = new THREE.Mesh(geo);
  mesh.scale.set(rx, ry, rz);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  return mesh;
}

function mirrorSide(fn) {
  fn(1, 'left');
  fn(-1, 'right');
}

export function buildProceduralSkeleton() {
  const group = new THREE.Group();
  group.name = 'procedural_skeleton';
  const mat = () => createBoneMaterial();
  const cartMat = createCartilageMaterial();

  const add = (mesh, anatomyId, side = null) => {
    mesh.material = mat();
    tagMesh(mesh, anatomyId, 'bones', side);
    group.add(mesh);
    return mesh;
  };

  // --- CRANIUM & FACE ---
  // Frontal bone
  add(makeEllipsoid(0.068, 0.052, 0.062, [0, 1.675, 0.025], [0.22, 0, 0], 18), 'frontal_bone');
  // Parietal bones (L/R)
  mirrorSide((s, side) => {
    add(makeEllipsoid(0.052, 0.056, 0.072, [s * 0.043, 1.682, -0.022], [0.05, s * 0.12, -s * 0.18], 16), 'parietal_bone', side);
  });
  // Occipital bone
  add(makeEllipsoid(0.062, 0.05, 0.054, [0, 1.642, -0.058], [-0.35, 0, 0], 16), 'occipital_bone');
  // Temporal bones (L/R)
  mirrorSide((s, side) => {
    add(makeEllipsoid(0.026, 0.036, 0.048, [s * 0.068, 1.622, -0.014], [0, s * 0.12, 0], 14), 'temporal_bone', side);
    // Zygomatic bone / arch
    add(makeEllipsoid(0.024, 0.017, 0.030, [s * 0.055, 1.608, 0.055], [0, s * 0.42, 0], 12), 'zygomatic_bone', side);
    // Nasal bone
    add(makeEllipsoid(0.010, 0.020, 0.014, [s * 0.008, 1.616, 0.088], [-0.32, s * 0.12, -s * 0.1], 10), 'nasal_bone', side);
    // Maxilla
    add(makeEllipsoid(0.028, 0.026, 0.032, [s * 0.024, 1.584, 0.067], [0.08, s * 0.25, 0], 14), 'maxilla', side);
  });
  // Dark recessed eye sockets (non-interactive)
  mirrorSide((s) => {
    const socket = makeEllipsoid(0.020, 0.017, 0.014, [s * 0.028, 1.623, 0.072], [0, s * 0.18, 0], 12);
    socket.material = new THREE.MeshStandardMaterial({ color: 0x0b1015, roughness: 1 });
    socket.userData.nonInteractive = true;
    group.add(socket);
  });
  // Mandible (U-shaped jaw)
  const jaw = makeTube([
    [-0.048, 1.605, 0.022],
    [-0.046, 1.552, 0.034],
    [-0.026, 1.534, 0.078],
    [0.0, 1.530, 0.088],
    [0.026, 1.534, 0.078],
    [0.046, 1.552, 0.034],
    [0.048, 1.605, 0.022],
  ], 0.0135, 22, 10);
  add(jaw, 'mandible');

  // Hyoid bone
  add(makeTube([[-0.022, 1.500, 0.028], [0, 1.498, 0.044], [0.022, 1.500, 0.028]], 0.0055, 12, 8), 'hyoid_bone');

  // --- SPINE ---
  // Atlas (C1)
  add(makeEllipsoid(0.027, 0.0085, 0.022, [0, 1.555, -0.022], [0, 0, 0], 12), 'atlas_c1');
  // Axis (C2)
  add(makeEllipsoid(0.026, 0.010, 0.022, [0, 1.536, -0.024], [0, 0, 0], 12), 'axis_c2');
  // Cervical C3-C7
  for (let i = 0; i < 5; i++) {
    const y = 1.516 - i * 0.019;
    const z = -0.026 + Math.sin(i * 0.5) * 0.004;
    add(makeEllipsoid(0.022 + i * 0.001, 0.0085, 0.018, [0, y, z], [0, 0, 0], 10), 'cervical_vertebrae');
  }
  // Thoracic T1-T12
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const y = 1.415 - i * 0.029;
    const z = -0.036 - Math.sin(t * Math.PI) * 0.032;
    const body = makeEllipsoid(0.024 + t * 0.006, 0.012, 0.021 + t * 0.004, [0, y, z], [0, 0, 0], 10);
    add(body, 'thoracic_vertebrae');
    const spinous = makeCapsuleBetween(
      new THREE.Vector3(0, y, z - 0.014),
      new THREE.Vector3(0, y - 0.014, z - 0.038),
      0.005, 0.004, 6
    );
    add(spinous, 'thoracic_vertebrae');
  }
  // Lumbar L1-L5
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const y = 1.072 - i * 0.033;
    const z = -0.032 + Math.sin(t * Math.PI) * 0.016;
    const body = makeEllipsoid(0.031 + t * 0.003, 0.014, 0.026, [0, y, z], [0, 0, 0], 12);
    add(body, 'lumbar_vertebrae');
  }
  // Sacrum
  const sacrum = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.115, 7));
  sacrum.scale.set(1.15, 1, 0.55);
  sacrum.position.set(0, 0.875, -0.048);
  sacrum.rotation.set(Math.PI + 0.18, 0, 0);
  add(sacrum, 'sacrum');
  // Coccyx
  const coccyx = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.042, 6));
  coccyx.position.set(0, 0.805, -0.058);
  coccyx.rotation.set(Math.PI - 0.25, 0, 0);
  add(coccyx, 'coccyx');

  // --- THORAX ---
  // Manubrium
  const manubrium = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.022, 0.052, 6));
  manubrium.scale.set(1.1, 1, 0.34);
  manubrium.position.set(0, 1.388, 0.095);
  manubrium.rotation.x = -0.18;
  add(manubrium, 'sternum_manubrium');
  // Sternum body
  const stBody = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.125, 0.016));
  stBody.position.set(0, 1.300, 0.106);
  stBody.rotation.x = -0.04;
  add(stBody, 'sternum_body');
  // Xiphoid process
  const xiphoid = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.036, 5));
  xiphoid.scale.set(1, 1, 0.45);
  xiphoid.position.set(0, 1.220, 0.103);
  xiphoid.rotation.x = Math.PI + 0.08;
  add(xiphoid, 'xiphoid_process');

  // Ribs (12 pairs)
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const yBack = 1.405 - i * 0.029;
    const yFront = yBack - 0.032 - t * 0.024;
    const rx = 0.115 + Math.sin(t * Math.PI * 0.82) * 0.052 - (i >= 10 ? 0.025 : 0);
    const rzFront = 0.104 + Math.sin(t * Math.PI * 0.7) * 0.016;
    const zBack = -0.052 - Math.sin(t * Math.PI) * 0.024;
    const anatomyId = i < 7 ? 'true_ribs' : i < 10 ? 'false_ribs' : 'floating_ribs';

    mirrorSide((s, side) => {
      const pts = [];
      const endAngle = i < 7 ? Math.PI - 0.25 : i < 10 ? Math.PI - 0.48 : Math.PI - 1.15;
      const steps = 6;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const a = u * endAngle;
        const x = s * Math.sin(a) * rx;
        const z = zBack + (1 - Math.cos(a)) * 0.5 * (rzFront - zBack);
        const y = THREE.MathUtils.lerp(yBack, yFront, Math.pow(u, 1.1));
        pts.push([x, y, z]);
      }
      add(makeTube(pts, 0.0072, 16, 7), anatomyId, side);
      // Subtle costal cartilage bridge for ribs 1-7
      if (i < 7) {
        const last = pts[pts.length - 1];
        const target = [s * 0.020, THREE.MathUtils.clamp(yFront + 0.012, 1.24, 1.38), 0.104];
        const bridge = makeCapsuleBetween(new THREE.Vector3(...last), new THREE.Vector3(...target), 0.0055, 0.0055, 6);
        bridge.material = cartMat;
        bridge.userData.nonInteractive = true;
        group.add(bridge);
      }
    });
  }

  // --- SHOULDER GIRDLE & UPPER LIMBS ---
  mirrorSide((s, side) => {
    // Clavicle (S-curve)
    add(makeTube([
      [s * 0.024, 1.410, 0.092],
      [s * 0.086, 1.422, 0.090],
      [s * 0.150, 1.418, 0.052],
      [s * 0.205, 1.416, 0.014],
    ], 0.0095, 16, 8), 'clavicle', side);

    // Scapula
    const scapula = makeEllipsoid(0.062, 0.082, 0.014, [s * 0.125, 1.340, -0.092], [0.12, -s * 0.26, -s * 0.12], 12);
    add(scapula, 'scapula', side);
    const acromion = makeCapsuleBetween(
      new THREE.Vector3(s * 0.085, 1.385, -0.098),
      new THREE.Vector3(s * 0.205, 1.414, -0.005),
      0.010, 0.012, 8
    );
    add(acromion, 'scapula', side);

    // Humerus
    const shoulder = new THREE.Vector3(s * 0.215, 1.385, 0.002);
    const elbow = new THREE.Vector3(s * 0.258, 1.078, 0.008);
    add(makeEllipsoid(0.025, 0.025, 0.025, [shoulder.x, shoulder.y, shoulder.z], [0, 0, 0], 12), 'humerus', side);
    add(makeTaperedLimb(shoulder, elbow, 0.020, 0.0155, 0.023, 12), 'humerus', side);

    // Radius (lateral) & Ulna (medial)
    const wristLat = new THREE.Vector3(s * 0.296, 0.835, 0.032);
    const wristMed = new THREE.Vector3(s * 0.270, 0.832, 0.018);
    add(makeTaperedLimb(elbow.clone().add(new THREE.Vector3(s * 0.014, -0.005, 0.006)), wristLat, 0.0105, 0.009, 0.013, 10), 'radius', side);
    add(makeTaperedLimb(elbow.clone().add(new THREE.Vector3(-s * 0.012, 0.008, -0.008)), wristMed, 0.0135, 0.0095, 0.0085, 10), 'ulna', side);

    // Hand: Carpals (compact cluster) -> Scaphoid / Capitate representation
    add(makeEllipsoid(0.014, 0.012, 0.012, [s * 0.294, 0.818, 0.030], [0, 0, 0], 8), 'scaphoid', side);
    add(makeEllipsoid(0.014, 0.012, 0.012, [s * 0.276, 0.818, 0.024], [0, 0, 0], 8), 'lunate', side);

    // Metacarpals
    for (let f = 0; f < 5; f++) {
      const fx = s * (0.305 - f * 0.010);
      const fz = 0.042 - f * 0.006;
      const top = new THREE.Vector3(fx, 0.808, fz);
      const mid = new THREE.Vector3(fx + s * (f === 0 ? 0.016 : 0.003), 0.745 + (f === 0 ? 0.016 : 0), fz + (f === 0 ? 0.012 : 0.002));
      add(makeCapsuleBetween(top, mid, 0.005, 0.0045, 7), 'metacarpals', side);

      // Hand phalanges
      const len = [0.045, 0.068, 0.076, 0.070, 0.056][f];
      const tip = mid.clone().add(new THREE.Vector3(s * (f === 0 ? 0.012 : 0.002), -len, f === 0 ? 0.008 : 0.003));
      add(makeCapsuleBetween(mid, tip, 0.0045, 0.0032, 7), 'hand_phalanges', side);
    }
  });

  // --- PELVIS ---
  mirrorSide((s, side) => {
    // Ilium wing
    add(makeEllipsoid(0.055, 0.088, 0.082, [s * 0.112, 0.945, -0.006], [0.16, s * 0.35, -s * 0.26], 16), 'ilium', side);
    // Ischium
    add(makeEllipsoid(0.032, 0.044, 0.034, [s * 0.072, 0.822, -0.025], [-0.2, 0, s * 0.18], 12), 'ischium', side);
    // Pubis
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.072, 0.838, 0.024),
      new THREE.Vector3(s * 0.010, 0.832, 0.058),
      0.016, 0.017, 10
    ), 'pubis', side);
  });

  // --- LOWER LIMBS ---
  mirrorSide((s, side) => {
    const hip = new THREE.Vector3(s * 0.105, 0.858, 0.0);
    const knee = new THREE.Vector3(s * 0.088, 0.486, 0.014);
    const ankle = new THREE.Vector3(s * 0.088, 0.095, -0.010);

    // Femur (head + neck + shaft + condyles)
    add(makeEllipsoid(0.027, 0.027, 0.027, [s * 0.095, 0.865, -0.002], [0, 0, 0], 12), 'femur', side);
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.095, 0.865, -0.002),
      new THREE.Vector3(s * 0.132, 0.835, -0.002),
      0.017, 0.021, 10
    ), 'femur', side);
    add(makeTaperedLimb(new THREE.Vector3(s * 0.128, 0.840, -0.002), knee, 0.023, 0.0185, 0.029, 14), 'femur', side);

    // Patella
    add(makeEllipsoid(0.023, 0.025, 0.012, [s * 0.088, 0.486, 0.052], [0.05, 0, 0], 12), 'patella', side);

    // Tibia
    add(makeTaperedLimb(
      knee.clone().add(new THREE.Vector3(0, -0.024, 0.004)),
      ankle.clone().add(new THREE.Vector3(-s * 0.005, 0.0, 0.005)),
      0.030, 0.020, 0.023, 14
    ), 'tibia', side);

    // Fibula (lateral & slender)
    add(makeTaperedLimb(
      knee.clone().add(new THREE.Vector3(s * 0.029, -0.038, -0.010)),
      ankle.clone().add(new THREE.Vector3(s * 0.022, -0.010, -0.010)),
      0.011, 0.0075, 0.0105, 10
    ), 'fibula', side);

    // Foot: Calcaneus & Talus
    add(makeEllipsoid(0.024, 0.024, 0.044, [s * 0.088, 0.038, -0.040], [0.08, 0, 0], 12), 'calcaneus', side);
    add(makeEllipsoid(0.022, 0.020, 0.028, [s * 0.088, 0.068, -0.008], [0, 0, 0], 12), 'talus', side);

    // Metatarsals & Foot phalanges
    for (let t = 0; t < 5; t++) {
      const tx = s * (0.066 + t * 0.014);
      const start = new THREE.Vector3(tx, 0.042, 0.022);
      const mid = new THREE.Vector3(tx + s * (t * 0.002), 0.022, 0.110 - t * 0.006);
      const tip = new THREE.Vector3(tx + s * (t * 0.002), 0.014, 0.156 - t * 0.010);
      add(makeCapsuleBetween(start, mid, 0.007, 0.006, 7), 'metatarsals', side);
      add(makeCapsuleBetween(mid, tip, 0.006, 0.0045, 7), 'foot_phalanges', side);
    }
  });

  return group;
}

export function buildProceduralMuscles() {
  const group = new THREE.Group();
  group.name = 'procedural_muscles';
  const tendonMat = createTendonMaterial();

  const add = (mesh, anatomyId, side = null, shade = 0) => {
    mesh.material = createMuscleMaterial(shade);
    tagMesh(mesh, anatomyId, 'muscles', side);
    group.add(mesh);
    return mesh;
  };

  const addTendon = (mesh) => {
    mesh.material = tendonMat;
    mesh.userData.nonInteractive = true;
    mesh.castShadow = true;
    group.add(mesh);
  };

  // --- NEUTRAL INNER CORE (dark translucent torso/skull base so no awkward gaps) ---
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x3b1f20, roughness: 0.9, metalness: 0.0 });
  const skullCore = makeEllipsoid(0.072, 0.095, 0.082, [0, 1.635, 0.006], [0, 0, 0], 18);
  skullCore.material = coreMat;
  skullCore.userData.nonInteractive = true;
  group.add(skullCore);

  const torsoCore = makeEllipsoid(0.145, 0.28, 0.092, [0, 1.155, -0.002], [0, 0, 0], 18);
  torsoCore.material = coreMat;
  torsoCore.userData.nonInteractive = true;
  group.add(torsoCore);

  // --- HEAD & FACE ---
  mirrorSide((s, side) => {
    add(makeEllipsoid(0.032, 0.028, 0.016, [s * 0.028, 1.685, 0.068], [0.22, s * 0.25, 0], 12), 'frontalis', side, 0.6);
    add(makeEllipsoid(0.018, 0.034, 0.046, [s * 0.070, 1.648, 0.004], [0, s * 0.14, 0], 12), 'temporalis', side, -0.5);
    add(makeEllipsoid(0.023, 0.018, 0.012, [s * 0.028, 1.628, 0.078], [0, s * 0.2, 0], 12), 'orbicularis_oculi', side, 0.8);
    add(makeEllipsoid(0.018, 0.028, 0.018, [s * 0.056, 1.568, 0.038], [0.1, s * 0.28, 0], 12), 'masseter', side, -0.2);
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.046, 1.602, 0.062),
      new THREE.Vector3(s * 0.024, 1.568, 0.080),
      0.008, 0.006, 8
    ), 'zygomaticus_major', side, 1.0);
  });
  add(makeEllipsoid(0.028, 0.016, 0.014, [0, 1.565, 0.086], [0, 0, 0], 12), 'orbicularis_oris', null, 0.4);

  // --- NECK ---
  mirrorSide((s, side) => {
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.054, 1.605, -0.015),
      new THREE.Vector3(s * 0.018, 1.418, 0.082),
      0.016, 0.013, 12
    ), 'sternocleidomastoid', side, 0.7);
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.032, 1.588, -0.052),
      new THREE.Vector3(s * 0.026, 1.445, -0.064),
      0.019, 0.022, 10
    ), 'splenius_capitis', side, -0.6);
  });

  // --- THORAX & ABDOMEN ---
  mirrorSide((s, side) => {
    // Pectoralis major
    add(makeEllipsoid(0.086, 0.064, 0.042, [s * 0.078, 1.320, 0.082], [-0.08, s * 0.24, -s * 0.14], 16), 'pectoralis_major', side, 0.5);
    // Serratus anterior (lateral rib slips)
    for (let r = 0; r < 4; r++) {
      add(makeEllipsoid(0.020, 0.016, 0.042, [s * 0.142, 1.245 - r * 0.030, 0.020 + r * 0.008], [0, s * 0.2, -s * 0.4], 10), 'serratus_anterior', side, -0.3);
    }
    // Rectus abdominis (4 pairs of visible bellies)
    for (let b = 0; b < 4; b++) {
      const h = b === 3 ? 0.050 : 0.033;
      const y = 1.190 - b * 0.068 - (b === 3 ? 0.012 : 0);
      add(makeEllipsoid(0.034, h, 0.024, [s * 0.038, y, 0.094 - b * 0.002], [0.06, s * 0.08, 0], 12), 'rectus_abdominis', side, 0.9);
    }
    // External oblique
    add(makeEllipsoid(0.054, 0.118, 0.052, [s * 0.114, 1.078, 0.044], [0.05, s * 0.3, -s * 0.12], 14), 'external_oblique', side, -0.7);
  });

  // --- BACK ---
  mirrorSide((s, side) => {
    // Trapezius (upper + middle/lower)
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.018, 1.565, -0.058),
      new THREE.Vector3(s * 0.175, 1.418, -0.030),
      0.026, 0.030, 10
    ), 'trapezius', side, 0.6);
    add(makeEllipsoid(0.072, 0.115, 0.028, [s * 0.055, 1.320, -0.094], [0.06, -s * 0.15, s * 0.30], 14), 'trapezius', side, 0.6);

    // Supraspinatus / Infraspinatus / Teres major & minor
    add(makeEllipsoid(0.048, 0.020, 0.022, [s * 0.120, 1.390, -0.088], [0, -s * 0.25, -s * 0.18], 10), 'supraspinatus', side, -0.4);
    add(makeEllipsoid(0.052, 0.042, 0.024, [s * 0.128, 1.328, -0.100], [0, -s * 0.28, -s * 0.15], 12), 'infraspinatus', side, -0.8);
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.108, 1.275, -0.092),
      new THREE.Vector3(s * 0.205, 1.325, -0.025),
      0.018, 0.016, 10
    ), 'teres_major', side, 0.2);

    // Latissimus dorsi (wide V-wing)
    add(makeEllipsoid(0.082, 0.155, 0.042, [s * 0.108, 1.168, -0.078], [0.08, -s * 0.28, -s * 0.16], 14), 'latissimus_dorsi', side, -0.5);

    // Erector spinae (lumbar column)
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.036, 1.240, -0.090),
      new THREE.Vector3(s * 0.042, 0.945, -0.088),
      0.026, 0.032, 10
    ), 'erector_spinae', side, 0.3);
  });

  // --- SHOULDER & UPPER LIMB ---
  mirrorSide((s, side) => {
    // Deltoid
    add(makeEllipsoid(0.048, 0.074, 0.046, [s * 0.228, 1.352, 0.002], [0, 0, -s * 0.22], 16), 'deltoid', side, 0.9);

    // Biceps brachii (anterior)
    add(makeEllipsoid(0.030, 0.096, 0.030, [s * 0.238, 1.215, 0.030], [0.06, 0, s * 0.14], 14), 'biceps_brachii', side, 0.5);
    // Brachialis (deep lateral distal upper arm)
    add(makeEllipsoid(0.028, 0.056, 0.024, [s * 0.258, 1.132, 0.012], [0, 0, s * 0.14], 12), 'brachialis', side, -0.6);
    // Triceps brachii (posterior)
    add(makeEllipsoid(0.033, 0.108, 0.032, [s * 0.244, 1.218, -0.024], [-0.04, 0, s * 0.14], 14), 'triceps_brachii', side, -0.3);

    // Forearm muscles
    add(makeTaperedLimb(
      new THREE.Vector3(s * 0.268, 1.095, 0.026),
      new THREE.Vector3(s * 0.298, 0.895, 0.038),
      0.022, 0.026, 0.011, 10
    ), 'brachioradialis', side, 0.7);
    add(makeTaperedLimb(
      new THREE.Vector3(s * 0.246, 1.072, 0.022),
      new THREE.Vector3(s * 0.286, 0.865, 0.032),
      0.018, 0.019, 0.008, 10
    ), 'flexor_carpi_radialis', side, 0.1);
    add(makeTaperedLimb(
      new THREE.Vector3(s * 0.240, 1.068, -0.004),
      new THREE.Vector3(s * 0.270, 0.865, 0.006),
      0.018, 0.018, 0.008, 10
    ), 'flexor_carpi_ulnaris', side, -0.5);
    add(makeTaperedLimb(
      new THREE.Vector3(s * 0.258, 1.072, -0.018),
      new THREE.Vector3(s * 0.288, 0.865, -0.002),
      0.020, 0.020, 0.009, 10
    ), 'extensor_digitorum', side, 0.4);
  });

  // --- PELVIS & GLUTEAL ---
  mirrorSide((s, side) => {
    add(makeEllipsoid(0.084, 0.092, 0.072, [s * 0.088, 0.870, -0.068], [0.15, -s * 0.15, s * 0.10], 16), 'gluteus_maximus', side, 0.4);
    add(makeEllipsoid(0.056, 0.068, 0.058, [s * 0.140, 0.942, -0.014], [0, 0, -s * 0.18], 14), 'gluteus_medius', side, -0.5);
    add(makeEllipsoid(0.032, 0.068, 0.034, [s * 0.152, 0.875, 0.030], [0.1, s * 0.2, -s * 0.08], 12), 'tensor_fasciae_latae', side, 0.8);
  });

  // --- THIGH ---
  mirrorSide((s, side) => {
    // Quadriceps heads (anterior)
    add(makeEllipsoid(0.038, 0.165, 0.040, [s * 0.104, 0.680, 0.052], [0.06, 0, s * 0.05], 16), 'rectus_femoris', side, 0.7);
    add(makeEllipsoid(0.044, 0.175, 0.048, [s * 0.142, 0.682, 0.012], [0.04, 0, s * 0.08], 16), 'vastus_lateralis', side, -0.2);
    add(makeEllipsoid(0.038, 0.118, 0.042, [s * 0.066, 0.605, 0.038], [0.05, 0, -s * 0.08], 14), 'vastus_medialis', side, 0.9);

    // Sartorius (diagonal strap from ASIS to medial knee)
    add(makeTube([
      [s * 0.132, 0.892, 0.058],
      [s * 0.108, 0.740, 0.072],
      [s * 0.066, 0.585, 0.040],
      [s * 0.056, 0.482, 0.012],
    ], 0.012, 18, 8), 'sartorius', side, -0.8);

    // Adductors & Gracilis (medial)
    add(makeEllipsoid(0.038, 0.125, 0.038, [s * 0.058, 0.742, 0.014], [0, 0, s * 0.18], 12), 'adductor_longus', side, -0.4);
    add(makeCapsuleBetween(
      new THREE.Vector3(s * 0.038, 0.822, 0.008),
      new THREE.Vector3(s * 0.052, 0.495, -0.008),
      0.016, 0.012, 10
    ), 'gracilis', side, 0.3);

    // Hamstrings (posterior)
    add(makeEllipsoid(0.038, 0.165, 0.038, [s * 0.126, 0.665, -0.048], [-0.04, 0, s * 0.06], 14), 'biceps_femoris', side, 0.2);
    add(makeEllipsoid(0.032, 0.162, 0.034, [s * 0.076, 0.668, -0.052], [-0.04, 0, -s * 0.04], 14), 'semitendinosus', side, -0.6);
    add(makeEllipsoid(0.034, 0.118, 0.030, [s * 0.062, 0.595, -0.044], [-0.03, 0, -s * 0.05], 12), 'semimembranosus', side, -1.0);
  });

  // --- LEG ---
  mirrorSide((s, side) => {
    // Tibialis anterior
    add(makeEllipsoid(0.025, 0.145, 0.028, [s * 0.104, 0.305, 0.028], [-0.02, 0, 0], 14), 'tibialis_anterior', side, 0.6);
    // Fibularis longus (lateral)
    add(makeEllipsoid(0.022, 0.135, 0.026, [s * 0.124, 0.312, -0.008], [0, 0, 0], 12), 'fibularis_longus', side, -0.4);
    // Gastrocnemius (dual posterior calf heads!)
    add(makeEllipsoid(0.026, 0.112, 0.036, [s * 0.072, 0.348, -0.044], [0.08, 0, -s * 0.08], 14), 'gastrocnemius', side, 0.8);
    add(makeEllipsoid(0.026, 0.108, 0.034, [s * 0.108, 0.352, -0.044], [0.08, 0, s * 0.08], 14), 'gastrocnemius', side, 0.8);
    // Soleus (under/lower calf)
    add(makeEllipsoid(0.034, 0.118, 0.032, [s * 0.090, 0.238, -0.038], [0.04, 0, 0], 14), 'soleus', side, -0.7);
    // Achilles tendon (non-interactive)
    addTendon(makeCapsuleBetween(
      new THREE.Vector3(s * 0.088, 0.205, -0.044),
      new THREE.Vector3(s * 0.088, 0.052, -0.058),
      0.011, 0.0085, 8
    ));
    // Foot base silhouette (non-interactive)
    const foot = makeEllipsoid(0.040, 0.030, 0.108, [s * 0.088, 0.030, 0.044], [0, 0, 0], 12);
    foot.material = tendonMat;
    foot.userData.nonInteractive = true;
    foot.castShadow = true;
    group.add(foot);
  });

  return group;
}
