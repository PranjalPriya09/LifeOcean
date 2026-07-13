/**
 * ISLAND BUILDER
 * Each life category gets a visually distinct handcrafted island so its
 * purpose reads at a glance, per the art direction brief. Everything is
 * built from primitives (no external assets) and returns a THREE.Group
 * with a few conventions world3d.js relies on:
 *   group.userData.floaters -> meshes that bob independently (lanterns, coins)
 *   group.userData.sway     -> true if the whole island should sway gently
 *   group.userData.ring     -> the "current target" glow ring mesh (hidden by default)
 *   group.userData.flag     -> the "reached" marker mesh (hidden by default)
 */
const IslandBuilder = (() => {
  function rockBase(radius = 1.2, color = "#8A7255") {
    const geo = new THREE.CylinderGeometry(radius * 0.7, radius, 0.9, 7);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
    const m = new THREE.Mesh(geo, mat);
    m.position.y = 0.1;
    return m;
  }

  function foamRing(radius = 1.4) {
    const geo = new THREE.TorusGeometry(radius, 0.06, 8, 24);
    const mat = new THREE.MeshBasicMaterial({ color: "#DFF3F0", transparent: true, opacity: 0.55 });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = -0.15;
    return m;
  }

  function targetRing() {
    const geo = new THREE.TorusGeometry(1.9, 0.045, 8, 40);
    const mat = new THREE.MeshBasicMaterial({ color: "#FF6F51", transparent: true, opacity: 0.85 });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = -0.05;
    m.visible = false;
    return m;
  }

  function reachedFlag() {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 6), new THREE.MeshStandardMaterial({ color: "#E9D9B8" }));
    pole.position.y = 1.4;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.22), new THREE.MeshStandardMaterial({ color: "#7FD6A6", side: THREE.DoubleSide }));
    flag.position.set(0.19, 1.8, 0);
    group.add(pole, flag);
    group.visible = false;
    return group;
  }

  function builders() {
    return {
      career: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.2, "#7C7368"));
        const heights = [0.8, 1.3, 0.6];
        heights.forEach((h, i) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, h, 0.35), new THREE.MeshStandardMaterial({ color: "#4C6478", roughness: 0.6 }));
          b.position.set(-0.4 + i * 0.4, 0.55 + h / 2, 0.1);
          g.add(b);
        });
        const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), new THREE.MeshStandardMaterial({ color: "#E8C468" }));
        craneBase.position.set(0.6, 1.15, -0.3);
        const craneArm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: "#E8C468" }));
        craneArm.position.set(0.9, 1.7, -0.3);
        g.add(craneBase, craneArm);
        return g;
      },
      learning: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.1, "#8E8B7E"));
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 1.6, 10), new THREE.MeshStandardMaterial({ color: "#D9CBB0", roughness: 0.7 }));
        tower.position.y = 1.25;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#7FA6D6", emissive: "#1c3a5e", emissiveIntensity: 0.3 }));
        dome.position.y = 2.05;
        g.add(tower, dome);
        return g;
      },
      health: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.3, "#7D8C6A"));
        const mountain = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.1, 7), new THREE.MeshStandardMaterial({ color: "#5F7A54", roughness: 0.9 }));
        mountain.position.y = 1.4;
        const peak = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 7), new THREE.MeshStandardMaterial({ color: "#F4F6EF" }));
        peak.position.y = 2.55;
        g.add(mountain, peak);
        [[-0.9, 0.2], [0.85, 0.05]].forEach(([x, z]) => {
          const tree = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 6), new THREE.MeshStandardMaterial({ color: "#3F6B4A" }));
          tree.position.set(x, 0.75, z);
          g.add(tree);
        });
        return g;
      },
      finance: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.1, "#8A7B5E"));
        const dock = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.5), new THREE.MeshStandardMaterial({ color: "#6E5236" }));
        dock.position.set(0.5, 0.55, 0.7);
        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.3), new THREE.MeshStandardMaterial({ color: "#5A4530" }));
        hull.position.set(0.9, 0.6, 1.15);
        const coin = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), new THREE.MeshStandardMaterial({ color: "#E8C468", metalness: 0.6, roughness: 0.3 }));
        coin.position.set(-0.2, 1.5, 0);
        g.add(dock, hull, coin);
        g.userData.floaters = [{ mesh: coin, baseY: 1.5, spinY: true }];
        return g;
      },
      relationships: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.1, "#8C7B6E"));
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.4, 4), new THREE.MeshStandardMaterial({ color: "#E497C4", roughness: 0.6 }));
        roof.position.y = 1.55;
        roof.rotation.y = Math.PI / 4;
        g.add(roof);
        const lanterns = [];
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6), new THREE.MeshStandardMaterial({ color: "#D9C9B0" }));
          pillar.position.set(Math.cos(a) * 0.55, 0.95, Math.sin(a) * 0.55);
          g.add(pillar);
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshStandardMaterial({ color: "#FFC98A", emissive: "#FF8A4C", emissiveIntensity: 0.6 }));
          lantern.position.set(Math.cos(a) * 0.55, 1.35, Math.sin(a) * 0.55);
          g.add(lantern);
          lanterns.push({ mesh: lantern, baseY: 1.35, bob: true, phase: i });
        }
        g.userData.floaters = lanterns;
        return g;
      },
      creative: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.1, "#7C6E8A"));
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.1, 6), new THREE.MeshStandardMaterial({ color: "#5C4030" }));
        trunk.position.y = 1.05;
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshStandardMaterial({ color: "#C99CE8", emissive: "#7A3FA8", emissiveIntensity: 0.45, roughness: 0.5 }));
        canopy.position.y = 1.85;
        g.add(trunk, canopy);
        const floaters = [];
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: "#FFD37A", emissive: "#FF9A3C", emissiveIntensity: 0.7 }));
          lantern.position.set(Math.cos(a) * 0.8, 1.3, Math.sin(a) * 0.8);
          g.add(lantern);
          floaters.push({ mesh: lantern, baseY: 1.3, bob: true, phase: i * 1.3 });
        }
        g.userData.floaters = floaters;
        return g;
      },
      adventure: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.15, "#C9B183"));
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.5, 6), new THREE.MeshStandardMaterial({ color: "#8A6440" }));
        trunk.position.y = 1.25;
        trunk.rotation.z = 0.12;
        g.add(trunk);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.75, 4), new THREE.MeshStandardMaterial({ color: "#4F8A5C" }));
          frond.position.set(Math.cos(a) * 0.25, 2.05, Math.sin(a) * 0.25);
          frond.rotation.x = Math.cos(a) * 0.9;
          frond.rotation.z = Math.sin(a) * 0.9;
          g.add(frond);
        }
        return g;
      },
      mind: () => {
        const g = new THREE.Group();
        g.add(rockBase(1.0, "#7E8B95"));
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.7, 10), new THREE.MeshStandardMaterial({ color: "#E9E4D8" }));
        tower.position.y = 1.35;
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.31, 0.32, 10), new THREE.MeshStandardMaterial({ color: "#E4574C" }));
        stripe.position.y = 1.35;
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: "#FFF3D0", emissive: "#FFE9B8", emissiveIntensity: 0.9 }));
        light.position.y = 2.3;
        g.add(tower, stripe, light);
        g.userData.floaters = [{ mesh: light, baseY: 2.3, pulse: true }];
        return g;
      },
    };
  }

  function makeLabel(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.font = "600 26px 'Public Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(3,10,18,0.9)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#FDFBF6";
    ctx.fillText(text.length > 22 ? text.slice(0, 21) + "…" : text, 128, 32);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.4, 0.6, 1);
    sprite.position.y = 3.1;
    return sprite;
  }

  function build(goal) {
    const map = builders();
    const fn = map[goal.category] || map.career;
    const group = fn();
    group.add(foamRing());
    const ring = targetRing();
    const flag = reachedFlag();
    group.add(ring, flag);
    group.add(makeLabel(goal.title));
    group.userData.sway = true;
    group.userData.ring = ring;
    group.userData.flag = flag;
    group.userData.floaters = group.userData.floaters || [];
    group.userData.goalId = goal.id;
    return group;
  }

  return { build };
})();
