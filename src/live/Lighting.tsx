import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useStore } from 'zustand'
import { AdditiveBlending, CanvasTexture, Color, Quaternion, ShaderMaterial, Vector3, type Group } from 'three'
import { lighting, qualities, type Vec3 } from './configuration'
import { series } from './geometry'
import { liveStore } from './state'

const fixtures: { from: Vec3; to: Vec3; color: 'blue' | 'gold' | 'violet'; width: number }[] = [
  { from: [-9.3, 8.82, -12.1], to: [-5.2, 1.05, -6.7], color: 'blue', width: 1.64 },
  { from: [-6.76, 8.68, -8.3], to: [-2.1, 0.99, -4.3], color: 'blue', width: 1.18 },
  { from: [-3.9, 8.89, -9.2], to: [-0.7, 1.05, -10.4], color: 'gold', width: 1.02 },
  { from: [3.9, 8.89, -9.2], to: [0.7, 1.05, -10.4], color: 'gold', width: 1.02 },
  { from: [6.76, 8.68, -8.3], to: [2.1, 0.99, -4.3], color: 'violet', width: 1.18 },
  { from: [9.3, 8.82, -12.1], to: [5.2, 1.05, -6.7], color: 'violet', width: 1.64 },
]

function Fixture({ from, to, width, color, effects, halo }: { from: Vec3; to: Vec3; width: number; color: string; effects: boolean; halo: CanvasTexture }) {
  const beam = useMemo(() => {
    const direction = new Vector3(...to).sub(new Vector3(...from))
    const length = direction.length()
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize())
    const midpoint = new Vector3(...from).lerp(new Vector3(...to), 0.5)
    return { length, rotation, midpoint }
  }, [from, to])
  const material = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { lightColor: { value: new Color() } },
    vertexShader: `
      varying vec2 beamUv;
      varying vec3 normalView;
      varying vec3 eye;
      void main() {
        beamUv = uv;
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        normalView = normalize(normalMatrix * normal);
        eye = normalize(-viewPosition.xyz);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 lightColor;
      varying vec2 beamUv;
      varying vec3 normalView;
      varying vec3 eye;
      void main() {
        float facing = pow(clamp(dot(normalize(normalView), normalize(eye)), 0.0, 1.0), 1.8);
        float fade = smoothstep(0.0, 0.15, beamUv.y) * (1.0 - smoothstep(0.22, 1.0, beamUv.y));
        gl_FragColor = vec4(lightColor, facing * fade * 0.16);
      }
    `,
  }), [])
  useEffect(() => { material.uniforms.lightColor.value.set(color) }, [color, material])
  useEffect(() => () => material.dispose(), [material])

  return <group>
    <group position={from} quaternion={beam.rotation}>
      <mesh position={[0, -0.18, 0]}><cylinderGeometry args={[0.21, 0.17, 0.46, 12]} />
        <meshStandardMaterial color="#373c48" roughness={0.4} metalness={0.65} /></mesh>
      <mesh position={[0, 0.058, 0]}><cylinderGeometry args={[0.159, 0.162, 0.027, 16]} /><meshBasicMaterial color={color} /></mesh>
    </group>
    {effects && <sprite position={from} scale={[1.22, 1.22, 1]}>
      <spriteMaterial map={halo} color={color} transparent opacity={0.64} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </sprite>}
    {effects && <mesh position={beam.midpoint} quaternion={beam.rotation} material={material}>
      <cylinderGeometry args={[width, 0.08, beam.length, 24, 1, true]} />
    </mesh>}
  </group>
}

function Dust({ count }: { count: number }) {
  const points = useRef<Group>(null)
  const positions = useMemo(() => new Float32Array(series(count).flatMap(index => [
    Math.sin(index * 13.21) * 12, 1.7 + ((index * 53) % 101) / 14, -13.3 + ((index * 41) % 109) / 10,
  ])), [count])
  useFrame((_, delta) => { if (points.current) points.current.rotation.y += Math.min(delta, 0.05) * 0.02 })
  return <group ref={points}>
    <points>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#ffd7b1" size={0.028} transparent opacity={0.35} depthWrite={false} />
    </points>
  </group>
}

export function Lighting() {
  const show = useStore(liveStore, state => state.show)
  const preset = lighting[show.lighting]
  const quality = qualities[show.quality]
  const halo = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(255,255,255,0.92)')
    gradient.addColorStop(0.22, 'rgba(255,255,255,0.32)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)
    return new CanvasTexture(canvas)
  }, [])
  useEffect(() => () => halo.dispose(), [halo])
  return <>
    <hemisphereLight args={[preset.ambient, '#252335', preset.intensity + 1.15]} />
    <directionalLight position={[2, 6, 11]} color="#b8bfee" intensity={0.62 * preset.intensity} />
    <spotLight key={quality.shadowMap} position={[0, 8.95, -4.6]} color={preset.gold} intensity={148 * preset.intensity} distance={24}
      angle={0.84} penumbra={0.74} castShadow={quality.shadowMap > 0} shadow-mapSize={[quality.shadowMap || 512, quality.shadowMap || 512]}
      shadow-autoUpdate={false} shadow-needsUpdate={true} shadow-bias={-0.00028} shadow-normalBias={0.025} />
    <pointLight position={[-9, 4.8, -10]} color={preset.blue} intensity={110 * preset.intensity} distance={19} />
    <pointLight position={[9, 4.8, -10]} color={preset.violet} intensity={104 * preset.intensity} distance={19} />
    <pointLight position={[0, 6, 6]} color={preset.blue} intensity={88 * preset.intensity} distance={23} />
    {fixtures.map((fixture, index) => <Fixture key={index} {...fixture} halo={halo} effects={show.effects && quality.beams} color={preset[fixture.color]} />)}
    {show.effects && quality.particles > 0 && <Dust key={quality.particles} count={quality.particles} />}
  </>
}
