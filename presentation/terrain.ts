import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'
import {x, y} from '../engine/game.ts'
import {terrainTexture} from './textures.ts'
import {createWater} from './water.ts'
import {frame, land, props} from './scenery.ts'

/** Height of a plinth top: units stand here. */
export const STAND = .112
export const point = (p: number) => new T.Vector3(x(p) - 5, .06, 5.5 - y(p))
export const standing = (p: number) => point(p).setY(STAND)

const BACKGROUND = 0x0c1719
const DEFAULT_VIEW = new T.Vector3(0, 10.6, 13.3)

export function stage(canvas: HTMLCanvasElement, gallery: boolean) {
  const scene = new T.Scene()
  scene.background = new T.Color(BACKGROUND)
  const camera = new T.OrthographicCamera(-6, 6, 6.5, -6.5, .05, 120)
  const renderer = new T.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'})
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.info.autoReset = false
  const target = new T.WebGLRenderTarget(1, 1, {type: T.HalfFloatType, samples: 4})
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  // A single NaN/Inf pixel (e.g. a degenerate normal at a grazing angle) would be smeared
  // across the whole frame by the bloom blur, blanking the screen. Scrub before bloom.
  composer.addPass(new ShaderPass({
    uniforms: {tDiffuse: {value: null}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        bool bad = any(isnan(c.rgb)) || any(isinf(c.rgb));
        c.rgb = bad ? vec3(0.) : clamp(c.rgb, 0., 48.);
        gl_FragColor = vec4(c.rgb, 1.);
      }`,
  }))
  const bloom = new UnrealBloomPass(new T.Vector2(512, 512), .45, .45, 1.3)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const env = new RoomEnvironment()
  scene.environment = new T.PMREMGenerator(renderer).fromScene(env, .04).texture
  scene.environmentIntensity = .38
  env.dispose()

  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = 1.2; controls.minZoom = .68; controls.maxZoom = gallery ? 4 : 3.2
  controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = .12

  const sun = new T.DirectionalLight(0xffe0b5, 2.7)
  sun.position.set(-6.5, 9, 5.5); sun.castShadow = true
  const bounds = gallery ? 1.5 : 7.6
  Object.assign(sun.shadow.camera, {left: -bounds, right: bounds, top: bounds, bottom: -bounds, near: .1, far: 40})
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .02
  sun.shadow.mapSize.set(gallery ? 1024 : 2048, gallery ? 1024 : 2048)
  sun.shadow.radius = 3
  const sky = new T.HemisphereLight(0xc4dcff, 0x6d5a44, .95)
  const rim = new T.DirectionalLight(0x9cc8ff, .7)
  rim.position.set(6, 5, -8)
  scene.add(sun, sky, rim)

  let water: ReturnType<typeof createWater> | undefined
  const presets = [
    {sun: 0xffd6a6, power: 2.7, sky: 0xc4dcff, ground: 0x6d5a44, skyPower: .95, env: .38, rim: .7, bg: 0x0c1719, pos: [-6.5, 9, 5.5]},
    {sun: 0xfff4e6, power: 3.2, sky: 0xd6e8ff, ground: 0x7a6a52, skyPower: 1.2, env: .45, rim: .5, bg: 0x11201f, pos: [5, 11, 6]},
    {sun: 0x8fb4ff, power: 1.05, sky: 0x46679c, ground: 0x1a1d24, skyPower: .55, env: .2, rim: 1.1, bg: 0x060c12, pos: [-4, 10, -3]},
  ]
  function time(n: number) {
    const p = presets[n]
    sun.color.set(p.sun); sun.intensity = p.power; sun.position.set(p.pos[0], p.pos[1], p.pos[2])
    sky.color.set(p.sky); sky.groundColor.set(p.ground); sky.intensity = p.skyPower
    rim.intensity = p.rim; scene.environmentIntensity = p.env
    ;(scene.background as T.Color).set(p.bg)
    if (scene.fog) scene.fog.color.set(p.bg)
    water?.light(sun, sky)
  }

  let insetLeft = 0, insetRight = 0
  function reset(top = false) {
    controls.target.set(0, gallery ? .14 : 0, 0)
    if (gallery) camera.position.set(1.5, 1.15, 1.85)
    else if (top) camera.position.set(0, 18, .001)
    else camera.position.copy(DEFAULT_VIEW)
    camera.zoom = 1; camera.updateProjectionMatrix(); controls.update()
  }
  let lastFit = ''
  /** Fit the board between the side panels for the current viewing angle. */
  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const r = w / h
    const phi = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target)).phi
    const key = [w, h, phi.toFixed(3), insetLeft, insetRight].join()
    if (key === lastFit) return
    lastFit = key
    let d: number, shift = 0
    if (gallery) d = Math.max(.52, .62 / r)
    else {
      const usable = Math.max(.35, 1 - (insetLeft + insetRight) / w)
      const halfWidth = 6.35 / usable
      const halfHeight = 6.75 * Math.cos(phi) + .55 * Math.sin(phi) + .35
      d = Math.max(halfHeight * 1.06, halfWidth / r)
      shift = (insetLeft - insetRight) / w * d * r
    }
    Object.assign(camera, {top: d, bottom: -d, left: -d * r - shift, right: d * r - shift})
    camera.updateProjectionMatrix()
  }
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false); composer.setSize(w, h)
    bloom.resolution.set(w / 2, h / 2)
    lastFit = ''; fit()
  }
  function setPixelRatio(ratio: number) {
    renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio)
    size()
  }
  new ResizeObserver(size).observe(canvas)
  setPixelRatio(Math.min(devicePixelRatio, 1.5))
  reset()

  const offset = new T.Vector3()
  function render(shake: T.Vector3) {
    fit()
    offset.copy(shake)
    camera.position.add(offset)
    renderer.info.reset()
    composer.render()
    camera.position.sub(offset)
  }
  const result = {scene, renderer, controls, camera, reset, time, render, setPixelRatio, bloom,
    inset(left: number, right: number) { insetLeft = left; insetRight = right; lastFit = '' },
    tick: (_t: number) => {}}
  if (gallery) {
    scene.background = new T.Color(0x13211f)
    const base = new T.Mesh(new T.CylinderGeometry(.6, .63, .08, 96), new T.MeshStandardMaterial({color: 0x34403c, roughness: .6, metalness: .3}))
    base.position.y = -.043; base.receiveShadow = true; scene.add(base)
    const rimRing = new T.Mesh(new T.TorusGeometry(.6, .008, 8, 96).rotateX(Math.PI / 2), new T.MeshStandardMaterial({color: 0xd8a24c, metalness: .9, roughness: .3}))
    rimRing.position.y = -.003; scene.add(rimRing)
    const floor = new T.Mesh(new T.CircleGeometry(6, 64).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({color: 0x13211f, roughness: 1}))
    floor.position.y = -.09; floor.receiveShadow = true; scene.add(floor)
    return result
  }
  scene.fog = new T.Fog(BACKGROUND, 26, 48)
  frame(scene)
  land(scene, terrainTexture(renderer))
  water = createWater()
  scene.add(water.mesh)
  props(scene)
  time(0)
  const w = water
  result.tick = (t: number) => w.tick(t, camera)
  return result
}
