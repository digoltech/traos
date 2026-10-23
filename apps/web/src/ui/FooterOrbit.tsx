"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CatmullRomCurve3,
  TubeGeometry,
  type Group,
  Vector3,
} from "three";

function JourneyScene({ reducedMotion }: { reducedMotion: boolean }) {
  const bus = useRef<Group>(null);
  const position = useMemo(() => new Vector3(), []);
  const tangent = useMemo(() => new Vector3(), []);
  const route = useMemo(
    () =>
      new CatmullRomCurve3(
        [
          [-1.35, 0.055, -0.2],
          [-1.05, 0.055, -0.8],
          [-0.35, 0.055, -1.18],
          [0.55, 0.055, -1.08],
          [1.25, 0.055, -0.5],
          [1.3, 0.055, 0.3],
          [0.72, 0.055, 0.95],
          [-0.2, 0.055, 1.12],
          [-1.05, 0.055, 0.7],
        ].map(([x, y, z]) => new Vector3(x, y, z)),
        true,
        "catmullrom",
        0.35,
      ),
    [],
  );
  const routeTube = useMemo(
    () => new TubeGeometry(route, 96, 0.09, 8, true),
    [route],
  );

  useFrame(({ clock }) => {
    if (!bus.current || reducedMotion) return;
    const progress = (clock.elapsedTime * 0.035) % 1;
    bus.current.position.copy(route.getPointAt(progress, position));
    bus.current.position.y += 0.09;
    route.getTangentAt(progress, tangent);
    bus.current.rotation.y = Math.atan2(tangent.x, tangent.z);
  });

  return (
    <group rotation={[-0.12, -0.16, 0]}>
      <mesh position={[0, -0.1, 0]} receiveShadow={false}>
        <cylinderGeometry args={[1.82, 1.9, 0.2, 80]} />
        <meshStandardMaterial color="#8b3541" roughness={0.58} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.83, 0.012, 8, 100]} />
        <meshStandardMaterial color="#ffd2aa" emissive="#b94c42" emissiveIntensity={0.5} />
      </mesh>
      <mesh geometry={routeTube}>
        <meshStandardMaterial color="#3f222b" roughness={0.85} />
      </mesh>
      {Array.from({ length: 42 }, (_, index) => {
        const point = route.getPointAt(index / 42);
        const direction = route.getTangentAt(index / 42);
        return (
          <mesh key={index} position={[point.x, point.y + 0.09, point.z]} rotation={[0, Math.atan2(direction.x, direction.z), 0]}>
            <boxGeometry args={[0.014, 0.006, 0.065]} />
            <meshStandardMaterial color="#ffe4c5" roughness={0.6} />
          </mesh>
        );
      })}
      <group position={[0, 0.02, -0.1]}>
        {([-0.42, 0, 0.4] as const).map((x, index) => (
          <group key={x} position={[x, 0, index === 1 ? -0.15 : 0.12]}>
            <mesh position={[0, (0.3 + index * 0.12) / 2, 0]}>
              <boxGeometry args={[0.26, 0.3 + index * 0.12, 0.3]} />
              <meshStandardMaterial color={index === 1 ? "#f0d7a7" : "#d18a7e"} roughness={0.65} />
            </mesh>
            {[0.12, 0.23].map((y) => (
              <mesh key={y} position={[0, y, 0.153]}>
                <boxGeometry args={[0.17, 0.04, 0.008]} />
                <meshStandardMaterial color="#532c36" roughness={0.3} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <Station position={[-1.25, 0.07, -0.28]} />
      <Station position={[0.83, 0.07, 0.78]} />
      <group ref={bus} position={[-1.35, 0.145, -0.2]}>
        <mesh position={[0, 0.17, 0]} castShadow={false}>
          <boxGeometry args={[0.34, 0.2, 0.68]} />
          <meshStandardMaterial color="#f9f1d9" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.29, -0.02]}>
          <boxGeometry args={[0.29, 0.08, 0.42]} />
          <meshStandardMaterial color="#bd302e" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.18, 0.34]}>
          <boxGeometry args={[0.24, 0.12, 0.02]} />
          <meshStandardMaterial color="#452631" roughness={0.24} metalness={0.25} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.173, 0.2, -0.02]}>
            <boxGeometry args={[0.008, 0.07, 0.44]} />
            <meshStandardMaterial color="#60323f" roughness={0.24} metalness={0.2} />
          </mesh>
        ))}
        {[-1, 1].map((side) =>
          [-1, 1].map((axle) => (
            <mesh
              key={`${side}-${axle}`}
              position={[side * 0.18, 0.08, axle * 0.21]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[0.075, 0.075, 0.045, 12]} />
              <meshStandardMaterial color="#271a20" roughness={0.72} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

function Station({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.025, 0]}>
        <cylinderGeometry args={[0.15, 0.18, 0.05, 24]} />
        <meshStandardMaterial color="#e59b82" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.025, 0.045, 0.2, 10]} />
        <meshStandardMaterial color="#f2c4a7" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.23, 0]}>
        <sphereGeometry args={[0.085, 20, 16]} />
        <meshStandardMaterial color="#ffe6aa" emissive="#c6ab59" emissiveIntensity={0.35} roughness={0.32} />
      </mesh>
    </group>
  );
}

export default function FooterOrbit() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  return (
    <Canvas
      aria-hidden="true"
      fallback={<div className="footer-orbit-loading" />}
      frameloop={reducedMotion ? "demand" : "always"}
      dpr={[1, 1.2]}
      camera={{ position: [3.8, 4.3, 5], fov: 34, near: 0.1, far: 40 }}
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
    >
      <ambientLight intensity={1.8} />
      <directionalLight position={[3, 5, 4]} intensity={2.5} />
      <pointLight position={[-3, 2, -2]} color="#ff9b7d" intensity={2} />
      <JourneyScene reducedMotion={reducedMotion} />
    </Canvas>
  );
}
