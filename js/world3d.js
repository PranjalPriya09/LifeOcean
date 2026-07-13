/**
 * WORLD 3D
 * A full-screen, real-time WebGL ocean built with Three.js. This is the
 * entire "game" layer: shader-animated water, a third-person chase camera
 * that follows the player's actual ship, category-built islands, weather,
 * and a continuous sail animation (the boat is never teleported — it
 * always travels the distance between where it was and where the AI says
 * it's now headed). HTML above this canvas is HUD only; nothing here is
 * DOM/CSS.
 */
const World3D = (() => {
  let renderer, scene, camera, clock;
  let water, sun, hemi, rain;
  let boat, boatState;
  let islandGroups = new Map(); // goalId -> THREE.Group
  let wakePool = [];
  let clouds = [];
  let birds = [];
  let canvasEl, raycaster, mouse;
  let viewMode = "ocean"; // 'ocean' | 'hierarchy'
  let editMode = false;
  let dragTarget = null;
  let groundPlane;
  let onIslandClick = null;
  let onIslandDrag = null;
  let weatherId = "calm";
  let raf;
  let zoomFactor = 1;

  const WORLD_SCALE_X = 0.055;
  const WORLD_SCALE_Z = 0.055;
  const ORIGIN_X = 500, ORIGIN_Y = 375; // matches island-layout.js OCEAN_W/H center

  function worldPosFromGoalXY(x, y) {
    return new THREE.Vector3((x - ORIGIN_X) * WORLD_SCALE_X, 0, (y - ORIGIN_Y) * WORLD_SCALE_Z);
  }

  // ---------------- water ----------------
  const waterVertex = `
    uniform float uTime;
    varying float vElevation;
    varying vec2 vUv;
    void main(){
      vUv = uv;
      vec3 pos = position;
      float e = sin(pos.x * 0.09 + uTime * 0.6) * 0.55
              + sin(pos.y * 0.13 - uTime * 0.5) * 0.35
              + sin((pos.x + pos.y) * 0.05 + uTime * 0.32) * 0.28;
      pos.z += e;
      vElevation = e;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `;
  const waterFragment = `
    uniform vec3 uDeep;
    uniform vec3 uShallow;
    uniform vec3 uFoam;
    uniform float uOpacity;
    varying float vElevation;
    varying vec2 vUv;
    void main(){
      float t = smoothstep(-0.6, 0.7, vElevation);
      vec3 color = mix(uDeep, uShallow, t);
      float foam = smoothstep(0.55, 0.95, vElevation);
      color = mix(color, uFoam, foam * 0.5);
      gl_FragColor = vec4(color, uOpacity);
    }
  `;

  function buildWater() {
    const geo = new THREE.PlaneGeometry(420, 420, 140, 140);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color("#0B3A52") },
        uShallow: { value: new THREE.Color("#2E93A0") },
        uFoam: { value: new THREE.Color("#DFF3F0") },
        uOpacity: { value: 0.96 },
      },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
      transparent: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  // ---------------- sky / atmosphere ----------------
  function buildSky() {
    const geo = new THREE.SphereGeometry(260, 24, 16);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color("#5B4869") },
        uHorizon: { value: new THREE.Color("#F2A65A") },
        uBottom: { value: new THREE.Color("#0E3B57") },
      },
      vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom;
        varying vec3 vPos;
        void main(){
          float h = normalize(vPos).y;
          vec3 color = h > 0.0 ? mix(uHorizon, uTop, smoothstep(0.0,0.55,h)) : mix(uHorizon, uBottom, smoothstep(0.0,-0.5,h));
          gl_FragColor = vec4(color,1.0);
        }
      `,
      side: THREE.BackSide,
    });
    return new THREE.Mesh(geo, mat);
  }

  function makeCloudTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d");
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function buildClouds() {
    const tex = makeCloudTexture();
    const group = new THREE.Group();
    const list = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5 + Math.random() * 0.3, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      const scale = 18 + Math.random() * 26;
      sprite.scale.set(scale, scale * 0.45, 1);
      sprite.position.set((Math.random() - 0.5) * 260, 38 + Math.random() * 22, (Math.random() - 0.5) * 260);
      group.add(sprite);
      list.push({ sprite, speed: 0.4 + Math.random() * 0.6 });
    }
    return { group, list };
  }

  function makeBird() {
    const shape = new THREE.Shape();
    shape.moveTo(-0.4, 0); shape.quadraticCurveTo(-0.2, 0.15, 0, 0);
    shape.quadraticCurveTo(0.2, 0.15, 0.4, 0);
    const geo = new THREE.ShapeGeometry(shape);
    const mat = new THREE.MeshBasicMaterial({ color: "#1c2733", side: THREE.DoubleSide });
    return new THREE.Mesh(geo, mat);
  }

  function buildBirds() {
    const list = [];
    for (let i = 0; i < 6; i++) {
      const b = makeBird();
      b.position.set((Math.random() - 0.5) * 40, 8 + Math.random() * 6, (Math.random() - 0.5) * 40);
      b.scale.setScalar(1.4);
      list.push({ mesh: b, radius: 8 + Math.random() * 14, speed: 0.15 + Math.random() * 0.2, phase: Math.random() * Math.PI * 2, height: b.position.y });
    }
    return list;
  }

  // ---------------- wake particles ----------------
  function buildWakePool() {
    const pool = [];
    for (let i = 0; i < 40; i++) {
      const geo = new THREE.CircleGeometry(0.18, 10);
      const mat = new THREE.MeshBasicMaterial({ color: "#DFF3F0", transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      pool.push({ mesh, life: 0, active: false });
    }
    return pool;
  }
  function emitWake(pos) {
    const p = wakePool.find((w) => !w.active);
    if (!p) return;
    p.active = true; p.life = 1.4;
    p.mesh.visible = true;
    p.mesh.position.set(pos.x, 0.03, pos.z);
    p.mesh.scale.setScalar(0.6);
    p.mesh.material.opacity = 0.5;
  }
  function updateWake(dt) {
    wakePool.forEach((p) => {
      if (!p.active) return;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.mesh.visible = false; return; }
      const t = 1 - p.life / 1.4;
      p.mesh.scale.setScalar(0.6 + t * 1.8);
      p.mesh.material.opacity = 0.5 * (1 - t);
    });
  }

  // ---------------- boat ----------------
  function buildBoat(tierIndex) {
    if (boat) scene.remove(boat);
    boat = ShipBuilder.build(tierIndex);
    boat.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(boat);
    boatState = boatState || { pos: new THREE.Vector3(0, 0.15, 0), target: new THREE.Vector3(0, 0.15, 0), heading: 0, speed: 4.5, wakeTimer: 0 };
    boat.position.copy(boatState.pos);
  }

  // ---------------- init ----------------
  function init(canvas) {
    canvasEl = canvas;
    clock = new THREE.Clock();
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(58, canvas.clientWidth / canvas.clientHeight, 0.1, 500);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;

    scene.add(buildSky());
    scene.fog = new THREE.Fog("#2E93A0", 60, 230);

    hemi = new THREE.HemisphereLight("#FFE9B8", "#123A4A", 0.75);
    scene.add(hemi);
    sun = new THREE.DirectionalLight("#FFD9A0", 1.3);
    sun.position.set(60, 70, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    water = buildWater();
    scene.add(water);

    const cloudData = buildClouds();
    scene.add(cloudData.group);
    clouds = cloudData.list;

    birds = buildBirds();
    birds.forEach((b) => scene.add(b.mesh));

    wakePool = buildWakePool();
    buildBoat(0);

    // invisible ground plane at y=0 for edit-mode raycasting
    groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshBasicMaterial({ visible: false }));
    groundPlane.rotation.x = -Math.PI / 2;
    scene.add(groundPlane);

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", resize);
    resize();

    raf = requestAnimationFrame(animate);
  }

  function onWheel(e) {
    e.preventDefault();
    zoomFactor = Math.min(1.8, Math.max(0.55, zoomFactor + e.deltaY * 0.001));
  }

  function resize() {
    if (!canvasEl) return;
    const w = canvasEl.clientWidth, h = canvasEl.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // ---------------- islands ----------------
  function syncIslands(goals, layoutByGoalId) {
    const seen = new Set();
    goals.forEach((g) => {
      seen.add(g.id);
      const pos2d = layoutByGoalId.get(g.id);
      const oceanPos = pos2d ? worldPosFromGoalXY(pos2d.x, pos2d.y) : new THREE.Vector3(0, 0, 0);
      let group = islandGroups.get(g.id);
      if (!group) {
        group = IslandBuilder.build(g);
        group.userData.oceanPos = oceanPos.clone();
        group.position.copy(oceanPos);
        scene.add(group);
        islandGroups.set(g.id, group);
      } else {
        group.userData.oceanPos = oceanPos.clone();
      }
      group.userData.flag.visible = !!g.reached;
    });
    [...islandGroups.keys()].forEach((id) => {
      if (!seen.has(id)) {
        scene.remove(islandGroups.get(id));
        islandGroups.delete(id);
      }
    });
    layoutHierarchyPositions(goals);
  }

  function layoutHierarchyPositions(goals) {
    const byId = new Map(goals.map((g) => [g.id, g]));
    const depth = new Map();
    function depthOf(g, guard = new Set()) {
      if (depth.has(g.id)) return depth.get(g.id);
      if (guard.has(g.id)) return 0;
      guard.add(g.id);
      const deps = (g.dependsOn || []).map((id) => byId.get(id)).filter(Boolean);
      const d = deps.length ? 1 + Math.max(...deps.map((dep) => depthOf(dep, guard))) : 0;
      depth.set(g.id, d);
      return d;
    }
    goals.forEach((g) => depthOf(g));
    const rows = new Map();
    goals.forEach((g) => {
      const d = depth.get(g.id);
      if (!rows.has(d)) rows.set(d, []);
      rows.get(d).push(g);
    });
    rows.forEach((rowGoals, d) => {
      rowGoals.forEach((g, i) => {
        const group = islandGroups.get(g.id);
        if (!group) return;
        const x = (i - (rowGoals.length - 1) / 2) * 9;
        const z = -d * 16;
        group.userData.hierarchyPos = new THREE.Vector3(x, 0, z);
      });
    });
  }

  function setView(mode) { viewMode = mode; }
  function setEditMode(on) { editMode = on; }
  function setCallbacks({ onClick, onDrag } = {}) {
    onIslandClick = onClick || null;
    onIslandDrag = onDrag || null;
  }

  // ---------------- pointer / raycasting ----------------
  let pointerDownPos = null;
  function toNDC(e) {
    const rect = canvasEl.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }
  function pickIslandGroup(e) {
    toNDC(e);
    raycaster.setFromCamera(mouse, camera);
    const meshes = [];
    islandGroups.forEach((g) => g.traverse((o) => { if (o.isMesh) { o.userData.rootGoalId = g.userData.goalId; meshes.push(o); } }));
    const hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData.rootGoalId;
  }

  function onPointerDown(e) {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    if (editMode) {
      const goalId = pickIslandGroup(e);
      if (goalId) dragTarget = goalId;
    }
  }
  function onPointerMove(e) {
    if (editMode && dragTarget) {
      toNDC(e);
      raycaster.setFromCamera(mouse, camera);
      const hit = raycaster.intersectObject(groundPlane)[0];
      if (hit) {
        const group = islandGroups.get(dragTarget);
        if (group) {
          group.position.x = hit.point.x;
          group.position.z = hit.point.z;
          group.userData.oceanPos = hit.point.clone();
        }
      }
    }
  }
  function onPointerUp(e) {
    const moved = pointerDownPos && (Math.abs(e.clientX - pointerDownPos.x) > 4 || Math.abs(e.clientY - pointerDownPos.y) > 4);
    if (editMode && dragTarget) {
      const group = islandGroups.get(dragTarget);
      if (group && onIslandDrag) {
        const gx = group.userData.oceanPos.x / WORLD_SCALE_X + ORIGIN_X;
        const gy = group.userData.oceanPos.z / WORLD_SCALE_Z + ORIGIN_Y;
        onIslandDrag(dragTarget, { x: gx, y: gy });
      }
      dragTarget = null;
    } else if (!editMode && !moved) {
      const goalId = pickIslandGroup(e);
      if (goalId && onIslandClick) onIslandClick(goalId);
    }
  }

  // ---------------- boat target / weather / tier ----------------
  function setTarget(goalId) {
    if (!boatState) return;
    if (!goalId) { boatState.target.set(0, 0.15, 0); islandGroups.forEach((g) => (g.userData.ring.visible = false)); return; }
    const group = islandGroups.get(goalId);
    if (!group) return;
    const p = group.userData.oceanPos;
    const dir = new THREE.Vector3(p.x, 0, p.z).sub(boatState.pos).setY(0);
    const dist = dir.length();
    dir.normalize();
    const stopDist = Math.max(0, dist - 2.6);
    boatState.target.set(boatState.pos.x + dir.x * stopDist, 0.15, boatState.pos.z + dir.z * stopDist);
    islandGroups.forEach((g, id) => { g.userData.ring.visible = id === goalId; });
  }

  function setBoatTier(tierIndex) {
    if (boat && boat.userData.tierIndex === tierIndex) return;
    const prevPos = boatState ? boatState.pos.clone() : new THREE.Vector3(0, 0.15, 0);
    const prevTarget = boatState ? boatState.target.clone() : prevPos.clone();
    buildBoat(tierIndex);
    boat.userData.tierIndex = tierIndex;
    boatState.pos.copy(prevPos);
    boatState.target.copy(prevTarget);
    boatState.speed = 3.5 + tierIndex * 0.5;
  }

  function setWeather(id) {
    weatherId = id;
    const targets = {
      calm: { fogColor: "#2E93A0", fogNear: 70, fogFar: 240, sunIntensity: 1.3, hemiIntensity: 0.75 },
      storm: { fogColor: "#1B2733", fogNear: 20, fogFar: 120, sunIntensity: 0.5, hemiIntensity: 0.35 },
      fog: { fogColor: "#9FB4C7", fogNear: 8, fogFar: 70, sunIntensity: 0.7, hemiIntensity: 0.5 },
      current: { fogColor: "#2E93A0", fogNear: 60, fogFar: 220, sunIntensity: 1.2, hemiIntensity: 0.7 },
      whirlpool: { fogColor: "#274A5A", fogNear: 40, fogFar: 180, sunIntensity: 0.9, hemiIntensity: 0.55 },
    };
    const t = targets[id] || targets.calm;
    scene.fog.color = new THREE.Color(t.fogColor);
    scene.fog.near = t.fogNear;
    scene.fog.far = t.fogFar;
    sun.intensity = t.sunIntensity;
    hemi.intensity = t.hemiIntensity;
    setRain(id === "storm");
  }

  function setRain(on) {
    if (on && !rain) {
      const count = 700;
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 90;
        positions[i * 3 + 1] = Math.random() * 40;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({ color: "#CFE6EA", size: 0.12, transparent: true, opacity: 0.6 });
      rain = new THREE.Points(geo, mat);
      scene.add(rain);
    } else if (!on && rain) {
      scene.remove(rain);
      rain.geometry.dispose(); rain.material.dispose();
      rain = null;
    }
  }

  // ---------------- animation loop ----------------
  let lightningTimer = 2 + Math.random() * 4;
  function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsedTime();

    water.material.uniforms.uTime.value = t;

    clouds.forEach((c) => {
      c.sprite.position.x += c.speed * dt;
      if (c.sprite.position.x > 150) c.sprite.position.x = -150;
    });

    birds.forEach((b) => {
      const a = t * b.speed + b.phase;
      b.mesh.position.x = Math.cos(a) * b.radius + (boatState ? boatState.pos.x : 0);
      b.mesh.position.z = Math.sin(a) * b.radius + (boatState ? boatState.pos.z : 0);
      b.mesh.position.y = b.height + Math.sin(t * 2 + b.phase) * 0.4;
      b.mesh.rotation.y = -a;
      b.mesh.rotation.z = Math.sin(t * 6 + b.phase) * 0.5;
    });

    if (rain) {
      const pos = rain.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 28;
        if (y < 0) y = 40;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      if (boatState) rain.position.set(boatState.pos.x, 0, boatState.pos.z);
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        sun.intensity = 3.2;
        lightningTimer = 3 + Math.random() * 5;
        setTimeout(() => { if (weatherId === "storm") sun.intensity = 0.5; }, 120);
      }
    }

    if (boatState && boat) {
      const toTarget = boatState.target.clone().sub(boatState.pos).setY(0);
      const dist = toTarget.length();
      if (dist > 0.15) {
        toTarget.normalize();
        const step = Math.min(dist, boatState.speed * dt);
        boatState.pos.addScaledVector(toTarget, step);
        const desiredHeading = Math.atan2(toTarget.x, toTarget.z);
        let diff = desiredHeading - boatState.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        boatState.heading += diff * Math.min(1, dt * 2.2);
        boatState.wakeTimer -= dt;
        if (boatState.wakeTimer <= 0) {
          boatState.wakeTimer = 0.12;
          const scale = boat.userData.scale || 1;
          const stern = new THREE.Vector3(-1.3 * scale, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), boatState.heading).add(boatState.pos);
          emitWake(stern);
        }
      }
      const bob = Math.sin(t * 1.6) * 0.06;
      const roll = Math.sin(t * 1.1) * 0.03;
      boat.position.set(boatState.pos.x, 0.15 + bob, boatState.pos.z);
      boat.rotation.y = boatState.heading;
      boat.rotation.z = roll;
      (boat.userData.masts || []).forEach((m, i) => {
        m.sail.rotation.z = Math.sin(t * 1.4 + i) * 0.05;
      });
      if (boat.userData.flag) boat.userData.flag.rotation.y = Math.sin(t * 3) * 0.3;
    }
    updateWake(dt);

    islandGroups.forEach((group) => {
      const dest = viewMode === "hierarchy" ? group.userData.hierarchyPos : group.userData.oceanPos;
      if (dest) group.position.lerp(new THREE.Vector3(dest.x, 0, dest.z), 1 - Math.pow(0.001, dt));
      if (group.userData.sway) group.rotation.y = Math.sin(t * 0.3 + group.position.x) * 0.03;
      (group.userData.floaters || []).forEach((f) => {
        if (f.bob) f.mesh.position.y = f.baseY + Math.sin(t * 1.8 + (f.phase || 0)) * 0.08;
        if (f.spinY) f.mesh.rotation.y = t * 1.2;
        if (f.pulse) f.mesh.material.emissiveIntensity = 0.6 + Math.sin(t * 2.4) * 0.3;
      });
      if (group.userData.ring && group.userData.ring.visible) group.userData.ring.rotation.z = t * 0.6;
    });

    if (viewMode === "ocean" && boatState) {
      const behind = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), boatState.heading);
      const desired = boatState.pos.clone().addScaledVector(behind, 9 * zoomFactor).add(new THREE.Vector3(0, 5.2 * zoomFactor, 0));
      camera.position.lerp(desired, 1 - Math.pow(0.0005, dt));
      const lookAt = boatState.pos.clone().add(new THREE.Vector3(0, 1.2, 0)).addScaledVector(behind, -6);
      camera.lookAt(lookAt);
    } else if (viewMode === "hierarchy") {
      const desired = new THREE.Vector3(0, 46, 30);
      camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
      camera.lookAt(0, 0, -14);
    }

    renderer.render(scene, camera);
    raf = requestAnimationFrame(animate);
  }

  function getSnapshot() {
    if (!boatState) return null;
    return { x: boatState.pos.x, z: boatState.pos.z, heading: boatState.heading };
  }

  function dispose() {
    if (raf) cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
  }

  return {
    init, resize, dispose,
    syncIslands, setTarget, setBoatTier, setWeather, setView, setEditMode, setCallbacks, getSnapshot,
  };
})();
