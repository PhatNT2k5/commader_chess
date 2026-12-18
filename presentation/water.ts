import * as T from 'three'
import {depthTexture} from './textures.ts'

/** Stylised animated water: shallow/deep tint, analytic waves, sun glint, shore foam and the board grid. */
export function createWater() {
  const uniforms = {
    time: {value: 0},
    depth: {value: depthTexture()},
    sunDir: {value: new T.Vector3(-.5, .8, .4).normalize()},
    sunColor: {value: new T.Color(1, .9, .75)},
    ambient: {value: new T.Color(.55, .68, .78)},
    viewDir: {value: new T.Vector3(0, -1, 0)},
    shallow: {value: new T.Color(0x4fb3b0)},
    deep: {value: new T.Color(0x0f4a5c)},
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */`
      uniform float time;
      varying vec3 vWorld;
      void main(){
        vec4 w = modelMatrix * vec4(position,1.);
        w.y += .006*sin(time*1.7 + w.x*4.1 + w.z*2.3) + .004*sin(time*2.3 - w.z*6.2);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float time;
      uniform sampler2D depth;
      uniform vec3 sunDir, sunColor, ambient, viewDir, shallow, deep;
      varying vec3 vWorld;
      vec2 wave(vec2 p, vec2 d, float f, float s, float a){
        float ph = dot(p,d)*f + time*s;
        return d * cos(ph) * f * a;
      }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vnoise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec2 p = vWorld.xz;
        vec2 uv = vec2((p.x+5.5)/11., 1.-(p.y+6.)/12.);
        vec4 info = texture2D(depth, uv);
        float d = info.r;
        vec2 g = wave(p, normalize(vec2(1.,.3)), 5.3, 1.4, .010)
               + wave(p, normalize(vec2(-.4,1.)), 8.7, -1.9, .006)
               + wave(p, normalize(vec2(.7,-.8)), 13., 2.2, .003);
        vec3 n = normalize(vec3(-g.x*1.3, 1., -g.y*1.3));
        vec3 col = mix(shallow, deep, smoothstep(0., .85, d));
        float caustic = vnoise(p*9. + vec2(time*.6, -time*.4)) * vnoise(p*13. - vec2(time*.5, time*.3));
        col += (1.-smoothstep(0.,.5,d)) * caustic * .25;
        float diff = max(dot(n, sunDir), 0.);
        col *= ambient*.75 + sunColor*diff*.45;
        vec3 v = -viewDir;
        float fres = pow(1. - max(dot(n, v), 0.), 4.);
        col = mix(col, ambient*.9, fres*.35);
        vec3 h = normalize(sunDir + v);
        col += sunColor * pow(max(dot(n,h),0.), 40.) * .12;
        float foamNoise = vnoise(p*14. + time*.8) * .6 + vnoise(p*31. - time) * .4;
        float edge = .06 + .035*sin(time*1.6 + p.x*3. + p.y*5.);
        float foam = smoothstep(edge, edge*.35, d) * smoothstep(.25, .55, foamNoise + .25);
        foam += smoothstep(.03, 0., abs(d - edge*1.9 - .02*sin(time*1.1 + p.y*7.))) * .45 * step(.4, foamNoise);
        col = mix(col, vec3(.92,.97,.95), clamp(foam,0.,1.));
        // board grid painted on the water (points at integer x, half-integer z)
        vec2 q = vec2(p.x, p.y + .5);
        vec2 cell = abs(fract(q + .5) - .5);
        vec2 aa = fwidth(q) * 1.2;
        float inside = step(-5.02, p.x) * step(p.x, 5.02) * step(-5.52, p.y) * step(p.y, 5.52);
        float line = (1. - smoothstep(.008, .008 + aa.x, cell.x)) * step(-5.52, p.y) * step(p.y, 5.52)
                   + (1. - smoothstep(.008, .008 + aa.y, cell.y)) * step(-5.02, p.x) * step(p.x, 5.02);
        float pin = 1. - smoothstep(.05, .05 + aa.x, length(cell));
        col = mix(col, vec3(.78,.9,.88), clamp(line*.1 + pin*inside*.22, 0., 1.));
        float alpha = mix(.55, .93, smoothstep(0., .5, d));
        alpha = max(alpha, foam*.9);
        gl_FragColor = vec4(col, alpha);
      }`,
  })
  const geometry = new T.PlaneGeometry(11, 12, 88, 96)
  geometry.rotateX(-Math.PI / 2)
  const mesh = new T.Mesh(geometry, material)
  mesh.position.y = 0
  mesh.renderOrder = 1
  return {
    mesh,
    tick(t: number, camera: T.Camera) {
      uniforms.time.value = t
      camera.getWorldDirection(uniforms.viewDir.value)
    },
    light(sun: T.DirectionalLight, sky: T.HemisphereLight) {
      uniforms.sunDir.value.copy(sun.position).normalize()
      uniforms.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity / 2.6)
      uniforms.ambient.value.copy(sky.color).multiplyScalar(sky.intensity * .8)
    },
  }
}
