import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { RectAreaLightHelper } from "three/addons/helpers/RectAreaLightHelper.js";
import { sin } from "three/tsl";
// import { Sky } from 'three/addons/objects/Sky.js';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

camera.position.set(0, 10, 20);

scene.background = new THREE.Color(0x050814);

const starCount = 4000;
const positions = new Float32Array(starCount * 3);
const phases = new Float32Array(starCount);
const speeds = new Float32Array(starCount);
const sizes = new Float32Array(starCount);

for (let i = 0; i < starCount; i++) {
  const radius = 250 + Math.random() * 250;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);

  positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
  positions[i * 3 + 1] = radius * Math.cos(phi);
  positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

  phases[i] = Math.random() * Math.PI * 2;
  speeds[i] = 1.5 + Math.random() * 3.5;
  sizes[i] = 1.5 + Math.random() * 2.5;
}

const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
starGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
starGeo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
starGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

const starUniforms = {
  uTime: { value: 0 },
};

const starMat = new THREE.ShaderMaterial({
  uniforms: starUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    attribute float aPhase;
    attribute float aSpeed;
    attribute float aSize;
    uniform float uTime;
    varying float vAlpha;

    void main() {
      float twinkle = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase);
      vAlpha = 0.25 + 0.75 * twinkle;

      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * (300.0 / -mvPosition.z);
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    varying float vAlpha;

    void main() {
      float dist = length(gl_PointCoord - vec2(0.5));
      if (dist > 0.5) discard;
      float glow = smoothstep(0.5, 0.05, dist);

      gl_FragColor = vec4(0.95, 0.97, 1.0, glow * vAlpha);
    }
  `,
});

const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

const cloudUniforms = {
  uTime: { value: 0 },
  uCloudColor: { value: new THREE.Color(0x1a2642) },
  uHighlightColor: { value: new THREE.Color(0x3a4e7a) },
};

const cloudMat = new THREE.ShaderMaterial({
  uniforms: cloudUniforms,
  side: THREE.BackSide,
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uCloudColor;
    uniform vec3 uHighlightColor;
    varying vec3 vWorldPos;

    // 2D hash & value noise
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p *= 2.02;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 dir = normalize(vWorldPos);
      // Fade clouds out near and below the horizon
      float horizonMask = smoothstep(0.02, 0.35, dir.y);
      if (horizonMask <= 0.0) discard;

      // Project sphere onto sky plane and scroll with time
      vec2 uv = dir.xz / (dir.y + 0.35) * 1.4;
      vec2 drift = vec2(uTime * 0.015, uTime * 0.008);

      float n1 = fbm(uv + drift);
      float n2 = fbm(uv * 1.8 - drift * 0.6 + n1);
      float density = smoothstep(0.48, 0.82, n2) * horizonMask;

      vec3 col = mix(uCloudColor, uHighlightColor, smoothstep(0.45, 0.85, n1));
      gl_FragColor = vec4(col, density * 0.65);
    }
  `,
});

const cloudDome = new THREE.Mesh(
  new THREE.SphereGeometry(220, 32, 24),
  cloudMat,
);
scene.add(cloudDome);

const controls = new OrbitControls(camera, renderer.domElement);

controls.minPolarAngle = Math.PI / 1.8;
controls.maxPolarAngle = controls.minPolarAngle;
controls.minDistance = 20;
controls.maxDistance = 20;
controls.minZoom = 1;
controls.maxZoom = 1;

controls.autoRotate = true;
controls.autoRotateSpeed = 2.0;

// Hard-lock user input
controls.enabled = false;

controls.target.set(0, 5, 0);
controls.update();

const snowGroundUniforms = {
  uCameraPos: { value: camera.position },
  uTime: { value: 0 },
};

const groundGeo = new THREE.CircleGeometry(120, 64);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0xcbd7e6, // Crisp snow base color
  roughness: 0.85,
  metalness: 0.05,
});

scene.fog = new THREE.FogExp2(0x050814, 0.014);

groundMat.onBeforeCompile = (shader) => {
  shader.uniforms.uCameraPos = snowGroundUniforms.uCameraPos;
  shader.uniforms.uTime = snowGroundUniforms.uTime;

  // Pass world position from vertex shader to fragment shader
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
       varying vec3 vSnowWorldPos;`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       vSnowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
    );

  // Add view-dependent ice crystal glints concentrated near the center star
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
       uniform vec3 uCameraPos;
       uniform float uTime;
       varying vec3 vSnowWorldPos;

       float snowHash(vec2 p) {
         return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
       }`,
    );
};

