import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useTheme } from '../theme/ThemeContext';

interface ThreeBridgeCanvasProps {
  className?: string;
}

/**
 * Blue Core Mechanical Cube Processor with a 100% transparent WebGL canvas,
 * additive volumetric Y-corner optical glow sprites, smooth fiber fade-out,
 * cursor-reactive tilt parallax, and OrbitControls drag rotation.
 */
export function ThreeBridgeCanvas({ className = '' }: ThreeBridgeCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { resolved } = useTheme();
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isDark = resolved === 'dark';

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      setWebglFailed(true);
      return;
    }

    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(unmasked);
    } catch {
      isSoftwareGl = false;
    }

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);

    // -----------------------------------------------------------------------
    // 1. SCENE, CAMERA & TRANSPARENT RENDERER (Zero Rectangular Background)
    // -----------------------------------------------------------------------
    const scene = new THREE.Scene();
    scene.background = null;

    const camera = new THREE.PerspectiveCamera(32, initW / initH, 0.1, 120);
    const initScale = initW < 440 ? 1.22 : initW < 640 ? 1.1 : 1.0;
    camera.position.set(5.78 * initScale, 4.46 * initScale, 6.36 * initScale);

    renderer.setClearColor(0x000000, 0);
    renderer.setSize(initW, initH, false);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.18 : 1.08;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.outline = 'none';
    canvas.style.background = 'transparent';
    container.appendChild(canvas);

    // Studio IBL reflections via RoomEnvironment so dark metals & bevels pop
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnvironment = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
    scene.environment = envTarget.texture;
    roomEnvironment.dispose();
    pmremGenerator.dispose();

    // Smooth OrbitControls (pan & wheel-zoom disabled so vertical page scrolling never locks)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.target.set(0.05, -0.05, 0);
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.update();

    // -----------------------------------------------------------------------
    // 2. PBR MATERIALS & TEXTURES
    // -----------------------------------------------------------------------
    const textures: THREE.Texture[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    function createBrushedRoughnessMap() {
      const texCanvas = document.createElement('canvas');
      texCanvas.width = 256;
      texCanvas.height = 256;
      const ctx = texCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#7c7c7c';
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 700; i++) {
          const v = 95 + Math.floor(Math.random() * 70);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(0, Math.random() * 256, 256, 1 + Math.random() * 1.1);
        }
      }
      const tex = new THREE.CanvasTexture(texCanvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      textures.push(tex);
      return tex;
    }

    function createGlowSpriteTexture() {
      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = 256;
      glowCanvas.height = 256;
      const ctx = glowCanvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
        grad.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
        grad.addColorStop(0.24, 'rgba(56, 189, 248, 0.55)');
        grad.addColorStop(0.55, 'rgba(37, 99, 235, 0.16)');
        grad.addColorStop(1, 'rgba(37, 99, 235, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
      }
      const tex = new THREE.CanvasTexture(glowCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      textures.push(tex);
      return tex;
    }

    const brushedMap = createBrushedRoughnessMap();
    const glowSpriteTex = createGlowSpriteTexture();

    const matArmorDeep = new THREE.MeshStandardMaterial({
      color: 0x141820,
      metalness: 0.9,
      roughness: 0.4,
    });

    const matArmorDark = new THREE.MeshStandardMaterial({
      color: 0x1b202b,
      metalness: 0.86,
      roughness: 0.34,
      roughnessMap: brushedMap,
    });

    const matArmorMid = new THREE.MeshStandardMaterial({
      color: 0x242b38,
      metalness: 0.84,
      roughness: 0.28,
      roughnessMap: brushedMap,
    });

    const matSapphireBlock = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      metalness: 0.92,
      roughness: 0.2,
      roughnessMap: brushedMap,
      emissive: 0x0d2d7a,
      emissiveIntensity: 0.3,
    });

    const matCobaltTrim = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.94,
      roughness: 0.16,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.38,
    });

    const matHeatsinkBlue = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      metalness: 0.92,
      roughness: 0.24,
      emissive: 0x0f2d7a,
      emissiveIntensity: 0.28,
    });

    const matGlowBezel = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x0ea5e9,
      emissiveIntensity: isDark ? 2.4 : 1.75,
      metalness: 0.25,
      roughness: 0.14,
    });

    const matGlowCore = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: isDark ? 3.2 : 2.2,
      metalness: 0.1,
      roughness: 0.1,
    });

    const matFastener = new THREE.MeshStandardMaterial({
      color: 0x7c8ca3,
      metalness: 0.96,
      roughness: 0.18,
    });

    const portRimMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.05,
      metalness: 0.9,
      roughness: 0.18,
    });

    materials.push(
      matArmorDeep,
      matArmorDark,
      matArmorMid,
      matSapphireBlock,
      matCobaltTrim,
      matHeatsinkBlue,
      matGlowBezel,
      matGlowCore,
      matFastener,
      portRimMat
    );

    // -----------------------------------------------------------------------
    // 3. STUDIO LIGHTING RIG
    // -----------------------------------------------------------------------
    const ambientLight = new THREE.AmbientLight(0xdbeafe, isDark ? 0.55 : 0.72);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, isDark ? 2.45 : 2.2);
    keyLight.position.set(5, 11, 4);
    scene.add(keyLight);

    const coolRimLeft = new THREE.DirectionalLight(0x93c5fd, 1.65);
    coolRimLeft.position.set(-8, 5, -5);
    scene.add(coolRimLeft);

    const coolRimRight = new THREE.DirectionalLight(0x60a5fa, 1.35);
    coolRimRight.position.set(6, -3, -8);
    scene.add(coolRimRight);

    const lowFillLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    lowFillLight.position.set(6, -6, 6);
    scene.add(lowFillLight);

    const cornerLight = new THREE.PointLight(0x38bdf8, 4.6, 7.5, 2.0);
    cornerLight.position.set(1.22, 1.08, 1.22);
    scene.add(cornerLight);

    [
      [1.3, 0, 0],
      [-1.3, 0, 0],
      [0, 0, 1.3],
      [0, 0, -1.3],
    ].forEach(([x, y, z]) => {
      const pl = new THREE.PointLight(0x2563eb, 1.0, 3.4, 2.0);
      pl.position.set(x, y, z);
      scene.add(pl);
    });

    // -----------------------------------------------------------------------
    // 4. HERO MECHANICAL CUBE PROCESSOR (Center Assembly)
    // -----------------------------------------------------------------------
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const cubeGroup = new THREE.Group();
    rootGroup.add(cubeGroup);

    const breathingPlates: {
      mesh: THREE.Mesh;
      baseY: number;
      amp: number;
      phase: number;
    }[] = [];

    function trackGeo<T extends THREE.BufferGeometry>(g: T): T {
      geometries.push(g);
      return g;
    }

    function addPlate(
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      material: THREE.Material,
      radius = 0.03,
      breathAmp = 0
    ) {
      const mesh = new THREE.Mesh(
        trackGeo(new RoundedBoxGeometry(w, h, d, 3, radius)),
        material
      );
      mesh.position.set(x, y, z);
      cubeGroup.add(mesh);
      if (breathAmp > 0) {
        breathingPlates.push({
          mesh,
          baseY: y,
          amp: breathAmp,
          phase: Math.random() * Math.PI * 2,
        });
      }
      return mesh;
    }

    const boltGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8));
    function addBolt(x: number, y: number, z: number) {
      const bolt = new THREE.Mesh(boltGeo, matFastener);
      bolt.position.set(x, y, z);
      cubeGroup.add(bolt);
    }

    // Inner structural chassis core
    addPlate(1.94, 1.94, 1.94, 0, 0, 0, matArmorDeep, 0.04);

    // -----------------------------------------------------------------------
    // 4A. PROMINENT GLOWING ELECTRIC-BLUE Y-CORNER BEZEL (+X, +Y, +Z)
    // -----------------------------------------------------------------------
    const cornerGroup = new THREE.Group();
    cubeGroup.add(cornerGroup);

    const capSize = 0.56;
    const capThick = 0.085;
    const capOffset = 0.72;

    const glowTop = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.76, 0.14, 0.76, 3, 0.022)),
      matGlowBezel
    );
    glowTop.position.set(0.66, 0.96, 0.66);
    cornerGroup.add(glowTop);

    const capTop = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(capSize, capThick, capSize, 3, 0.02)),
      matArmorMid
    );
    capTop.position.set(capOffset, 1.045, capOffset);
    cornerGroup.add(capTop);

    const glowRight = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.14, 0.76, 0.76, 3, 0.022)),
      matGlowBezel
    );
    glowRight.position.set(0.96, 0.66, 0.66);
    cornerGroup.add(glowRight);

    const capRight = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(capThick, capSize, capSize, 3, 0.02)),
      matArmorMid
    );
    capRight.position.set(1.045, capOffset, capOffset);
    cornerGroup.add(capRight);

    const glowLeft = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.76, 0.76, 0.14, 3, 0.022)),
      matGlowBezel
    );
    glowLeft.position.set(0.66, 0.66, 0.96);
    cornerGroup.add(glowLeft);

    const capLeft = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(capSize, capSize, capThick, 3, 0.02)),
      matArmorMid
    );
    capLeft.position.set(capOffset, capOffset, 1.045);
    cornerGroup.add(capLeft);

    const seamThick = 0.038;
    const seamLen = 0.64;

    const seamX = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(seamLen, seamThick, seamThick, 2, 0.01)),
      matGlowCore
    );
    seamX.position.set(0.76, 1.022, 1.022);
    cornerGroup.add(seamX);

    const seamY = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(seamThick, seamLen, seamThick, 2, 0.01)),
      matGlowCore
    );
    seamY.position.set(1.022, 0.76, 1.022);
    cornerGroup.add(seamY);

    const seamZ = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(seamThick, seamThick, seamLen, 2, 0.01)),
      matGlowCore
    );
    seamZ.position.set(1.022, 1.022, 0.76);
    cornerGroup.add(seamZ);

    // Transparent radial glow halo around Y-corner
    const cornerGlowMat = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: isDark ? 0.62 : 0.34,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    materials.push(cornerGlowMat);
    const cornerGlowSprite = new THREE.Sprite(cornerGlowMat);
    cornerGlowSprite.position.set(0.95, 0.95, 0.95);
    cornerGlowSprite.scale.set(2.15, 2.15, 1);
    cornerGroup.add(cornerGlowSprite);

    addPlate(0.84, 0.09, 0.2, 0.64, 0.98, 0.26, matArmorDark, 0.018);
    addPlate(0.2, 0.09, 0.84, 0.26, 0.98, 0.64, matArmorDark, 0.018);

    // -----------------------------------------------------------------------
    // 4B. TOP MODULAR PLATES, FASTENERS & SAPPHIRE-BLUE ACCENT BLOCKS
    // -----------------------------------------------------------------------
    addPlate(0.82, 0.16, 0.62, -0.58, 1.02, -0.68, matArmorMid, 0.026, 0.008);
    addBolt(-0.88, 1.105, -0.89);
    addBolt(-0.28, 1.105, -0.89);
    addBolt(-0.88, 1.105, -0.46);
    addBolt(-0.28, 1.105, -0.46);

    addPlate(0.84, 0.2, 0.72, 0.44, 1.04, -0.64, matArmorMid, 0.028, 0.01);
    addBolt(0.12, 1.145, -0.91);
    addBolt(0.76, 1.145, -0.91);
    addBolt(0.12, 1.145, -0.37);
    addBolt(0.76, 1.145, -0.37);

    addPlate(0.68, 0.15, 0.28, -0.64, 1.01, 0.64, matSapphireBlock, 0.022, 0.007);
    addPlate(0.28, 0.15, 0.68, 0.64, 1.01, -0.14, matSapphireBlock, 0.022, 0.007);
    addPlate(0.54, 0.12, 0.18, -0.12, 0.995, -0.22, matCobaltTrim, 0.018);

    addPlate(0.32, 0.14, 0.76, -0.12, 1.005, 0.56, matArmorDark, 0.022);
    addPlate(0.76, 0.14, 0.3, -0.58, 1.005, -0.16, matArmorDark, 0.022);
    addPlate(0.26, 0.16, 0.32, -0.68, 1.02, 0.24, matArmorMid, 0.02);

    const topFinGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.1, 0.44));
    for (let i = 0; i < 11; i++) {
      const fin = new THREE.Mesh(topFinGeo, matHeatsinkBlue);
      fin.position.set(-0.82 + i * 0.042, 0.99, 0.12);
      cubeGroup.add(fin);
    }

    // -----------------------------------------------------------------------
    // 4C. FOUR SIDE FACES (Ribs, Sapphire Heatsink Fins, Recessed Socket Ports)
    // -----------------------------------------------------------------------
    const upperBandGeo = trackGeo(new RoundedBoxGeometry(1.98, 0.28, 0.16, 3, 0.026));
    const lowerBandGeo = trackGeo(new RoundedBoxGeometry(1.98, 0.3, 0.18, 3, 0.028));
    const footBlockGeo = trackGeo(new RoundedBoxGeometry(0.56, 0.38, 0.22, 3, 0.026));
    const sideFinGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.032, 0.14));
    const trimGeo = trackGeo(new RoundedBoxGeometry(0.08, 0.66, 0.16, 2, 0.014));
    const portFrameGeo = trackGeo(new RoundedBoxGeometry(0.84, 0.84, 0.16, 3, 0.025));
    const portRecessGeo = trackGeo(new RoundedBoxGeometry(0.66, 0.66, 0.18, 2, 0.018));
    const portRimGeo = trackGeo(new RoundedBoxGeometry(0.72, 0.72, 0.04, 2, 0.012));

    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((rotY) => {
      const faceGroup = new THREE.Group();
      faceGroup.rotation.y = rotY;
      cubeGroup.add(faceGroup);

      const upperBand = new THREE.Mesh(upperBandGeo, matArmorDark);
      upperBand.position.set(0, 0.78, 0.96);
      faceGroup.add(upperBand);

      const lowerBand = new THREE.Mesh(lowerBandGeo, matArmorDark);
      lowerBand.position.set(0, -0.78, 0.96);
      faceGroup.add(lowerBand);

      const footBlock = new THREE.Mesh(footBlockGeo, matArmorMid);
      footBlock.position.set(-0.74, -0.82, 0.98);
      faceGroup.add(footBlock);

      for (let i = 0; i < 14; i++) {
        const yPos = -0.52 + i * 0.072;
        const finLeft = new THREE.Mesh(sideFinGeo, matHeatsinkBlue);
        finLeft.position.set(-0.76, yPos, 0.93);
        faceGroup.add(finLeft);

        const finRight = new THREE.Mesh(sideFinGeo, matHeatsinkBlue);
        finRight.position.set(0.76, yPos, 0.93);
        faceGroup.add(finRight);
      }

      const trimLeft = new THREE.Mesh(trimGeo, matSapphireBlock);
      trimLeft.position.set(-0.56, -0.1, 0.96);
      faceGroup.add(trimLeft);

      const trimRight = new THREE.Mesh(trimGeo, matCobaltTrim);
      trimRight.position.set(0.56, -0.1, 0.96);
      faceGroup.add(trimRight);

      const portFrame = new THREE.Mesh(portFrameGeo, matArmorMid);
      portFrame.position.set(0, -0.02, 1.01);
      faceGroup.add(portFrame);

      const portRecess = new THREE.Mesh(portRecessGeo, matArmorDeep);
      portRecess.position.set(0, -0.02, 1.015);
      faceGroup.add(portRecess);

      const portRim = new THREE.Mesh(portRimGeo, portRimMat);
      portRim.position.set(0, -0.02, 1.08);
      faceGroup.add(portRim);
    });

    // -----------------------------------------------------------------------
    // 5. FOUR RADIATING S-CURVE FIBER-OPTIC BUNDLES (Smooth Fade Before Edges)
    // -----------------------------------------------------------------------
    const fiberUniformsList: { uTime: { value: number } }[] = [];

    const fiberBaseColor = isDark ? 0x284369 : 0x1e3a8a;
    const fiberSheenColor = isDark ? 0x60a5fa : 0x2563eb;
    const fiberPulseColor = isDark ? 0xe0f2fe : 0x38bdf8;

    function createFiberMaterial(seed: number, speed: number, direction: number) {
      const uniforms = {
        uTime: { value: 0 },
        uSeed: { value: seed },
        uSpeed: { value: speed },
        uDirection: { value: direction },
        uBaseColor: { value: new THREE.Color(fiberBaseColor) },
        uSheenColor: { value: new THREE.Color(fiberSheenColor) },
        uPulseColor: { value: new THREE.Color(fiberPulseColor) },
      };
      fiberUniformsList.push(uniforms);

      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uSeed;
          uniform float uSpeed;
          uniform float uDirection;
          uniform vec3 uBaseColor;
          uniform vec3 uSheenColor;
          uniform vec3 uPulseColor;
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;

          void main() {
            float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.1);
            vec3 color = mix(uBaseColor, uSheenColor, fresnel * 0.75);

            // Fade smoothly to zero well before reaching the feathered perimeter
            float endFade = smoothstep(0.70, 0.15, vUv.x);

            float p1 = fract(vUv.x * 1.45 - uDirection * uTime * uSpeed + uSeed);
            float pulse1 = smoothstep(0.0, 0.055, p1) * smoothstep(0.20, 0.055, p1);

            float p2 = fract(vUv.x * 2.2 - uDirection * uTime * (uSpeed * 1.42) + uSeed * 2.1);
            float pulse2 = smoothstep(0.0, 0.028, p2) * smoothstep(0.10, 0.028, p2);

            float energy = (pulse1 * 1.6 + pulse2 * 2.2) * endFade;
            vec3 finalColor = color + uPulseColor * energy;

            float alpha = mix(0.82, 1.0, clamp(energy, 0.0, 1.0)) * endFade;
            gl_FragColor = vec4(finalColor, alpha);
          }
        `,
      });
      materials.push(mat);
      return mat;
    }

    const bundleDirections = [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -1),
    ];

    const STRANDS_PER_BUNDLE = 30;
    const bundleGroup = new THREE.Group();
    rootGroup.add(bundleGroup);

    bundleDirections.forEach((dir, bIdx) => {
      const localGroup = new THREE.Group();
      localGroup.rotation.y = Math.atan2(dir.x, dir.z);
      bundleGroup.add(localGroup);

      for (let i = 0; i < STRANDS_PER_BUNDLE; i++) {
        const t = (i / (STRANDS_PER_BUNDLE - 1)) * 2 - 1;
        const row = (i % 5) - 2;
        const startY = -0.02 + row * 0.062;
        const startX = t * 0.23;

        const fanWidth = 1.42;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(startX, startY, 0.98),
          new THREE.Vector3(startX * 1.02, startY * 0.88, 1.85),
          new THREE.Vector3(startX * 1.08, startY * 0.62 - 0.12, 2.65),
          new THREE.Vector3(t * fanWidth * 0.65, -0.32 + row * 0.014, 3.65),
          new THREE.Vector3(t * fanWidth, -0.46 + row * 0.01, 4.75),
          new THREE.Vector3(t * (fanWidth + 0.28), -0.54, 6.2),
        ]);

        const radius = i % 6 === 0 ? 0.0115 : 0.0085;
        const geo = trackGeo(new THREE.TubeGeometry(curve, 52, radius, 6, false));

        const speed = 0.22 + (i % 7) * 0.052;
        const direction = (i + bIdx) % 3 === 0 ? -1.0 : 1.0;
        const mat = createFiberMaterial(i * 0.37 + bIdx * 1.91, speed, direction);

        localGroup.add(new THREE.Mesh(geo, mat));
      }
    });

    // Responsive cursor parallax & hover state (smooth across viewport, heightened over 3D stage)
    const cursor = { x: 0, y: 0, active: false, hover: false };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const spanX = Math.max(window.innerWidth * 0.5, rect.width * 0.72);
      const spanY = Math.max(window.innerHeight * 0.5, rect.height * 0.72);
      cursor.x = THREE.MathUtils.clamp((e.clientX - cx) / spanX, -1, 1);
      cursor.y = THREE.MathUtils.clamp((e.clientY - cy) / spanY, -1, 1);
      cursor.active = true;
    };
    const onPointerEnter = () => {
      cursor.hover = true;
      cursor.active = true;
    };
    const onPointerLeave = () => {
      cursor.hover = false;
    };
    const onWindowMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        cursor.active = false;
        cursor.hover = false;
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseout', onWindowMouseOut);
    container.addEventListener('pointerenter', onPointerEnter);
    container.addEventListener('pointerleave', onPointerLeave);

    // Responsive Resize Handler (updates aspect ratio & narrow-screen FOV without resetting user orbit angle)
    const handleResize = () => {
      if (!renderer) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.fov = w < 440 ? 35 : w < 640 ? 33.5 : 32;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    // -----------------------------------------------------------------------
    // 6. ANIMATION LOOP (Immediate Start)
    // -----------------------------------------------------------------------
    const clock = new THREE.Clock();
    let disposed = false;
    let rafId = 0;

    function animate() {
      if (disposed || !renderer) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      controls.update();

      // Smooth, noticeable cursor tilt, gentle float parallax, and subtle hover scale without fighting OrbitControls
      const rotGainY = cursor.hover ? 0.24 : 0.16;
      const rotGainX = cursor.hover ? 0.15 : 0.10;
      const targetRotY = cursor.active ? cursor.x * rotGainY : Math.sin(elapsed * 0.3) * 0.045;
      const targetRotX = cursor.active ? cursor.y * rotGainX : Math.cos(elapsed * 0.25) * 0.015;
      rootGroup.rotation.y = THREE.MathUtils.damp(rootGroup.rotation.y, targetRotY, 4.5, dt);
      rootGroup.rotation.x = THREE.MathUtils.damp(rootGroup.rotation.x, targetRotX, 4.5, dt);

      const targetPosX = cursor.active ? cursor.x * (cursor.hover ? 0.16 : 0.10) : 0;
      const targetPosY =
        Math.sin(elapsed * 1.15) * 0.045 +
        (cursor.active ? -cursor.y * (cursor.hover ? 0.09 : 0.06) : 0);
      rootGroup.position.x = THREE.MathUtils.damp(rootGroup.position.x, targetPosX, 4.5, dt);
      rootGroup.position.y = THREE.MathUtils.damp(rootGroup.position.y, targetPosY, 4.5, dt);

      const targetScale = cursor.hover ? 1.032 : 1.0;
      const nextScale = THREE.MathUtils.damp(rootGroup.scale.x, targetScale, 5.2, dt);
      rootGroup.scale.setScalar(nextScale);

      const pulse = Math.sin(elapsed * 2.15) * 0.5 + 0.5;
      matGlowBezel.emissiveIntensity = (isDark ? 2.15 : 1.6) + pulse * 0.75 + (cursor.hover ? 0.28 : 0);
      matGlowCore.emissiveIntensity = (isDark ? 2.9 : 2.1) + pulse * 0.9 + (cursor.hover ? 0.35 : 0);
      matHeatsinkBlue.emissiveIntensity = 0.2 + pulse * 0.18 + (cursor.hover ? 0.1 : 0);
      cornerLight.intensity = 3.8 + pulse * 1.5 + (cursor.hover ? 0.7 : 0);
      cornerLight.position.set(
        3.2 + rootGroup.rotation.y * 1.4,
        3.2 - rootGroup.rotation.x * 1.4,
        3.2
      );
      cornerGlowMat.opacity = (isDark ? 0.58 : 0.36) + pulse * 0.18 + (cursor.hover ? 0.08 : 0);

      for (let i = 0; i < breathingPlates.length; i++) {
        const bp = breathingPlates[i];
        bp.mesh.position.y = bp.baseY + Math.sin(elapsed * 1.5 + bp.phase) * bp.amp;
      }

      bundleGroup.rotation.z = Math.sin(elapsed * 0.65) * 0.006;

      for (let i = 0; i < fiberUniformsList.length; i++) {
        fiberUniformsList[i].uTime.value = elapsed;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(animate);
        }, 42);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    }

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseout', onWindowMouseOut);
      container.removeEventListener('pointerenter', onPointerEnter);
      container.removeEventListener('pointerleave', onPointerLeave);
      controls.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer?.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [resolved]);

  if (webglFailed) {
    return (
      <div className={`flex items-center justify-center p-6 text-center text-ink-muted ${className}`}>
        <p className="text-xs">3D hardware preview requires WebGL acceleration.</p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label="Interactive 3D Blue Core Mechanical Cube Processor"
      className={`hl-stage-feather cursor-grab active:cursor-grabbing select-none ${className}`}
    />
  );
}
