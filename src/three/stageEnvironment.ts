import * as THREE from 'three';
import type { StageTheme } from '../types/vtuber';
import { createRugTexture, createStudioFloorTexture } from './textures';

export interface PhysicsProp {
  id: string;
  mesh: THREE.Mesh;
  radius: number;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  restitution: number;
}

export interface StageEnvironmentHandle {
  group: THREE.Group;
  props: PhysicsProp[];
  dispose: () => void;
}

export function buildStageEnvironment(
  theme: StageTheme,
  maxAniso: number
): StageEnvironmentHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const props: PhysicsProp[] = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const isChroma = theme === 'green' || theme === 'blue' || theme === 'transparent';

  if (!isChroma) {
    // Ground plane
    const floorTex = track(createStudioFloorTexture(theme, maxAniso));
    const floorGeo = track(new THREE.CircleGeometry(16, 48));
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: theme === 'studio' ? 0.58 : theme === 'courtyard' ? 0.85 : 0.65,
        metalness: theme === 'studio' ? 0.12 : 0.05,
      })
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Center stage rug for Broadcast Studio
    if (theme === 'studio') {
      const rugTex = track(createRugTexture(maxAniso));
      const rugGeo = track(new THREE.CircleGeometry(2.65, 48));
      const rugMat = track(
        new THREE.MeshStandardMaterial({
          map: rugTex,
          roughness: 0.94,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      const rug = new THREE.Mesh(rugGeo, rugMat);
      rug.rotation.x = -Math.PI / 2;
      rug.position.y = 0.004;
      rug.receiveShadow = true;
      group.add(rug);

      // Curved acoustic studio backdrop arch
      const wallGeo = track(
        new THREE.CylinderGeometry(7.2, 7.2, 5.6, 40, 1, true, Math.PI * 0.62, Math.PI * 0.76)
      );
      const wallMat = track(
        new THREE.MeshStandardMaterial({
          color: '#1b1f29',
          roughness: 0.88,
          metalness: 0.05,
          side: THREE.BackSide,
        })
      );
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(0, 2.75, 0);
      group.add(wall);

      // Warm vertical acoustic slats
      const slatGeo = track(new THREE.BoxGeometry(0.14, 3.6, 0.08));
      const slatMat = track(
        new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.72, metalness: 0.05 })
      );
      const slatMesh = new THREE.InstancedMesh(slatGeo, slatMat, 22);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 22; i++) {
        const ang = Math.PI * 0.72 + (i / 21) * Math.PI * 0.56;
        const r = 6.9;
        dummy.position.set(Math.sin(ang) * r, 1.9, Math.cos(ang) * r);
        dummy.lookAt(0, 1.9, 0);
        dummy.updateMatrix();
        slatMesh.setMatrixAt(i, dummy.matrix);
      }
      slatMesh.computeBoundingSphere();
      group.add(slatMesh);
      track(slatGeo);
      track(slatMat);

      // Architectural glowing rim arch
      const archGeo = track(new THREE.TorusGeometry(4.2, 0.055, 10, 48, Math.PI));
      const archMat = track(
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#f59e0b',
          emissiveIntensity: 0.85,
          roughness: 0.25,
          metalness: 0.7,
        })
      );
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.set(0, 0.1, -3.5);
      group.add(arch);

      // Studio side speaker/lamp pedestals
      for (const s of [-1, 1]) {
        const pedGeo = track(new THREE.CylinderGeometry(0.24, 0.28, 1.05, 16));
        const pedMat = track(
          new THREE.MeshStandardMaterial({ color: '#262b38', roughness: 0.55, metalness: 0.35 })
        );
        const ped = new THREE.Mesh(pedGeo, pedMat);
        ped.position.set(s * 3.1, 0.525, -1.6);
        ped.castShadow = true;
        ped.receiveShadow = true;
        group.add(ped);

        const lampGeo = track(new THREE.SphereGeometry(0.18, 16, 16));
        const lampMat = track(
          new THREE.MeshStandardMaterial({
            color: s === -1 ? '#fde68a' : '#bae6fd',
            emissive: s === -1 ? '#f59e0b' : '#38bdf8',
            emissiveIntensity: 0.9,
            roughness: 0.2,
          })
        );
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(s * 3.1, 1.24, -1.6);
        group.add(lamp);
      }
    }

    if (theme === 'rooftop') {
      // Low parapet perimeter railing
      const railGeo = track(new THREE.BoxGeometry(10.5, 0.6, 0.28));
      const railMat = track(
        new THREE.MeshStandardMaterial({ color: '#2b3242', roughness: 0.75, metalness: 0.2 })
      );
      const backRail = new THREE.Mesh(railGeo, railMat);
      backRail.position.set(0, 0.3, -4.4);
      group.add(backRail);

      // Distant city skyline silhouettes using InstancedMesh
      const bldGeo = track(new THREE.BoxGeometry(1, 1, 1));
      const bldMat = track(
        new THREE.MeshStandardMaterial({ color: '#141926', roughness: 0.7, metalness: 0.25 })
      );
      const blds = new THREE.InstancedMesh(bldGeo, bldMat, 28);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 28; i++) {
        const x = -16 + (i / 27) * 32;
        const h = 3.5 + ((i * 7) % 9) * 1.1;
        const w = 1.1 + ((i * 3) % 4) * 0.45;
        dummy.position.set(x, h / 2 - 2.2, -9.5 - ((i * 5) % 6));
        dummy.scale.set(w, h, 1.2);
        dummy.updateMatrix();
        blds.setMatrixAt(i, dummy.matrix);
      }
      blds.computeBoundingSphere();
      group.add(blds);

      // Overhead warm string light bollards
      for (const s of [-1, 1]) {
        const postGeo = track(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 10));
        const postMat = track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.7 }));
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(s * 3.6, 1.4, -2.8);
        group.add(post);
      }
    }

    if (theme === 'courtyard') {
      // Natural ring of stylized stone planters & trees outside stage
      const trunkGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 1.4, 8));
      const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#6d4c41', roughness: 0.9 }));
      const foliageGeo = track(new THREE.DodecahedronGeometry(0.95, 1));
      const foliageMat = track(new THREE.MeshStandardMaterial({ color: '#4d7c4f', roughness: 0.85 }));

      for (const pos of [
        [-4.5, -3.5],
        [4.5, -3.5],
        [-5.8, 0.8],
        [5.8, 0.8],
      ]) {
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(pos[0], 0.7, pos[1]);
        trunk.castShadow = true;
        group.add(trunk);

        const leaves = new THREE.Mesh(foliageGeo, foliageMat);
        leaves.position.set(pos[0], 2.0, pos[1]);
        leaves.castShadow = true;
        group.add(leaves);
      }

      // Low plaza bench
      const benchGeo = track(new THREE.BoxGeometry(2.0, 0.42, 0.55));
      const benchMat = track(new THREE.MeshStandardMaterial({ color: '#a89f91', roughness: 0.85 }));
      const bench = new THREE.Mesh(benchGeo, benchMat);
      bench.position.set(0, 0.21, -2.9);
      bench.receiveShadow = true;
      bench.castShadow = true;
      group.add(bench);
    }

    // Interactive physics props on the stage (bumpable with WASD or click-to-toss!)
    const propSpecs = [
      { id: 'prop-orb-amber', x: -2.05, z: 1.05, color: '#f59e0b', kind: 'sphere', r: 0.23 },
      { id: 'prop-orb-sky', x: 2.0, z: 0.95, color: '#38bdf8', kind: 'sphere', r: 0.21 },
      { id: 'prop-block', x: 0.0, z: 1.45, color: '#e2e8f0', kind: 'block', r: 0.22 },
    ] as const;

    for (const spec of propSpecs) {
      const geo = track(
        spec.kind === 'sphere'
          ? new THREE.SphereGeometry(spec.r, 20, 18)
          : new THREE.IcosahedronGeometry(spec.r * 1.05, 0)
      );
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: spec.color,
          roughness: spec.kind === 'sphere' ? 0.28 : 0.42,
          metalness: spec.kind === 'sphere' ? 0.35 : 0.15,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(spec.x, spec.r, spec.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { physicsPropId: spec.id };
      group.add(mesh);

      props.push({
        id: spec.id,
        mesh,
        radius: spec.r,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        restitution: spec.kind === 'sphere' ? 0.72 : 0.48,
      });
    }
  }

  return {
    group,
    props,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
