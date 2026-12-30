// WebGL 2. Layer 0 is architecture, layer 1 is live activity. The normal
// one-pass render is used while orbiting, walking with a session or zooming.
import * as THREE from "./vendor/three/three.module.min.js";

export const LIVE = 1;

// Three normally applies tone mapping only to the screen. Apply the same
// transfer to lit geometry in the cached sRGB target. Canvas art stays unlit.
export function matchStudioExposure(shader, renderer) {
  if (!renderer.getRenderTarget()) return;
  shader.uniforms.toneMappingExposure = { value: renderer.toneMappingExposure };
  shader.fragmentShader =
    "#include <tonemapping_pars_fragment>\n" +
    shader.fragmentShader.replace(
      "#include <tonemapping_fragment>",
      "gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);",
    );
}

export function createStudioPass(renderer, scene, camera, resources) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1),
    colorSpace: THREE.SRGBColorSpace,
    samples: Math.min(renderer.capabilities.maxSamples, 4),
  });
  // Restore depth as well as color. Chairs, hands and tablets still pass
  // behind counters and monitors. Glass is always composited in the live pass.
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { still: { value: target.texture }, depth: { value: target.depthTexture } },
      vertexShader: "void main(){gl_Position=vec4(position.xy,0.0,1.0);}",
      fragmentShader: `
      uniform sampler2D still;
      uniform sampler2D depth;
      void main(){
        ivec2 pixel = ivec2(gl_FragCoord.xy);
        gl_FragColor = linearToOutputTexel(texelFetch(still, pixel, 0));
        gl_FragDepth = texelFetch(depth, pixel, 0).r;
      }`,
      toneMapped: false,
      depthFunc: THREE.AlwaysDepth,
    }),
  );
  surface.frustumCulled = false;
  surface.renderOrder = -10000;
  surface.layers.set(LIVE);
  scene.add(surface);
  for (const item of [target, surface.geometry, surface.material]) resources.add(item);
  const previous = new THREE.Matrix4(),
    view = new THREE.Matrix4();
  let ready = false;
  return {
    invalidate() {
      ready = false;
    },
    render() {
      const { width, height } = renderer.domElement;
      camera.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      surface.visible = false;
      camera.layers.set(0);
      if (!view.equals(previous) || width !== target.width || height !== target.height) {
        previous.copy(view);
        target.setSize(width, height);
        ready = false;
        camera.layers.enable(LIVE);
      } else {
        if (!ready) {
          renderer.setRenderTarget(target);
          try {
            renderer.render(scene, camera);
          } finally {
            renderer.setRenderTarget(null);
          }
          ready = true;
        }
        camera.layers.set(LIVE);
        surface.visible = true;
      }
      renderer.render(scene, camera);
    },
  };
}

// Preserve the original joint hierarchy for IK, picking and disposal. Pack
// their current transforms into reusable buffers shared by all sessions.
export function createRigBatches(scene, material, resources) {
  const groups = new Map();
  const matrix = new THREE.Matrix4();
  function allocate(bucket, count) {
    const old = bucket.mesh;
    if (old) {
      scene.remove(old);
      resources.delete(old);
      old.dispose();
    }
    const mesh = new THREE.InstancedMesh(bucket.geometry, material, THREE.MathUtils.ceilPowerOfTwo(count));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.layers.set(LIVE);
    mesh.receiveShadow = true;
    scene.add(mesh);
    resources.add(mesh);
    bucket.mesh = mesh;
  }
  function register(root) {
    const parts = [];
    root.traverse((object) => {
      if (!object.isMesh) return;
      object.layers.set(LIVE);
      const { type, parameters: p } = object.geometry;
      if (!["BoxGeometry", "SphereGeometry", "CylinderGeometry"].includes(type)) return;
      if (!groups.has(type)) {
        const geometry =
          type === "BoxGeometry"
            ? new THREE.BoxGeometry()
            : type === "SphereGeometry"
              ? new THREE.SphereGeometry(1, 8, 6)
              : new THREE.CylinderGeometry(1, 1, 1, 12);
        resources.add(geometry);
        groups.set(type, { geometry, active: [] });
      }
      const bucket = groups.get(type);
      const size =
        type === "BoxGeometry"
          ? [p.width, p.height, p.depth]
          : type === "SphereGeometry"
            ? [p.radius, p.radius, p.radius]
            : [p.radiusTop, p.height, p.radiusTop];
      parts.push({ object, bucket, size });
      // Raycaster still uses the original meshes. No individual draw calls.
      object.visible = false;
    });
    return parts;
  }
  function append(parts) {
    for (const part of parts) part.bucket.active.push(part);
  }
  function flush() {
    for (const bucket of groups.values()) {
      const parts = bucket.active;
      if (!bucket.mesh || parts.length > bucket.mesh.instanceMatrix.count)
        allocate(bucket, Math.max(1, parts.length));
      const mesh = bucket.mesh;
      mesh.count = parts.length;
      for (let i = 0; i < parts.length; i++) {
        const { object, size } = parts[i];
        mesh.setMatrixAt(i, matrix.makeScale(...size).premultiply(object.matrixWorld));
        mesh.setColorAt(i, object.material.color);
      }
      if (parts.length) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
      parts.length = 0;
    }
  }
  return { register, append, flush };
}
