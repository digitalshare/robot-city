import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { subscribe } from './world.js';

// All paved surfaces share one mirrored camera. Bake their outlines into its
// local XY plane so sidewalks, grass and water never pick up the reflection.
export function initWetRoads(scene, road) {
  let dirty = true;
  subscribe(() => {
    dirty = true;
  });
  const shader = {
    ...Reflector.ReflectorShader,
    uniforms: { ...Reflector.ReflectorShader.uniforms, wet: { value: 0 }, grain: { value: road.bumpMap } },
    vertexShader: `
 uniform mat4 textureMatrix;
 varying vec4 projected;
 varying vec2 pavement;
 varying float grazing;
 void main(){
   projected=textureMatrix*vec4(position,1.);
   pavement=position.xy;
   vec4 view=modelViewMatrix*vec4(position,1.);
   grazing=1.-abs(dot(normalize(view.xyz),normalMatrix*vec3(0.,0.,1.)));
   gl_Position=projectionMatrix*view;
 }`,
    fragmentShader: `
 uniform sampler2D tDiffuse;
 uniform sampler2D grain;
 uniform float wet;
 varying vec4 projected;
 varying vec2 pavement;
 varying float grazing;
 void main(){
   vec2 ripple=texture2D(grain,pavement*.26).rr-.5;
   ripple.y=texture2D(grain,pavement.yx*.45).r-.5;
   vec2 uv=projected.xy/projected.w+ripple*vec2(.004,.014);
   vec3 reflected=texture2D(tDiffuse,uv).rgb;
   float film=smoothstep(.18,.78,texture2D(grain,pavement*.014).r);
   gl_FragColor=vec4(reflected,wet*(.14+.56*grazing)*(.47+.53*film));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`,
  };
  const mirror = new Reflector(new THREE.BufferGeometry(), {
    textureWidth: 640,
    textureHeight: 384,
    multisample: 0,
    shader,
  });
  mirror.material.transparent = true;
  mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0.069;
  scene.add(mirror);
  function rebuild() {
    const positions = [];
    const p = new THREE.Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || o.material !== road) return;
      const { index, attributes } = o.geometry;
      for (let i = 0; i < (index || attributes.position).count; i++) {
        p.fromBufferAttribute(attributes.position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld);
        positions.push(p.x, -p.z, 0);
      }
    });
    mirror.geometry.dispose();
    mirror.geometry = new THREE.BufferGeometry();
    mirror.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    dirty = false;
  }
  return (wet, camera) => {
    const fade = 1 - THREE.MathUtils.smoothstep(camera.position.y, 30, 85);
    mirror.visible = wet * fade > 0.035;
    if (!mirror.visible) return;
    if (dirty) rebuild();
    mirror.material.uniforms.wet.value = wet * fade;
  };
}
