import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/**
 * Escena nocturna del guayacán: cielo violeta, cordilleras en capas y acentos
 * florales instanciados para enriquecer el GLB sin aumentar su peso.
 */

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`

const SKY_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uMoonDir;
  uniform vec3 uMoonColor;
  uniform float uTime;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uMid, smoothstep(-0.06, 0.4, h));
    col = mix(col, uTop, smoothstep(0.3, 0.82, h));
    col = mix(vec3(0.012, 0.012, 0.035), col, smoothstep(-0.3, 0.02, h));

    float horizonGlow = exp(-abs(h - 0.035) * 15.0);
    col += vec3(0.055, 0.025, 0.12) * horizonGlow;

    float ang = atan(d.x, d.z);
    float band = sin(h * 46.0 + sin(ang * 2.8 + uTime * 0.009) * 1.1 + sin(ang * 6.0) * 0.5);
    float clouds = smoothstep(0.58, 0.97, band)
      * smoothstep(0.035, 0.14, h) * (1.0 - smoothstep(0.2, 0.48, h));
    col = mix(col, vec3(0.27, 0.2, 0.43), clouds * 0.14);

    float moonDot = max(dot(d, normalize(uMoonDir)), 0.0);
    float moonHalo = pow(moonDot, 18.0) * 0.2 + pow(moonDot, 5.0) * 0.035;
    float moonDisc = smoothstep(cos(0.012), cos(0.006), moonDot);
    col += uMoonColor * moonHalo;
    col = mix(col, uMoonColor, moonDisc * 0.95);
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    col += (grain - 0.5) * 0.009;
    gl_FragColor = vec4(col, 1.0);
  }
`

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function terrainHeight(x, z) {
  const r = Math.hypot(x, z)
  const mound = 0.98 * Math.exp(-(r * r) / 28) - 0.58
  const rootRise = 0.2 * Math.exp(-((r - 2.2) ** 2) / 1.8)
  const dip = -smoothstep(7, 19, r) * 1.15
  const noise = 0.14 * Math.sin(x * 0.9 + 1.7) * Math.cos(z * 0.8 - 0.6) * smoothstep(1.2, 6, r)
  return mound + rootRise + dip + noise
}

function buildSky() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      uTop: { value: new THREE.Color('#050713') },
      uMid: { value: new THREE.Color('#11142f') },
      uHorizon: { value: new THREE.Color('#2b204b') },
      uMoonDir: { value: new THREE.Vector3(-0.45, 0.26, -0.86).normalize() },
      uMoonColor: { value: new THREE.Color('#e5e4ff') },
      uTime: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(70, 40, 28), mat)
  mesh.frustumCulled = false
  return { mesh, mat }
}

function buildStars(count = 360) {
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const palette = ['#dedcff', '#aaa9e8', '#f1caff'].map((color) => new THREE.Color(color))
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const y = 0.16 + Math.random() * 0.84
    const radius = Math.sqrt(Math.max(0, 1 - y * y)) * 64
    positions[i * 3] = Math.cos(angle) * radius
    positions[i * 3 + 1] = y * 64
    positions[i * 3 + 2] = Math.sin(angle) * radius
    palette[Math.floor(Math.random() * palette.length)].toArray(colors, i * 3)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const material = new THREE.PointsMaterial({
    size: 1.25,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    fog: false,
  })
  return new THREE.Points(geometry, material)
}

function buildHill() {
  const geometry = new THREE.PlaneGeometry(46, 46, 88, 88)
  const positions = geometry.attributes.position
  const colors = new Float32Array(positions.count * 3)
  const forest = new THREE.Color('#29243f')
  const edge = new THREE.Color('#111322')
  const soil = new THREE.Color('#30233e')
  const warmMoss = new THREE.Color('#725b9c')
  const color = new THREE.Color()

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = -positions.getY(i)
    const r = Math.hypot(x, z)
    positions.setZ(i, terrainHeight(x, z))

    color.copy(forest).lerp(edge, smoothstep(7, 19, r))
    color.lerp(soil, 0.8 * (1 - smoothstep(1.1, 4.8, r)))
    const patch = Math.max(0, Math.sin(x * 1.7 + 1.1) * Math.cos(z * 1.45 - 0.8))
      * (1 - smoothstep(2, 13, r))
    color.lerp(warmMoss, patch * 0.18)
    color.toArray(colors, i * 3)
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.98,
    metalness: 0,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

function buildGroundRocks(count = 46) {
  const geometry = new THREE.IcosahedronGeometry(1, 0)
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.98,
    flatShading: true,
  })
  const rocks = new THREE.InstancedMesh(geometry, material, count)
  rocks.instanceMatrix.setUsage(THREE.StaticDrawUsage)
  const palette = ['#3b3449', '#51435e', '#393b52', '#62506d', '#4b4056'].map((color) => new THREE.Color(color))
  const object = new THREE.Object3D()

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const radius = 1.8 + Math.random() * 5.8
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const sx = 0.07 + Math.random() * 0.22
    const sy = 0.045 + Math.random() * 0.13
    const sz = 0.08 + Math.random() * 0.24
    object.position.set(x, terrainHeight(x, z) + sy * 0.36, z)
    object.rotation.set(Math.random() * 0.4, Math.random() * Math.PI, Math.random() * 0.35)
    object.scale.set(sx, sy, sz)
    object.updateMatrix()
    rocks.setMatrixAt(i, object.matrix)
    rocks.setColorAt(i, palette[Math.floor(Math.random() * palette.length)])
  }
  rocks.instanceMatrix.needsUpdate = true
  rocks.instanceColor.needsUpdate = true
  return rocks
}

