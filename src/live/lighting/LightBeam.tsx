import { useEffect, useMemo } from 'react'
import { AdditiveBlending, CanvasTexture, Color, CylinderGeometry, MeshBasicMaterial, PlaneGeometry, ShaderMaterial } from 'three'

export function makeLightGeometry() {
  return {
    mount: new CylinderGeometry(0.255, 0.20, 0.29, 12),
    housing: new CylinderGeometry(0.21, 0.17, 0.46, 12),
    lens: new CylinderGeometry(0.159, 0.162, 0.027, 14),
    cone: new CylinderGeometry(1, 0.055, 1, 22, 1, true).translate(0, 0.5, 0),
    surface: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    metal: new MeshBasicMaterial({ color: 0x283144, toneMapped: false }),
  }
}

export function makeHalo() {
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
}

export function useBeamMaterial() {
  const material = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { lightColor: { value: new Color() }, density: { value: 0 } },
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
      uniform float density;
      varying vec2 beamUv;
      varying vec3 normalView;
      varying vec3 eye;
      void main() {
        float facing = pow(clamp(dot(normalize(normalView), normalize(eye)), 0.0, 1.0), 1.65);
        float fade = smoothstep(0.0, 0.12, beamUv.y) * (1.0 - smoothstep(0.31, 1.0, beamUv.y));
        gl_FragColor = vec4(lightColor, density * facing * fade);
      }
    `,
  }), [])
  useEffect(() => () => material.dispose(), [material])
  return material
}