const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const nativityGroup = new THREE.Group();
scene.add(nativityGroup);

const woodMat = new THREE.MeshStandardMaterial({
  color: 0x5c3a21,
  roughness: 0.9,
});
const hayMat = new THREE.MeshStandardMaterial({
  color: 0xe3b857,
  roughness: 1.0,
});

// Helper to create shadow-casting boxes
function createBox(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 4 Corner Posts
const postH = 3.2;
nativityGroup.add(createBox(0.25, postH, 0.25, woodMat, -2.2, postH / 2, -1.5));
nativityGroup.add(createBox(0.25, postH, 0.25, woodMat, 2.2, postH / 2, -1.5));
nativityGroup.add(
  createBox(0.25, postH + 0.6, 0.25, woodMat, -2.2, (postH + 0.6) / 2, 1.5),
);
nativityGroup.add(
  createBox(0.25, postH + 0.6, 0.25, woodMat, 2.2, (postH + 0.6) / 2, 1.5),
);

// Slanted Roof Planks
const roof = createBox(5.2, 0.18, 3.8, woodMat, 0, 3.65, 0, -0.18, 0, 0);
nativityGroup.add(roof);

// Hay Bed & Wooden Manger in the center
nativityGroup.add(createBox(1.8, 0.12, 1.4, hayMat, 0, 0.06, 0.2)); // Straw floor
nativityGroup.add(createBox(0.9, 0.45, 0.55, woodMat, 0, 0.3, 0.2)); // Manger crib
nativityGroup.add(createBox(0.8, 0.15, 0.45, hayMat, 0, 0.52, 0.2)); // Hay inside crib

const mangerLight = new THREE.PointLight(0xffb84d, 3.5, 15);
mangerLight.position.set(0, 0.8, 0.2);
mangerLight.castShadow = true;
scene.add(mangerLight);

const canvas = document.createElement('canvas');
canvas.width = 128;
canvas.height = 128;
const ctx = canvas.getContext('2d');
const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
gradient.addColorStop(0, 'rgba(255, 220, 130, 0.8)');
gradient.addColorStop(0.4, 'rgba(255, 170, 50, 0.25)');
gradient.addColorStop(1, 'rgba(255, 170, 50, 0)');
ctx.fillStyle = gradient;
ctx.fillRect(0, 0, 128, 128);

const haloTexture = new THREE.CanvasTexture(canvas);
const haloMat = new THREE.SpriteMaterial({
  map: haloTexture,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  transparent: true
});
const haloSprite = new THREE.Sprite(haloMat);
haloSprite.scale.set(4, 4, 1);
mangerLight.add(haloSprite);


function makePerson(x, z, height, robeColor, headColor = 0xf1c27d) {
  const person = new THREE.Group();

  const robe = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, height, 12),
    new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.8 }),
  );
  robe.position.y = height / 2;
  robe.castShadow = true;
  robe.receiveShadow = true;
  person.add(robe);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 12),
    new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.7 }),
  );
  head.position.y = height + 0.15;
  head.castShadow = true;
  person.add(head);

  person.position.set(x, 0, z);
  nativityGroup.add(person);
  return person;
}

// Mary (Blue robe, kneeling/shorter) & Joseph (Brown/ochre robe, standing)
makePerson(-0.85, 0.2, 1.25, 0x2b5b84);
makePerson(0.9, 0.15, 1.55, 0x7a4b2a);

// Baby Jesus wrapped in white cloth inside the manger
const baby = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.11, 0.28, 6, 8),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
);
baby.rotation.z = Math.PI / 2;
baby.position.set(0, 0.62, 0.2);
nativityGroup.add(baby);

// Simple Sheep outside the stable
function makeSheep(x, z) {
  const sheep = new THREE.Group();
  const woolMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    roughness: 0.9,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), woolMat);
  body.scale.set(1.3, 0.9, 0.85);
  body.position.y = 0.42;
  body.castShadow = true;
  sheep.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x333333 }),
  );
  head.position.set(0.4, 0.55, 0);
  sheep.add(head);

  sheep.position.set(x, 0, z);
  sheep.rotation.y = Math.random() * Math.PI * 2;
  nativityGroup.add(sheep);
}

makeSheep(-2.8, 1.8);
makeSheep(2.6, 2.1);
makeSheep(-3.2, -0.5);

const color = 0xffffff;
const intensity = 5;
const width = 5;
const height = 5;
const light = new THREE.RectAreaLight(color, intensity, width, height);
light.position.set(0, 15, 0);
light.rotation.x = THREE.MathUtils.degToRad(-90);
RectAreaLightUniformsLib.init();
scene.add(light);

