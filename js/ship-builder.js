/**
 * SHIP BUILDER
 * Builds a procedural low-poly THREE.Group ship — hull, bow, deck trim,
 * masts, sails, flag — colored/sized by boat tier. Shared by ship-3d.js
 * (the rotating showcase on Ship's Quarters) and world3d.js (the actual
 * sailing vessel on the live ocean), so the ship a player sails is visibly
 * the same ship they see themselves upgrading.
 */
const ShipBuilder = (() => {
  const HULL_COLORS = ["#7C5A3A", "#8C6440", "#96683C", "#A2703E", "#B4783C", "#C2823E", "#8A6A52", "#6E5A6E", "#7A6A46", "#C9A24A"];
  const SAIL_COLORS = ["#EDE0C6", "#F2E6CE", "#F4E8D2", "#F6ECD8", "#F8F0DE", "#FAF3E4", "#E9DAC8", "#DCC9E0", "#F3E2B0", "#3A2E2A"];

  function build(tierIndex) {
    const group = new THREE.Group();
    const t = Math.min(tierIndex, HULL_COLORS.length - 1);
    const scale = 1 + tierIndex * 0.045;
    const sailCount = 1 + Math.floor(tierIndex / 2);

    const hullGeo = new THREE.BoxGeometry(2.3 * scale, 0.45 * scale, 0.85 * scale);
    const hullMat = new THREE.MeshStandardMaterial({ color: HULL_COLORS[t], roughness: 0.75, metalness: 0.05 });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.castShadow = true;
    group.add(hull);

    const bowGeo = new THREE.ConeGeometry(0.45 * scale, 0.7 * scale, 4);
    const bow = new THREE.Mesh(bowGeo, hullMat);
    bow.rotation.z = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(1.25 * scale, 0, 0);
    bow.scale.set(1, 1, 0.55);
    group.add(bow);

    const sternGeo = new THREE.ConeGeometry(0.42 * scale, 0.5 * scale, 4);
    const stern = new THREE.Mesh(sternGeo, hullMat);
    stern.rotation.z = -Math.PI / 2;
    stern.rotation.y = Math.PI / 4;
    stern.position.set(-1.15 * scale, 0.05 * scale, 0);
    stern.scale.set(1, 1, 0.55);
    group.add(stern);

    const trimGeo = new THREE.BoxGeometry(2.1 * scale, 0.06 * scale, 0.9 * scale);
    const trimMat = new THREE.MeshStandardMaterial({ color: "#E9D9B8", roughness: 0.8 });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = 0.24 * scale;
    group.add(trim);

    const masts = [];
    for (let m = 0; m < sailCount; m++) {
      const mastHeight = (1.6 + tierIndex * 0.12) * scale;
      const mastX = (sailCount === 1 ? 0 : -0.6 + m * (1.2 / (sailCount - 1))) * scale;

      const mastGeo = new THREE.CylinderGeometry(0.04 * scale, 0.05 * scale, mastHeight, 8);
      const mastMat = new THREE.MeshStandardMaterial({ color: "#4A3524", roughness: 0.9 });
      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.set(mastX, mastHeight / 2, 0);
      group.add(mast);

      const sailGeo = new THREE.PlaneGeometry(0.7 * scale, mastHeight * 0.65, 6, 6);
      const sailMat = new THREE.MeshStandardMaterial({
        color: SAIL_COLORS[t], side: THREE.DoubleSide, roughness: 0.6,
        transparent: true, opacity: 0.96,
      });
      const sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.set(mastX + 0.02, mastHeight * 0.55, 0);
      sail.rotation.y = Math.PI / 2;
      group.add(sail);
      masts.push({ mast, sail, baseX: mastX });
    }

    const flagGeo = new THREE.PlaneGeometry(0.22 * scale, 0.14 * scale);
    const flagMat = new THREE.MeshStandardMaterial({ color: "#FF6F51", side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(0, (1.6 + tierIndex * 0.12) * scale + 0.12, 0);
    group.add(flag);

    group.userData.masts = masts;
    group.userData.flag = flag;
    group.userData.scale = scale;
    return group;
  }

  return { build };
})();
