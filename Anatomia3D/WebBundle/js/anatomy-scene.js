/**
 * Shared Three.js 3D Anatomy Engine (Polished samplesize1.com studio aesthetic)
 * - Smooth per-frame color/emissive/opacity lerping (frame-rate independent)
 * - Subtle animated cyan scanner floor reticle (D / I or D / E)
 * - Cinematic intro glide & ease-out-cubic OrbitControls focus transitions
 * - Automatic .glb / .obj loader (Artec Group CC BY 3.0 100k-tri skeleton) + procedural fallback
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { buildProceduralSkeleton, buildProceduralMuscles } from './procedural-human.js';

const COLORS = {
  boneDefault: new THREE.Color(0xe6dac2),
  muscleDefault: new THREE.Color(0x9a3d37),
  teethDefault: new THREE.Color(0xede9dc),
  cartilageDefault: new THREE.Color(0x7ca2b0),
  sesamoidDefault: new THREE.Color(0xcbc0aa),
  originDefault: new THREE.Color(0xd9382d),
  insertionDefault: new THREE.Color(0x3a94cc),
  boneMuted: new THREE.Color(0xc8bfa8),
  hoverBone: new THREE.Color(0x7fdaf0),
  hoverMuscle: new THREE.Color(0xf0b566),
  selected: new THREE.Color(0x4fc3e8),
  correct: new THREE.Color(0x5fd39a),
  wrongBone: new THREE.Color(0xff7a6b),
  wrongMuscle: new THREE.Color(0xf0a43a),
  black: new THREE.Color(0x000000),
};

function computeIndexedBox(mesh) {
  const geo = mesh.geometry;
  const pos = geo?.attributes?.position;
  const box = new THREE.Box3();
  if (!pos) return box.setFromObject(mesh);
  const idx = geo.index;
  const v = new THREE.Vector3();
  const mat = mesh.matrixWorld;
  if (idx) {
    const arr = idx.array;
    const step = arr.length > 6000 ? Math.max(1, Math.floor(arr.length / 4500)) : 1;
    for (let i = 0; i < arr.length; i += step) {
      v.fromBufferAttribute(pos, arr[i]).applyMatrix4(mat);
      box.expandByPoint(v);
    }
  } else {
    const step = pos.count > 4000 ? Math.max(1, Math.floor(pos.count / 3000)) : 1;
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      box.expandByPoint(v);
    }
  }
  return box;
}

function normalizeName(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\.[oe]?\d*[lr]$/i, '')
    .replace(/[._-]\d{3}$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(left|right|izq|der|esq)\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectSide(rawName, worldX = 0) {
  const s = String(rawName || '').toLowerCase();
  if (/\.[oe]?\d*l$/.test(s) || /\bleft\b/.test(s) || /_l\b/.test(s)) return 'left';
  if (/\.[oe]?\d*r$/.test(s) || /\bright\b/.test(s) || /_r\b/.test(s)) return 'right';
  if (Math.abs(worldX) > 0.025) return worldX > 0 ? 'left' : 'right';
  return null;
}

export class AnatomyScene {
  constructor(canvas, data, callbacks = {}) {
    this.canvas = canvas;
    this.data = data;
    this.callbacks = callbacks;
    this.system = 'bones';
    this.muscleView = 'muscles'; // 'muscles' | 'insertions'
    this.lang = 'es';
    this.mode = 'explore';
    this.modelSources = { bones: 'procedural', muscles: 'procedural', insertions: 'none' };
    this.systemGroups = { bones: null, muscles: null, insertions: null };
    this.pickableMeshes = { bones: [], muscles: [], insertions: [] };
    this.contextMeshes = { bones: [], muscles: [], insertions: [] };
    this.availableIds = { bones: new Set(), muscles: new Set(), insertions: new Set() };
    this.hoveredMesh = null;
    this.highlightedMeshes = new Map(); // mesh -> state ('selected' | 'correct' | 'wrong' | 'target')
    this._dirtyMeshes = new Set();
    this._pendingHover = null;
    this.calloutMesh = null;
    this.calloutState = 'selected';
    this.calloutWorldOffset = new THREE.Vector3();
    this._lastLeader = null;
    this._tmpColor = new THREE.Color();
    this._tmpEmissive = new THREE.Color();
    this.cameraAnim = null;
    this.pointerDownPos = { x: 0, y: 0 };
    this.pointerMoved = false;
    this._clock = new THREE.Clock();
    this._pulseTime = 0;

    this.exactIdMaps = {
      bones: new Map(data.bones.map((x) => [x.id.toLowerCase(), x.id])),
      muscles: new Map(data.muscles.map((x) => [x.id.toLowerCase(), x.id])),
    };
    this.aliasMaps = {
      bones: this._buildAliasMap(data.bones),
      muscles: this._buildAliasMap(data.muscles),
    };
    this.byId = {
      bones: new Map(data.bones.map((x) => [x.id, x])),
      muscles: new Map(data.muscles.map((x) => [x.id, x])),
    };

    this._initRenderer();
    this._initScene();
    this._initReticle();
    this._initControls();
    this._bindEvents();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _buildAliasMap(items) {
    const map = new Map();
    for (const item of items) {
      map.set(normalizeName(item.id), item.id);
      map.set(normalizeName(item.latin), item.id);
      map.set(normalizeName(item.es), item.id);
      map.set(normalizeName(item.gl), item.id);
      for (const alias of item.meshAliases || []) {
        map.set(normalizeName(alias), item.id);
      }
    }
    return map;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Static studio lights + figure: update shadow map only when models swap -> huge FPS win!
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 30);
    // Start slightly pulled back for a silky intro glide
    this.camera.position.set(0.68, 1.38, 4.35);

    // Clinical 3-point + soft bounce lighting inspired by samplesize1.com 3D atlases
    const hemi = new THREE.HemisphereLight(0xdceef8, 0x18222c, 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e4, 1.75);
    key.position.set(2.4, 3.6, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    const d = 1.3;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = 2.1;
    key.shadow.camera.bottom = -0.3;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x6fd0e8, 1.05);
    rim.position.set(-2.5, 2.2, -2.4);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xaad0e4, 0.55);
    fill.position.set(-2.1, 1.0, 2.2);
    this.scene.add(fill);

    const bounce = new THREE.DirectionalLight(0x3a5264, 0.35);
    bounce.position.set(0, -1.5, 1.0);
    this.scene.add(bounce);

    // Subtle soft shadow catcher on floor
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 64),
      new THREE.ShadowMaterial({ opacity: 0.42 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.001;
    shadowPlane.receiveShadow = true;
    this.scene.add(shadowPlane);

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
  }

  _createLabelSprite(text, color = '#6fd0e8') {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.font = '600 66px "IBM Plex Mono", ui-monospace, Consolas, monospace';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.78, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.11, 0.11, 0.11);
    return sprite;
  }

  _initReticle() {
    const reticle = new THREE.Group();

    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.566, 96),
      new THREE.MeshBasicMaterial({ color: 0x6fd0e8, transparent: true, opacity: 0.34, side: THREE.DoubleSide })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.002;
    reticle.add(outer);

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.30, 0.304, 72),
      new THREE.MeshBasicMaterial({ color: 0x33475a, transparent: true, opacity: 0.50, side: THREE.DoubleSide })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.002;
    reticle.add(inner);

    // Animated scanner pulse ring
    this.pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.20, 0.212, 72),
      new THREE.MeshBasicMaterial({ color: 0x6fd0e8, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.y = 0.0025;
    reticle.add(this.pulseRing);

    const crossMat = new THREE.LineBasicMaterial({ color: 0x33475a, transparent: true, opacity: 0.5 });
    const makeLine = (pts) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), crossMat);
    reticle.add(makeLine([new THREE.Vector3(-0.62, 0.003, 0), new THREE.Vector3(0.62, 0.003, 0)]));
    reticle.add(makeLine([new THREE.Vector3(0, 0.003, -0.62), new THREE.Vector3(0, 0.003, 0.62)]));

    const tickPts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const major = i % 12 === 0;
      const r0 = major ? 0.525 : i % 4 === 0 ? 0.542 : 0.550;
      const r1 = 0.578;
      tickPts.push(new THREE.Vector3(Math.cos(a) * r0, 0.003, Math.sin(a) * r0));
      tickPts.push(new THREE.Vector3(Math.cos(a) * r1, 0.003, Math.sin(a) * r1));
    }
    reticle.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(tickPts),
      new THREE.LineBasicMaterial({ color: 0x6fd0e8, transparent: true, opacity: 0.30 })
    ));

    this.rightMarker = this._createLabelSprite('D', '#8d9ca9');
    this.rightMarker.position.set(-0.68, 0.04, 0);
    reticle.add(this.rightMarker);

    this.leftMarker = this._createLabelSprite(this.lang === 'gl' ? 'E' : 'I', '#8d9ca9');
    this.leftMarker.position.set(0.68, 0.04, 0);
    reticle.add(this.leftMarker);

    this.scene.add(reticle);
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.82;
    this.controls.zoomSpeed = 0.95;
    this.controls.target.set(0, 1.00, 0);
    this.controls.minDistance = 0.50;
    this.controls.maxDistance = 6.2;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.minPolarAngle = 0.12;
    this.controls.update();
    this.controls.addEventListener('start', () => {
      this.cameraAnim = null;
    });

    // Smooth cinematic entrance glide
    this._animateCamera([0.28, 1.24, 4.08], [0, 1.00, 0], 1.15);
  }

  _animateCamera(pos, target, duration = 0.62) {
    this.cameraAnim = {
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(...pos),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(...target),
      t: 0,
      duration,
    };
  }

  setLanguage(lang) {
    this.lang = lang;
    this._lastLeader = null;
    if (this.leftMarker) {
      this.leftMarker.material.map.dispose();
      const fresh = this._createLabelSprite(lang === 'gl' ? 'E' : 'I', '#8d9ca9');
      this.leftMarker.material.map = fresh.material.map;
      this.leftMarker.material.needsUpdate = true;
      fresh.material.dispose();
    }
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'exam') {
      this.setHoveredMesh(null);
    }
  }

  _activeBucket() {
    if (this.system === 'muscles' && this.muscleView === 'insertions') return 'insertions';
    return this.system;
  }

  _updateVisibility() {
    const showBones = this.system === 'bones';
    const showMuscles = this.system === 'muscles' && this.muscleView === 'muscles';
    const showInsertions = this.system === 'muscles' && this.muscleView === 'insertions';

    if (this.systemGroups.bones) {
      // Reuse the real 206-bone Z-Anatomy skeleton underneath muscle_insertions.glb!
      this.systemGroups.bones.visible = showBones || showInsertions;
      for (const m of this.pickableMeshes.bones) {
        if (showInsertions) {
          m.userData.targetColor.copy(COLORS.boneMuted);
          m.userData.targetEmissive.copy(COLORS.black);
          m.userData.targetEmissiveIntensity = 0;
          m.userData.targetOpacity = 1.0;
          m.material.depthWrite = true;
        } else if (showBones) {
          m.userData.targetColor.copy(m.userData.origColor);
          m.userData.targetOpacity = m.userData.origOpacity ?? 1.0;
        }
        this._dirtyMeshes.add(m);
      }
      for (const c of this.contextMeshes.bones) {
        c.userData.targetOpacity = showInsertions ? 0.25 : (c.userData.origOpacity ?? 1.0);
        this._dirtyMeshes.add(c);
      }
    }
    if (this.systemGroups.muscles) {
      this.systemGroups.muscles.visible = showMuscles;
    }
    if (this.systemGroups.insertions) {
      this.systemGroups.insertions.visible = showInsertions;
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  async setMuscleView(view) {
    this.muscleView = view === 'insertions' ? 'insertions' : 'muscles';
    if (this.system !== 'muscles') return;
    this.clearHighlights();
    this.hoveredMesh = null;

    if (this.muscleView === 'insertions') {
      // Ensure bones.glb is loaded as base skeleton underneath insertions
      if (!this.systemGroups.bones) {
        const ok = await this._tryLoadModel('bones', './models/bones.glb');
        if (!ok) this._installProcedural('bones');
      }
      if (!this.systemGroups.insertions) {
        await this._tryLoadInsertions('./models/muscle_insertions.glb');
      } else if (this.systemGroups.bones && this.systemGroups.insertions.userData.syncedToBones !== true) {
        this._syncTransformToBones(this.systemGroups.insertions);
      }
    } else if (!this.systemGroups.muscles) {
      const ok = await this._tryLoadModel('muscles', './models/muscles.glb');
      if (!ok) this._installProcedural('muscles');
    }

    this._updateVisibility();
    const bucket = this._activeBucket();
    this.callbacks.onSystemReady?.({
      system: this.system,
      muscleView: this.muscleView,
      source: this.modelSources[bucket],
      availableIds: Array.from(this.availableIds[bucket]),
    });
  }

  async loadSystem(system, customModelUrl = null) {
    this.system = system;
    this.clearHighlights();
    this.hoveredMesh = null;

    if (system === 'muscles' && this.muscleView === 'insertions') {
      await this.setMuscleView('insertions');
      return;
    }

    if (this.systemGroups[system]) {
      this._updateVisibility();
      this.callbacks.onSystemReady?.({
        system,
        muscleView: this.muscleView,
        source: this.modelSources[system],
        availableIds: Array.from(this.availableIds[system]),
      });
      return;
    }

    const url = customModelUrl || `./models/${system}.glb`;
    let loaded = await this._tryLoadModel(system, url);
    if (!loaded && !customModelUrl) {
      loaded = await this._tryLoadModel(system, `./models/${system}.obj`);
    }
    if (!loaded) {
      this._installProcedural(system);
    }

    this._updateVisibility();

    this.callbacks.onSystemReady?.({
      system,
      muscleView: this.muscleView,
      source: this.modelSources[system],
      availableIds: Array.from(this.availableIds[system]),
    });
  }

  _syncTransformToBones(targetRoot) {
    const bonesRoot = this.systemGroups.bones;
    if (!bonesRoot || !targetRoot) return;
    targetRoot.scale.copy(bonesRoot.scale);
    targetRoot.position.copy(bonesRoot.position);
    targetRoot.rotation.copy(bonesRoot.rotation);
    targetRoot.updateMatrixWorld(true);
    targetRoot.userData.syncedToBones = true;

    // Recompute exact worldBox/worldCenter for every insertion mesh AFTER aligning to bones!
    targetRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.userData.anatomyId) return;
      const b = computeIndexedBox(obj);
      obj.userData.worldBox = b;
      obj.userData.worldCenter = b.getCenter(new THREE.Vector3());
    });
  }

  async _tryLoadInsertions(url) {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (!res.ok) return false;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) return false;

      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      const root = gltf.scene;

      // Apply the EXACT same scale & position transform as bones.glb so every
      // origin (red) & insertion (blue) snaps millimeter-perfect onto its real bone!
      const bonesRoot = this.systemGroups.bones;
      if (bonesRoot) {
        root.scale.copy(bonesRoot.scale);
        root.position.copy(bonesRoot.position);
        root.rotation.copy(bonesRoot.rotation);
        root.userData.syncedToBones = true;
      }
      root.updateMatrixWorld(true);

      const pickables = [];
      const contexts = [];
      const available = new Set();

      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const name = (obj.name || obj.parent?.name || '').toLowerCase();
        const isOrigin = name.includes('_origin');
        const baseCol = isOrigin ? COLORS.originDefault : COLORS.insertionDefault;

        obj.material = new THREE.MeshStandardMaterial({
          color: baseCol.clone(),
          roughness: 0.48,
          metalness: 0.02,
          emissive: 0x000000,
          emissiveIntensity: 0,
          side: THREE.FrontSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        obj.castShadow = false;
        obj.receiveShadow = true;

        if (name.startsWith('ctx_')) {
          obj.userData.nonInteractive = true;
          obj.userData.origOpacity = 0.72;
          obj.userData.targetOpacity = 0.72;
          obj.material.transparent = true;
          obj.material.opacity = 0.72;
          contexts.push(obj);
          return;
        }

        // Parse: ins_<muscleId>_(origin|insertion)(_l|_r)?
        const m = name.match(/^ins_(.+?)_(origin|insertion)(_[lr])?$/);
        if (!m) return;
        const matchedId = m[1];
        const kind = m[2];
        const side = m[3] === '_l' ? 'left' : m[3] === '_r' ? 'right' : null;
        if (!this.byId.muscles.has(matchedId)) return;

        const b = computeIndexedBox(obj);
        const bc = b.getCenter(new THREE.Vector3());
        obj.userData.anatomyId = matchedId;
        obj.userData.system = 'muscles';
        obj.userData.insertionKind = kind;
        obj.userData.side = side;
        obj.userData.origColor = baseCol.clone();
        obj.userData.targetColor = baseCol.clone();
        obj.userData.targetEmissive = COLORS.black.clone();
        obj.userData.targetEmissiveIntensity = 0;
        obj.userData.origOpacity = 1.0;
        obj.userData.targetOpacity = 1.0;
        obj.userData.origTransparent = false;
        obj.userData.worldCenter = bc;
        obj.userData.worldBox = b;
        pickables.push(obj);
        available.add(matchedId);
      });

      this.systemGroups.insertions = root;
      this.pickableMeshes.insertions = pickables;
      this.contextMeshes.insertions = contexts;
      this.availableIds.insertions = available;
      this.modelSources.insertions = 'glb';
      this.scene.add(root);
      return true;
    } catch (e) {
      console.warn('[Anatomia3D] insertions load skipped:', e);
      return false;
    }
  }

  async _tryLoadModel(system, url) {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (!res.ok) return false;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) return false;

      const isObj = /\.obj(\?.*)?$/i.test(url);
      let root;
      if (isObj) {
        const loader = new OBJLoader();
        root = await loader.loadAsync(url);
      } else {
        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(url);
        root = gltf.scene;
      }

      // Normalize height to 1.76m and place feet on y = 0
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      if (size.y > 0.001) {
        const scale = 1.76 / size.y;
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      }
      root.updateMatrixWorld(true);

      const defaultCol = system === 'bones' ? COLORS.boneDefault : COLORS.muscleDefault;
      const exactMap = this.exactIdMaps[system];
      const aliasMap = this.aliasMaps[system];
      const pickables = [];
      const contexts = [];
      const available = new Set();

      root.traverse((obj) => {
        if (!obj.isMesh) return;

        // Check non-interactive context meshes (teeth, costal cartilage / discs, sesamoids)
        const rawKey = (obj.name || obj.parent?.name || '').toLowerCase();
        if (rawKey.startsWith('ctx_')) {
          obj.userData.nonInteractive = true;
          if (rawKey.includes('cartilage')) {
            obj.material = new THREE.MeshStandardMaterial({
              color: COLORS.cartilageDefault.clone(),
              roughness: 0.44,
              metalness: 0.02,
              transparent: true,
              opacity: 0.48,
              depthWrite: false,
            });
            obj.userData.origOpacity = 0.48;
            obj.userData.targetOpacity = 0.48;
            obj.castShadow = false;
            obj.receiveShadow = false;
          } else if (rawKey.includes('teeth')) {
            obj.material = new THREE.MeshStandardMaterial({
              color: COLORS.teethDefault.clone(),
              roughness: 0.28,
              metalness: 0.04,
            });
            obj.userData.origOpacity = 1.0;
            obj.userData.targetOpacity = 1.0;
            obj.castShadow = true;
            obj.receiveShadow = true;
          } else if (rawKey.includes('tendon')) {
            obj.material = new THREE.MeshStandardMaterial({
              color: new THREE.Color(0xd8d2c4),
              roughness: 0.48,
              metalness: 0.04,
              side: THREE.DoubleSide,
            });
            obj.userData.origOpacity = 1.0;
            obj.userData.targetOpacity = 1.0;
            obj.castShadow = true;
            obj.receiveShadow = true;
          } else if (rawKey.includes('muscles_other')) {
            obj.material = new THREE.MeshStandardMaterial({
              color: new THREE.Color(0x88302b),
              roughness: 0.62,
              metalness: 0.02,
              side: THREE.DoubleSide,
            });
            obj.userData.origOpacity = 1.0;
            obj.userData.targetOpacity = 1.0;
            obj.castShadow = true;
            obj.receiveShadow = true;
          } else if (rawKey.includes('eye')) {
            obj.material = new THREE.MeshStandardMaterial({
              color: new THREE.Color(0xe6e8ea),
              roughness: 0.16,
              metalness: 0.08,
            });
            obj.userData.origOpacity = 1.0;
            obj.userData.targetOpacity = 1.0;
            obj.castShadow = false;
            obj.receiveShadow = false;
          } else {
            obj.material = new THREE.MeshStandardMaterial({
              color: COLORS.sesamoidDefault.clone(),
              roughness: 0.62,
              metalness: 0.02,
            });
            obj.userData.origOpacity = 1.0;
            obj.userData.targetOpacity = 1.0;
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
          contexts.push(obj);
          return;
        }

        obj.castShadow = true;
        obj.receiveShadow = true;

        // Completely independent material per bone/muscle so highlight never bleeds onto neighboring structures!
        obj.material = new THREE.MeshStandardMaterial({
          color: defaultCol.clone(),
          roughness: system === 'bones' ? 0.52 : 0.58,
          metalness: 0.02,
          emissive: 0x000000,
          emissiveIntensity: 0,
          side: system === 'muscles' ? THREE.DoubleSide : THREE.FrontSide,
        });

        const candidates = [obj.name, obj.parent?.name].filter(Boolean);
        let matchedId = null;
        let matchedRaw = obj.name;

        // 1. EXACT ID match FIRST (preserves _l / _r for all 206 individual bones!)
        for (const c of candidates) {
          const lower = String(c).trim().toLowerCase();
          if (exactMap.has(lower)) {
            matchedId = exactMap.get(lower);
            matchedRaw = c;
            break;
          }
        }

        // 2. Fallback normalized alias match (for generic Z-Anatomy / BodyParts3D external models)
        if (!matchedId) {
          for (const c of candidates) {
            const norm = normalizeName(c);
            if (aliasMap.has(norm)) {
              matchedId = aliasMap.get(norm);
              matchedRaw = c;
              break;
            }
            for (const [alias, id] of aliasMap.entries()) {
              if (alias.length >= 5 && norm.startsWith(alias)) {
                matchedId = id;
                matchedRaw = c;
                break;
              }
            }
            if (matchedId) break;
          }
        }

        if (matchedId) {
          const itemDef = this.byId[system].get(matchedId);
          const b = computeIndexedBox(obj);
          const bc = b.getCenter(new THREE.Vector3());
          obj.userData.anatomyId = matchedId;
          obj.userData.system = system;
          // Prefer explicit side declared in JSON (exact L/R); otherwise detect from mesh name/X
          obj.userData.side = itemDef?.side !== undefined ? itemDef.side : detectSide(matchedRaw, bc.x);
          obj.userData.origColor = defaultCol.clone();
          obj.userData.targetColor = defaultCol.clone();
          obj.userData.targetEmissive = COLORS.black.clone();
          obj.userData.targetEmissiveIntensity = 0;
          obj.userData.targetOpacity = 1.0;
          obj.userData.origOpacity = 1.0;
          obj.userData.origTransparent = false;
          obj.userData.worldCenter = bc;
          obj.userData.worldBox = b;
          pickables.push(obj);
          available.add(matchedId);
        }
      });

      if (pickables.length < 3) {
        console.warn(`[Anatomia3D] ${url} loaded but matched fewer than 3 structures; falling back.`);
        return false;
      }

      this.systemGroups[system] = root;
      this.pickableMeshes[system] = pickables;
      this.contextMeshes[system] = contexts;
      this.availableIds[system] = available;
      this.modelSources[system] = isObj ? 'obj' : 'glb';
      this.scene.add(root);
      return true;
    } catch (e) {
      console.warn('[Anatomia3D] model load skipped:', url, e);
      return false;
    }
  }

  _installProcedural(system) {
    const group = system === 'bones' ? buildProceduralSkeleton() : buildProceduralMuscles();
    const pickables = [];
    const available = new Set();

    group.traverse((obj) => {
      if (!obj.isMesh || obj.userData.nonInteractive || !obj.userData.anatomyId) return;
      const b = computeIndexedBox(obj);
      obj.userData.worldBox = b;
      obj.userData.worldCenter = b.getCenter(new THREE.Vector3());
      obj.userData.origColor = obj.material.color.clone();
      obj.userData.targetColor = obj.material.color.clone();
      obj.userData.targetEmissive = COLORS.black.clone();
      obj.userData.targetEmissiveIntensity = 0;
      obj.userData.origOpacity = obj.material.opacity ?? 1;
      obj.userData.targetOpacity = obj.userData.origOpacity;
      obj.userData.origTransparent = obj.material.transparent ?? false;
      pickables.push(obj);
      available.add(obj.userData.anatomyId);
    });

    this.systemGroups[system] = group;
    this.pickableMeshes[system] = pickables;
    this.availableIds[system] = available;
    this.modelSources[system] = 'procedural';
    this.scene.add(group);
  }

  _setMeshTargetAppearance(mesh, state) {
    if (!mesh || !mesh.userData.origColor) return;
    this._dirtyMeshes.add(mesh);
    if (!state) {
      mesh.userData.targetColor.copy(mesh.userData.origColor);
      mesh.userData.targetEmissive.copy(COLORS.black);
      mesh.userData.targetEmissiveIntensity = 0;
      return;
    }
    const isMuscle = mesh.userData.system === 'muscles';
    if (state === 'hover') {
      mesh.userData.targetColor.copy(isMuscle ? COLORS.hoverMuscle : COLORS.hoverBone);
      mesh.userData.targetEmissive.copy(isMuscle ? COLORS.hoverMuscle : COLORS.selected);
      mesh.userData.targetEmissiveIntensity = 0.24;
    } else if (state === 'selected' || state === 'target') {
      mesh.userData.targetColor.copy(COLORS.selected);
      mesh.userData.targetEmissive.copy(COLORS.selected);
      mesh.userData.targetEmissiveIntensity = state === 'target' ? 0.36 : 0.28;
    } else if (state === 'correct') {
      mesh.userData.targetColor.copy(COLORS.correct);
      mesh.userData.targetEmissive.copy(COLORS.correct);
      mesh.userData.targetEmissiveIntensity = 0.45;
    } else if (state === 'wrong') {
      const col = isMuscle ? COLORS.wrongMuscle : COLORS.wrongBone;
      mesh.userData.targetColor.copy(col);
      mesh.userData.targetEmissive.copy(col);
      mesh.userData.targetEmissiveIntensity = 0.46;
    }
  }

  setHoveredMesh(mesh) {
    if (this.hoveredMesh === mesh) return;
    if (this.hoveredMesh && !this.highlightedMeshes.has(this.hoveredMesh)) {
      this._setMeshTargetAppearance(this.hoveredMesh, null);
    }
    this.hoveredMesh = mesh;
    if (mesh && !this.highlightedMeshes.has(mesh)) {
      this._setMeshTargetAppearance(mesh, 'hover');
    }
    this.canvas.style.cursor = mesh ? 'pointer' : 'grab';
  }

  clearHighlights() {
    for (const mesh of this.highlightedMeshes.keys()) {
      this._setMeshTargetAppearance(mesh, null);
    }
    this.highlightedMeshes.clear();
    this.calloutMesh = null;
    this._emitLeader({ visible: false });
  }

  highlightById(anatomyId, state = 'selected', preferredMesh = null) {
    const bucket = this._activeBucket();
    const meshes = this.pickableMeshes[bucket].filter((m) => m.userData.anatomyId === anatomyId);
    for (const m of meshes) {
      this.highlightedMeshes.set(m, state);
      this._setMeshTargetAppearance(m, state);
    }
    const anchor = preferredMesh && meshes.includes(preferredMesh) ? preferredMesh : meshes[0] || null;
    if (anchor) {
      this.calloutMesh = anchor;
      this.calloutState = state;
      if (anchor.userData.worldCenter) {
        this.calloutWorldOffset.copy(anchor.userData.worldCenter);
      } else {
        new THREE.Box3().setFromObject(anchor).getCenter(this.calloutWorldOffset);
      }
    }
  }

  highlightMesh(mesh, state = 'wrong') {
    if (!mesh) return;
    this.highlightedMeshes.set(mesh, state);
    this._setMeshTargetAppearance(mesh, state);
  }

  applyRegionFilter(regionId, autoFocus = false) {
    const bucket = this._activeBucket();
    const list = this.pickableMeshes[bucket];
    const contexts = this.contextMeshes[bucket] || [];
    const focusBox = new THREE.Box3();
    let hasBox = false;
    for (const m of list) {
      const item = this.byId[this.system].get(m.userData.anatomyId);
      const inRegion = !regionId || regionId === 'all' || item?.region === regionId;
      m.userData.targetOpacity = inRegion ? (m.userData.origOpacity ?? 1.0) : 0.12;
      m.material.depthWrite = inRegion && !(m.userData.origTransparent ?? false);
      this._dirtyMeshes.add(m);
      if (inRegion && autoFocus) {
        if (m.userData.worldBox) focusBox.union(m.userData.worldBox);
        else focusBox.expandByObject(m);
        hasBox = true;
      }
    }
    // Gently fade context meshes (teeth, costal cartilage, sesamoids) when isolating a region
    for (const c of contexts) {
      const nm = (c.name || '').toLowerCase();
      const show = !regionId || regionId === 'all'
        || (nm.includes('teeth') && regionId === 'head')
        || (nm.includes('cartilage') && (regionId === 'thorax' || regionId === 'spine'))
        || (nm.includes('sesamoids') && regionId === 'foot')
        || (nm.includes('eye') && regionId === 'head');
      c.userData.targetOpacity = show ? (c.userData.origOpacity ?? 1.0) : 0.08;
      this._dirtyMeshes.add(c);
    }
    if (autoFocus && (!regionId || regionId === 'all')) {
      this.setCameraPreset('reset');
    } else if (autoFocus && hasBox) {
      const center = focusBox.getCenter(new THREE.Vector3());
      const size = focusBox.getSize(new THREE.Vector3());
      const radius = Math.max(size.x, size.y, size.z);
      const dist = Math.max(0.72, Math.min(3.4, radius * 2.45 + 0.35));
      const viewDir = new THREE.Vector3(0.18, 0.10, 1).normalize();
      if (regionId === 'back') viewDir.set(-0.18, 0.12, -1).normalize();
      const targetPos = center.clone().addScaledVector(viewDir, dist);
      this._animateCamera([targetPos.x, targetPos.y, targetPos.z], [center.x, center.y, center.z], 0.72);
    }
  }

  setCameraPreset(preset) {
    const presets = {
      anterior: { pos: [0.18, 1.18, 3.82], target: [0, 1.03, 0] },
      posterior: { pos: [-0.18, 1.18, -3.82], target: [0, 1.03, 0] },
      right: { pos: [-3.65, 1.12, 0.12], target: [0, 1.03, 0] },
      left: { pos: [3.65, 1.12, 0.12], target: [0, 1.03, 0] },
      head: { pos: [0.16, 1.66, 0.96], target: [0, 1.62, 0.02] },
      thorax: { pos: [0.18, 1.32, 1.32], target: [0, 1.26, 0] },
      pelvis: { pos: [0.18, 0.96, 1.22], target: [0, 0.90, 0] },
      legs: { pos: [0.20, 0.56, 1.88], target: [0, 0.45, 0] },
      reset: { pos: [0.28, 1.22, 3.88], target: [0, 1.03, 0] },
    };
    const p = presets[preset] || presets.reset;
    this._animateCamera(p.pos, p.target, 0.62);
  }

  focusOnId(anatomyId) {
    const meshes = this.pickableMeshes[this._activeBucket()].filter((m) => m.userData.anatomyId === anatomyId);
    if (!meshes.length) return;
    const box = new THREE.Box3();
    for (const m of meshes) {
      if (m.userData.worldBox) box.union(m.userData.worldBox);
      else box.expandByObject(m);
    }
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const dist = Math.max(0.76, Math.min(2.8, Math.max(size.x, size.y, size.z) * 3.1 + 0.35));
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (Math.abs(dir.z) < 0.12 && Math.abs(dir.x) < 0.12) dir.set(0.18, 0.12, 1).normalize();
    const targetPos = center.clone().addScaledVector(dir, dist);
    this._animateCamera([targetPos.x, targetPos.y, targetPos.z], [center.x, center.y, center.z], 0.55);
  }

  _pickAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets = this.pickableMeshes[this._activeBucket()].filter((m) => (m.userData.targetOpacity ?? 1) > 0.45);
    const hits = this.raycaster.intersectObjects(targets, false);
    return hits.length ? hits[0].object : null;
  }

  _bindEvents() {
    this._onResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.pointerMoved = false;
    };

    this._onPointerMove = (e) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (dx * dx + dy * dy > 36) this.pointerMoved = true;
      if (e.pointerType === 'mouse') {
        // Throttle raycasting to 1x per animation frame for silky smooth high-Hz mouse movement
        this._pendingHover = { x: e.clientX, y: e.clientY };
      }
    };

    this._onPointerUp = (e) => {
      if (this.pointerMoved) return;
      const hit = this._pickAt(e.clientX, e.clientY);
      if (hit) {
        this.callbacks.onPick?.({
          id: hit.userData.anatomyId,
          side: hit.userData.side,
          insertionKind: hit.userData.insertionKind || null,
          mesh: hit,
        });
      }
    };

    window.addEventListener('resize', this._onResize);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
  }

  _emitLeader(payload) {
    if (!this.callbacks.onLeaderUpdate) return;
    const prev = this._lastLeader;
    if (!payload.visible) {
      if (prev && !prev.visible) return;
      this._lastLeader = { visible: false };
      this.callbacks.onLeaderUpdate(this._lastLeader);
      return;
    }
    if (
      prev &&
      prev.visible &&
      prev.id === payload.id &&
      prev.side === payload.side &&
      prev.state === payload.state &&
      prev.lang === this.lang &&
      Math.abs(prev.x - payload.x) < 0.6 &&
      Math.abs(prev.y - payload.y) < 0.6 &&
      Math.abs(prev.labelX - payload.labelX) < 0.6 &&
      Math.abs(prev.labelY - payload.labelY) < 0.6
    ) {
      return;
    }
    this._lastLeader = { ...payload, lang: this.lang };
    this.callbacks.onLeaderUpdate(this._lastLeader);
  }

  _updateLeaderProjection() {
    if (!this.calloutMesh || !this.callbacks.onLeaderUpdate) return;
    const p = this.calloutWorldOffset.clone().project(this.camera);
    if (p.z < -1 || p.z > 1) {
      this._emitLeader({ visible: false });
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const sx = (p.x * 0.5 + 0.5) * w;
    const sy = (-p.y * 0.5 + 0.5) * h;
    const sideDir = sx > w * 0.5 ? 1 : -1;
    const isDesktopHud = w > 720 && !document.body.classList.contains('embedded-ios');
    const panelW = w <= 1100 ? 256 : 300;
    const leftW = w <= 1100 ? 188 : 236;
    const minLx = isDesktopHud ? leftW + 132 : 112;
    const maxLx = isDesktopHud ? w - panelW - 148 : w - 112;
    const minLy = isDesktopHud ? 248 : 168;
    const lx = THREE.MathUtils.clamp(sx + sideDir * (w < 680 ? 56 : 116), minLx, Math.max(minLx, maxLx));
    const ly = THREE.MathUtils.clamp(sy - 10, minLy, h - 88);
    this._emitLeader({
      visible: true,
      x: sx,
      y: sy,
      labelX: lx,
      labelY: ly,
      state: this.calloutState,
      id: this.calloutMesh.userData.anatomyId,
      side: this.calloutMesh.userData.side,
      insertionKind: this.calloutMesh.userData.insertionKind || null,
    });
  }

  _loop() {
    requestAnimationFrame(this._loop);
    const dt = Math.min(this._clock.getDelta(), 0.05);
    this._pulseTime += dt;

    // 1. Subtle scanner pulse on floor reticle
    if (this.pulseRing) {
      const p = (this._pulseTime * 0.34) % 1;
      const scale = 0.8 + p * 2.15;
      this.pulseRing.scale.set(scale, scale, 1);
      this.pulseRing.material.opacity = (1 - p) * (1 - p) * 0.24;
    }

    // 1.5 Process throttled hover raycast (max 1x per frame)
    if (this._pendingHover) {
      const ph = this._pendingHover;
      this._pendingHover = null;
      const hit = this._pickAt(ph.x, ph.y);
      this.setHoveredMesh(hit);
      if (this.mode === 'explore') {
        this.callbacks.onHover?.(
          hit
            ? { id: hit.userData.anatomyId, side: hit.userData.side, insertionKind: hit.userData.insertionKind || null }
            : null
        );
      }
    }

    // 2. Smooth color, emissive & opacity interpolation ONLY on dirty meshes (huge FPS win on PC!)
    if (this._dirtyMeshes.size > 0) {
      const lerpColor = 1 - Math.exp(-16 * dt);
      const lerpOpacity = 1 - Math.exp(-10 * dt);
      for (const m of this._dirtyMeshes) {
        const mat = m.material;
        const ud = m.userData;
        let stillDirty = false;
        if (ud.targetColor) {
          mat.color.lerp(ud.targetColor, lerpColor);
          if (Math.abs(mat.color.r - ud.targetColor.r) + Math.abs(mat.color.g - ud.targetColor.g) + Math.abs(mat.color.b - ud.targetColor.b) > 0.004) {
            stillDirty = true;
          } else {
            mat.color.copy(ud.targetColor);
          }
        }
        if (ud.targetEmissive && mat.emissive) {
          mat.emissive.lerp(ud.targetEmissive, lerpColor);
          mat.emissiveIntensity += (ud.targetEmissiveIntensity - mat.emissiveIntensity) * lerpColor;
          if (Math.abs(mat.emissiveIntensity - ud.targetEmissiveIntensity) > 0.004) {
            stillDirty = true;
          } else {
            mat.emissive.copy(ud.targetEmissive);
            mat.emissiveIntensity = ud.targetEmissiveIntensity;
          }
        }
        if (typeof ud.targetOpacity === 'number') {
          const nextTrans = ud.targetOpacity < 0.995 || (ud.origTransparent ?? false);
          if (mat.transparent !== nextTrans) {
            mat.transparent = nextTrans;
            mat.needsUpdate = true;
          }
          if (Math.abs(mat.opacity - ud.targetOpacity) > 0.005) {
            mat.opacity += (ud.targetOpacity - mat.opacity) * lerpOpacity;
            stillDirty = true;
          } else {
            mat.opacity = ud.targetOpacity;
          }
        }
        if (!stillDirty) this._dirtyMeshes.delete(m);
      }
    }

    // 3. Smooth ease-out-cubic camera transitions
    if (this.cameraAnim) {
      this.cameraAnim.t += dt;
      const u = Math.min(1, this.cameraAnim.t / this.cameraAnim.duration);
      const ease = 1 - Math.pow(1 - u, 3);
      this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, ease);
      this.controls.target.lerpVectors(this.cameraAnim.startTarget, this.cameraAnim.endTarget, ease);
      if (u >= 1) this.cameraAnim = null;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this._updateLeaderProjection();
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
