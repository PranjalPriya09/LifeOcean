/**
 * SHIP 3D
 * A small, dependency-light Three.js scene: a procedurally built low-poly
 * ship (hull + masts + sails), colored and scaled by the current boat tier,
 * rotating slowly at the center of the Ship's Quarters page. No external
 * 3D model file is needed — every part is a primitive.
 */

const Ship3D = (() => {
  let renderer, scene, camera, shipGroup, raf, resizeObserver;

  function mount(canvas, tierIndex) {
    dispose();
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(3.4, 1.6, 3.8);
    camera.lookAt(0, 0.3, 0);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const ambient = new THREE.AmbientLight(0xfff2df, 0.65);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight(0xffd9a0, 1.1);
    sun.position.set(4, 5, 2);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x6fb8c9, 0.4);
    rim.position.set(-3, 2, -3);
    scene.add(rim);

    shipGroup = ShipBuilder.build(tierIndex);
    shipGroup.position.y = -0.2;
    scene.add(shipGroup);

    function resize() {
      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t0 = performance.now();
    function tick(now) {
      const dt = (now - t0) / 1000;
      if (!prefersReducedMotion) {
        shipGroup.rotation.y = dt * 0.35;
        shipGroup.position.y = -0.2 + Math.sin(dt * 0.9) * 0.05; // gentle rocking
        shipGroup.rotation.z = Math.sin(dt * 0.7) * 0.03;
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
  }

  function dispose() {
    if (raf) cancelAnimationFrame(raf);
    if (resizeObserver) resizeObserver.disconnect();
    if (renderer) renderer.dispose();
    renderer = scene = camera = shipGroup = null;
  }

  return { mount, dispose };
})();
