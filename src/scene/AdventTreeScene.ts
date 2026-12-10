import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { getDoorContent } from '../calendar/adventData';
import { GREETING_FONT_DATA } from './greetingFont';
import { buildSurpriseMesh } from './surprises';
import {
  createContactShadowTexture,
  createDoorTexture,
  createPineTexture,
  createSnowflakeTexture,
  createSnowGroundTexture,
  createWarmGlowTexture,
  createWoodBumpTexture,
} from './textures';

export interface AdventTreeCallbacks {
  onDoorClick: (day: number) => void;
  onDoorHover: (day: number | null) => void;
}

interface DoorRig {
  day: number;
  group: THREE.Group;
  hingePivot: THREE.Group;
  frameMat: THREE.MeshStandardMaterial;
  frontMat: THREE.MeshStandardMaterial;
  alcoveBackMat: THREE.MeshStandardMaterial;
  surprise: THREE.Group;
  hitbox: THREE.Mesh;
  targetOpen: number; // 0 = geschlossen, 1 = geöffnet
  currentOpen: number;
  wobblePhase: number; // sanftes Wackeln bei gesperrter Tür
  worldCenter: THREE.Vector3;
  outwardDir: THREE.Vector3;
}

// Wiederverwendbare Scratch-Objekte für Zero-GC im Render-Loop
const _color = new THREE.Color();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _dummy = new THREE.Object3D();

