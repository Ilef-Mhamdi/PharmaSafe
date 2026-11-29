// src/components/landing/Pharmacy3D.tsx
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, useFBX, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { Group, Mesh } from "three";

const FBX_PATH = "/models/pharmacy/maya2sketchfab.fbx";
const TEX = {
  main: "/models/pharmacy/textures/Pharmacy_TXTR.png",
  awning: "/models/pharmacy/textures/Awning.png",
  awningAlpha: "/models/pharmacy/textures/Awning_Trans.png",
};

// FBX UVs normally need flipY = true. If the textures look upside down, set this to false.
const FLIP_Y = true;
// true = show the texture colors exactly as painted, with no lighting or shading.
const UNLIT = false;

function Loader() {
  return (
    <div
      role="status"
      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3"
    >
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-matcha-200 border-t-matcha-500" />
      <p className="text-xs font-bold text-matcha-700">Unpacking the pharmacy…</p>
    </div>
  );
}

function PharmacyModel({ onLoaded }: { onLoaded: () => void }) {
  const group = useRef<Group>(null);
  const fbx = useFBX(FBX_PATH);

  const [mainTex, awningTex, awningAlpha] = useTexture([
    TEX.main,
    TEX.awning,
    TEX.awningAlpha,
  ]);

  useEffect(() => {
    [mainTex, awningTex, awningAlpha].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = FLIP_Y;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
    awningAlpha.colorSpace = THREE.NoColorSpace;
  }, [mainTex, awningTex, awningAlpha]);

  useEffect(() => {
    const rows: Record<string, string>[] = [];

    fbx.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;

      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const original = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const name = (mesh.name || "").toLowerCase();
      const matName = (original?.name || "").toLowerCase();
      const originalColor = (original as { color?: THREE.Color } | undefined)?.color;

      rows.push({
        mesh: mesh.name || "(unnamed)",
        material: original?.name || "(unnamed)",
        originalColor: originalColor ? `#${originalColor.getHexString()}` : "-",
      });

      const isAwning =
        name.includes("awning") ||
        name.includes("fabric") ||
        name.includes("canopy") ||
        matName.includes("awning");

      const map = isAwning ? awningTex : mainTex;
      const alphaMap = isAwning ? awningAlpha : null;

      // The texture carries the colors, so the base color stays white
      // (the FBX's own base color used to be multiplied in and tint everything).
      mesh.material = UNLIT
        ? new THREE.MeshBasicMaterial({
            map,
            alphaMap,
            transparent: isAwning,
            alphaTest: isAwning ? 0.5 : 0,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            map,
            alphaMap,
            color: new THREE.Color(1, 1, 1),
            transparent: isAwning,
            alphaTest: isAwning ? 0.5 : 0,
            side: THREE.DoubleSide,
            roughness: 0.8,
            metalness: 0.03,
          });
    });

    if (import.meta.env.DEV) {
      console.groupCollapsed("[Pharmacy3D] meshes");
      console.table(rows);
      console.groupEnd();
    }
    onLoaded();
  }, [fbx, mainTex, awningTex, awningAlpha, onLoaded]);

  // Continuous slow rotation — full 360° tour
  useFrame((_, delta) => {
    if (!group.current) return;
    group.current.rotation.y += delta * 0.35; // ~18s per revolution
  });

  return (
    <group ref={group} dispose={null}>
      <primitive object={fbx} scale={0.015} position={[0, -0.35, 0]} />
    </group>
  );
}

export function Pharmacy3D() {
  const [loaded, setLoaded] = useState(false);
  const handleLoaded = useCallback(() => setLoaded(true), []);

  return (
    <div className="relative h-[480px] w-full sm:h-[600px] lg:h-[680px]">
      {/* `flat` turns off tone mapping so colors stay close to the textures */}
      <Canvas
        flat
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        camera={{ position: [4, 3, 5.6], fov: 40 }}
      >
        {/* Softer light: the total no longer over-exposes the textures */}
        <ambientLight intensity={0.55} />
        <hemisphereLight args={["#ffffff", "#e3f4e6", 0.35]} />
        <directionalLight
          position={[5, 8, 5]}
          intensity={1.1}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-6, 4, -4]} intensity={0.3} color="#d5ded1" />

        <Suspense fallback={null}>
          <PharmacyModel onLoaded={handleLoaded} />
          <ContactShadows
            position={[0, -1.6, 0]}
            opacity={0.28}
            scale={12}
            blur={3.2}
            far={4.5}
            color="#358546"
          />
        </Suspense>
      </Canvas>
      {!loaded && <Loader />}
    </div>
  );
}