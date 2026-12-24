/**
 * Isometric cube scene for hero sections (three.js, no framework).
 *
 * The Conos logo is a cube seen corner-on (six outer nodes, front and back
 * corners meeting in the centre). Here it is built from cubes: a cube at each
 * corner and rows of small cubes along the twelve edges, viewed exactly along
 * the body diagonal with an orthographic camera so it always reads as the
 * logo. The view angle never rotates.
 *
 * - variant "conos":    the logo cube, no floor. In a loop its right side
 *                       edge's small cubes fly out so the shape becomes a "C",
 *                       they drop
 *                       back in on top of each other, and a larger cube frame
 *                       links around it. Signal pulses run along the edges.
 * - variant "hackploy": the logo cube as the server (no floor grid). Around it
 *                       labs start as stacks of cubes dropping onto each
 *                       other, turn green while running (packets run along
 *                       the floor paths), then clear and start again.
 *
 * Colours come from the page's CSS variables (--foreground, --muted-foreground,
 * --signal, --card, --background) and follow theme changes. Pauses
 * off-screen; renders one still frame when reduced motion is requested.
 * Copy of conos/packages/ui/src/logo-scene.ts; keep the two in sync.
 */

import type * as ThreeNS from "three";

export type LogoSceneVariant = "conos" | "hackploy";

export type LogoSceneOptions = {
  variant?: LogoSceneVariant;
  reducedMotion?: boolean;
};

type Three = typeof ThreeNS;