// Feste harmonische Spiral-Verteilung der Zahlen 1–24 (1, 6, 15, 24 gut sichtbar vorne)
const SPIRAL_DAY_ORDER = [
  1, 14, 7, 19, 4, 11, 22, // Ebene 1 (unten, 7 Türen)
  6, 17, 2, 20, 9, 13, // Ebene 2 (6 Türen)
  15, 5, 21, 10, 3, // Ebene 3 (5 Türen)
  12, 23, 8, 16, // Ebene 4 (4 Türen)
  24, 18, // Ebene 5 (oben, 2 Türen)
];

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class AdventTreeScene {
  private container: HTMLElement;
  private callbacks: AdventTreeCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private doors = new Map<number, DoorRig>();
  private doorHitboxes: THREE.Mesh[] = [];
  private hoveredDay: number | null = null;

  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowSpeeds!: Float32Array;
  private snowSeeds!: Float32Array;

  private fairyLightsInstanced!: THREE.InstancedMesh;
  private fairyLightCount = 0;
  private fairyColors: THREE.Color[] = [];
  private starGroup!: THREE.Group;
  private starGlowSprite!: THREE.Sprite;

  private frameId = 0;
  private disposed = false;
  private timer = new THREE.Timer();
  private cameraAnimActive = false;

  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycast = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  private readonly defaultCamPos = new THREE.Vector3(0, 3.35, 10.2);
  private readonly defaultTarget = new THREE.Vector3(0, 2.25, 0);

  constructor(container: HTMLElement, callbacks: AdventTreeCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x091326);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0x091326, 0.036);

    // Studio-Umgebungsreflexion für realistisches Gold, Messing & Glas
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    this.camera.position.copy(this.defaultCamPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.defaultTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 12.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.enablePan = false;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      // Manuelle Kameraführung bricht Skript-Kamerafahrten sofort ab
      this.cameraAnimActive = false;
    });

    // Raycaster prüft ausschließlich Layer 1 (unsichtbare Tür-Hitboxen)
    this.raycaster.layers.set(1);

    this.setupLighting();
    this.buildEnvironment();
    this.buildAdventTree();
    this.buildSnowfall();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.timer.connect(document);
    this.timer.reset();
    this.startLoop();
  }

  private setupLighting(): void {
    // 1. Warmer Mond-/Kamin-Key-Light mit präzisem Schattenkegel
    const keyLight = new THREE.DirectionalLight(0xffe1b0, 1.85);
    keyLight.position.set(5.2, 8.5, 6.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    const d = 6.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // 2. Kühles nordisches Himmels-/Schneelicht
    const hemi = new THREE.HemisphereLight(0x88b4ef, 0x1a2744, 0.9);
    this.scene.add(hemi);

    // 3. Kühle Gegenlicht-Kante zur Freistellung der Silhouette
    const rimLight = new THREE.DirectionalLight(0x8fb8ff, 0.85);
    rimLight.position.set(-5.5, 5.8, -6.5);
    this.scene.add(rimLight);

    // 4. Sanftes warmes Baumlicht im Vorderbereich
    const warmFill = new THREE.PointLight(0xffb85c, 1.15, 11, 1.8);
    warmFill.position.set(1.6, 2.9, 4.4);
    this.scene.add(warmFill);
  }

  private buildEnvironment(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Sternenklarer Winterhimmel als ruhige Kuppel
    const starCount = 260;
    const skyStarPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = 0.14 + Math.random() * (Math.PI * 0.36);
      const r = 26 + (i % 5) * 1.4;
      skyStarPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      skyStarPos[i * 3 + 1] = Math.sin(phi) * r + 1.5;
      skyStarPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const skyStarGeo = new THREE.BufferGeometry();
    skyStarGeo.setAttribute('position', new THREE.BufferAttribute(skyStarPos, 3));
    const skyStarMat = new THREE.PointsMaterial({
      size: 0.16,
      color: 0xfff0c8,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(skyStarGeo, skyStarMat));
    this.disposables.push(skyStarGeo, skyStarMat);

    // Verschneite Lichtung als sanft geformter Boden mit Verwehungen
    const groundGeo = new THREE.CircleGeometry(28, 48, 0, Math.PI * 2);
    groundGeo.rotateX(-Math.PI / 2);
    const posAttr = groundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const r = Math.hypot(x, z);
      const hill =
        r > 2.6
          ? Math.sin(r * 0.45) * 0.18 + Math.cos(x * 0.35 + z * 0.25) * 0.14
          : 0;
      posAttr.setY(i, hill);
    }
    groundGeo.computeVertexNormals();

    const snowGroundTex = createSnowGroundTexture(maxAniso);
    const snowGroundMat = new THREE.MeshStandardMaterial({
      map: snowGroundTex,
      color: 0xe3ecfa,
      roughness: 0.84,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, snowGroundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.disposables.push(groundGeo, snowGroundTex, snowGroundMat);

    // Weicher Kontaktschatten direkt unter dem Baumständer
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.74,
    });
    const shadowGeo = new THREE.PlaneGeometry(5.0, 5.0);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.014;
    this.scene.add(shadowPlane);
    this.disposables.push(shadowTex, shadowMat, shadowGeo);

    // Entfernte Winter-Tannen im Nebel als natürliche Begrenzung
    const bgPineMat = new THREE.MeshStandardMaterial({
      color: 0x102821,
      roughness: 0.9,
      metalness: 0.02,
    });
    const bgSnowMat = new THREE.MeshStandardMaterial({
      color: 0xcbdcf3,
      roughness: 0.82,
    });
    this.disposables.push(bgPineMat, bgSnowMat);

    const treeCount = 14;
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + 0.18;
      const dist = 14.2 + (i % 3) * 2.2;
      const bgTree = new THREE.Group();
      const s = 0.8 + (i % 4) * 0.22;

      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.95 * s, 2.0 * s, 9), bgPineMat);
      c1.position.y = 1.0 * s;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.72 * s, 1.7 * s, 9), bgPineMat);
      c2.position.y = 2.05 * s;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45 * s, 0.75 * s, 9), bgSnowMat);
      cap.position.y = 2.8 * s;

      bgTree.add(c1, c2, cap);
      bgTree.position.set(Math.cos(angle) * dist, -0.05, Math.sin(angle) * dist);
      this.scene.add(bgTree);
    }

    // Gemütliche kleine Winter-Fachwerkhütten am Waldrand mit warmem Fensterlicht
    const cabinWallMat = new THREE.MeshStandardMaterial({
      color: 0x3f291c,
      roughness: 0.82,
    });
    const cabinRoofMat = new THREE.MeshStandardMaterial({
      color: 0xdce7f7,
      roughness: 0.78,
    });
    const cabinWindowMat = new THREE.MeshBasicMaterial({
      color: 0xffd275,
    });
    const cabinDoorMat = new THREE.MeshStandardMaterial({
      color: 0x6e241c,
      roughness: 0.72,
    });
    this.disposables.push(cabinWallMat, cabinRoofMat, cabinWindowMat, cabinDoorMat);

    const cabinCoords = [
      { x: -8.6, z: -10.8, rotY: 0.55, scale: 1.0 },
      { x: 10.2, z: -10.8, rotY: -0.68, scale: 0.95 },
    ];
    for (const c of cabinCoords) {
      const cabin = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 1.35), cabinWallMat);
      body.position.y = 0.575;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.42, 0.95, 4), cabinRoofMat);
      roof.position.y = 1.6;
      roof.rotation.y = Math.PI / 4;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), cabinWallMat);
      chimney.position.set(0.4, 1.75, -0.2);
      const winL = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.32), cabinWindowMat);
      winL.position.set(-0.42, 0.65, 0.685);
      const winR = winL.clone();
      winR.position.x = 0.42;
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.54), cabinDoorMat);
      door.position.set(0, 0.27, 0.685);
      cabin.add(body, roof, chimney, winL, winR, door);
      cabin.position.set(c.x, 0.02, c.z);
      cabin.rotation.y = c.rotY;
      cabin.scale.setScalar(c.scale);
      this.scene.add(cabin);
    }

    // Drei verzierte Winterlaternen am Rand der Lichtung mit warmem Lichtschein
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x1d2433,
      roughness: 0.48,
      metalness: 0.72,
    });
    const lanternGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a3,
      emissive: 0xffab3d,
      emissiveIntensity: 1.85,
      roughness: 0.2,
    });
    const warmGlowTex = createWarmGlowTexture();
    const lanternHaloMat = new THREE.SpriteMaterial({
      map: warmGlowTex,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const snowBounceMat = new THREE.MeshBasicMaterial({
      map: warmGlowTex,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(
      postMat,
      lanternGlassMat,
      warmGlowTex,
      lanternHaloMat,
      snowBounceMat,
    );

    const lanternAngles = [Math.PI * 0.75, Math.PI * 1.32, Math.PI * 1.88];
    for (const a of lanternAngles) {
      const r = 6.3;
      const post = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 0.2, 8),
        postMat,
      );
      base.position.y = 0.1;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.056, 1.48, 10),
        postMat,
      );
      pole.position.y = 0.84;
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.018, 6, 12),
        postMat,
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.44;
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.082, 0.24, 6),
        lanternGlassMat,
      );
      head.position.y = 1.58;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.13, 6),
        postMat,
      );
      roof.position.y = 1.75;
      const snowTop = new THREE.Mesh(
        new THREE.ConeGeometry(0.145, 0.07, 6),
        bgSnowMat,
      );
      snowTop.position.y = 1.79;
      const halo = new THREE.Sprite(lanternHaloMat);
      halo.position.y = 1.58;
      halo.scale.set(1.05, 1.05, 1);

      const bounce = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), snowBounceMat);
      bounce.rotation.x = -Math.PI / 2;
      bounce.position.y = 0.03;

      post.add(base, pole, collar, head, roof, snowTop, halo, bounce);
      post.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      this.scene.add(post);
    }

    // 3D-Weihnachtsgrußtafel im Vordergrund vor dem Baum ("Frohe Adventszeit mein Knutschkügelchen")
    const greetingFont = new FontLoader().parse(GREETING_FONT_DATA);
    const plaqueGroup = new THREE.Group();
    const plaqueBoardMat = new THREE.MeshStandardMaterial({
      color: 0x3b1d12,
      roughness: 0.62,
      metalness: 0.08,
    });
    const plaqueGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffdf7a,
      emissive: 0xd98a1e,
      emissiveIntensity: 0.48,
      roughness: 0.18,
      metalness: 0.9,
    });
    const plaqueFrameMat = new THREE.MeshStandardMaterial({
      color: 0xe6be69,
      roughness: 0.25,
      metalness: 0.88,
    });
    const plaqueBerryMat = new THREE.MeshStandardMaterial({
      color: 0xb81d2f,
      roughness: 0.35,
    });
    const plaquePineMat = new THREE.MeshStandardMaterial({
      color: 0x165232,
      roughness: 0.78,
    });
    this.disposables.push(
      plaqueBoardMat,
      plaqueGoldMat,
      plaqueFrameMat,
      plaqueBerryMat,
      plaquePineMat,
    );

    const postGeo = new THREE.CylinderGeometry(0.036, 0.048, 0.87, 10);
    const finialGeo = new THREE.SphereGeometry(0.054, 12, 10);
    this.disposables.push(postGeo, finialGeo);
    for (const px of [-0.9, 0.9]) {
      const support = new THREE.Mesh(postGeo, plaqueBoardMat);
      support.position.set(px, 0.435, -0.05);
      support.castShadow = true;
      const finial = new THREE.Mesh(finialGeo, plaqueFrameMat);
      finial.position.set(px, 0.89, -0.05);
      plaqueGroup.add(support, finial);
    }

    const panelTilt = new THREE.Group();
    panelTilt.position.set(0, 0.82, 0.02);
    panelTilt.rotation.x = -0.26;

    const boardGeo = new THREE.BoxGeometry(2.16, 0.5, 0.055);
    const boardMesh = new THREE.Mesh(boardGeo, plaqueBoardMat);
    boardMesh.castShadow = true;
    boardMesh.receiveShadow = true;
    panelTilt.add(boardMesh);
    this.disposables.push(boardGeo);

    const hBarGeo = new THREE.BoxGeometry(2.22, 0.04, 0.072);
    const vBarGeo = new THREE.BoxGeometry(0.04, 0.54, 0.072);
    const snowCapGeo = new THREE.BoxGeometry(2.2, 0.038, 0.085);
    this.disposables.push(hBarGeo, vBarGeo, snowCapGeo);

    const topBar = new THREE.Mesh(hBarGeo, plaqueFrameMat);
    topBar.position.y = 0.25;
    const botBar = new THREE.Mesh(hBarGeo, plaqueFrameMat);
    botBar.position.y = -0.25;
    const leftBar = new THREE.Mesh(vBarGeo, plaqueFrameMat);
    leftBar.position.x = -1.09;
    const rightBar = new THREE.Mesh(vBarGeo, plaqueFrameMat);
    rightBar.position.x = 1.09;
    const topSnow = new THREE.Mesh(snowCapGeo, bgSnowMat);
    topSnow.position.y = 0.285;
    panelTilt.add(topBar, botBar, leftBar, rightBar, topSnow);

    const sprigGeo = new THREE.TorusGeometry(0.055, 0.018, 6, 10);
    const berryGeo = new THREE.SphereGeometry(0.022, 8, 8);
    this.disposables.push(sprigGeo, berryGeo);
    for (const sx of [-1.04, 1.04]) {
      const sprig = new THREE.Mesh(sprigGeo, plaquePineMat);
      sprig.position.set(sx, 0.235, 0.042);
      const berry = new THREE.Mesh(berryGeo, plaqueBerryMat);
      berry.position.set(sx, 0.235, 0.062);
      panelTilt.add(sprig, berry);
    }

    const line1Geo = new TextGeometry('Frohe Adventszeit', {
      font: greetingFont,
      size: 0.122,
      depth: 0.036,
      curveSegments: 5,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.0045,
      bevelSegments: 2,
    });
    line1Geo.center();
    const line1Mesh = new THREE.Mesh(line1Geo, plaqueGoldMat);
    line1Mesh.position.set(0, 0.095, 0.042);
    line1Mesh.castShadow = true;

    const line2Geo = new TextGeometry('mein Knutschkügelchen', {
      font: greetingFont,
      size: 0.106,
      depth: 0.036,
      curveSegments: 5,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.0045,
      bevelSegments: 2,
    });
    line2Geo.center();
    const line2Mesh = new THREE.Mesh(line2Geo, plaqueGoldMat);
    line2Mesh.position.set(0, -0.095, 0.042);
    line2Mesh.castShadow = true;

    panelTilt.add(line1Mesh, line2Mesh);
    this.disposables.push(line1Geo, line2Geo);

    plaqueGroup.add(panelTilt);
    plaqueGroup.position.set(0, 0, 2.28);
    this.scene.add(plaqueGroup);
  }

  private buildAdventTree(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const woodBump = createWoodBumpTexture(maxAniso);
    this.disposables.push(woodBump);

    const treeRoot = new THREE.Group();
    this.scene.add(treeRoot);

    // 1. Gedrechselter Holzsockel / Übertopf mit Messingringen
    const potMat = new THREE.MeshStandardMaterial({
      color: 0x5c2e1c,
      roughness: 0.68,
      metalness: 0.08,
      bumpMap: woodBump,
      bumpScale: 0.015,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe6be69,
      roughness: 0.24,
      metalness: 0.88,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xeff5ff,
      roughness: 0.78,
      metalness: 0.02,
    });
    this.disposables.push(potMat, brassMat, snowMat);

    const potProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.95, 0.0),
      new THREE.Vector2(0.98, 0.08),
      new THREE.Vector2(0.76, 0.16),
      new THREE.Vector2(0.84, 0.56),
      new THREE.Vector2(0.92, 0.68),
      new THREE.Vector2(0.86, 0.72),
      new THREE.Vector2(0.0, 0.72),
    ];
    const potGeo = new THREE.LatheGeometry(potProfile, 28);
    const potMesh = new THREE.Mesh(potGeo, potMat);
    potMesh.castShadow = true;
    potMesh.receiveShadow = true;
    treeRoot.add(potMesh);
    this.disposables.push(potGeo);

    const lowerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.8, 0.025, 10, 32),
      brassMat,
    );
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = 0.22;
    const upperRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.89, 0.028, 10, 32),
      brassMat,
    );
    upperRing.rotation.x = Math.PI / 2;
    upperRing.position.y = 0.62;
    treeRoot.add(lowerRing, upperRing);

    // Schneekragen auf dem Sockelrand
    const snowCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.075, 10, 32),
      snowMat,
    );
    snowCollar.rotation.x = Math.PI / 2;
    snowCollar.position.y = 0.73;
    treeRoot.add(snowCollar);

    // 1b. Festliche Baumdecke & verpackte Geschenke am Sockel
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x7b1826,
      roughness: 0.85,
      metalness: 0.04,
    });
    const skirtMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.52, 1.62, 0.045, 32),
      skirtMat,
    );
    skirtMesh.position.y = 0.025;
    skirtMesh.receiveShadow = true;
    const skirtGoldTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.022, 8, 32),
      brassMat,
    );
    skirtGoldTrim.rotation.x = Math.PI / 2;
    skirtGoldTrim.position.y = 0.046;
    treeRoot.add(skirtMesh, skirtGoldTrim);
    this.disposables.push(skirtMat);

    const giftBoxes = [
      { x: -1.18, z: 0.92, w: 0.38, h: 0.28, d: 0.34, rot: 0.42, box: 0x9b1c2c, ribbon: 0xf4c767 },
      { x: 1.24, z: 0.84, w: 0.34, h: 0.36, d: 0.34, rot: -0.35, box: 0x164a31, ribbon: 0xd94848 },
      { x: 0.24, z: 1.32, w: 0.44, h: 0.24, d: 0.32, rot: 0.18, box: 0x18345e, ribbon: 0xf4c767 },
      { x: -0.82, z: -1.15, w: 0.36, h: 0.32, d: 0.36, rot: 0.72, box: 0xb6862e, ribbon: 0x9b1c2c },
      { x: 1.05, z: -0.96, w: 0.32, h: 0.26, d: 0.3, rot: -0.5, box: 0x7b1826, ribbon: 0xfef0d2 },
    ];
    for (const g of giftBoxes) {
      const boxGroup = new THREE.Group();
      const boxMat = new THREE.MeshStandardMaterial({ color: g.box, roughness: 0.42, metalness: 0.12 });
      const ribMat = new THREE.MeshStandardMaterial({ color: g.ribbon, roughness: 0.28, metalness: 0.65 });
      this.disposables.push(boxMat, ribMat);

      const cube = new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, g.d), boxMat);
      cube.position.y = g.h / 2;
      cube.castShadow = true;
      cube.receiveShadow = true;
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.015, g.h + 0.014, 0.045), ribMat);
      rib1.position.y = g.h / 2;
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, g.h + 0.014, g.d + 0.015), ribMat);
      rib2.position.y = g.h / 2;
      const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(0.055, 0.015, 24, 6), ribMat);
      bow.position.y = g.h + 0.04;
      bow.scale.set(1.2, 0.65, 1.2);
      boxGroup.add(cube, rib1, rib2, bow);
      boxGroup.position.set(g.x, 0.04, g.z);
      boxGroup.rotation.y = g.rot;
      treeRoot.add(boxGroup);
    }

    // Innerer Holzstamm (endet verdeckt innerhalb der oberen Zweigebene)
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.32, 3.5, 14);
    const trunk = new THREE.Mesh(trunkGeo, potMat);
    trunk.position.y = 2.35;
    treeRoot.add(trunk);
    this.disposables.push(trunkGeo);

    // 2. Fünf übereinanderliegende Tannenzweig-Ebenen mit prozeduraler Tannennadel-Textur & Schneesaum
    const pineTexDark = createPineTexture('#103c25', 'rgba(42, 114, 70, 0.55)', maxAniso);
    const pineTexRich = createPineTexture('#164d31', 'rgba(56, 134, 84, 0.55)', maxAniso);
    const pineDarkMat = new THREE.MeshStandardMaterial({
      map: pineTexDark,
      color: 0xdff5e6,
      roughness: 0.82,
      metalness: 0.03,
    });
    const pineRichMat = new THREE.MeshStandardMaterial({
      map: pineTexRich,
      color: 0xe6faed,
      roughness: 0.78,
      metalness: 0.04,
    });
    this.disposables.push(pineTexDark, pineTexRich, pineDarkMat, pineRichMat);

    const tiers = [
      { bottomR: 2.12, height: 1.48, yBase: 0.72, radialSegs: 22 },
      { bottomR: 1.76, height: 1.32, yBase: 1.62, radialSegs: 20 },
      { bottomR: 1.42, height: 1.18, yBase: 2.46, radialSegs: 18 },
      { bottomR: 1.08, height: 1.05, yBase: 3.24, radialSegs: 16 },
      { bottomR: 0.74, height: 1.02, yBase: 3.96, radialSegs: 16 },
    ];

    tiers.forEach((t, idx) => {
      const coneGeo = new THREE.ConeGeometry(t.bottomR, t.height, t.radialSegs, 4);
      // Leicht organische Zweigwellung an den unteren Kanten
      const p = coneGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        const r = Math.hypot(vx, vz);
        if (r > 0.1) {
          const angle = Math.atan2(vz, vx);
          const wave = 1 + Math.sin(angle * 7 + idx * 1.4) * 0.04;
          p.setX(i, vx * wave);
          p.setZ(i, vz * wave);
          if (vy < -t.height * 0.35) {
            p.setY(i, vy + Math.sin(angle * 7 + idx) * 0.035);
          }
        }
      }
      coneGeo.computeVertexNormals();

      const cone = new THREE.Mesh(
        coneGeo,
        idx % 2 === 0 ? pineDarkMat : pineRichMat,
      );
      cone.position.y = t.yBase + t.height / 2;
      cone.castShadow = true;
      cone.receiveShadow = true;
      treeRoot.add(cone);
      this.disposables.push(coneGeo);

      // Feiner Schneesaum entlang jeder Baumebene
      const rimGeo = new THREE.TorusGeometry(
        t.bottomR * 0.94,
        0.042 - idx * 0.004,
        8,
        28,
      );
      const rim = new THREE.Mesh(rimGeo, snowMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = t.yBase + 0.04;
      treeRoot.add(rim);
      this.disposables.push(rimGeo);
    });

    // 3. Girlanden entlang der Baumkanten (verdecken keine Türchen!) und funkelnde Lichterkette
    const lightPts: THREE.Vector3[] = [];
    const garlandConfigs = [
      { y: 0.85, r: 1.98, swags: 7, bulbs: 18 },
      { y: 1.72, r: 1.64, swags: 6, bulbs: 15 },
      { y: 2.55, r: 1.32, swags: 5, bulbs: 12 },
      { y: 3.32, r: 1.0, swags: 4, bulbs: 10 },
      { y: 4.04, r: 0.68, swags: 4, bulbs: 8 },
    ];

    for (const gCfg of garlandConfigs) {
      const segs = 48;
      const ringPts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const a = u * Math.PI * 2;
        const swagY = gCfg.y - Math.abs(Math.sin(a * gCfg.swags * 0.5)) * 0.08;
        ringPts.push(
          new THREE.Vector3(Math.cos(a) * gCfg.r, swagY, Math.sin(a) * gCfg.r),
        );
      }
      const curve = new THREE.CatmullRomCurve3(ringPts, true);
      const gGeo = new THREE.TubeGeometry(curve, 64, 0.018, 6, true);
      treeRoot.add(new THREE.Mesh(gGeo, brassMat));
      this.disposables.push(gGeo);

      for (let b = 0; b < gCfg.bulbs; b++) {
        const a = (b / gCfg.bulbs) * Math.PI * 2;
        const swagY = gCfg.y - Math.abs(Math.sin(a * gCfg.swags * 0.5)) * 0.08;
        lightPts.push(
          new THREE.Vector3(
            Math.cos(a) * (gCfg.r + 0.03),
            swagY - 0.015,
            Math.sin(a) * (gCfg.r + 0.03),
          ),
        );
      }
    }

    const bulbGeo = new THREE.SphereGeometry(0.034, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.fairyLightCount = lightPts.length;
    this.fairyLightsInstanced = new THREE.InstancedMesh(
      bulbGeo,
      bulbMat,
      this.fairyLightCount,
    );
    const warmPalette = [
      new THREE.Color(0xffe094),
      new THREE.Color(0xffb85c),
      new THREE.Color(0xfff1c9),
      new THREE.Color(0xff8a75),
    ];
    for (let i = 0; i < this.fairyLightCount; i++) {
      _dummy.position.copy(lightPts[i]);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.fairyLightsInstanced.setMatrixAt(i, _dummy.matrix);
      const col = warmPalette[i % warmPalette.length].clone();
      this.fairyColors.push(col);
      this.fairyLightsInstanced.setColorAt(i, col);
    }
    this.fairyLightsInstanced.instanceMatrix.needsUpdate = true;
    if (this.fairyLightsInstanced.instanceColor) {
      this.fairyLightsInstanced.instanceColor.needsUpdate = true;
    }
    this.fairyLightsInstanced.computeBoundingSphere();
    treeRoot.add(this.fairyLightsInstanced);
    this.disposables.push(bulbGeo, bulbMat);

    // 4. Gefaster goldener Weihnachtsstern an der Baumspitze mit warmem Lichtschein
    this.starGroup = new THREE.Group();
    this.starGroup.position.y = 5.14;
    const starShape = new THREE.Shape();
    const outerR = 0.36;
    const innerR = 0.15;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();

    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.022,
      bevelSegments: 2,
    });
    starGeo.center();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe07d,
      emissive: 0xe3941c,
      emissiveIntensity: 0.65,
      roughness: 0.16,
      metalness: 0.92,
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    const starPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.05, 0.24, 10),
      brassMat,
    );
    starPin.position.y = -0.24;

    const starHaloTex = createWarmGlowTexture();
    const starHaloMat = new THREE.SpriteMaterial({
      map: starHaloTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starGlowSprite = new THREE.Sprite(starHaloMat);
    this.starGlowSprite.scale.set(1.35, 1.35, 1);

    this.starGroup.add(this.starGlowSprite, starMesh, starPin);
    treeRoot.add(this.starGroup);
    this.disposables.push(starGeo, starMat, starHaloTex, starHaloMat);

    // 4b. Funkelnde Christbaumkugeln zwischen den Türchen auf allen Ebenen
    const baubleGeo = new THREE.SphereGeometry(0.088, 16, 14);
    const baubleCapGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.03, 8);
    const baubleMats = [
      new THREE.MeshStandardMaterial({ color: 0xa81c2e, roughness: 0.16, metalness: 0.72 }),
      new THREE.MeshStandardMaterial({ color: 0xe8bc5c, roughness: 0.14, metalness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0xdbe5f4, roughness: 0.18, metalness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x1c4375, roughness: 0.18, metalness: 0.75 }),
    ];
    this.disposables.push(baubleGeo, baubleCapGeo, ...baubleMats);

    const baubleTiers = [
      { tierIdx: 0, y: 1.06, count: 7, angleOffset: 0.5 },
      { tierIdx: 1, y: 1.9, count: 6, angleOffset: 1.04 },
      { tierIdx: 2, y: 2.74, count: 5, angleOffset: 0.78 },
      { tierIdx: 3, y: 3.48, count: 4, angleOffset: 1.5 },
    ];
    let ornamentCounter = 0;
    for (const bt of baubleTiers) {
      const tSpec = tiers[bt.tierIdx];
      const frac = THREE.MathUtils.clamp((bt.y - tSpec.yBase) / tSpec.height, 0, 1);
      const r = tSpec.bottomR * (1 - frac) + 0.07;
      for (let i = 0; i < bt.count; i++) {
        const a = (i / bt.count) * Math.PI * 2 + bt.angleOffset;
        const orbGroup = new THREE.Group();
        const ball = new THREE.Mesh(baubleGeo, baubleMats[ornamentCounter % baubleMats.length]);
        const cap = new THREE.Mesh(baubleCapGeo, brassMat);
        cap.position.y = 0.092;
        orbGroup.add(ball, cap);
        orbGroup.position.set(Math.sin(a) * r, bt.y, Math.cos(a) * r);
        treeRoot.add(orbGroup);
        ornamentCounter++;
      }
    }

    // 5. Alle 24 nummerierten Türchen als eingelassene Advents-Kästchen auf den 5 Ebenen
    // Jede Ebene berechnet den genauen Kegelradius auf Türhöhe, damit das Innenleben
    // vollständig vor der grünen Kegelgeometrie liegt (kein Clipping der 3D-Überraschung).
    const doorTiers = [
      { tierIdx: 0, count: 7, y: 1.32, tiltX: -0.34, angleOffset: 0.05, scale: 1.0 },
      { tierIdx: 1, count: 6, y: 2.16, tiltX: -0.34, angleOffset: 0.52, scale: 0.94 },
      { tierIdx: 2, count: 5, y: 2.94, tiltX: -0.34, angleOffset: 0.15, scale: 0.88 },
      { tierIdx: 3, count: 4, y: 3.66, tiltX: -0.33, angleOffset: 0.72, scale: 0.82 },
      { tierIdx: 4, count: 2, y: 4.32, tiltX: -0.3, angleOffset: 0.0, scale: 0.76 },
    ];

    let dayCursor = 0;
    for (const dtCfg of doorTiers) {
      const tSpec = tiers[dtCfg.tierIdx];
      const frac = THREE.MathUtils.clamp(
        (dtCfg.y - tSpec.yBase) / tSpec.height,
        0,
        1,
      );
      // Exakter Kegelradius auf Höhe y der Tür
      const surfaceR = tSpec.bottomR * (1 - frac);
      for (let i = 0; i < dtCfg.count; i++) {
        const day = SPIRAL_DAY_ORDER[dayCursor++];
        const angle = (i / dtCfg.count) * Math.PI * 2 + dtCfg.angleOffset;
        this.createDoorAssembly(
          treeRoot,
          day,
          angle,
          dtCfg.y,
          surfaceR + 0.06,
          dtCfg.tiltX,
          dtCfg.scale,
          maxAniso,
        );
      }
    }
  }

  private createDoorAssembly(
    parent: THREE.Group,
    day: number,
    angle: number,
    y: number,
    radius: number,
    tiltX: number,
    scale: number,
    maxAnisotropy: number,
  ): void {
    const content = getDoorContent(day);
    const doorW = 0.34;
    const doorH = 0.4;
    const alcoveD = 0.22;

    const doorGroup = new THREE.Group();
    // Rückwand des Kästchens sitzt auf `radius`, Vorderseite ragt sauber um `alcoveD` heraus
    doorGroup.position.set(
      Math.sin(angle) * radius,
      y,
      Math.cos(angle) * radius,
    );
    doorGroup.rotation.y = angle;
    doorGroup.rotateX(tiltX);
    doorGroup.scale.setScalar(scale);

    // Messingrahmen rund um das Türchen
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xe6c16d,
      roughness: 0.26,
      metalness: 0.85,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x3b2314,
      roughness: 0.72,
      metalness: 0.08,
    });
    const roofSnowMat = new THREE.MeshStandardMaterial({
      color: 0xeef4ff,
      roughness: 0.78,
      metalness: 0.02,
    });
    const alcoveBackMat = new THREE.MeshStandardMaterial({
      color: 0xffd584,
      emissive: 0xffaa38,
      emissiveIntensity: 0.0,
      roughness: 0.4,
    });
    this.disposables.push(frameMat, housingMat, roofSnowMat, alcoveBackMat);

    // Zierleisten-Rahmen (4 Kanten an der Vorderseite z = alcoveD)
    const frontZ = alcoveD;
    const barThick = 0.032;
    const barDepth = 0.045;
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(doorW + barThick * 2, barThick, barDepth),
      frameMat,
    );
    topBar.position.set(0, doorH / 2 + barThick / 2, frontZ);
    const botBar = topBar.clone();
    botBar.position.y = -doorH / 2 - barThick / 2;

    const leftBar = new THREE.Mesh(
      new THREE.BoxGeometry(barThick, doorH, barDepth),
      frameMat,
    );
    leftBar.position.set(-doorW / 2 - barThick / 2, 0, frontZ);
    const rightBar = leftBar.clone();
    rightBar.position.x = doorW / 2 + barThick / 2;

    // Kleines schneebedecktes Vordach auf dem Kästchen für nahtlose Integration in den Baum
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(doorW + 0.08, 0.03, alcoveD + 0.08),
      roofSnowMat,
    );
    roofCap.position.set(0, doorH / 2 + barThick + 0.014, alcoveD * 0.48);

    // Nischen-Innenraum vollständig vor der Kegeloberfläche (z = 0 bis z = alcoveD)
    const alcoveBack = new THREE.Mesh(
      new THREE.PlaneGeometry(doorW, doorH),
      alcoveBackMat,
    );
    alcoveBack.position.set(0, 0, 0.01);

    // Hintere Kastenverankerung, die sauber in die Tannenzweige hineinreicht
    const rearAnchor = new THREE.Mesh(
      new THREE.BoxGeometry(doorW + 0.04, doorH + 0.04, 0.16),
      housingMat,
    );
    rearAnchor.position.set(0, 0, -0.075);

    const alcoveFloor = new THREE.Mesh(
      new THREE.BoxGeometry(doorW + 0.04, 0.024, alcoveD),
      housingMat,
    );
    alcoveFloor.position.set(0, -doorH / 2 - 0.004, alcoveD / 2);

    const alcoveRoof = alcoveFloor.clone();
    alcoveRoof.position.y = doorH / 2 + 0.004;

    const alcoveWallL = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, doorH + 0.02, alcoveD),
      housingMat,
    );
    alcoveWallL.position.set(-doorW / 2 - 0.006, 0, alcoveD / 2);
    const alcoveWallR = alcoveWallL.clone();
    alcoveWallR.position.x = doorW / 2 + 0.006;

    doorGroup.add(
      topBar,
      botBar,
      leftBar,
      rightBar,
      roofCap,
      rearAnchor,
      alcoveBack,
      alcoveFloor,
      alcoveRoof,
      alcoveWallL,
      alcoveWallR,
    );

    // 3D-Überraschung sauber in der Nische (z = alcoveD * 0.52)
    const surprise = buildSurpriseMesh(content.surpriseType, maxAnisotropy);
    surprise.position.set(0, -doorH / 2 + 0.018, alcoveD * 0.52);
    surprise.visible = false;
    doorGroup.add(surprise);

    // Linkes Scharnier an der Vorderseite für realistisches Aufklappen
    const hingePivot = new THREE.Group();
    hingePivot.position.set(-doorW / 2, 0, frontZ + 0.012);

    const doorTex = createDoorTexture(day, content.theme, maxAnisotropy);
    const frontMat = new THREE.MeshStandardMaterial({
      map: doorTex,
      roughness: 0.66,
      metalness: 0.04,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xdab059,
      roughness: 0.32,
      metalness: 0.78,
    });
    this.disposables.push(doorTex, frontMat, edgeMat);

    const leafGeo = new THREE.BoxGeometry(doorW, doorH, 0.024);
    const doorLeaf = new THREE.Mesh(leafGeo, [
      edgeMat,
      edgeMat,
      edgeMat,
      edgeMat,
      frontMat, // Vorderseite (+Z) mit Zahl
      edgeMat, // Rückseite
    ]);
    doorLeaf.position.set(doorW / 2, 0, 0);
    doorLeaf.castShadow = true;

    // Messing-Scharniere links am Rahmen für liebevolle Handwerksoptik
    const hingeGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.055, 8);
    const hingeTop = new THREE.Mesh(hingeGeo, frameMat);
    hingeTop.position.set(-doorW / 2 - 0.008, doorH * 0.28, frontZ + 0.012);
    const hingeBot = hingeTop.clone();
    hingeBot.position.y = -doorH * 0.28;
    doorGroup.add(hingeTop, hingeBot);
    this.disposables.push(hingeGeo);

    // Kleiner goldener Türknauf rechts mit Rosette
    const backplate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.006, 12),
      frameMat,
    );
    backplate.rotation.x = Math.PI / 2;
    backplate.position.set(doorW - 0.045, 0, 0.013);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 10, 10),
      frameMat,
    );
    knob.position.set(doorW - 0.045, 0, 0.024);

    hingePivot.add(doorLeaf, backplate, knob);
    doorGroup.add(hingePivot);

    // Unsichtbare Hitbox auf Layer 1 für präzises Klicken (auch wenn Tür offen ist)
    const hitboxGeo = new THREE.BoxGeometry(doorW + 0.08, doorH + 0.08, 0.28);
    const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
    hitbox.position.set(0, 0, frontZ * 0.65);
    hitbox.layers.set(1);
    hitbox.userData.day = day;
    doorGroup.add(hitbox);
    this.disposables.push(leafGeo, hitboxGeo, hitboxMat);

    parent.add(doorGroup);
    doorGroup.updateMatrixWorld(true);

    const worldCenter = new THREE.Vector3();
    doorGroup.getWorldPosition(worldCenter);
    const outwardDir = new THREE.Vector3(0, 0, 1)
      .applyQuaternion(doorGroup.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();

    this.doorHitboxes.push(hitbox);
    this.doors.set(day, {
      day,
      group: doorGroup,
      hingePivot,
      frameMat,
      frontMat,
      alcoveBackMat,
      surprise,
      hitbox,
      targetOpen: 0,
      currentOpen: 0,
      wobblePhase: 0,
      worldCenter,
      outwardDir,
    });
  }

  private buildSnowfall(): void {
    const count = 420;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 1] = Math.random() * 11;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 20;
      speeds[i] = 0.35 + Math.random() * 0.55;
      seeds[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const snowTex = createSnowflakeTexture();
    const mat = new THREE.PointsMaterial({
      size: 0.13,
      map: snowTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.snowPositions = positions;
    this.snowSpeeds = speeds;
    this.snowSeeds = seeds;
    this.snowPoints = new THREE.Points(geo, mat);
    this.scene.add(this.snowPoints);
    this.disposables.push(geo, snowTex, mat);
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y,
      );
      if (dist > 6) return; // Dragging / Orbiting -> kein Klick

      const day = this.pickDoorAt(e.clientX, e.clientY);
      if (day !== null) {
        this.callbacks.onDoorClick(day);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - this.lastHoverRaycast < 45) return;
      this.lastHoverRaycast = now;

      const day = this.pickDoorAt(e.clientX, e.clientY);
      if (day !== this.hoveredDay) {
        this.hoveredDay = day;
        this.renderer.domElement.style.cursor = day !== null ? 'pointer' : 'grab';
        this.callbacks.onDoorHover(day);
      }
    };

    const onResize = () => this.resize();

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('resize', onResize);

    this.disposables.push({
      dispose: () => {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('resize', onResize);
      },
    });
  }

  private pickDoorAt(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.doorHitboxes, false);
    if (hits.length === 0) return null;
    const day = hits[0].object.userData.day;
    return typeof day === 'number' ? day : null;
  }

  public syncOpenDoors(
    openDoors: ReadonlySet<number>,
    immediate = false,
  ): void {
    for (const [day, rig] of this.doors.entries()) {
      const target = openDoors.has(day) ? 1 : 0;
      rig.targetOpen = target;
      if (immediate) {
        rig.currentOpen = target;
        rig.hingePivot.rotation.y = -target * (Math.PI * 0.64);
        rig.surprise.visible = target > 0.04;
        rig.alcoveBackMat.emissiveIntensity = target * 1.15;
      }
    }
  }

  public triggerLockedWobble(day: number): void {
    const rig = this.doors.get(day);
    if (rig) {
      rig.wobblePhase = 1.0;
    }
  }

  public focusDoor(day: number): void {
    const rig = this.doors.get(day);
    if (!rig) return;
    _targetLookAt.copy(rig.worldCenter);
    _targetCamPos
      .copy(rig.worldCenter)
      .addScaledVector(rig.outwardDir, 3.25);
    _targetCamPos.y = Math.max(1.35, _targetCamPos.y + 0.2);
    this.cameraAnimActive = true;
  }

  public resetCamera(): void {
    _targetCamPos.copy(this.defaultCamPos);
    _targetLookAt.copy(this.defaultTarget);
    this.cameraAnimActive = true;
  }

  public resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = (timestamp?: number) => {
      if (this.disposed) return;
      this.timer.update(timestamp);
      const dt = Math.min(0.1, this.timer.getDelta());
      const elapsed = this.timer.getElapsed();

      this.updateScene(dt, elapsed);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  private updateScene(dt: number, elapsed: number): void {
    // 1. Sanfte Kamerafahrt (falls aktiv)
    if (this.cameraAnimActive) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(_targetCamPos, alpha);
      this.controls.target.lerp(_targetLookAt, alpha);
      if (
        this.camera.position.distanceTo(_targetCamPos) < 0.02 &&
        this.controls.target.distanceTo(_targetLookAt) < 0.02
      ) {
        this.camera.position.copy(_targetCamPos);
        this.controls.target.copy(_targetLookAt);
        this.cameraAnimActive = false;
      }
    }

    // 2. Türchen-Scharniere, Hover-Glanz & Überraschungs-Animation
    for (const rig of this.doors.values()) {
      rig.currentOpen = THREE.MathUtils.damp(
        rig.currentOpen,
        rig.targetOpen,
        8.5,
        dt,
      );

      let wobbleAngle = 0;
      if (rig.wobblePhase > 0.001) {
        rig.wobblePhase = Math.max(0, rig.wobblePhase - dt * 3.4);
        wobbleAngle =
          Math.sin(rig.wobblePhase * Math.PI * 5) * rig.wobblePhase * 0.14;
      }

      // Nach außen links aufschwenken (-115°)
      rig.hingePivot.rotation.y =
        -rig.currentOpen * (Math.PI * 0.64) + wobbleAngle;

      // Sanfter Glanz bei Hover
      const isHovered = this.hoveredDay === rig.day;
      const targetGlow = isHovered ? 0.32 : 0.04;
      rig.frameMat.emissive.setHex(0xffc966);
      rig.frameMat.emissiveIntensity = THREE.MathUtils.damp(
        rig.frameMat.emissiveIntensity,
        targetGlow,
        10,
        dt,
      );
      rig.frontMat.emissive.setHex(0xffe19c);
      rig.frontMat.emissiveIntensity = THREE.MathUtils.damp(
        rig.frontMat.emissiveIntensity,
        isHovered ? 0.16 : 0.0,
        10,
        dt,
      );

      // Warmes Innenlicht & sichtbare 3D-Überraschung bei geöffnetem Türchen
      const visible = rig.currentOpen > 0.04;
      rig.surprise.visible = visible;
      rig.alcoveBackMat.emissiveIntensity = rig.currentOpen * 1.15;
      if (visible) {
        rig.surprise.rotation.y = elapsed * 1.1 + rig.day * 0.5;
        rig.surprise.position.y =
          -0.18 + Math.sin(elapsed * 2.3 + rig.day) * 0.01;
      }
    }

    // 3. Stern an der Spitze sanft pulsierend schimmern lassen
    if (this.starGroup) {
      this.starGroup.rotation.y = Math.sin(elapsed * 0.5) * 0.18;
      if (this.starGlowSprite) {
        const s = 1.3 + Math.sin(elapsed * 2.1) * 0.14;
        this.starGlowSprite.scale.set(s, s, 1);
      }
    }

    // 4. Lichterkette sanft funkeln lassen
    if (this.fairyLightsInstanced && this.fairyLightsInstanced.instanceColor) {
      for (let i = 0; i < this.fairyLightCount; i++) {
        const pulse = 0.68 + 0.32 * Math.sin(elapsed * 2.6 + i * 0.9);
        _color.setRGB(
          this.fairyColors[i].r * pulse,
          this.fairyColors[i].g * pulse,
          this.fairyColors[i].b * pulse,
        );
        this.fairyLightsInstanced.setColorAt(i, _color);
      }
      this.fairyLightsInstanced.instanceColor.needsUpdate = true;
    }

    // 5. Leichter Schneefall
    const pos = this.snowPositions;
    const count = this.snowSpeeds.length;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      pos[idx + 1] -= this.snowSpeeds[i] * dt;
      pos[idx] += Math.sin(elapsed * 0.85 + this.snowSeeds[i]) * 0.14 * dt;
      pos[idx + 2] += Math.cos(elapsed * 0.72 + this.snowSeeds[i]) * 0.12 * dt;
      if (pos[idx + 1] < 0.05) {
        pos[idx + 1] = 10.5;
      }
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.timer.dispose();
    this.controls.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
