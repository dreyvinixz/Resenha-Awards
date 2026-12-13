import { useEffect, useMemo } from 'react'
import { AdditiveBlending, BoxGeometry, MeshStandardMaterial, PlaneGeometry, ShaderMaterial } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Batch, series, type Placement } from './geometry'
import type { LightingAccents } from './lighting/LightingController'
import { panoramaVertex, useStagePanorama } from './StagePanorama'

const levels = [8.12, 8.45, 8.72, 8.45, 7.98, 7.50, 7.08]
const columns = levels.flatMap((top, index) => {
  const x = 7.24 + index * .93
  const columnAngle = .12 + index * .053
  const depth = -15.37 + index * .28
  const bottom = index >= 2 && index <= 4 ? 4.76 : 1.07
  const rows = Math.ceil((top - bottom) / 1.15)
  const step = (top - bottom) / rows
  return series(rows).map(row => ({
    x, y: bottom + step * (row + .5), z: depth + ((row + index) % 3) * .105,
    angle: columnAngle + (row % 2 ? .13 : -.06),
    width: index % 3 === 0 ? .91 : .84, height: step - .062,
    tint: (index * 2 + row) % 4,
  }))
})

const crown = series(19).map(index => {
  const x = (index - 9) * .77
  const height = .45 + .45 * (1 - Math.abs(index - 9) / 9)
  return { x, y: 7.84 + height / 2, height, tilt: .13 * Math.sign(x), tint: index % 4 }
})

const blockColors = ['#61504a', '#93715a', '#c4a484', '#7e685b']
const sides = [-1, 1]
const trussPositions = [-7.0, -9.36, -11.68]
const ledFaces: Placement[] = [
  ...sides.flatMap(side => columns.map(column => {
    const yaw = -side * column.angle
    return {
      position: [side * column.x + Math.sin(yaw) * .243, column.y, column.z + Math.cos(yaw) * .243] as Placement['position'],
      rotation: [0, yaw, 0] as Placement['rotation'],
      scale: [column.width * .84, column.height * .83, 1] as Placement['scale'],
    }
  })),
  ...crown.map(({ x, y, height, tilt }): Placement =>
    ({ position: [x, y, -14.481], rotation: [0, 0, tilt], scale: [.59, height * .83, 1] })),
]
const facadeFragment = `
  varying vec2 materialUv;
  varying vec2 panoramaUv;
  uniform sampler2D panorama;
  uniform float outputLevel;
  uniform float artMix;
  void main() {
    vec3 color = texture2D(panorama, panoramaUv).rgb;
    float seam = smoothstep(.0, .055, min(materialUv.x, 1.0 - materialUv.x));
    gl_FragColor = vec4(color * outputLevel, artMix * mix(.55, 1.0, seam));
    #include <colorspace_fragment>
  }
`
const washVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const washFragment = `
  varying vec2 vUv;
  uniform vec3 left;
  uniform vec3 right;
  void main() {
    float sideFalloff = exp(-7.0 * abs(abs(vUv.x - .5) - .30));
    float breakUp = .4 + .6 * pow(abs(cos(vUv.x * 76.0)), 6.0);
    float depth = pow(1.0 - vUv.y, 2.4) * smoothstep(0.0, .12, vUv.y);
    gl_FragColor = vec4(mix(left, right, smoothstep(.23, .77, vUv.x)), .25 * depth * breakUp * sideFalloff);
  }
`