function cssColor(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** 0..1 smoothstep, clamped. */
function ease(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** Small deterministic PRNG so the layout is the same on every load. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export async function mountLogoScene(
  container: HTMLElement,
  { variant = "conos", reducedMotion = false }: LogoSceneOptions = {}
): Promise<() => void> {
  const THREE: Three = await import("three");

  // Throws when WebGL is unavailable; the caller shows a flat fallback.
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%;opacity:0;transition:opacity .8s ease";
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  // Orthographic, fixed angle along the body diagonal: the cube projects to
  // the flat Conos logo and the view direction never changes.
  const viewHeight = variant === "hackploy" ? 15 : 9.2;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const camDir = new THREE.Vector3(1, 1, 1).normalize();
  const camDist = 40;
  const lookAt = new THREE.Vector3(0, variant === "hackploy" ? 1.6 : 0, 0);
  const screenRight = new THREE.Vector3(1, 0, -1).normalize();
  const up = new THREE.Vector3(0, 1, 0);

  // ---- materials ----
  const faceMat = new THREE.MeshStandardMaterial({ metalness: 0.1, roughness: 0.55 });
  const glowFace = new THREE.MeshStandardMaterial({ metalness: 0.1, roughness: 0.5 });
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.85 });
  const glowEdge = new THREE.LineBasicMaterial({ transparent: true, opacity: 1 });
  const mutedLine = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.2 });
  const pathLine = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 });
  const shellLine = new THREE.LineBasicMaterial({ transparent: true, opacity: 0 });
  const packetMat = new THREE.MeshBasicMaterial();
  const dotMat = new THREE.PointsMaterial({
    size: 0.06,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });

  const ambient = new THREE.AmbientLight(0xffffff, 1);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(6, 10, 3);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5);
  fill.position.set(-4, 3, 8);
  scene.add(ambient, key, fill);

  function applyColors() {
    const fg = new THREE.Color(cssColor("--foreground", "#f5f6fa"));
    const muted = new THREE.Color(cssColor("--muted-foreground", "#a7adc0"));
    const signal = new THREE.Color(cssColor("--signal", "#4ade80"));
    const card = new THREE.Color(cssColor("--card", "#121628"));
    const bg = new THREE.Color(cssColor("--background", "#0b0e1c"));
    const dark = bg.getHSL({ h: 0, s: 0, l: 0 }).l < 0.5;
    faceMat.color.copy(dark ? card : new THREE.Color("#ffffff"));
    faceMat.emissive.copy(card).multiplyScalar(dark ? 0.35 : 0);
    glowFace.color.copy(signal).multiplyScalar(dark ? 0.35 : 0.9);
    glowFace.emissive.copy(signal).multiplyScalar(dark ? 0.35 : 0.12);
    edgeMat.color.copy(fg);
    edgeMat.opacity = dark ? 0.75 : 0.85;
    glowEdge.color.copy(signal);
    mutedLine.color.copy(muted);
    pathLine.color.copy(signal);
    shellLine.color.copy(signal);
    packetMat.color.copy(signal);
    dotMat.color.copy(muted);
    ambient.intensity = dark ? 0.9 : 1.6;
    key.intensity = dark ? 1.6 : 1.2;
  }
  applyColors();

  const root = new THREE.Group();
  scene.add(root);

  const disposables: { dispose(): void }[] = [];
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitEdges = new THREE.EdgesGeometry(unitBox);
  disposables.push(unitBox, unitEdges);

  type Cube = { g: ThreeNS.Group; mesh: ThreeNS.Mesh; line: ThreeNS.LineSegments; size: number };

  function makeCube(size: number): Cube {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(unitBox, faceMat);
    // Lines sit just outside the faces so they never z-fight.
    const line = new THREE.LineSegments(unitEdges, edgeMat);
    line.scale.setScalar(1.002);
    g.add(mesh, line);
    g.scale.setScalar(size);
    return { g, mesh, line, size };
  }
  function setGlow(c: Cube, on: boolean) {
    c.mesh.material = on ? glowFace : faceMat;
    c.line.material = on ? glowEdge : edgeMat;
  }


  /**
   * The logo built from cubes. Corner (1,1,1) faces the camera and is drawn
   * larger, like the logo's centre ring. `sx` is each part's horizontal
   * screen position in -1..1 (used to open the "C").
   */
  function buildLogoCube(half: number) {
    const group = new THREE.Group();
    type Part = Cube & { home: ThreeNS.Vector3; sx: number; order: number };
    const parts: Part[] = [];
    const edges: Part[][] = [];
    const maxSx = half * Math.SQRT2;
    const add = (pos: ThreeNS.Vector3, size: number) => {
      const c = makeCube(size);
      c.g.position.copy(pos);
      group.add(c.g);
      const part: Part = { ...c, home: pos.clone(), sx: pos.dot(screenRight) / maxSx, order: parts.length };
      parts.push(part);
      return part;
    };
    const corners: ThreeNS.Vector3[] = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) corners.push(new THREE.Vector3(x, y, z));
    for (const c of corners) {
      const front = c.x === 1 && c.y === 1 && c.z === 1;
      add(c.clone().multiplyScalar(half), front ? 1.45 : 0.95);
    }
    const perEdge = 6;
    for (let i = 0; i < corners.length; i++)
      for (let j = i + 1; j < corners.length; j++) {
        if (corners[i].distanceTo(corners[j]) !== 2) continue;
        const row: Part[] = [];
        for (let k = 1; k <= perEdge; k++) {
          const f = k / (perEdge + 1);
          row.push(add(corners[i].clone().lerp(corners[j], f).multiplyScalar(half), 0.5));
        }
        edges.push(row);
      }
    function pulses(t: number) {
      for (const [e, row] of edges.entries()) {
        const head = (t * 2.6 + e * 1.7) % 11;
        for (const [k, p] of row.entries()) setGlow(p, e % 4 === 0 && Math.abs(head - k) < 0.8);
      }
    }
    return { group, parts, pulses };
  }

  // ---- floating dots ----
  const rand = rng(7);
  const dotCount = 240;
  const dotPos = new Float32Array(dotCount * 3);
  for (let i = 0; i < dotCount; i++) {
    dotPos.set([(rand() - 0.5) * 24, (rand() - 0.5) * 14, (rand() - 0.5) * 24], i * 3);
  }
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute("position", new THREE.BufferAttribute(dotPos, 3));
  disposables.push(dotGeo);
  const dots = new THREE.Points(dotGeo, dotMat);
  root.add(dots);

  type Tick = (t: number) => void;
  const ticks: Tick[] = [];

  if (variant === "conos") {
    const half = 2.3;
    const logo = buildLogoCube(half);
    root.add(logo.group);

    // A larger cube frame that links around the logo while it re-forms.
    const shellSize = half * 2 + 2.2;
    const shell = new THREE.LineSegments(unitEdges, shellLine);
    shell.scale.setScalar(shellSize);
    root.add(shell);

    // Only the small cubes of the right vertical edge (corners stay):
    // taking them out opens the hexagon into a "C".
    const right = logo.parts.filter((p) => p.sx > 0.99 && p.size < 0.6).sort((a, b) => b.home.y - a.home.y);
    right.forEach((p, i) => (p.order = i));
    const n = Math.max(right.length - 1, 1);

    const CYCLE = 13;
    ticks.push((t) => {
      const c = t % CYCLE;
      logo.pulses(t);
      // 0–3.5 logo · 3.5–5.3 right side flies out · 5.3–7.6 "C" ·
      // 7.6–10 cubes drop back in, stacking · 10–13 logo inside the frame.
      for (const p of right) {
        p.g.position.copy(p.home);
        p.g.scale.setScalar(p.size);
        const k = p.order / n;
        if (c >= 3.5 && c < 5.3) {
          const q = ease((c - 3.5 - k * 0.6) / 0.9);
          p.g.position.addScaledVector(screenRight, q * 2.4);
          p.g.scale.setScalar(p.size * (1 - q));
        } else if (c >= 5.3 && c < 7.6) {
          p.g.scale.setScalar(0);
        } else if (c >= 7.6 && c < 10) {
          // Last out, first back: they fall onto the ones already placed.
          const q = ease((c - 7.6 - (1 - k) * 1.3) / 0.7);
          p.g.position.addScaledVector(up, (1 - q) * 5);
          p.g.scale.setScalar(p.size * q);
        }
      }
      const shellIn = ease((c - 8.6) / 1.2) * (1 - ease((c - 12.2) / 0.8));
      shellLine.opacity = shellIn * 0.75;
      shell.scale.setScalar(shellSize * (1.15 - 0.15 * shellIn));
      shell.visible = shellIn > 0.01;
      logo.group.position.y = Math.sin(t * 0.6) * 0.08;
      shell.position.y = logo.group.position.y;
    });
  } else {
    // The server: the logo cube in the middle of the floor.
    const serverY = 2.3 * 0.85 + 0.7;
    const server = buildLogoCube(2.3);
    server.group.scale.setScalar(0.85);
    server.group.position.y = serverY;
    root.add(server.group);

    // Lab cells around the server: [x, z, stack height].
    const cells: [number, number, number][] = [
      [-6.5, -3.5, 3],
      [-6.5, 3.5, 2],
      [-2.5, 7, 3],
      [3.5, 6.5, 1],
      [7, 1.5, 2],
      [6.5, -5, 3],
      [1.5, -7.5, 2],
      [-3.5, -8, 1],
    ];
    const labs = cells.map(([x, z, height], i) => {
      const stack = Array.from({ length: height }, () => {
        const c = makeCube(0.9);
        root.add(c.g);
        return c;
      });
      // L-shaped floor path: out along x from the server, then along z.
      const sx = Math.sign(x) * 2.6;
      const pts = [
        new THREE.Vector3(sx, 0.02, 0),
        new THREE.Vector3(x, 0.02, 0),
        new THREE.Vector3(x, 0.02, z - Math.sign(z) * 0.55),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      disposables.push(geo);
      const path = new THREE.Line(geo, mutedLine);
      root.add(path);
      const packet = new THREE.Mesh(unitBox, packetMat);
      packet.scale.setScalar(0.14);
      root.add(packet);
      return {
        x,
        z,
        stack,
        pts,
        path,
        packet,
        len1: Math.abs(x - sx),
        len2: Math.max(Math.abs(z) - 0.55, 0),
        offset: i * 1.35,
      };
    });

    const LAB_CYCLE = 10;
    ticks.push((t) => {
      server.pulses(t);
      server.group.position.y = serverY + Math.sin(t * 0.8) * 0.05;
      for (const lab of labs) {
        const c = (t + lab.offset) % LAB_CYCLE;
        // 0–0.7·n: cubes drop onto each other · then green and running ·
        // 8.2–9: cleared · 9–10: empty cell.
        const dropEnd = lab.stack.length * 0.7;
        const running = c >= dropEnd && c < 8.2;
        const clear = ease((c - 8.2) / 0.8);
        for (const [k, cube] of lab.stack.entries()) {
          const q = ease((c - k * 0.7) / 0.6);
          cube.g.position.set(lab.x, 0.45 + k * 0.92 + (1 - q) * 4, lab.z);
          cube.g.scale.setScalar(cube.size * (c < 9 ? Math.min(q, 1 - clear) : 0));
          setGlow(cube, running);
        }
        lab.path.material = running ? pathLine : mutedLine;
        const total = lab.len1 + lab.len2;
        const d = ((c - dropEnd) * 2.2) % (total + 2);
        const [a, b, e] = lab.pts;
        if (running && d < total) {
          lab.packet.visible = true;
          if (d <= lab.len1) lab.packet.position.lerpVectors(a, b, lab.len1 ? d / lab.len1 : 1);
          else lab.packet.position.lerpVectors(b, e, lab.len2 ? (d - lab.len1) / lab.len2 : 1);
          lab.packet.position.y = 0.09;
        } else {
          lab.packet.visible = false;
        }
      }
    });
  }

  // ---- sizing ----
  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    const halfH = viewHeight / 2;
    const halfW = halfH * (w / h);
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }
  resize();

  // ---- pointer: slight parallax shift (the view angle never changes) ----
  const target = { x: 0, y: 0 };
  const cur = { x: 0, y: 0 };
  function onPointer(e: PointerEvent) {
    const r = container.getBoundingClientRect();
    target.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / Math.max(r.width, 1)));
    target.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / Math.max(r.height, 1)));
  }
  camera.position.copy(lookAt).addScaledVector(camDir, camDist);
  camera.lookAt(lookAt);
  camera.updateMatrixWorld();
  const camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const camUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  function parallax() {
    cur.x += (target.x - cur.x) * 0.05;
    cur.y += (target.y - cur.y) * 0.05;
    root.position.copy(camRight).multiplyScalar(cur.x * 0.25).addScaledVector(camUp, -cur.y * 0.2);
  }

  // ---- loop ----
  let raf = 0;
  let visible = true;
  let shown = false;
  const start = performance.now();

  function frame(now: number) {
    const t = (now - start) / 1000;
    parallax();
    dots.rotation.y = t * 0.02;
    for (const tick of ticks) tick(t);
    renderer.render(scene, camera);
    if (!shown) {
      shown = true;
      canvas.style.opacity = "1";
    }
  }
  function loop(now: number) {
    frame(now);
    raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
  }
  function wake() {
    if (!reducedMotion && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
  }
  // Reduced motion: one still frame with the logo whole and labs running.
  const still = () => frame(start + 2500);

  const ro = new ResizeObserver(() => {
    resize();
    if (reducedMotion) still();
  });
  ro.observe(container);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    wake();
  });
  io.observe(container);
  const mo = new MutationObserver(() => {
    applyColors();
    if (reducedMotion) still();
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
  document.addEventListener("visibilitychange", wake);
  if (!reducedMotion) window.addEventListener("pointermove", onPointer, { passive: true });

  if (reducedMotion) still();
  else wake();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    io.disconnect();
    mo.disconnect();
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("pointermove", onPointer);
    for (const d of disposables) d.dispose();
    for (const m of [faceMat, glowFace, edgeMat, glowEdge, mutedLine, pathLine, shellLine, packetMat, dotMat]) m.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
