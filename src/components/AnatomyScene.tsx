import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  ANATOMY_ORGANS,
  ANATOMY_SYSTEMS,
  type AnatomyOrgan,
  type AnatomySystemId,
} from '../data/anatomyData';

interface AnatomySceneProps {
  activeSystem: AnatomySystemId;
  selectedOrganId: string | null;
  onSelectOrgan: (organ: AnatomyOrgan) => void;
  onChangeSystem: (sys: AnatomySystemId) => void;
  compact?: boolean;
}

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();

// Full-body default framing showing crown of head down to feet above bottom dock
const DEFAULT_TARGET = new THREE.Vector3(0, 0.88, 0);
const DEFAULT_CAM_POS = new THREE.Vector3(0.42, 1.10, 5.75);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function AnatomyScene({
  activeSystem,
  selectedOrganId,
  onSelectOrgan,
  onChangeSystem,
  compact = false,
}: AnatomySceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [exploded, setExploded] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);

  const activeSystemRef = useRef(activeSystem);
  const selectedOrganRef = useRef(selectedOrganId);
  const explodedRef = useRef(exploded);
  const onSelectOrganRef = useRef(onSelectOrgan);
  const apiRef = useRef<{
    applyVisualState: () => void;
    focusOrgan: (organId: string | null) => void;
    resetView: () => void;
  } | null>(null);

  activeSystemRef.current = activeSystem;
  selectedOrganRef.current = selectedOrganId;
  explodedRef.current = exploded;
  onSelectOrganRef.current = onSelectOrgan;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser environment. Select structures from the list instead.');
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 540;
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dde7e2');
    scene.fog = new THREE.Fog('#dde7e2', 9.0, 20);

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 45);
    camera.position.copy(DEFAULT_CAM_POS);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#d6e6f4', '#b9b4aa', 0.58);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2e2', 1.65);
    keyLight.position.set(3.2, 5.8, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 3.0;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#c9e3e8', 0.72);
    rimLight.position.set(-3.5, 2.8, -3.0);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.25;
    controls.maxDistance = 8.0;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.update();

    // Floor pedestal seated below feet (y = 0)
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.76, 0.08, 40),
      new THREE.MeshStandardMaterial({ color: '#d0ded7', roughness: 0.78, metalness: 0.05 }),
    );
    pedestal.position.y = -0.04;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(128, 128, 10, 128, 128, 118);
      grad.addColorStop(0, 'rgba(30, 52, 46, 0.25)');
      grad.addColorStop(0.6, 'rgba(30, 52, 46, 0.08)');
      grad.addColorStop(1, 'rgba(30, 52, 46, 0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 256, 256);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 36),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.004;
    scene.add(contactShadow);

    // Translucent Full-Body Outer Silhouette (head, neck, torso, pelvis, arms, hands, legs, feet)
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: '#d8e7e1',
      roughness: 0.28,
      metalness: 0.0,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      clearcoat: 0.5,
    });
    const shellGroup = new THREE.Group();
    shellGroup.renderOrder = 10;

    // Head + Neck shell
    const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 20), shellMat);
    headShell.scale.set(0.88, 1.12, 0.96);
    headShell.position.set(0, 1.97, 0);
    const neckShell = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.14, 18), shellMat);
    neckShell.position.set(0, 1.77, 0);
    // Torso & Pelvis shell
    const torsoProfile = [
      new THREE.Vector2(0.0, 0.85),
      new THREE.Vector2(0.19, 0.88),
      new THREE.Vector2(0.21, 0.98),
      new THREE.Vector2(0.18, 1.14),
      new THREE.Vector2(0.22, 1.38),
      new THREE.Vector2(0.26, 1.61),
      new THREE.Vector2(0.21, 1.69),
      new THREE.Vector2(0.08, 1.72),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoProfile, 28);
    torsoGeo.scale(1.06, 1.0, 0.65);
    const torsoShell = new THREE.Mesh(torsoGeo, shellMat);

    // Left & Right arm outer shells
    const makeLimbShell = (side: 1 | -1) => {
      const grp = new THREE.Group();
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), shellMat);
      shoulder.position.set(side * 0.28, 1.61, 0);
      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.28, 8, 14), shellMat);
      upperArm.position.set(side * 0.315, 1.42, 0);
      upperArm.rotation.z = side * 0.08;
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.27, 8, 14), shellMat);
      forearm.position.set(side * 0.35, 1.10, 0.02);
      forearm.rotation.z = side * 0.08;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), shellMat);
      hand.scale.set(0.75, 1.45, 0.45);
      hand.position.set(side * 0.37, 0.89, 0.03);
      grp.add(shoulder, upperArm, forearm, hand);
      return grp;
    };

    // Left & Right leg outer shells
    const makeLegShell = (side: 1 | -1) => {
      const grp = new THREE.Group();
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.35, 8, 16), shellMat);
      thigh.position.set(side * 0.115, 0.68, 0);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), shellMat);
      knee.position.set(side * 0.115, 0.47, 0.01);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.33, 8, 14), shellMat);
      shin.position.set(side * 0.115, 0.25, 0);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), shellMat);
      foot.scale.set(0.85, 0.58, 1.9);
      foot.position.set(side * 0.115, 0.038, 0.065);
      grp.add(thigh, knee, shin, foot);
      return grp;
    };

    shellGroup.add(headShell, neckShell, torsoShell, makeLimbShell(1), makeLimbShell(-1), makeLegShell(1), makeLegShell(-1));
    scene.add(shellGroup);

    // Organ Registry
    interface OrganGroupEntry {
      organ: AnatomyOrgan;
      group: THREE.Group;
      materials: THREE.MeshStandardMaterial[];
      basePos: THREE.Vector3;
      explodeDir: THREE.Vector3;
    }

    const organEntries: OrganGroupEntry[] = [];
    const pickableMeshes: THREE.Object3D[] = [];

    function registerOrgan(
      id: string,
      group: THREE.Group,
      materials: THREE.MeshStandardMaterial[],
      explodeDir: THREE.Vector3,
    ) {
      const organ = ANATOMY_ORGANS.find((o) => o.id === id);
      if (!organ) return;
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.userData.organId = id;
          child.castShadow = !isSoftwareGl;
          child.receiveShadow = true;
          pickableMeshes.push(child);
        }
      });
      scene.add(group);
      organEntries.push({
        organ,
        group,
        materials,
        basePos: group.position.clone(),
        explodeDir,
      });
    }

    // 1. BRAIN
    const brainMat = new THREE.MeshStandardMaterial({ color: '#7c67ad', roughness: 0.46, metalness: 0.05 });
    const brainGroup = new THREE.Group();
    const lHemi = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), brainMat);
    lHemi.scale.set(0.75, 0.88, 1.15);
    lHemi.position.set(0.038, 1.98, 0.0);
    const rHemi = lHemi.clone();
    rHemi.position.x = -0.038;
    const cerebellum = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), brainMat);
    cerebellum.scale.set(1.25, 0.7, 0.85);
    cerebellum.position.set(0, 1.91, -0.04);
    brainGroup.add(lHemi, rHemi, cerebellum);
    registerOrgan('brain', brainGroup, [brainMat], new THREE.Vector3(0, 0.22, 0));

    // 2. TRACHEA & BRONCHI
    const tracheaMat = new THREE.MeshStandardMaterial({ color: '#3c709c', roughness: 0.44, metalness: 0.08 });
    const tracheaGroup = new THREE.Group();
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.24, 14), tracheaMat);
    pipe.position.set(0, 1.66, 0.025);
    const lBr = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 10), tracheaMat);
    lBr.position.set(0.048, 1.54, 0.02);
    lBr.rotation.z = -Math.PI / 3.4;
    const rBr = lBr.clone();
    rBr.position.x = -0.048;
    rBr.rotation.z = Math.PI / 3.4;
    tracheaGroup.add(pipe, lBr, rBr);
    registerOrgan('trachea', tracheaGroup, [tracheaMat], new THREE.Vector3(0, 0.1, 0.16));

    // 3. LUNGS
    const lungMat = new THREE.MeshStandardMaterial({ color: '#4e84b0', roughness: 0.50, metalness: 0.04 });
    const lungsGroup = new THREE.Group();
    const lLung = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), lungMat);
    lLung.scale.set(0.84, 1.55, 0.88);
    lLung.position.set(0.115, 1.46, 0.0);
    const rLung = lLung.clone();
    rLung.position.x = -0.115;
    rLung.scale.set(0.9, 1.6, 0.9);
    lungsGroup.add(lLung, rLung);
    registerOrgan('lungs', lungsGroup, [lungMat], new THREE.Vector3(0, 0.04, 0.14));

    // 4. HEART
    const heartMat = new THREE.MeshStandardMaterial({ color: '#c45b42', roughness: 0.34, metalness: 0.06 });
    const heartGroup = new THREE.Group();
    const vent = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), heartMat);
    vent.scale.set(0.9, 1.25, 0.85);
    vent.rotation.z = -0.32;
    const atr = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), heartMat);
    atr.position.set(-0.03, 0.04, 0.01);
    heartGroup.add(vent, atr);
    heartGroup.position.set(0.038, 1.44, 0.068);
    registerOrgan('heart', heartGroup, [heartMat], new THREE.Vector3(0.08, 0, 0.28));

    // 5. AORTA
    const aortaMat = new THREE.MeshStandardMaterial({ color: '#a84735', roughness: 0.32, metalness: 0.08 });
    const aortaGroup = new THREE.Group();
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 1.48, 0.05),
      new THREE.Vector3(0.0, 1.58, 0.04),
      new THREE.Vector3(-0.02, 1.55, -0.02),
      new THREE.Vector3(-0.015, 1.22, -0.04),
      new THREE.Vector3(0, 0.95, -0.03),
    ]);
    aortaGroup.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 26, 0.016, 10, false), aortaMat));
    registerOrgan('aorta', aortaGroup, [aortaMat], new THREE.Vector3(-0.06, 0.05, 0.22));

    // 6. LIVER
    const liverMat = new THREE.MeshStandardMaterial({ color: '#527d58', roughness: 0.42, metalness: 0.04 });
    const liverGroup = new THREE.Group();
    const liverR = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 16), liverMat);
    liverR.scale.set(1.18, 0.68, 0.8);
    liverR.position.set(-0.09, 1.25, 0.055);
    const liverL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 12), liverMat);
    liverL.scale.set(1.15, 0.56, 0.65);
    liverL.position.set(0.0, 1.27, 0.06);
    liverGroup.add(liverR, liverL);
    registerOrgan('liver', liverGroup, [liverMat], new THREE.Vector3(-0.2, -0.02, 0.2));

    // 7. STOMACH
    const stomachMat = new THREE.MeshStandardMaterial({ color: '#6b9466', roughness: 0.46, metalness: 0.04 });
    const stomachGroup = new THREE.Group();
    const stomachCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04, 1.28, 0.03),
      new THREE.Vector3(0.11, 1.24, 0.05),
      new THREE.Vector3(0.12, 1.15, 0.06),
      new THREE.Vector3(0.04, 1.13, 0.05),
    ]);
    stomachGroup.add(new THREE.Mesh(new THREE.TubeGeometry(stomachCurve, 20, 0.038, 12, false), stomachMat));
    registerOrgan('stomach', stomachGroup, [stomachMat], new THREE.Vector3(0.2, -0.02, 0.22));

    // 8. INTESTINES
    const intMat = new THREE.MeshStandardMaterial({ color: '#7da174', roughness: 0.52, metalness: 0.03 });
    const intGroup = new THREE.Group();
    const colonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.1, 0.96, 0.045),
      new THREE.Vector3(-0.11, 1.12, 0.045),
      new THREE.Vector3(0.0, 1.13, 0.055),
      new THREE.Vector3(0.11, 1.11, 0.045),
      new THREE.Vector3(0.1, 0.96, 0.04),
      new THREE.Vector3(0.0, 0.92, 0.025),
    ]);
    intGroup.add(new THREE.Mesh(new THREE.TubeGeometry(colonCurve, 32, 0.028, 10, false), intMat));
    const smallBall = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), intMat);
    smallBall.scale.set(1.15, 0.85, 0.6);
    smallBall.position.set(0, 1.03, 0.05);
    intGroup.add(smallBall);
    registerOrgan('intestines', intGroup, [intMat], new THREE.Vector3(0, -0.08, 0.26));

    // 9. KIDNEYS
    const kidneyMat = new THREE.MeshStandardMaterial({ color: '#6e8c7d', roughness: 0.44, metalness: 0.05 });
    const kidneyGroup = new THREE.Group();
    const kR = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.048, 8, 12), kidneyMat);
    kR.position.set(-0.075, 1.15, -0.055);
    kR.rotation.z = 0.14;
    const kL = kR.clone();
    kL.position.x = 0.075;
    kL.rotation.z = -0.14;
    kidneyGroup.add(kR, kL);
    registerOrgan('kidneys', kidneyGroup, [kidneyMat], new THREE.Vector3(0, 0, -0.22));

    // 10. SPINE & RIBCAGE
    const boneMat = new THREE.MeshStandardMaterial({ color: '#9fb0a8', roughness: 0.66, metalness: 0.08 });
    const spineGroup = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.036, 12), boneMat);
      vert.position.set(0, 0.94 + i * 0.056, -0.085);
      spineGroup.add(vert);
    }
    const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.25, 0.016), boneMat);
    sternum.position.set(0, 1.48, 0.145);
    spineGroup.add(sternum);
    for (let r = 0; r < 6; r++) {
      const y = 1.32 + r * 0.058;
      const rad = 0.165 + Math.sin((r / 5) * Math.PI) * 0.035;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.009, 8, 24, Math.PI * 1.38), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = Math.PI * 0.81;
      rib.scale.set(1.08, 0.72, 1.0);
      rib.position.set(0, y, 0.02);
      spineGroup.add(rib);
    }
    registerOrgan('spine', spineGroup, [boneMat], new THREE.Vector3(0, 0, -0.24));

    // 11. PELVIS & HIP GIRDLE
    const pelvisMat = new THREE.MeshStandardMaterial({ color: '#8f9c95', roughness: 0.65, metalness: 0.08 });
    const pelvisGroup = new THREE.Group();
    const hipRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.026, 10, 26), pelvisMat);
    hipRing.rotation.x = Math.PI / 2.2;
    hipRing.scale.set(1.22, 0.78, 1.0);
    hipRing.position.set(0, 0.90, 0);
    const lWing = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), pelvisMat);
    lWing.scale.set(0.65, 1.15, 0.9);
    lWing.position.set(0.13, 0.94, -0.01);
    const rWing = lWing.clone();
    rWing.position.x = -0.13;
    pelvisGroup.add(hipRing, lWing, rWing);
    registerOrgan('pelvis', pelvisGroup, [pelvisMat], new THREE.Vector3(0, -0.08, -0.14));

    // 12. UPPER & LOWER LIMB MUSCULAR-SKELETAL GROUPS (Arms, Forearms, Hands, Thighs, Shins, Feet)
    const limbMat = new THREE.MeshStandardMaterial({ color: '#a36e5b', roughness: 0.56, metalness: 0.05 });
    const limbGroup = new THREE.Group();
    const addArm = (side: 1 | -1) => {
      const bicep = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.25, 8, 12), limbMat);
      bicep.position.set(side * 0.312, 1.43, 0);
      bicep.rotation.z = side * 0.08;
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.25, 8, 12), limbMat);
      forearm.position.set(side * 0.348, 1.10, 0.02);
      forearm.rotation.z = side * 0.08;
      const humerus = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.29, 10), boneMat);
      humerus.position.set(side * 0.312, 1.43, 0);
      humerus.rotation.z = side * 0.08;
      limbGroup.add(bicep, forearm, humerus);
    };
    const addLeg = (side: 1 | -1) => {
      const quad = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.31, 8, 14), limbMat);
      quad.position.set(side * 0.115, 0.68, 0.01);
      const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.28, 8, 12), limbMat);
      calf.position.set(side * 0.115, 0.26, -0.015);
      const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.41, 10), boneMat);
      femur.position.set(side * 0.115, 0.68, 0);
      const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.38, 10), boneMat);
      tibia.position.set(side * 0.115, 0.26, 0.01);
      const footArch = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.032, 0.175), limbMat);
      footArch.position.set(side * 0.115, 0.028, 0.06);
      limbGroup.add(quad, calf, femur, tibia, footArch);
    };
    addArm(1);
    addArm(-1);
    addLeg(1);
    addLeg(-1);
    registerOrgan('lower_limbs', limbGroup, [limbMat], new THREE.Vector3(0, -0.1, 0.1));

    // Render loop (software-GL safe)
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitionActive = false;
    let goalActive = false;
    const currentExplode = { val: 0 };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function applyVisualState() {
      const sys = activeSystemRef.current;
      const sel = selectedOrganRef.current;
      for (const entry of organEntries) {
        const inSystem = sys === 'all' || entry.organ.system === sys;
        const isSelected = sel === entry.organ.id;
        for (const mat of entry.materials) {
          mat.transparent = !inSystem;
          mat.opacity = isSelected ? 1.0 : inSystem ? 0.96 : 0.16;
          mat.emissive.set(isSelected ? entry.organ.color : '#000000');
          mat.emissiveIntensity = isSelected ? 0.28 : 0.0;
          mat.needsUpdate = true;
        }
      }
      transitionActive = true;
      requestRender();
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        let stillMoving = false;
        const expTarget = explodedRef.current;
        if (Math.abs(currentExplode.val - expTarget) > 0.004) {
          currentExplode.val = THREE.MathUtils.lerp(currentExplode.val, expTarget, isSoftwareGl ? 0.45 : 0.14);
          stillMoving = true;
        } else {
          currentExplode.val = expTarget;
        }
        for (const entry of organEntries) {
          entry.group.position.copy(entry.basePos).addScaledVector(entry.explodeDir, currentExplode.val);
        }
        if (goalActive) {
          const factor = isSoftwareGl ? 0.42 : 0.12;
          camera.position.lerp(_camGoalPos, factor);
          controls.target.lerp(_camGoalTarget, factor);
          if (camera.position.distanceTo(_camGoalPos) < 0.03 && controls.target.distanceTo(_camGoalTarget) < 0.02) {
            goalActive = false;
          } else {
            stillMoving = true;
          }
        }
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (stillMoving || transitionActive || renderDirty) {
            transitionActive = false;
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('start', () => {
      goalActive = false;
    });
    controls.addEventListener('change', requestRender);

    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(pickableMeshes, false);
      if (hits.length > 0) {
        const organId = hits[0].object.userData.organId as string | undefined;
        const found = ANATOMY_ORGANS.find((o) => o.id === organId);
        if (found) onSelectOrganRef.current(found);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    apiRef.current = {
      applyVisualState,
      focusOrgan: (organId: string | null) => {
        if (!organId) return;
        const organ = ANATOMY_ORGANS.find((o) => o.id === organId);
        if (!organ) return;
        _camGoalTarget.set(...organ.cameraTarget);
        _camGoalPos.set(...organ.cameraOffset);
        goalActive = true;
        requestRender();
      },
      resetView: () => {
        _camGoalTarget.copy(DEFAULT_TARGET);
        _camGoalPos.copy(DEFAULT_CAM_POS);
        goalActive = true;
        requestRender();
      },
    };

    applyVisualState();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      envTex.dispose();
      shadowTex.dispose();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    apiRef.current?.applyVisualState();
  }, [activeSystem, selectedOrganId, exploded]);

  const hasMountedFocusRef = useRef(false);
  useEffect(() => {
    if (!hasMountedFocusRef.current) {
      hasMountedFocusRef.current = true;
      return;
    }
    if (selectedOrganId) {
      apiRef.current?.focusOrgan(selectedOrganId);
    }
  }, [selectedOrganId]);

  const heightClass = compact ? 'h-[400px]' : 'h-[580px] sm:h-[640px]';

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[rgba(30,47,43,0.12)] bg-[#dde7e2] ${heightClass}`}
      data-testid="anatomy-3d-viewport"
    >
      <div ref={containerRef} className="h-full w-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#dde7e2] p-6 text-center text-sm text-[#415752]">
          {webglError}
        </div>
      )}

      <div className="pointer-events-none absolute left-4 top-4 rounded-lg border border-[rgba(30,47,43,0.12)] bg-[#f4f9f6]/92 px-3 py-1.5 text-xs font-medium text-[#1e2f2b]">
        Full-Body 3D Atlas · Drag to rotate · Scroll to zoom
      </div>

      {!compact && (
        <div className="absolute bottom-3 left-1/2 z-10 flex w-[min(94%,780px)] -translate-x-1/2 flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-[rgba(30,47,43,0.14)] bg-[#f4f9f6]/95 px-3 py-1 text-xs font-medium text-[#2d433e] hover:bg-[#e5efe9]"
          >
            {dockOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            {dockOpen ? 'Hide Controls' : 'Show Controls'}
          </button>

          {dockOpen && (
            <div className="w-full space-y-2 rounded-xl border border-[rgba(30,47,43,0.14)] bg-[#f4f9f6]/95 px-4 py-2.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {ANATOMY_SYSTEMS.map((sys) => (
                    <button
                      key={sys.id}
                      type="button"
                      onClick={() => onChangeSystem(sys.id)}
                      className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        activeSystem === sys.id
                          ? 'bg-[#285a4b] text-[#f4faf8]'
                          : 'bg-[#e6efea] text-[#354c46] hover:bg-[#d7e5de]'
                      }`}
                    >
                      {sys.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExploded(0);
                    onChangeSystem('all');
                    apiRef.current?.resetView();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[rgba(30,47,43,0.14)] px-2.5 py-1 text-xs font-medium text-[#2d433e] hover:bg-[#e6efea]"
                >
                  <RotateCcw size={12} />
                  Reset View
                </button>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#415752]">
                <label htmlFor="anatomy-explode" className="whitespace-nowrap font-medium">
                  Layer Separation
                </label>
                <input
                  id="anatomy-explode"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={exploded}
                  onChange={(e) => setExploded(Number(e.target.value))}
                  className="w-full accent-[#285a4b]"
                />
                <span className="w-10 text-right font-mono tabular-nums">
                  {Math.round(exploded * 100)}%
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
