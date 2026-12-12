import { AdditiveBlending, Color, ShaderMaterial } from 'three'

const vertexShader = `
  varying vec2 positionOnSurface;
  void main() {
    positionOnSurface = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = `
  varying vec2 positionOnSurface;
  uniform vec3 left;
  uniform vec3 right;
  uniform float phase;
  uniform float level;
  uniform float motion;
  uniform float overhead;

  void main() {
    vec2 p = positionOnSurface;
    float outside = abs(p.x - .5);
    float aisle = exp(-54.0 * abs(outside - .03)) + .57 * exp(-33.0 * abs(outside - .3));
    float beams = exp(-21.0 * abs(outside - .39)) + .60 * exp(-18.0 * abs(outside - .21));
    float pulse = .74 + .26 * (1.0 - motion + motion * cos(15.0 * p.y - phase));
    float edges = smoothstep(.004, .09, p.y) * smoothstep(.004, .10, 1.0 - p.y);
    float glow = mix(aisle, beams, overhead) * pulse * edges;
    vec3 color = mix(left, right, smoothstep(.18, .82, p.x));
    gl_FragColor = vec4(color, level * glow);
    #include <colorspace_fragment>
  }
`

export function createRoomWash(overhead: boolean) {
  return new ShaderMaterial({
    uniforms: {
      left: { value: new Color() }, right: { value: new Color() },
      phase: { value: 0 }, level: { value: 0 }, motion: { value: 0 },
      overhead: { value: Number(overhead) },
    },
    vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  })
}
