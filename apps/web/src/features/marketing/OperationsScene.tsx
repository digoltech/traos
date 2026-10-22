"use client";

import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, RoundedBox, useTexture } from "@react-three/drei";
import { MathUtils, SRGBColorSpace, type Group } from "three";

function HubMark() {
  const texture = useTexture("/digol-mark.svg");
  useEffect(() => {
    texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
  }, [texture]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.332, 0]}>
      <planeGeometry args={[0.85, 0.85]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} />
    </mesh>
  );
}

const nodes: [number, number, number][] = [
  [-4, 0, -1.5],
  [-1.7, 0, -3.1],
  [3.2, 0, -2.6],
  [4, 0, 1.5],
  [0.7, 0, 3],
  [-3.4, 0, 2.1],
];
const route: [number, number, number][] = [
  [-4, 0.12, -1.5],
  [-1.7, 0.12, -3.1],
  [3.2, 0.12, -2.6],
  [4, 0.12, 1.5],
  [0.7, 0.12, 3],
  [-3.4, 0.12, 2.1],
  [-4, 0.12, -1.5],
];

function Bus({ offset, red = false }: { offset: number; red?: boolean }) {
  const bus = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!bus.current) return;
    const phase = (clock.elapsedTime * 0.08 + offset) % 6;
    const segment = Math.floor(phase);
    const amount = phase - segment;
    const start = route[segment];
    const end = route[segment + 1];
    bus.current.position.set(
      MathUtils.lerp(start[0], end[0], amount),
      0.27,
      MathUtils.lerp(start[2], end[2], amount),
    );
    bus.current.rotation.y = Math.atan2(end[0] - start[0], end[2] - start[2]);
  });
  return (
    <group ref={bus} scale={0.76}>
      <RoundedBox
        args={[0.42, 0.38, 0.88]}
        radius={0.07}
        smoothness={2}
        position={[0, 0.24, 0]}
      >
        <meshStandardMaterial
          color={red ? "#c92f32" : "#fff9eb"}
          roughness={0.38}
          metalness={0.16}
        />
      </RoundedBox>
      <mesh position={[0, 0.31, 0.447]}>
        <boxGeometry args={[0.33, 0.19, 0.018]} />
        <meshStandardMaterial color="#203d3b" roughness={0.2} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          {[-0.24, 0, 0.24].map((position) => (
            <mesh key={position} position={[side * 0.215, 0.32, position]}>
              <boxGeometry args={[0.012, 0.14, 0.17]} />
              <meshStandardMaterial color="#254540" />
            </mesh>
          ))}
          {[-0.26, 0.26].map((position) => (
            <mesh
              key={position}
              rotation={[0, 0, Math.PI / 2]}
              position={[side * 0.21, 0.08, position]}
            >
              <cylinderGeometry args={[0.09, 0.09, 0.06, 12]} />
              <meshStandardMaterial color="#26352e" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Network() {
  const world = useRef<Group>(null);
  const hub = useRef<Group>(null);
  const viewportWidth = useThree((state) => state.viewport.width);
  useFrame(({ clock, pointer }, delta) => {
    if (world.current) {
      world.current.rotation.y = MathUtils.damp(
        world.current.rotation.y,
        pointer.x * 0.07,
        3,
        Math.min(delta, 0.05),
      );
      world.current.scale.setScalar(Math.min(1, viewportWidth / 13));
    }
    if (hub.current)
      hub.current.position.y = 0.65 + Math.sin(clock.elapsedTime * 0.8) * 0.06;
  });
  return (
    <group ref={world}>
      <RoundedBox
        args={[10.8, 0.16, 8.3]}
        radius={0.04}
        smoothness={3}
        position={[0, -0.17, 0]}
      >
        <meshStandardMaterial color="#d9d5c7" roughness={0.8} />
      </RoundedBox>
      {Array.from({ length: 15 }, (_, index) => (
        <Line
          key={`horizontal-${index}`}
          points={[
            [-5, 0.005, index * 0.5 - 3.5],
            [5, 0.005, index * 0.5 - 3.5],
          ]}
          color="#c8c6b7"
          lineWidth={0.5}
        />
      ))}
      {Array.from({ length: 20 }, (_, index) => (
        <Line
          key={`vertical-${index}`}
          points={[
            [index * 0.5 - 4.75, 0.005, -3.8],
            [index * 0.5 - 4.75, 0.005, 3.8],
          ]}
          color="#c8c6b7"
          lineWidth={0.5}
        />
      ))}
      <Line points={route} color="#b93636" lineWidth={3} />
      {nodes.map((position, index) => (
        <group key={index} position={position}>
          <Line
            points={[
              [0, 0.07, 0],
              [-position[0], 0.07, -position[2]],
            ]}
            color="#a7ad9e"
            lineWidth={1}
            dashed
            dashSize={0.08}
            gapSize={0.08}
          />
          <mesh position={[0, 0.07, 0]}>
            <cylinderGeometry args={[0.64, 0.7, 0.13, 48]} />
            <meshStandardMaterial
              color="#b5baab"
              metalness={0.3}
              roughness={0.6}
            />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.52, 0.52, 0.06, 48]} />
            <meshStandardMaterial color="#f8f4e7" />
          </mesh>
          <group position={[0, 0.17, 0]}>
            <RoundedBox
              args={[0.55, 0.45, 0.45]}
              position={[0, 0.22, 0]}
              radius={0.035}
              smoothness={2}
            >
              <meshStandardMaterial
                color={index === 1 || index === 4 ? "#c3423b" : "#f5f0e2"}
                roughness={0.6}
              />
            </RoundedBox>
            <mesh position={[0, 0.48, 0]}>
              <boxGeometry args={[0.61, 0.06, 0.51]} />
              <meshStandardMaterial color="#677e6f" />
            </mesh>
            {[-0.16, 0, 0.16].map((horizontal) => (
              <mesh key={horizontal} position={[horizontal, 0.28, 0.23]}>
                <boxGeometry args={[0.09, 0.15, 0.015]} />
                <meshStandardMaterial color="#294b40" />
              </mesh>
            ))}
          </group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry args={[0.8, 0.82, 48]} />
            <meshBasicMaterial color="#9eaa98" />
          </mesh>
        </group>
      ))}
      <group position={[0, 0.08, 0]}>
        <mesh>
          <cylinderGeometry args={[1.25, 1.4, 0.18, 6]} />
          <meshStandardMaterial
            color="#8b9c88"
            metalness={0.3}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[1.15, 1.15, 0.12, 6]} />
          <meshStandardMaterial color="#f2ecde" />
        </mesh>
      </group>
      <group ref={hub} position={[0, 0.65, 0]}>
        <RoundedBox args={[1.45, 0.65, 1.45]} radius={0.12} smoothness={4}>
          <meshStandardMaterial
            color="#be2b2c"
            roughness={0.28}
            metalness={0.3}
          />
        </RoundedBox>
        <HubMark />
      </group>
      <Bus offset={0} red />
      <Bus offset={2} />
      <Bus offset={4} />
    </group>
  );
}

export default function OperationsScene({ running }: { running: boolean }) {
  return (
    <Canvas
      orthographic
      camera={{ position: [10, 11, 12], zoom: 65, near: 0.1, far: 100 }}
      dpr={[1, 1.5]}
      frameloop={running ? "always" : "never"}
      gl={{ alpha: false, antialias: true }}
      fallback={null}
    >
      <color attach="background" args={["#e6e4d8"]} />
      <ambientLight intensity={1.5} />
      <directionalLight position={[3, 8, 5]} intensity={3.5} color="#fff2df" />
      <directionalLight
        position={[-5, 3, -4]}
        intensity={1.2}
        color="#d8e1df"
      />
      <Network />
    </Canvas>
  );
}