function buildGroundFlowers(count = 58) {
  const petalsPerFlower = 5
  const geometry = new THREE.SphereGeometry(1, 6, 4)
  const petalMesh = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#381632',
      emissiveIntensity: 0.42,
      roughness: 0.7,
    }),
    count * petalsPerFlower,
  )
  const centers = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: '#ffd16c',
      emissive: '#ff9c36',
      emissiveIntensity: 0.36,
      roughness: 0.7,
    }),
    count,
  )
  const palette = ['#ffc04c', '#f05cb2', '#bc70f3', '#f18b62'].map((color) => new THREE.Color(color))
  const object = new THREE.Object3D()
  let index = 0

  for (let flower = 0; flower < count; flower++) {
    const angle = Math.random() * Math.PI * 2
    const radius = 2.25 + Math.random() * 5.1
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const size = 0.72 + Math.random() * 0.72
    const color = palette[Math.floor(Math.random() * palette.length)]

    object.position.set(x, terrainHeight(x, z) + 0.02, z)
    object.scale.setScalar(0.026 * size)
    object.updateMatrix()
    centers.setMatrixAt(flower, object.matrix)

    for (let petal = 0; petal < petalsPerFlower; petal++) {
      const petalAngle = (petal / petalsPerFlower) * Math.PI * 2
      const petalX = x + Math.cos(petalAngle) * 0.052 * size
      const petalZ = z + Math.sin(petalAngle) * 0.052 * size
      object.position.set(petalX, terrainHeight(petalX, petalZ) + 0.012, petalZ)
      object.rotation.set(0, -petalAngle, 0)
      object.scale.set(0.05 * size, 0.014 * size, 0.028 * size)
      object.updateMatrix()
      petalMesh.setMatrixAt(index, object.matrix)
      petalMesh.setColorAt(index, color)
      index++
    }
  }
  petalMesh.instanceMatrix.needsUpdate = true
  centers.instanceMatrix.needsUpdate = true
  petalMesh.instanceColor.needsUpdate = true
  return new THREE.Group().add(petalMesh, centers)
}

function ridgeProfile(angle, phase) {
  const broad = Math.sin(angle * 2.6 + phase) * 0.22
  const middle = Math.sin(angle * 5.4 - phase * 1.5) * 0.13
  const fine = Math.cos(angle * 9.2 + phase * 0.8) * 0.065
  const summits = Math.pow(Math.max(0, Math.sin(angle * 7.1 + phase * 0.45)), 4) * 0.14
  return Math.min(0.98, Math.max(0.3, 0.58 + broad + middle + fine + summits))
}

function buildMountainRange({ innerRadius, peakRadius, outerRadius, height, baseY, phase, baseColor, peakColor }, angularSegments, radialSegments) {
  const positions = []
  const colors = []
  const indices = []
  const low = new THREE.Color(baseColor)
  const high = new THREE.Color(peakColor)
  const vertexColor = new THREE.Color()
  const peakT = (peakRadius - innerRadius) / (outerRadius - innerRadius)

  for (let aIndex = 0; aIndex <= angularSegments; aIndex++) {
    const angle = (aIndex / angularSegments) * Math.PI * 2
    const ridge = ridgeProfile(angle, phase)
    const ridgeHeight = height * ridge
    for (let rIndex = 0; rIndex <= radialSegments; rIndex++) {
      const t = rIndex / radialSegments
      const radius = THREE.MathUtils.lerp(innerRadius, outerRadius, t)
      const rise = smoothstep(0, peakT, t)
      const fall = 1 - smoothstep(peakT, 1, t)
      const profile = rise * fall
      const y = baseY + ridgeHeight * profile
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius)

      const altitude = Math.min(1, profile * ridge * 0.72)
      vertexColor.copy(low).lerp(high, altitude)
      vertexColor.multiplyScalar(0.9 + ridge * 0.1)
      vertexColor.toArray(colors, (aIndex * (radialSegments + 1) + rIndex) * 3)
    }
  }

  const row = radialSegments + 1
  for (let aIndex = 0; aIndex < angularSegments; aIndex++) {
    for (let rIndex = 0; rIndex < radialSegments; rIndex++) {
      const i = aIndex * row + rIndex
      const nextAngle = i + row
      // Orden de vértices hacia arriba para una iluminación natural.
      indices.push(i, nextAngle, i + 1, nextAngle, nextAngle + 1, i + 1)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    flatShading: false,
    emissive: '#17112f',
    emissiveIntensity: 0.18,
  }))
}