const starLight = new THREE.PointLight(0xffffff, 50, 2048); // color, intensity, max distance
starLight.position.set(0, 15, 0);

starLight.castShadow = true;
starLight.shadow.mapSize.set(2048, 2048); // High res so distant tree shadows stay crisp
starLight.shadow.camera.near = 0.5;
starLight.shadow.camera.far = 2048;

starLight.shadow.bias = -0.0002;
starLight.shadow.normalBias = 0.02;

scene.add(starLight);

const bulb = new THREE.Mesh(
  new THREE.SphereGeometry(0.25, 16, 16),
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2.0,
  }),
);

const pointLight = new THREE.PointLight("rgb(255, 255, 255)", 8, 25);
pointLight.castShadow = true;
bulb.add(pointLight);
bulb.position.set(0, 15, 0);
scene.add(bulb);

// Position your PointLight & Star above the stable
const starPos = new THREE.Vector3(0, 10, 0);
pointLight.position.copy(starPos);
pointLight.color.setHex(0xffe49e); // Warm golden starlight
pointLight.intensity = 120;

// Add glowing star rays around your existing `bulb`
bulb.position.copy(starPos);
bulb.material.color.setHex(0xfff3b0);

const rayMat = new THREE.MeshBasicMaterial({ color: 0xffe885 });
const verticalRay = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.18, 0),
  rayMat,
);
verticalRay.scale.set(0.4, 5.5, 0.4);
bulb.add(verticalRay);

const horizontalRay = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.18, 0),
  rayMat,
);
horizontalRay.scale.set(4.5, 0.4, 0.4);
bulb.add(horizontalRay);

// Shared custom depth material for accurate shadows on transparent meshes
const sharedDepthMaterial = new THREE.MeshDepthMaterial({
  depthPacking: THREE.RGBADepthPacking,
});

