import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BackSide, Color, ShaderMaterial, Vector3 } from 'three'
import { COLORS, SUN_DIR } from '../config'

const sunDir = new Vector3(...SUN_DIR).normalize()

// Golden-hour sky: hazy warm horizon, soft blue-grey zenith, a blazing low sun,
// and drifting fbm clouds lit gold on the sun side.
export function Sky() {
  const material = useMemo(() => new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new Color(COLORS.zenith) },
      uHorizon: { value: new Color(COLORS.horizon) },
      uGlow: { value: new Color(COLORS.sunGlow) },
      uSun: { value: sunDir },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uGlow, uSun;
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
      }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        float sd = max(dot(d, uSun), 0.0);
        vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.6, y));
        col = mix(col, uGlow, pow(sd, 5.0) * 0.75);

        // clouds projected on a high dome
        if (y > -0.02) {
          vec2 uv = d.xz / (y + 0.14) * 0.75 + vec2(uTime * 0.006, uTime * 0.0025);
          float n = fbm(uv * 1.3);
          float cover = smoothstep(0.5, 0.8, n) * smoothstep(-0.01, 0.2, y);
          float toward = fbm(uv * 1.3 + uSun.xz * 0.12);
          float lit = clamp((n - toward) * 4.0 + 0.55, 0.0, 1.0);
          vec3 shade = mix(vec3(0.52, 0.47, 0.47), vec3(0.85, 0.62, 0.38), pow(sd, 2.5));
          vec3 light = mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.86, 0.55), pow(sd, 1.5));
          vec3 cc = mix(shade, light, lit) * (1.0 + pow(sd, 10.0) * 2.2);
          col = mix(col, cc, cover * 0.85);
        }
        // the sun itself + bloom-friendly glow
        col += vec3(1.0, 0.9, 0.7) * (pow(sd, 1400.0) * 40.0 + pow(sd, 90.0) * 2.2 + pow(sd, 12.0) * 0.45);
        // haze swallowing the horizon
        col = mix(col, uHorizon, smoothstep(0.1, -0.03, y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [])
  useFrame(({ clock }) => { material.uniforms.uTime.value = clock.elapsedTime })
  return (
    <mesh material={material} frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[480, 48, 24]} />
    </mesh>
  )
}