function buildMountains(compact) {
  const group = new THREE.Group()
  const angularSegments = compact ? 112 : 176
  const radialSegments = compact ? 8 : 12
  group.add(
    buildMountainRange({
      innerRadius: 14,
      peakRadius: 18.5,
      outerRadius: 24,
      height: 3.55,
      baseY: -2.05,
      phase: 0.7,
      baseColor: '#17182d',
      peakColor: '#39345b',
    }, angularSegments, radialSegments),
    buildMountainRange({
      innerRadius: 21,
      peakRadius: 28,
      outerRadius: 36,
      height: 4.6,
      baseY: -2.55,
      phase: 2.1,
      baseColor: '#15172c',
      peakColor: '#4c3d72',
    }, angularSegments, radialSegments),
    buildMountainRange({
      innerRadius: 32,
      peakRadius: 40,
      outerRadius: 52,
      height: 5.65,
      baseY: -3.1,
      phase: 4.2,
      baseColor: '#0c1022',
      peakColor: '#34365f',
    }, angularSegments, radialSegments),
  )
  return group
}

function buildLightPool() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 128)
  gradient.addColorStop(0, 'rgba(196, 174, 255, 0.34)')
  gradient.addColorStop(0.34, 'rgba(151, 115, 226, 0.19)')
  gradient.addColorStop(0.68, 'rgba(175, 88, 198, 0.07)')
  gradient.addColorStop(1, 'rgba(175, 88, 198, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)

  const texture = new THREE.CanvasTexture(canvas)
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    opacity: 0.42,
  })
  const geometry = new THREE.PlaneGeometry(11, 11, 32, 32)
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = -positions.getY(i)
    positions.setZ(i, terrainHeight(x, z) + 0.025)
  }
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