export function StageScenography({ lighting }: { lighting: LightingAccents }) {
  const uniforms = useStagePanorama()
  const facade = useMemo(() => ({
    geometry: new PlaneGeometry(1, 1),
    material: new ShaderMaterial({ uniforms, vertexShader: panoramaVertex, fragmentShader: facadeFragment, transparent: true, depthWrite: false, toneMapped: false }),
  }), [uniforms])
  useEffect(() => () => { facade.geometry.dispose(); facade.material.dispose() }, [facade])
  const kit = useMemo(() => ({
    facet: new RoundedBoxGeometry(1, 1, 1, 2, .067),
    rail: new BoxGeometry(1, 1, 1),
    finishes: blockColors.map(color => new MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: .15, metalness: .50, roughness: .44,
    })),
    structural: new MeshStandardMaterial({ color: '#292537', roughness: .44, metalness: .64 }),
    doorway: new MeshStandardMaterial({ color: '#130f1d', emissive: '#271729', emissiveIntensity: .22, roughness: .68 }),
  }), [])
  useEffect(() => () => {
    kit.finishes.forEach(material => material.dispose())
    for (const asset of [kit.facet, kit.rail, kit.structural, kit.doorway]) asset.dispose()
  }, [kit])
  const wash = useMemo(() => ({
    left: { value: lighting.arches[0][1].color },
    right: { value: lighting.arches[1][1].color },
  }), [lighting])

  return <group>
    <Batch geometry={facade.geometry} material={facade.material} placements={ledFaces} />
    <mesh position={[0, 1.053, -11.9]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[24, 6]} />
      <shaderMaterial uniforms={wash} vertexShader={washVertex} fragmentShader={washFragment}
        blending={AdditiveBlending} transparent depthWrite={false} />
    </mesh>
    <Batch geometry={kit.facet} material={kit.structural} placements={series(19).map(index => ({
      position: [(index - 9) * .73, 1.65, -14.98],
      rotation: [0, 0, index % 2 ? -.15 : .09],
      scale: [.30, .76 + .14 * Math.cos(index * .68), .38],
    }))} />
    {kit.finishes.map((material, tint) => {
      const modules: Placement[] = sides.flatMap(side =>
        columns.filter(column => column.tint === tint).map(column => ({
          position: [side * column.x, column.y, column.z],
          rotation: [0, -side * column.angle, 0],
          scale: [column.width, column.height, .48],
        })))
      return <Batch key={tint} geometry={kit.facet} material={material} placements={[
        ...modules,
        ...crown.filter(module => module.tint === tint).map(({ x, y, height, tilt }): Placement =>
          ({ position: [x, y, -14.72], rotation: [0, 0, tilt], scale: [.705, height, .47] })),
      ]} />
    })}
    {sides.map((side, lane) => <group key={side}>
      <Batch geometry={kit.rail} material={lighting.arches[lane][0]} placements={levels.map((top, index) => ({
        position: [side * (7.62 + index * .93), (top + (index >= 2 && index <= 4 ? 4.76 : 1.07)) / 2, -15.13 + index * .28],
        scale: [.023, top - (index >= 2 && index <= 4 ? 4.76 : 1.07) - .13, .025],
      }))} />
      <Batch geometry={kit.rail} material={kit.structural} placements={columns.filter((_, index) => index % 3 === 0).flatMap(column =>
        [-.22, .05, .31].map(offset => ({
          position: [side * (column.x + offset * column.width), column.y, column.z + .248],
          rotation: [0, -side * column.angle, 0],
          scale: [.018, column.height * .82, .018],
        })))} />
      <group position={[side * 10.2, 1.07, -13.84]} rotation={[0, -side * .10, 0]}>
        <Batch geometry={kit.facet} material={kit.doorway} placements={[
          { position: [0, 1.70, -.43], scale: [2.77, 3.38, .12] },
        ]} />
        <Batch geometry={kit.facet} material={kit.finishes[2]} placements={[
          { position: [-1.38, 1.71, .03], rotation: [0, 0, -.075], scale: [.30, 3.46, .53] },
          { position: [1.38, 1.71, .03], rotation: [0, 0, -.075], scale: [.30, 3.46, .53] },
          { position: [.13, 3.45, .03], scale: [3.02, .29, .53] },
        ]} />
        <Batch geometry={kit.rail} material={lighting.portals[lane]} placements={[
          { position: [-1.26, 1.68, .305], rotation: [0, 0, -.075], scale: [.045, 3.21, .035] },
          { position: [1.26, 1.68, .305], rotation: [0, 0, -.075], scale: [.045, 3.21, .035] },
          { position: [.13, 3.32, .305], scale: [2.58, .045, .035] },
        ]} />
      </group>
    </group>)}
    {trussPositions.map((z, tier) => <group key={z} position={[0, 8.76, z]}>
      <Batch geometry={kit.facet} material={kit.structural} placements={sides.map(side => ({
        position: [side * 3.0, -.105, 0], rotation: [0, 0, -side * .115], scale: [6.2 + tier * .65, .17, .30],
      }))} />
      <Batch geometry={kit.facet} material={lighting.rings[tier]} placements={sides.flatMap(side => series(10).map(index => ({
        position: [side * (.44 + index * (.54 + tier * .045)), -.21 - index * .062, .10],
        scale: [.28, .045, .12],
      })))} />
    </group>)}
  </group>
}