// Helper to apply your camera-clip backface transparency to any material
function applyCameraClipTransparency(material) {
  material.side = THREE.DoubleSide;
  material.transparent = true;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
      #include <dithering_fragment>
      if (!gl_FrontFacing) {
        gl_FragColor.a *= 0.3;
      }
      `,
    );
  };
  return material;
}

// Helper to slightly roughen cone vertices so trees don't look overly geometric
function makeOrganicConeGeometry(radius, height, radialSegments, heightSegments = 3) {
  const geo = new THREE.ConeGeometry(radius, height, radialSegments, heightSegments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Keep the very tip sharp, subtly displace lower skirt vertices
    if (y < height * 0.45) {
      const wobble = 0.88 + Math.sin(i * 12.9898) * 0.12;
      pos.setX(i, pos.getX(i) * wobble);
      pos.setZ(i, pos.getZ(i) * wobble);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

const trunkRadius = 0.4;
const trunkHeight = 2;
const trunkRadialSegments = 10;
const trunkGeometry = new THREE.CylinderGeometry(
  trunkRadius * 0.55, // Tapered top
  trunkRadius * 1.15, // Wider root base
  trunkHeight,
  trunkRadialSegments,
);

const trunkMaterial = applyCameraClipTransparency(
  new THREE.MeshStandardMaterial({
    color: 0x4a3219, // Richer bark brown
    roughness: 0.9,
    flatShading: true,
  }),
);

const topRadius = trunkRadius * 4.5;
const topHeight = trunkHeight * 2.2;
const topSegments = 10;

const tierConfigs = [
  {
    geo: makeOrganicConeGeometry(topRadius * 1.05, topHeight * 0.55, topSegments),
    yOffset: trunkHeight + topHeight * 0.22,
    rotY: 0,
  },
  {
    geo: makeOrganicConeGeometry(topRadius * 0.82, topHeight * 0.52, topSegments),
    yOffset: trunkHeight + topHeight * 0.48,
    rotY: 0.5,
  },
  {
    geo: makeOrganicConeGeometry(topRadius * 0.58, topHeight * 0.48, topSegments),
    yOffset: trunkHeight + topHeight * 0.74,
    rotY: 1.1,
  },
];

// Slight color variations for forest depth
const foliageMaterials = [0x1b4d24, 0x235e2d, 0x163f1d].map((hex) =>
  applyCameraClipTransparency(
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.8,
      flatShading: true,
    }),
  ),
);

const snowCapHeight = topHeight * 0.24;
const snowCapRadius = topRadius * 0.3;
const snowCapGeometry = makeOrganicConeGeometry(
  snowCapRadius,
  snowCapHeight,
  topSegments,
  2,
);
const snowCapMaterial = applyCameraClipTransparency(
  new THREE.MeshStandardMaterial({
    color: 0xeaf2fa,
    roughness: 0.85,
    flatShading: true,
  }),
);

// Helper for random range
function rand(min, max) {
  return min + Math.random() * (max - min);
}

function makeTree(x, z, widthScale = 1, heightScale = 1) {
  const root = new THREE.Object3D();

  // Trunk
  const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
  trunk.scale.set(widthScale, heightScale, widthScale);
  trunk.position.y = (trunkHeight * heightScale) / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunk.customDepthMaterial = sharedDepthMaterial;
  root.add(trunk);

  // Pick one pine shade per tree for subtle variety across the forest
  const treeMat = foliageMaterials[Math.floor(Math.random() * foliageMaterials.length)];

  tierConfigs.forEach((tier) => {
    const cone = new THREE.Mesh(tier.geo, treeMat);
    cone.scale.set(widthScale, heightScale, widthScale);
    cone.position.y = tier.yOffset * heightScale;
    cone.rotation.y = tier.rotY;
    cone.castShadow = true;
    cone.receiveShadow = true;
    cone.customDepthMaterial = sharedDepthMaterial;
    root.add(cone);
  });

  const topPeakY = (trunkHeight + topHeight * 0.74 + topHeight * 0.24) * heightScale;
  const snowCap = new THREE.Mesh(snowCapGeometry, snowCapMaterial);
  snowCap.scale.set(widthScale, heightScale, widthScale);
  snowCap.position.y = topPeakY - (snowCapHeight * heightScale) / 2 + 0.02;
  snowCap.rotation.y = 1.1; 
  snowCap.castShadow = true;
  snowCap.receiveShadow = true;
  snowCap.customDepthMaterial = sharedDepthMaterial;
  root.add(snowCap);

  // Randomize Y rotation & add a tiny natural lean
  root.rotation.y = rand(0, Math.PI * 2);
  root.rotation.z = rand(-0.04, 0.04);
  root.position.set(x, 0, z);

  scene.add(root);
  return root;
}

const treeCount = 80;
const forestBounds = 50;
const clearRadius = 10;

let placed = 0;
while (placed < treeCount) {
  const x = rand(-forestBounds, forestBounds);
  const z = rand(-forestBounds, forestBounds);

  const distanceFromCenter = Math.hypot(x, z);
  if (distanceFromCenter < clearRadius) {
    continue;
  }

  const widthScale = rand(0.7, 1.5);
  const heightScale = rand(0.7, 1.8);

  makeTree(x, z, widthScale, heightScale);
  placed++;
}

const angels = [];

function makeAngel(x, y, z, phaseOffset = 0) {
  const angel = new THREE.Group();

  // White flowing robe
  const robeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff4d2,
    emissiveIntensity: 0.25,
    roughness: 0.5,
  });
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 12), robeMat);
  robe.position.y = 0;
  angel.add(robe);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xf6d3a5, roughness: 0.6 }),
  );
  head.position.y = 0.72;
  angel.add(head);

  // Glowing golden halo
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.025, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xffdf73 }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.96;
  angel.add(halo);

  // Left & Right Wings
  const wingGeo = new THREE.ConeGeometry(0.28, 0.85, 4);
  const wingMat = new THREE.MeshBasicMaterial({
    color: 0xfffbe8,
    transparent: true,
    opacity: 0.85,
  });

  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(-0.34, 0.35, -0.1);
  leftWing.rotation.set(0.2, 0.3, Math.PI / 3);
  angel.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0.34, 0.35, -0.1);
  rightWing.rotation.set(0.2, -0.3, -Math.PI / 3);
  angel.add(rightWing);

  angel.position.set(x, y, z);
  angel.lookAt(0, 1.5, 0); // Face toward the manger below
  scene.add(angel);

  angels.push({
    mesh: angel,
    leftWing,
    rightWing,
    baseY: y,
    phase: phaseOffset,
  });
}

// Spawn 3 angels flanking the Star of Bethlehem above the stable
makeAngel(-3.2, 5.2, -1.2, 0.0);
makeAngel(3.2, 5.4, -1.0, 2.1);
makeAngel(0.0, 6.0, -3.5, 4.2);

const snowCount = 2500;
const snowPositions = new Float32Array(snowCount * 3);
const snowSpeeds = new Float32Array(snowCount);
const snowDrift = new Float32Array(snowCount);

for (let i = 0; i < snowCount; i++) {
  snowPositions[i * 3] = (Math.random() - 0.5) * 100; // x: -50 to 50
  snowPositions[i * 3 + 1] = Math.random() * 35; // y: 0 to 35
  snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 100; // z: -50 to 50

  snowSpeeds[i] = 1.5 + Math.random() * 2.5; // Fall speed
  snowDrift[i] = Math.random() * Math.PI * 2; // Horizontal sway phase
}

const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));

function createSnowflakeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  ctx.translate(32, 32);
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";

  // Draw 6 crystalline branches with tiny side needles
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);

    // Main spoke
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -26);
    ctx.stroke();

    // Side crystal branches
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(-6, -18);
    ctx.moveTo(0, -12);
    ctx.lineTo(6, -18);
    ctx.moveTo(0, -19);
    ctx.lineTo(-4, -24);
    ctx.moveTo(0, -19);
    ctx.lineTo(4, -24);
    ctx.stroke();

    ctx.restore();
  }

  // Soft center glow
  const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, 12);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(canvas);
}

const snowMat = new THREE.PointsMaterial({
  map: createSnowflakeTexture(),
  color: 0xffffff,
  size: 0.55, // Slightly larger so the 6-pointed snowflake shape reads clearly
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
  alphaTest: 0.05,
});

const snow = new THREE.Points(snowGeo, snowMat);
scene.add(snow);

const propSnowMat = new THREE.MeshStandardMaterial({
  color: 0xeaf2fa,
  roughness: 0.9,
});

// Snow blanket matching your slanted roof (y = 3.65, rx = -0.18)
const roofSnow = createBox(
  5.35,
  0.16,
  3.95,
  propSnowMat,
  0,
  3.81,
  0,
  -0.18,
  0,
  0,
);
nativityGroup.add(roofSnow);

// Soft snow drifts around the stable posts so they blend into the ground
function addSnowDrift(x, z, rx, rz) {
  const drift = new THREE.Mesh(
    new THREE.SphereGeometry(1, 14, 10),
    propSnowMat,
  );
  drift.scale.set(rx, 0.22, rz);
  drift.position.set(x, 0.02, z);
  drift.receiveShadow = true;
  nativityGroup.add(drift);
}

addSnowDrift(-2.2, -1.5, 1.1, 0.9);
addSnowDrift(2.2, -1.5, 1.2, 0.9);
addSnowDrift(-2.3, 1.5, 0.9, 0.8);
addSnowDrift(2.3, 1.5, 1.0, 0.8);

let lastTime = 0;

function animate(time) {
  requestAnimationFrame(animate);

  const seconds = time * 0.001;
  const delta = Math.min(seconds - lastTime, 0.1); // Safe frame delta in seconds
  lastTime = seconds;

  // Camera orbit
  const offset = camera.position.clone().sub(controls.target);
  offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.003);
  camera.position.copy(controls.target).add(offset);
  camera.lookAt(controls.target);

  // Inside animate(time), right after updating camera.position:
  snowGroundUniforms.uTime.value = seconds;
  snowGroundUniforms.uCameraPos.value.copy(camera.position);

  // Sky & clouds
  stars.rotation.y += 0.002;
  bulb.rotation.y += 0.003;
  pointLight.rotation.y += 0.003;

  starUniforms.uTime.value = seconds;
  cloudUniforms.uTime.value = seconds;

  // Star of Bethlehem pulse
  const speed = 1;
  const amplitude = 0.05;
  const targetRadius = 0.35 + amplitude * Math.sin(seconds * speed);
  bulb.scale.setScalar(targetRadius / 0.25);

  // Angels sine-wave bobbing & gentle wing flutter
  for (const a of angels) {
    a.mesh.position.y = a.baseY + Math.sin(seconds * 0.5 + a.phase) * 0.35;
    const flap = Math.sin(seconds * 4.5 + a.phase) * 0.12;
    a.leftWing.rotation.z = Math.PI / 3 + flap;
    a.rightWing.rotation.z = -Math.PI / 3 - flap;
  }

  // Falling snow update
  const posAttr = snow.geometry.attributes.position;
  for (let i = 0; i < snowCount; i++) {
    let y = posAttr.getY(i) - snowSpeeds[i] * delta;
    let x = posAttr.getX(i) + Math.sin(seconds + snowDrift[i]) * 0.4 * delta;

    if (y < 0) y = 35; // Reset snowflake to the top
    posAttr.setXY(i, x, y);
  }
  posAttr.needsUpdate = true;

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

const btn = document.getElementById("animateBtn");
const overlay = document.getElementById("trans");
btn.addEventListener(
  "click",
  () => {
    overlay.classList.add("animate");
    btn.disabled = true;
    overlay.addEventListener(
      "animationend",
      () => {
        overlay.remove();
      },
      { once: true }
    );
  },
  { once: true }
);