function buildFireflies(count = 100) {
  const base = new Float32Array(count * 3)
  const phase = new Float32Array(count)
  const colors = new Float32Array(count * 3)
  const palette = ['#d7c9ff', '#ff78d1', '#a991ff'].map((color) => new THREE.Color(color))

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const radius = 1.6 + Math.random() * 4.9
    base[i * 3] = Math.cos(angle) * radius
    base[i * 3 + 1] = 0.35 + Math.random() * 3.9
    base[i * 3 + 2] = Math.sin(angle) * radius
    phase[i] = Math.random() * Math.PI * 2
    const paletteIndex = Math.random() < 0.55 ? 0 : Math.random() < 0.72 ? 1 : 2
    palette[paletteIndex].toArray(colors, i * 3)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const material = new THREE.PointsMaterial({
    size: 0.075,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  return { points: new THREE.Points(geometry, material), base, phase, count }
}

function buildValleyLights(count = 120) {
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const palette = ['#c6b7ff', '#a890ed', '#f09add'].map((color) => new THREE.Color(color))

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const radius = 8.2 + Math.random() * 8.5
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    positions[i * 3] = x
    positions[i * 3 + 1] = terrainHeight(x, z) + 0.045 + Math.random() * 0.09
    positions[i * 3 + 2] = z
    const paletteIndex = Math.random() < 0.72 ? 0 : Math.random() < 0.8 ? 1 : 2
    palette[paletteIndex].toArray(colors, i * 3)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const material = new THREE.PointsMaterial({
    size: 0.09,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  return new THREE.Points(geometry, material)
}

function createPetalGeometry() {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(-0.08, 0.06, -0.13, 0.18, -0.035, 0.31)
  shape.bezierCurveTo(-0.005, 0.35, 0.005, 0.35, 0.035, 0.31)
  shape.bezierCurveTo(0.13, 0.18, 0.08, 0.06, 0, 0)
  return new THREE.ShapeGeometry(shape, 6)
}

function createPetalBreeze(count) {
  const x = new Float32Array(count)
  const y = new Float32Array(count)

  function update(index, screenX, screenY, breeze) {
    let targetX = 0
    let targetY = 0
    if (breeze.pointer?.active) {
      const dx = (screenX - breeze.pointer.x) * breeze.aspect
      const dy = screenY - breeze.pointer.y
      const distance = Math.sqrt(dx * dx + dy * dy)
      if (distance < 0.36) {
        const force = (1 - distance / 0.36) ** 2 * 0.22 / Math.max(0.035, distance)
        targetX = dx * force / breeze.aspect
        targetY = dy * force
      }
    }
    x[index] += (targetX - x[index]) * breeze.blend
    y[index] += (targetY - y[index]) * breeze.blend
  }

  return { x, y, update }
}

// From the mountain ridges to the low filaments on either side of the roots.
const VALLEY_MIST_BANKS = [
  { position: [-13, 1.9, -22], size: [17, 2.4], crop: [0.08, 0.77], opacity: 0.15, drift: [1.2, -0.3], speed: 0.047, phase: 0.7, lift: 0.13 },
  { position: [2, 1.42, -18], size: [14, 1.9], crop: [0.97, -0.72], opacity: 0.13, drift: [-0.9, 0.45], speed: 0.034, phase: 2.3, lift: 0.09 },
  { position: [14, 1.7, -20], size: [15, 2.7], crop: [0.36, 0.64], opacity: 0.17, drift: [-1.35, -0.35], speed: 0.039, phase: 4.1, lift: 0.16 },
  { position: [-8.1, 0.85, -8.8], size: [9.3, 2.1], crop: [0.02, 0.58], opacity: 0.29, drift: [0.83, 0.25], speed: 0.068, phase: 0.3, lift: 0.1 },
  { position: [0.5, 1.1, -11], size: [11.8, 2.5], crop: [0.88, -0.72], opacity: 0.31, drift: [-0.92, 0.12], speed: 0.052, phase: 3.6, lift: 0.17 },
  { position: [7.6, 0.98, -9.5], size: [8.7, 1.65], crop: [0.31, 0.61], opacity: 0.25, drift: [0.7, -0.48], speed: 0.058, phase: 1.8, lift: 0.07 },
  { position: [-3.9, 0.42, -3.8], size: [4.6, 0.88], crop: [0.13, 0.56], opacity: 0.17, drift: [0.38, 0.23], speed: 0.079, phase: 5.1, lift: 0.05, response: 0.42 },
  { position: [3.8, 0.48, -4.1], size: [5.7, 0.98], crop: [0.91, -0.54], opacity: 0.19, drift: [-0.58, -0.27], speed: 0.064, phase: 2.6, lift: 0.07, response: 0.28 },
]

function buildValleyMist(onAssetReady) {
  const count = VALLEY_MIST_BANKS.length
  const geometry = new THREE.PlaneGeometry()
  // The upper 39% of this texture window is transparent. Leave it outside the mesh.
  const visibleHeight = 0.61
  geometry.scale(1, visibleHeight, 1).translate(0, (visibleHeight - 1) / 2, 0)
  const uv = geometry.getAttribute('uv')
  for (let index = 0; index < uv.count; index++) uv.setY(index, uv.getY(index) * visibleHeight)
  const crops = new Float32Array(count * 2)
  const opacity = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)
  VALLEY_MIST_BANKS.forEach(({ crop }, index) => crops.set(crop, index * 2))
  geometry.setAttribute('mistCrop', new THREE.InstancedBufferAttribute(crops, 2))
  geometry.setAttribute('mistOpacity', opacity.setUsage(THREE.DynamicDrawUsage))

  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `
      attribute vec2 mistCrop;
      attribute float mistOpacity;
      varying vec2 vMistUv;
      varying float vMistOpacity;
      ${shader.vertexShader}
    `.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vMistUv = uv;
      vMistOpacity = mistOpacity;
      vMapUv = vec2(mistCrop.x + uv.x * mistCrop.y, 0.03 + uv.y * 0.48);
    `)
    shader.fragmentShader = `
      varying vec2 vMistUv;
      varying float vMistOpacity;
      ${shader.fragmentShader}
    `.replace('#include <map_fragment>', `
      #include <map_fragment>
      float edge = smoothstep(0.0, 0.16, vMistUv.x)
        * (1.0 - smoothstep(0.84, 1.0, vMistUv.x))
        * smoothstep(0.0, 0.08, vMistUv.y)
        * (1.0 - smoothstep(0.87, 1.0, vMistUv.y));
      diffuseColor.a *= vMistOpacity * edge;
    `)
  }

  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  material.map = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}fog/front.webp`, () => {
    mesh.visible = true
    onAssetReady?.()
  })
  material.map.colorSpace = THREE.SRGBColorSpace

  const instance = new THREE.Object3D()
  const view = new THREE.Vector3()
  const offsets = createPetalBreeze(count)
  const mistBreeze = { pointer: null, aspect: 1, blend: 1 }

  function update(time, camera, breeze, delta) {
    if (!mesh.visible) return
    const pointer = breeze.pointer
    mistBreeze.pointer = pointer?.active && performance.now() - pointer.movedAt < 180 ? pointer : null
    mistBreeze.aspect = breeze.aspect
    mistBreeze.blend = time ? 1 - Math.exp(-3.5 * delta) : 1
    instance.quaternion.copy(camera.quaternion)

    for (let index = 0; index < count; index++) {
      const bank = VALLEY_MIST_BANKS[index]
      const angle = time * bank.speed + bank.phase
      const drift = Math.sin(angle)
      const breath = Math.sin(angle * 0.73 + bank.phase)
      instance.position.set(
        bank.position[0] + bank.drift[0] * drift,
        bank.position[1] + bank.lift * Math.sin(angle * 1.27),
        bank.position[2] + bank.drift[1] * drift,
      )
      instance.scale.set(bank.size[0] * (1 + breath * 0.045), bank.size[1] * (1 + breath * 0.07), 1)

      if (bank.response) {
        view.copy(instance.position).applyMatrix4(camera.matrixWorldInverse)
        const halfHeight = -view.z * breeze.fovScale
        const halfWidth = halfHeight * breeze.aspect
        offsets.update(index, view.x / halfWidth, view.y / halfHeight, mistBreeze)
        instance.position.addScaledVector(breeze.right, offsets.x[index] * halfWidth * bank.response)
        instance.position.addScaledVector(breeze.up, offsets.y[index] * halfHeight * bank.response * 0.6)
      }

      opacity.setX(index, bank.opacity * (1 + breath * 0.14))
      instance.updateMatrix()
      mesh.setMatrixAt(index, instance.matrix)
    }
    opacity.needsUpdate = true
    mesh.instanceMatrix.needsUpdate = true
  }

  return { mesh, update }
}

function buildPetals(count = 54) {
  const geometry = createPetalGeometry()
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#59213e',
    emissiveIntensity: 0.34,
    roughness: 0.55,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  })
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false

  const baseX = new Float32Array(count)
  const baseY = new Float32Array(count)
  const baseZ = new Float32Array(count)
  const phase = new Float32Array(count)
  const speed = new Float32Array(count)
  const scale = new Float32Array(count)
  const tilt = new Float32Array(count)
  const palette = ['#ffc84d', '#ff62b4', '#d176ff', '#f75c7d'].map((color) => new THREE.Color(color))

  for (let i = 0; i < count; i++) {
    baseX[i] = (Math.random() * 2 - 1) * 6.4
    baseY[i] = 0.55 + Math.random() * 4.6
    baseZ[i] = (Math.random() * 2 - 1) * 5.6
    phase[i] = Math.random()
    speed[i] = 0.12 + Math.random() * 0.11
    scale[i] = 0.38 + Math.random() * 0.78
    tilt[i] = (Math.random() * 2 - 1) * 0.55
    mesh.setColorAt(i, palette[Math.floor(Math.random() * palette.length)])
  }
  mesh.instanceColor.needsUpdate = true

  const object = new THREE.Object3D()
  const view = new THREE.Vector3()
  const breezeOffsets = createPetalBreeze(count)
  function update(time, camera, breeze) {
    for (let i = 0; i < count; i++) {
      const fall = (time * speed[i] + phase[i]) % 1
      object.position.set(
        baseX[i] + Math.sin(time * 0.42 + phase[i] * 8) * 0.55,
        0.45 + ((baseY[i] - 0.45 - fall * 3.5 + 7.0) % 4.8),
        baseZ[i] + Math.cos(time * 0.31 + phase[i] * 6) * 0.38,
      )
      if (breeze) {
        let depth = 0
        if (breeze.pointer?.active || Math.abs(breezeOffsets.x[i]) + Math.abs(breezeOffsets.y[i]) > 0.001) {
          view.copy(object.position).applyMatrix4(camera.matrixWorldInverse)
          depth = -view.z
        }
        const halfHeight = depth * breeze.fovScale
        const halfWidth = halfHeight * breeze.aspect
        breezeOffsets.update(i, depth > 0 ? view.x / halfWidth : 10, depth > 0 ? view.y / halfHeight : 10, breeze)
        if (depth > 0) {
          object.position.addScaledVector(breeze.right, breezeOffsets.x[i] * halfWidth)
          object.position.addScaledVector(breeze.up, breezeOffsets.y[i] * halfHeight)
        }
      }
      object.rotation.set(tilt[i] + Math.sin(time * 0.7 + phase[i] * 5) * 0.28, 0, phase[i] * Math.PI * 2 + time * 0.2)
      object.scale.setScalar(scale[i])
      object.updateMatrix()
      mesh.setMatrixAt(i, object.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  update(0)
  return { mesh, update }
}

function buildForegroundPetals(count = 8) {
  const mesh = new THREE.InstancedMesh(
    createPetalGeometry(),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false,
    }),
    count,
  )
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  const startX = new Float32Array(count)
  const startY = new Float32Array(count)
  const depth = new Float32Array(count)
  const speed = new Float32Array(count)
  const size = new Float32Array(count)
  const phase = new Float32Array(count)
  const spin = new Float32Array(count)
  const palette = ['#e1d4ff', '#f59bdf', '#ae9aff', '#ffe0b4'].map((color) => new THREE.Color(color))

  for (let i = 0; i < count; i++) {
    startX[i] = (Math.random() * 2 - 1) * 1.24
    startY[i] = (Math.random() * 2 - 1) * 2.45
    depth[i] = 1.85 + Math.random() * 1.45
    speed[i] = 0.24 + Math.random() * 0.24
    size[i] = 0.085 + Math.random() * 0.065
    phase[i] = Math.random() * Math.PI * 2
    spin[i] = (Math.random() * 2 - 1) * 0.8
    mesh.setColorAt(i, palette[Math.floor(Math.random() * palette.length)])
  }
  mesh.instanceColor.needsUpdate = true
  const forward = new THREE.Vector3()
  const localZ = new THREE.Vector3(0, 0, 1)
  const turn = new THREE.Quaternion()
  const instance = new THREE.Object3D()
  const breezeOffsets = createPetalBreeze(count)

  function update(time, camera, breeze) {
    forward.setFromMatrixColumn(camera.matrixWorld, 2).negate()

    for (let i = 0; i < count; i++) {
      const d = depth[i]
      const halfHeight = breeze.fovScale * d
      const halfWidth = halfHeight * camera.aspect
      const x = startX[i] + Math.sin(time * 0.46 + phase[i]) * 0.11
      const y = (((startY[i] - time * speed[i] + 2.55) % 5.1) + 5.1) % 5.1 - 2.55
      breezeOffsets.update(i, x, y, breeze)
      instance.position.copy(camera.position)
        .addScaledVector(forward, d)
        .addScaledVector(breeze.right, (x + breezeOffsets.x[i]) * halfWidth)
        .addScaledVector(breeze.up, (y + breezeOffsets.y[i]) * halfHeight)

      instance.quaternion.copy(camera.quaternion)
      turn.setFromAxisAngle(localZ, time * spin[i] + phase[i])
      instance.quaternion.multiply(turn)
      instance.scale.setScalar(size[i])
      instance.updateMatrix()
      mesh.setMatrixAt(i, instance.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  return { mesh, update }
}

const PROTAGONIST_FLOWER_SPECS = [
  {
    id: 'gxnova',
    position: [-0.53, 4.04, 0.48],
    petalColor: '#ffe4a0',
    emissiveColor: '#ffb752',
    coreColor: '#fff3b0',
  },
  {
    id: 'arami',
    position: [1.862, 2.614, 0.279],
    petalColor: '#ff70a6',
    emissiveColor: '#ff477e',
    coreColor: '#ffe5ec',
  },
  {
    id: 'laboratorios-interactivos',
    position: [1.295, 3.887, 0.035],
    petalColor: '#c77dff',
    emissiveColor: '#9d4edd',
    coreColor: '#f3d5ff',
  },
  {
    id: 'guardianes',
    position: [1.904, 3.387, 0.193],
    petalColor: '#72efdd',
    emissiveColor: '#48bfe3',
    coreColor: '#d8f3dc',
  },
  {
    id: 'cerebro-voz',
    position: [-0.548, 3.583, 0.86],
    petalColor: '#a9bcff',
    emissiveColor: '#6688f0',
    coreColor: '#e4edff',
  },
]

function buildProtagonistFlowers() {
  const group = new THREE.Group()
  group.name = 'ProtagonistFlowers'

  const sharedPetalGeo = createPetalGeometry()
  const sharedCoreGeo = new THREE.SphereGeometry(0.052, 10, 8)

  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = glowCanvas.height = 128
  const ctx = glowCanvas.getContext('2d')
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
  grad.addColorStop(0.32, 'rgba(255, 235, 255, 0.48)')
  grad.addColorStop(0.7, 'rgba(199, 181, 255, 0.12)')
  grad.addColorStop(1, 'rgba(199, 181, 255, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const sharedGlowTex = new THREE.CanvasTexture(glowCanvas)

  const accentLight = new THREE.PointLight('#ffd166', 0, 2.8, 1.8)
  group.add(accentLight)

  const nodes = PROTAGONIST_FLOWER_SPECS.map((spec, index) => {
    const flowerGroup = new THREE.Group()
    flowerGroup.position.set(spec.position[0], spec.position[1], spec.position[2])

    const blossom = new THREE.Group()
    const petalMat = new THREE.MeshStandardMaterial({
      color: spec.petalColor,
      emissive: spec.emissiveColor,
      emissiveIntensity: 0.72,
      roughness: 0.38,
      metalness: 0.05,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
    })

    const petalCount = 6
    for (let p = 0; p < petalCount; p++) {
      const angle = (p / petalCount) * Math.PI * 2
      const petal = new THREE.Mesh(sharedPetalGeo, petalMat)
      petal.rotation.z = angle
      petal.rotation.x = 0.42
      petal.scale.setScalar(0.56)
      blossom.add(petal)
    }

    const coreMat = new THREE.MeshStandardMaterial({
      color: spec.coreColor,
      emissive: spec.petalColor,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    })
    const core = new THREE.Mesh(sharedCoreGeo, coreMat)
    blossom.add(core)

    const haloMat = new THREE.SpriteMaterial({
      map: sharedGlowTex,
      color: spec.petalColor,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const halo = new THREE.Sprite(haloMat)
    halo.scale.setScalar(0.52)

    flowerGroup.add(blossom, halo)
    group.add(flowerGroup)

    return {
      index,
      id: spec.id,
      worldPos: new THREE.Vector3(spec.position[0], spec.position[1], spec.position[2]),
      color: new THREE.Color(spec.petalColor),
      flowerGroup,
      blossom,
      petalMat,
      coreMat,
      halo,
      haloMat,
      emphasis: 0,
    }
  })

  const projected = new THREE.Vector3()
  let stageBounds
  let stageScroll
  let stageWidth
  let stageHeight
  let previousStage

  async function loadGeometry(shouldAbort) {
    const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/guayacan-blossom.glb`)
    const source = gltf.scene.children[0]
    const geometry = !shouldAbort() && source?.isMesh ? source.geometry.clone() : null
    disposeObjectResources(gltf.scene)
    if (!geometry) return

    geometry.center()
    geometry.computeVertexNormals()
    geometry.scale(0.40, 0.40, 0.40)
    for (const node of nodes) {
      node.blossom.clear()
      node.coreMat.dispose()
      node.coreMat = null
      node.petalMat.transparent = false
      node.petalMat.needsUpdate = true
      node.blossom.add(new THREE.Mesh(geometry, node.petalMat))
    }
    sharedPetalGeo.dispose()
    sharedCoreGeo.dispose()
  }

  function update(time, camera, interaction = null) {
    const activeIndex = interaction?.activeIndex ?? 0
    const hoveredIndex = interaction?.hoveredIndex ?? -1
    const stageEl = interaction?.stageEl ?? null
    const height = window.innerHeight
    const width = height * camera.aspect
    const scroll = window.scrollY
    const showMarkers = stageEl && width > 900 && interaction.enabled
    if (showMarkers && (stageEl !== previousStage || scroll !== stageScroll || width !== stageWidth || height !== stageHeight)) {
      stageBounds = stageEl.getBoundingClientRect()
      previousStage = stageEl
      stageScroll = scroll
      stageWidth = width
      stageHeight = height
    }

    let lightTargetNode = null

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const isHovered = hoveredIndex === i
      const isSelected = activeIndex === i
      const isDimmed = hoveredIndex >= 0 ? !isHovered : !isSelected
      const targetEmphasis = isHovered ? 1.0 : isSelected ? 0.74 : 0.19
      node.emphasis += (targetEmphasis - node.emphasis) * (time ? 0.14 : 1)

      const pulse = time > 0 ? Math.sin(time * 2.1 + i * 1.4) * (isDimmed ? 0.02 : 0.055) : 0
      const scale = 0.78 + node.emphasis * 0.54 + pulse
      node.blossom.scale.setScalar(scale)
      node.blossom.lookAt(camera.position)

      node.petalMat.emissiveIntensity = 0.26 + node.emphasis * 1.48
      node.petalMat.opacity = 0.68 + node.emphasis * 0.3
      if (node.coreMat) node.coreMat.emissiveIntensity = 0.42 + node.emphasis * 1.75
      node.halo.scale.setScalar(0.32 + node.emphasis * 0.6 + pulse * 1.2)
      node.haloMat.opacity = 0.14 + node.emphasis * 0.72

      if (isHovered || (hoveredIndex === -1 && isSelected)) {
        lightTargetNode = node
      }

      const marker = showMarkers ? interaction.flowerNodes?.[i] : null
      if (marker && stageBounds) {
        projected.copy(node.worldPos).project(camera)
        const x = Math.round((projected.x + 1) * width / 2 - stageBounds.left)
        const y = Math.round((1 - projected.y) * height / 2 - stageBounds.top)
        if (node.marker !== marker || node.markerX !== x || node.markerY !== y) {
          node.marker = marker
          node.markerX = x
          node.markerY = y
          marker.style.setProperty('--projected-x', `${x}px`)
          marker.style.setProperty('--projected-y', `${y}px`)
        }
      }
    }

    if (lightTargetNode) {
      accentLight.position.lerp(lightTargetNode.worldPos, time ? 0.18 : 1)
      accentLight.color.lerp(lightTargetNode.color, time ? 0.22 : 1)
      const targetIntensity = hoveredIndex >= 0 ? 3.8 : 2.2
      accentLight.intensity += (targetIntensity - accentLight.intensity) * (time ? 0.16 : 1)
    } else {
      accentLight.intensity *= time ? 0.88 : 0
    }
  }

  return { group, update, loadGeometry }
}

const TEXTURE_MAP_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'lightMap',
  'specularMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'anisotropyMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'envMap',
]

export function disposeObjectResources(rootObject) {
  if (!rootObject) return
  const disposableObjects = new Set()
  const geometries = new Set()
  const materials = new Set()
  const textures = new Set()

  rootObject.traverse((object) => {
    if (object !== rootObject && typeof object.dispose === 'function') {
      disposableObjects.add(object)
    } else if (object === rootObject && !object.isScene && typeof object.dispose === 'function') {
      disposableObjects.add(object)
    }
    if (object.geometry) {
      geometries.add(object.geometry)
    }
    if (!object.material) return
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of objectMaterials) {
      if (!material) continue
      materials.add(material)
      for (const key of TEXTURE_MAP_KEYS) {
        const tex = material[key]
        if (tex && tex.isTexture) {
          textures.add(tex)
        }
      }
      if (material.uniforms) {
        for (const uniform of Object.values(material.uniforms)) {
          if (uniform?.value?.isTexture) {
            textures.add(uniform.value)
          }
        }
      }
    }
  })

  for (const object of disposableObjects) {
    object.dispose()
  }
  for (const texture of textures) {
    texture.dispose()
  }
  for (const material of materials) {
    material.dispose()
  }
  for (const geometry of geometries) {
    geometry.dispose()
  }
}

export function createBaseScene(canvas, showForegroundPetals = false, onAssetReady) {
  const isSmallScreen = window.matchMedia?.('(max-width: 700px)').matches ?? false
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog('#151428', 30, 78)

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 180)
  camera.position.set(5.4, 2.5, 7.4)

  const ambient = new THREE.HemisphereLight('#c5b9ff', '#191426', 0.78)
  const moonlight = new THREE.DirectionalLight('#c8caff', 1.15)
  moonlight.position.set(-9, 10, -18)
  const violetRim = new THREE.DirectionalLight('#a875ff', 0.82)
  violetRim.position.set(-6, 5, -7)
  const pinkFill = new THREE.DirectionalLight('#e283d2', 0.34)
  pinkFill.position.set(7, 2.5, 4)
  const bloomLight = new THREE.PointLight('#c76cff', 6, 9, 2)
  bloomLight.position.set(1.1, 3.1, -0.6)
  scene.add(ambient, moonlight, violetRim, pinkFill, bloomLight)

  const { mesh: sky, mat: skyMaterial } = buildSky()
  const stars = buildStars(isSmallScreen ? 260 : 440)
  const hill = buildHill()
  const rocks = buildGroundRocks(isSmallScreen ? 30 : 46)
  const groundFlowers = buildGroundFlowers(isSmallScreen ? 36 : 58)
  const mountains = buildMountains(isSmallScreen)
  const pool = buildLightPool()
  const fire = buildFireflies(isSmallScreen ? 64 : 100)
  const valleyLights = buildValleyLights(isSmallScreen ? 72 : 120)
  const valleyMist = buildValleyMist(onAssetReady)
  const petals = buildPetals(isSmallScreen ? 30 : 54)
  const protagonistFlowers = buildProtagonistFlowers()
  const foregroundPetals = showForegroundPetals
    ? buildForegroundPetals(isSmallScreen ? 5 : 8)
    : null
  scene.add(
    sky,
    stars,
    hill,
    mountains,
    pool,
    rocks,
    groundFlowers,
    fire.points,
    valleyLights,
    valleyMist.mesh,
    petals.mesh,
    protagonistFlowers.group,
  )
  if (foregroundPetals) scene.add(foregroundPetals.mesh)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.target.set(0, 2.0, 0)
  controls.minDistance = 3
  controls.maxDistance = 14
  controls.maxPolarAngle = Math.PI * 0.495
  controls.enablePan = false
  controls.autoRotate = false

  let lastWidth = 0
  let lastHeight = 0

  function resize(width, height) {
    if (width === lastWidth && height === lastHeight) return false
    lastWidth = width
    lastHeight = height
    const compact = width <= 700
    const pixelBudget = compact ? 520000 : 1600000
    const pixelRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.1 : 1.35, Math.sqrt(pixelBudget / (width * height)))
    renderer.setDrawingBufferSize(width, height, pixelRatio)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    return true
  }

  const breeze = { right: new THREE.Vector3(), up: new THREE.Vector3(), pointer: null, aspect: 1, blend: 1, fovScale: Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) }

  function tick(time, flowerInteraction = null, pointer = null, delta = 0) {
    skyMaterial.uniforms.uTime.value = time
    const positions = fire.points.geometry.attributes.position
    for (let i = 0; i < fire.count; i++) {
      positions.array[i * 3] = fire.base[i * 3] + Math.sin(time * 0.23 + fire.phase[i] * 1.7) * 0.28
      positions.array[i * 3 + 1] = fire.base[i * 3 + 1] + Math.sin(time * 0.7 + fire.phase[i]) * 0.22
    }
    positions.needsUpdate = true
    camera.updateMatrixWorld()
    breeze.pointer = pointer
    breeze.aspect = camera.aspect
    breeze.blend = time ? 1 - Math.exp(-9 * Math.min(0.05, Math.max(0, delta))) : 1
    breeze.right.setFromMatrixColumn(camera.matrixWorld, 0)
    breeze.up.setFromMatrixColumn(camera.matrixWorld, 1)
    valleyMist.update(time, camera, breeze, delta)
    petals.update(time, camera, breeze)
    protagonistFlowers.update(time, camera, flowerInteraction)
    foregroundPetals?.update(time, camera, breeze)
    pool.material.opacity = 0.38 + 0.06 * Math.sin(time * 0.72)
  }

  let isDisposed = false
  protagonistFlowers.loadGeometry(() => isDisposed).then(onAssetReady).catch(() => {
    // Las flores de geometría local siguen visibles si el archivo no carga.
  })

  function dispose() {
    if (isDisposed) return
    isDisposed = true
    controls.dispose()
    disposeObjectResources(scene)
    scene.clear()
    renderer.renderLists?.dispose?.()
    renderer.dispose()
  }

  return {
    renderer,
    scene,
    camera,
    controls,
    resize,
    tick,
    dispose,
  }
}
