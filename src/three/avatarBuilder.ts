import * as THREE from 'three';
import type { CharacterAppearance, VTuberCharacter } from '../types/vtuber';
import { createContactShadowTexture, createEyeTexture } from './textures';

export interface AvatarRig {
  id: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftEyeBall: THREE.Mesh;
  rightEyeBall: THREE.Mesh;
  leftBlush: THREE.Mesh;
  rightBlush: THREE.Mesh;
  mouthGroup: THREE.Group;
  mouthOpenMesh: THREE.Mesh;
  mouthSmileLeft: THREE.Mesh;
  mouthSmileRight: THREE.Mesh;
  hairSwayPivots: THREE.Object3D[];
  wingLeftPivot: THREE.Object3D | null;
  wingRightPivot: THREE.Object3D | null;
  capePivot: THREE.Object3D | null;
  floatingOrb: THREE.Object3D | null;
  catEarLeft: THREE.Object3D | null;
  catEarRight: THREE.Object3D | null;
  selectionRing: THREE.Mesh;
  shadowPlane: THREE.Mesh;
  baseScale: number;
  baseBrowY: number;
  baseOrbY: number;
  appearanceHash: string;
  disposables: Array<{ dispose: () => void }>;
  // Dynamic physics & animation state (kept outside React)
  vel: THREE.Vector3;
  posY: number;
  velY: number;
  hairSpringAngle: number;
  hairSpringVel: number;
  blinkTimer: number;
  blinkDuration: number;
  isBlinking: boolean;
  doubleBlinkQueued: boolean;
  saccadeTimer: number;
  saccadeTargetX: number;
  saccadeTargetY: number;
  actionName: 'none' | 'wave' | 'jump' | 'spin' | 'nod' | 'cheer';
  actionTimer: number;
  currentHappiness: number;
  currentAnger: number;
  currentSadness: number;
  currentSurprise: number;
  currentMouthOpen: number;
  currentBlink: number;
  currentBrowRaise: number;
  currentHeadYaw: number;
  currentHeadPitch: number;
  currentHeadRoll: number;
}

export function hashAppearance(a: CharacterAppearance): string {
  return JSON.stringify(a);
}

let sharedShadowTex: THREE.CanvasTexture | null = null;

function track<T extends { dispose: () => void }>(list: Array<{ dispose: () => void }>, item: T): T {
  list.push(item);
  return item;
}

export function buildAvatarRig(character: VTuberCharacter, maxAniso: number): AvatarRig {
  const a = character.appearance;
  const disposables: Array<{ dispose: () => void }> = [];

  const root = new THREE.Group();
  root.name = `avatar_${character.id}`;

  // Build proportions
  const isChibi = a.build === 'chibi';
  const isTall = a.build === 'tall';
  const isSlim = a.build === 'slim';

  const torsoW = isChibi ? 0.34 : isSlim ? 0.30 : isTall ? 0.35 : 0.34;
  const torsoH = isChibi ? 0.34 : isTall ? 0.56 : 0.48;
  const legH = isChibi ? 0.34 : isTall ? 0.68 : 0.58;
  const headRadius = isChibi ? 0.30 : 0.255;

  // Materials with explicit roughness separation (>= 0.25 between skin/cloth/hair/metal)
  const skinMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.skinTone, roughness: 0.72, metalness: 0.0 })
  );
  const hairMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.hairColor, roughness: 0.38, metalness: 0.08 })
  );
  const hairHighlightMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.hairHighlight, roughness: 0.34, metalness: 0.14 })
  );
  const clothMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.outfitPrimary, roughness: 0.88, metalness: 0.0 })
  );
  const accentMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.outfitSecondary, roughness: 0.36, metalness: 0.45 })
  );
  const bottomMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.bottomColor, roughness: 0.86, metalness: 0.0 })
  );
  const shoeMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.shoeColor, roughness: 0.45, metalness: 0.15 })
  );
  const accessoryMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: a.accessoryColor, roughness: 0.25, metalness: 0.78 })
  );
  const darkTrimMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: '#11141c', roughness: 0.6, metalness: 0.25 })
  );
  const browMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: new THREE.Color(a.hairColor).multiplyScalar(0.55), roughness: 0.8, metalness: 0.0 })
  );
  const blushMat = track(
    disposables,
    new THREE.MeshBasicMaterial({
      color: '#ff6b81',
      transparent: true,
      opacity: THREE.MathUtils.clamp(a.blush * 0.65, 0, 0.7),
      depthWrite: false,
    })
  );
  const mouthInMat = track(
    disposables,
    new THREE.MeshBasicMaterial({ color: '#45141e' })
  );
  const lipMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: '#9c4352', roughness: 0.45, metalness: 0.0 })
  );

  // Soft contact shadow plane directly at ground y = 0.006
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  const shadowGeo = track(disposables, new THREE.PlaneGeometry(1.15, 1.15));
  const shadowMat = track(
    disposables,
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  root.add(shadowPlane);

  // Selection ring (subtle amber ground indicator for active character)
  const ringGeo = track(disposables, new THREE.RingGeometry(0.46, 0.52, 40));
  const ringMat = track(
    disposables,
    new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    })
  );
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.015;
  selectionRing.visible = false;
  root.add(selectionRing);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Bottom-center origin: legs reach from y = 0 up to y = legH
  const legSpread = isChibi ? 0.105 : 0.115;
  const createLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legSpread, legH, 0);

    const thighGeo = track(disposables, new THREE.CapsuleGeometry(isSlim ? 0.068 : 0.078, legH * 0.62, 6, 12));
    const legMesh = new THREE.Mesh(thighGeo, bottomMat);
    legMesh.position.y = -legH * 0.42;
    legMesh.castShadow = true;
    pivot.add(legMesh);

    // Boot / sneaker assembly (composite 3 parts)
    const shoeBaseGeo = track(disposables, new THREE.BoxGeometry(0.145, 0.095, 0.23));
    const shoeBase = new THREE.Mesh(shoeBaseGeo, shoeMat);
    shoeBase.position.set(0, -legH + 0.055, 0.045);
    shoeBase.castShadow = true;
    pivot.add(shoeBase);

    const soleGeo = track(disposables, new THREE.BoxGeometry(0.155, 0.032, 0.245));
    const sole = new THREE.Mesh(soleGeo, darkTrimMat);
    sole.position.set(0, -legH + 0.016, 0.045);
    pivot.add(sole);

    const strapGeo = track(disposables, new THREE.BoxGeometry(0.15, 0.025, 0.08));
    const strap = new THREE.Mesh(strapGeo, accentMat);
    strap.position.set(0, -legH + 0.095, 0.06);
    pivot.add(strap);

    return pivot;
  };

  const leftLegPivot = createLeg(-1);
  const rightLegPivot = createLeg(1);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Pelvis & Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = legH;
  bodyPivot.add(torsoGroup);

  if (a.outfit === 'dress') {
    const skirtGeo = track(disposables, new THREE.CylinderGeometry(torsoW * 0.56, torsoW * 1.15, torsoH * 0.72, 20));
    const skirt = new THREE.Mesh(skirtGeo, bottomMat);
    skirt.position.y = 0.04;
    skirt.castShadow = true;
    torsoGroup.add(skirt);

    const hemGeo = track(disposables, new THREE.TorusGeometry(torsoW * 1.12, 0.02, 8, 28));
    const hem = new THREE.Mesh(hemGeo, accentMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = -torsoH * 0.30;
    torsoGroup.add(hem);
  } else {
    const pelvisGeo = track(disposables, new THREE.CylinderGeometry(torsoW * 0.54, torsoW * 0.62, 0.16, 16));
    const pelvis = new THREE.Mesh(pelvisGeo, bottomMat);
    pelvis.position.y = 0.03;
    pelvis.castShadow = true;
    torsoGroup.add(pelvis);

    const beltGeo = track(disposables, new THREE.CylinderGeometry(torsoW * 0.58, torsoW * 0.58, 0.042, 16));
    const belt = new THREE.Mesh(beltGeo, darkTrimMat);
    belt.position.y = 0.095;
    torsoGroup.add(belt);

    const buckleGeo = track(disposables, new THREE.BoxGeometry(0.08, 0.052, 0.03));
    const buckle = new THREE.Mesh(buckleGeo, accentMat);
    buckle.position.set(0, 0.095, torsoW * 0.55);
    torsoGroup.add(buckle);
  }

  // Main upper torso
  const chestGeo = track(disposables, new THREE.CapsuleGeometry(torsoW * 0.54, torsoH * 0.45, 8, 18));
  const chest = new THREE.Mesh(chestGeo, clothMat);
  chest.position.y = torsoH * 0.58;
  chest.scale.set(1.04, 1.0, 0.72);
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Outfit-specific layered details
  if (a.outfit === 'hoodie') {
    const hoodGeo = track(disposables, new THREE.TorusGeometry(0.145, 0.052, 10, 20));
    const hood = new THREE.Mesh(hoodGeo, clothMat);
    hood.position.set(0, torsoH * 0.96, -0.05);
    hood.rotation.x = Math.PI * 0.36;
    torsoGroup.add(hood);

    const pocketGeo = track(disposables, new THREE.BoxGeometry(0.24, 0.11, 0.06));
    const pocket = new THREE.Mesh(pocketGeo, accentMat);
    pocket.position.set(0, torsoH * 0.34, 0.13);
    torsoGroup.add(pocket);

    for (const s of [-1, 1]) {
      const cordGeo = track(disposables, new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6));
      const cord = new THREE.Mesh(cordGeo, accentMat);
      cord.position.set(s * 0.05, torsoH * 0.74, 0.155);
      torsoGroup.add(cord);
    }
  } else if (a.outfit === 'streetJacket' || a.outfit === 'cyberVest') {
    for (const s of [-1, 1]) {
      const lapelGeo = track(disposables, new THREE.BoxGeometry(0.09, torsoH * 0.78, 0.05));
      const lapel = new THREE.Mesh(lapelGeo, accentMat);
      lapel.position.set(s * 0.105, torsoH * 0.58, 0.135);
      lapel.rotation.z = s * 0.08;
      torsoGroup.add(lapel);
    }
    const collarGeo = track(disposables, new THREE.CylinderGeometry(0.14, 0.17, 0.09, 16, 1, true));
    const collar = new THREE.Mesh(collarGeo, darkTrimMat);
    collar.position.set(0, torsoH * 0.97, 0);
    torsoGroup.add(collar);
    if (a.outfit === 'cyberVest') {
      const plateGeo = track(disposables, new THREE.BoxGeometry(0.25, 0.18, 0.05));
      const plate = new THREE.Mesh(plateGeo, darkTrimMat);
      plate.position.set(0, torsoH * 0.62, 0.145);
      torsoGroup.add(plate);
      const badgeGeo = track(disposables, new THREE.BoxGeometry(0.10, 0.025, 0.02));
      const badge = new THREE.Mesh(badgeGeo, accessoryMat);
      badge.position.set(0, torsoH * 0.64, 0.175);
      torsoGroup.add(badge);
    }
  } else if (a.outfit === 'blazer') {
    const shirtGeo = track(disposables, new THREE.BoxGeometry(0.14, torsoH * 0.55, 0.05));
    const shirtMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 }));
    const shirt = new THREE.Mesh(shirtGeo, shirtMat);
    shirt.position.set(0, torsoH * 0.68, 0.13);
    torsoGroup.add(shirt);

    const tieGeo = track(disposables, new THREE.ConeGeometry(0.036, 0.22, 4));
    const tie = new THREE.Mesh(tieGeo, accentMat);
    tie.position.set(0, torsoH * 0.68, 0.16);
    tie.rotation.z = Math.PI;
    torsoGroup.add(tie);
  } else if (a.outfit === 'sweater') {
    const turtleneckGeo = track(disposables, new THREE.CylinderGeometry(0.115, 0.14, 0.11, 16));
    const turtleneck = new THREE.Mesh(turtleneckGeo, accentMat);
    turtleneck.position.set(0, torsoH * 0.96, 0);
    torsoGroup.add(turtleneck);
  } else if (a.outfit === 'dress') {
    const ribbonGeo = track(disposables, new THREE.BoxGeometry(0.14, 0.045, 0.04));
    const ribbon = new THREE.Mesh(ribbonGeo, accentMat);
    ribbon.position.set(0, torsoH * 0.78, 0.145);
    torsoGroup.add(ribbon);
  }

  // Back accessories
  let wingLeftPivot: THREE.Object3D | null = null;
  let wingRightPivot: THREE.Object3D | null = null;
  let capePivot: THREE.Object3D | null = null;
  let floatingOrb: THREE.Object3D | null = null;

  if (a.backAccessory === 'backpack') {
    const packGeo = track(disposables, new THREE.BoxGeometry(0.28, 0.32, 0.14));
    const pack = new THREE.Mesh(packGeo, darkTrimMat);
    pack.position.set(0, torsoH * 0.60, -0.18);
    pack.castShadow = true;
    torsoGroup.add(pack);
    const flapGeo = track(disposables, new THREE.BoxGeometry(0.29, 0.10, 0.15));
    const flap = new THREE.Mesh(flapGeo, accentMat);
    flap.position.set(0, torsoH * 0.74, -0.185);
    torsoGroup.add(flap);
  } else if (a.backAccessory === 'wings') {
    const makeWing = (side: -1 | 1) => {
      const p = new THREE.Group();
      p.position.set(side * 0.12, torsoH * 0.72, -0.15);
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(side * 0.25, 0.28, side * 0.56, 0.16);
      wingShape.quadraticCurveTo(side * 0.42, -0.02, side * 0.48, -0.16);
      wingShape.quadraticCurveTo(side * 0.22, -0.10, 0, -0.18);
      wingShape.closePath();
      const geo = track(
        disposables,
        new THREE.ExtrudeGeometry(wingShape, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 })
      );
      const mat = track(disposables, new THREE.MeshStandardMaterial({ color: a.accessoryColor, roughness: 0.32, metalness: 0.35 }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      p.add(mesh);
      return p;
    };
    wingLeftPivot = makeWing(-1);
    wingRightPivot = makeWing(1);
    torsoGroup.add(wingLeftPivot, wingRightPivot);
  } else if (a.backAccessory === 'cape') {
    capePivot = new THREE.Group();
    capePivot.position.set(0, torsoH * 0.92, -0.13);
    const capeGeo = track(disposables, new THREE.BoxGeometry(0.46, 0.68, 0.032));
    const cape = new THREE.Mesh(capeGeo, accentMat);
    cape.position.set(0, -0.34, -0.04);
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    capePivot.add(cape);
    torsoGroup.add(capePivot);
  } else if (a.backAccessory === 'floatingOrb') {
    floatingOrb = new THREE.Group();
    floatingOrb.position.set(0.52, torsoH * 1.15, -0.08);
    const coreGeo = track(disposables, new THREE.SphereGeometry(0.085, 16, 16));
    const coreMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.22, metalness: 0.85 })
    );
    floatingOrb.add(new THREE.Mesh(coreGeo, coreMat));
    const ringOrbGeo = track(disposables, new THREE.TorusGeometry(0.13, 0.015, 8, 24));
    const ringOrbMat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        color: a.accessoryColor,
        emissive: a.accessoryColor,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      })
    );
    const orbRing = new THREE.Mesh(ringOrbGeo, ringOrbMat);
    orbRing.rotation.x = Math.PI / 2.4;
    floatingOrb.add(orbRing);
    torsoGroup.add(floatingOrb);
  }

  // Arms (shoulder -> upper arm -> forearm -> hand + optional prop)
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (torsoW * 0.64), torsoH * 0.84, 0);

    const upperLen = isChibi ? 0.19 : 0.27;
    const upperGeo = track(disposables, new THREE.CapsuleGeometry(0.056, upperLen * 0.65, 6, 10));
    const upperMesh = new THREE.Mesh(upperGeo, clothMat);
    upperMesh.position.y = -upperLen * 0.45;
    upperMesh.castShadow = true;
    shoulder.add(upperMesh);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.y = -upperLen;
    shoulder.add(forearmPivot);

    const foreLen = isChibi ? 0.18 : 0.25;
    const foreGeo = track(disposables, new THREE.CapsuleGeometry(0.048, foreLen * 0.62, 6, 10));
    const foreMesh = new THREE.Mesh(foreGeo, skinMat);
    foreMesh.position.y = -foreLen * 0.42;
    foreMesh.castShadow = true;
    forearmPivot.add(foreMesh);

    const cuffGeo = track(disposables, new THREE.CylinderGeometry(0.056, 0.054, 0.06, 12));
    const cuff = new THREE.Mesh(cuffGeo, accentMat);
    cuff.position.y = -0.02;
    forearmPivot.add(cuff);

    const handGeo = track(disposables, new THREE.SphereGeometry(0.052, 12, 12));
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -foreLen * 0.92;
    hand.castShadow = true;
    forearmPivot.add(hand);

    // Hand prop on right hand (side === 1)
    if (side === 1 && a.handProp !== 'none') {
      const propGroup = new THREE.Group();
      propGroup.position.set(0, -foreLen * 0.92, 0.06);
      if (a.handProp === 'microphone') {
        const handleGeo = track(disposables, new THREE.CylinderGeometry(0.018, 0.015, 0.20, 10));
        const handle = new THREE.Mesh(handleGeo, darkTrimMat);
        handle.rotation.x = Math.PI * 0.35;
        propGroup.add(handle);
        const grilleGeo = track(disposables, new THREE.SphereGeometry(0.042, 12, 12));
        const grille = new THREE.Mesh(grilleGeo, accessoryMat);
        grille.position.set(0, 0.055, 0.09);
        propGroup.add(grille);
      } else if (a.handProp === 'wand') {
        const stickGeo = track(disposables, new THREE.CylinderGeometry(0.012, 0.010, 0.44, 8));
        const stick = new THREE.Mesh(stickGeo, darkTrimMat);
        stick.rotation.x = Math.PI * 0.3;
        stick.position.set(0, 0.07, 0.09);
        propGroup.add(stick);
        const gemGeo = track(disposables, new THREE.OctahedronGeometry(0.055, 0));
        const gemMat = track(
          disposables,
          new THREE.MeshStandardMaterial({
            color: a.accessoryColor,
            emissive: a.accessoryColor,
            emissiveIntensity: 0.45,
            roughness: 0.15,
            metalness: 0.6,
          })
        );
        const gem = new THREE.Mesh(gemGeo, gemMat);
        gem.position.set(0, 0.21, 0.25);
        propGroup.add(gem);
      } else if (a.handProp === 'gamepad') {
        const bodyGeo = track(disposables, new THREE.BoxGeometry(0.18, 0.06, 0.09));
        const gp = new THREE.Mesh(bodyGeo, darkTrimMat);
        gp.position.set(0, 0, 0.04);
        propGroup.add(gp);
        const btnGeo = track(disposables, new THREE.CylinderGeometry(0.012, 0.012, 0.02, 8));
        const btn = new THREE.Mesh(btnGeo, accentMat);
        btn.position.set(0.05, 0.032, 0.04);
        propGroup.add(btn);
      } else if (a.handProp === 'mug') {
        const cupGeo = track(disposables, new THREE.CylinderGeometry(0.048, 0.042, 0.11, 14));
        const cup = new THREE.Mesh(cupGeo, accentMat);
        cup.position.set(0, 0.02, 0.04);
        propGroup.add(cup);
      }
      forearmPivot.add(propGroup);
    }

    return { shoulder, forearmPivot };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  leftArm.shoulder.rotation.z = -0.14;
  rightArm.shoulder.rotation.z = 0.14;
  torsoGroup.add(leftArm.shoulder, rightArm.shoulder);

  // Neck
  const neckGeo = track(disposables, new THREE.CylinderGeometry(0.068, 0.078, 0.12, 12));
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = torsoH + 0.05;
  torsoGroup.add(neck);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.y = torsoH + headRadius * 0.92 + 0.08;
  torsoGroup.add(headGroup);

  const headGeo = track(disposables, new THREE.SphereGeometry(headRadius, 28, 24));
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.scale.set(1.02, 0.98, 0.95);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle cute ears
  for (const s of [-1, 1]) {
    const earGeo = track(disposables, new THREE.SphereGeometry(0.048, 10, 10));
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(s * headRadius * 0.98, -0.01, 0);
    ear.scale.set(0.55, 1.0, 0.72);
    headGroup.add(ear);
  }

  // Cute small nose
  const noseGeo = track(disposables, new THREE.ConeGeometry(0.016, 0.032, 6));
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.028, headRadius * 0.94);
  headGroup.add(nose);

  // Eyes (curved disks seated snugly on front face with blink eyelids)
  const eyeTex = track(disposables, createEyeTexture(a.eyeColor, a.eyeStyle, maxAniso));
  const eyeMat = track(disposables, new THREE.MeshBasicMaterial({ map: eyeTex }));
  const eyeGeo = track(disposables, new THREE.SphereGeometry(headRadius * 0.25, 18, 16));
  const eyelidGeo = track(disposables, new THREE.SphereGeometry(headRadius * 0.268, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const eyelidMat = track(disposables, new THREE.MeshStandardMaterial({ color: a.skinTone, roughness: 0.72 }));

  const eyeX = headRadius * 0.36;
  const eyeY = headRadius * 0.08;
  const eyeZ = headRadius * 0.78;

  const makeEye = (side: -1 | 1) => {
    const eyeBall = new THREE.Mesh(eyeGeo, eyeMat);
    eyeBall.position.set(side * eyeX, eyeY, eyeZ);
    eyeBall.rotation.y = -Math.PI / 2 + side * 0.22;
    eyeBall.scale.set(1.0, 1.06, 0.52);
    headGroup.add(eyeBall);

    const eyelid = new THREE.Mesh(eyelidGeo, eyelidMat);
    eyelid.position.set(side * eyeX, eyeY, eyeZ);
    eyelid.rotation.x = -Math.PI * 0.45; // open position
    eyelid.rotation.y = side * 0.22;
    eyelid.scale.set(1.06, 1.12, 0.58);
    headGroup.add(eyelid);

    // Upper lash line
    const lashGeo = track(disposables, new THREE.TorusGeometry(headRadius * 0.22, 0.011, 6, 16, Math.PI * 0.85));
    const lash = new THREE.Mesh(lashGeo, darkTrimMat);
    lash.position.set(side * eyeX, eyeY + 0.018, eyeZ + headRadius * 0.13);
    lash.rotation.z = Math.PI * 0.08;
    lash.rotation.y = side * 0.22;
    headGroup.add(lash);

    return { eyeBall, eyelid };
  };

  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);

  // Expressive eyebrows
  const browGeo = track(disposables, new THREE.BoxGeometry(headRadius * 0.42, 0.024 * a.browThickness, 0.028));
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-eyeX, eyeY + headRadius * 0.34, headRadius * 0.87);
  leftBrow.rotation.y = -0.22;
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(eyeX, eyeY + headRadius * 0.34, headRadius * 0.87);
  rightBrow.rotation.y = 0.22;
  headGroup.add(rightBrow);

  // Blush cheeks
  const blushGeo = track(disposables, new THREE.CircleGeometry(headRadius * 0.145, 16));
  const leftBlush = new THREE.Mesh(blushGeo, blushMat);
  leftBlush.position.set(-headRadius * 0.50, -headRadius * 0.16, headRadius * 0.82);
  leftBlush.rotation.y = -0.45;
  leftBlush.scale.set(1.25, 0.65, 1);
  headGroup.add(leftBlush);

  const rightBlush = new THREE.Mesh(blushGeo, blushMat);
  rightBlush.position.set(headRadius * 0.50, -headRadius * 0.16, headRadius * 0.82);
  rightBlush.rotation.y = 0.45;
  rightBlush.scale.set(1.25, 0.65, 1);
  headGroup.add(rightBlush);

  // Mouth (articulated cavity + dual smile/frown curves)
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -headRadius * 0.34, headRadius * 0.90);
  headGroup.add(mouthGroup);

  const mouthOpenGeo = track(disposables, new THREE.CircleGeometry(0.052, 16));
  const mouthOpenMesh = new THREE.Mesh(mouthOpenGeo, mouthInMat);
  mouthOpenMesh.scale.set(1.15, 0.08, 1);
  mouthGroup.add(mouthOpenMesh);

  const lipSegGeo = track(disposables, new THREE.BoxGeometry(0.046, 0.013, 0.018));
  const mouthSmileLeft = new THREE.Mesh(lipSegGeo, lipMat);
  mouthSmileLeft.position.set(-0.022, 0, 0.008);
  mouthGroup.add(mouthSmileLeft);

  const mouthSmileRight = new THREE.Mesh(lipSegGeo, lipMat);
  mouthSmileRight.position.set(0.022, 0, 0.008);
  mouthGroup.add(mouthSmileRight);

  // Hair System + spring sway pivots
  const hairSwayPivots: THREE.Object3D[] = [];

  // Base hair cap
  const capGeo = track(disposables, new THREE.SphereGeometry(headRadius * 1.09, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62));
  const hairCap = new THREE.Mesh(capGeo, hairMat);
  hairCap.rotation.x = -0.18;
  hairCap.position.y = 0.015;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  // Front bangs
  for (let i = -2; i <= 2; i++) {
    const bangGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.21, headRadius * 0.54, 7));
    const bang = new THREE.Mesh(bangGeo, i === 0 ? hairHighlightMat : hairMat);
    bang.position.set(i * headRadius * 0.27, headRadius * 0.54, headRadius * 0.78 - Math.abs(i) * 0.04);
    bang.rotation.x = Math.PI + 0.18;
    bang.rotation.z = -i * 0.12;
    bang.castShadow = true;
    headGroup.add(bang);
  }

  // Side face-framing locks
  for (const s of [-1, 1]) {
    const lockGeo = track(disposables, new THREE.CapsuleGeometry(headRadius * 0.13, headRadius * 0.72, 6, 10));
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(s * headRadius * 0.90, -0.02, headRadius * 0.34);
    lock.rotation.z = s * -0.12;
    headGroup.add(lock);
  }

  // Back/style hair variations
  if (a.hairStyle === 'bob') {
    const backPivot = new THREE.Group();
    backPivot.position.set(0, 0.02, -headRadius * 0.62);
    const backGeo = track(disposables, new THREE.CylinderGeometry(headRadius * 0.96, headRadius * 1.12, headRadius * 1.15, 16, 1, false, Math.PI * 0.25, Math.PI * 1.5));
    const backMesh = new THREE.Mesh(backGeo, hairMat);
    backMesh.rotation.y = Math.PI * 0.5;
    backMesh.position.y = -headRadius * 0.30;
    backMesh.castShadow = true;
    backPivot.add(backMesh);
    headGroup.add(backPivot);
    hairSwayPivots.push(backPivot);
  } else if (a.hairStyle === 'ponytail') {
    const ponyPivot = new THREE.Group();
    ponyPivot.position.set(0, headRadius * 0.45, -headRadius * 0.92);
    const tieGeo = track(disposables, new THREE.TorusGeometry(0.055, 0.018, 8, 16));
    const tie = new THREE.Mesh(tieGeo, accessoryMat);
    ponyPivot.add(tie);
    const tailGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.34, headRadius * 1.9, 10));
    const tail = new THREE.Mesh(tailGeo, hairMat);
    tail.position.set(0, -headRadius * 0.85, -0.08);
    tail.rotation.x = Math.PI + 0.16;
    tail.castShadow = true;
    ponyPivot.add(tail);
    const tipGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.20, headRadius * 0.72, 10));
    const tip = new THREE.Mesh(tipGeo, hairHighlightMat);
    tip.position.set(0, -headRadius * 1.48, -0.18);
    tip.rotation.x = Math.PI + 0.16;
    ponyPivot.add(tip);
    headGroup.add(ponyPivot);
    hairSwayPivots.push(ponyPivot);
  } else if (a.hairStyle === 'twinTails') {
    for (const s of [-1, 1]) {
      const ttPivot = new THREE.Group();
      ttPivot.position.set(s * headRadius * 0.98, headRadius * 0.42, -headRadius * 0.25);
      const bandGeo = track(disposables, new THREE.TorusGeometry(0.048, 0.016, 8, 14));
      ttPivot.add(new THREE.Mesh(bandGeo, accessoryMat));
      const tailGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.28, headRadius * 2.1, 10));
      const tail = new THREE.Mesh(tailGeo, hairMat);
      tail.position.set(s * 0.08, -headRadius * 0.92, -0.05);
      tail.rotation.x = Math.PI;
      tail.rotation.z = s * 0.22;
      tail.castShadow = true;
      ttPivot.add(tail);
      const tipGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.18, headRadius * 0.75, 10));
      const tip = new THREE.Mesh(tipGeo, hairHighlightMat);
      tip.position.set(s * 0.21, -headRadius * 1.62, -0.05);
      tip.rotation.x = Math.PI;
      tip.rotation.z = s * 0.22;
      ttPivot.add(tip);
      headGroup.add(ttPivot);
      hairSwayPivots.push(ttPivot);
    }
  } else if (a.hairStyle === 'longWave') {
    const wavePivot = new THREE.Group();
    wavePivot.position.set(0, 0.0, -headRadius * 0.56);
    const waveGeo = track(disposables, new THREE.BoxGeometry(headRadius * 1.95, headRadius * 2.25, headRadius * 0.65));
    const wave = new THREE.Mesh(waveGeo, hairMat);
    wave.position.y = -headRadius * 0.98;
    wave.castShadow = true;
    wavePivot.add(wave);
    const streakGeo = track(disposables, new THREE.BoxGeometry(headRadius * 1.85, headRadius * 0.45, headRadius * 0.68));
    const streak = new THREE.Mesh(streakGeo, hairHighlightMat);
    streak.position.y = -headRadius * 1.85;
    wavePivot.add(streak);
    headGroup.add(wavePivot);
    hairSwayPivots.push(wavePivot);
  } else if (a.hairStyle === 'spiky') {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const spikeGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.28, headRadius * 0.85, 6));
      const spike = new THREE.Mesh(spikeGeo, i % 3 === 0 ? hairHighlightMat : hairMat);
      spike.position.set(Math.cos(ang) * headRadius * 0.56, headRadius * 0.88, Math.sin(ang) * headRadius * 0.56);
      spike.rotation.z = -Math.cos(ang) * 0.65;
      spike.rotation.x = Math.sin(ang) * 0.65;
      spike.castShadow = true;
      headGroup.add(spike);
    }
  } else if (a.hairStyle === 'curly') {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const puffGeo = track(disposables, new THREE.SphereGeometry(headRadius * 0.42, 10, 10));
      const puff = new THREE.Mesh(puffGeo, i % 4 === 0 ? hairHighlightMat : hairMat);
      puff.position.set(Math.cos(ang) * headRadius * 0.72, headRadius * 0.48 + (i % 2) * 0.08, Math.sin(ang) * headRadius * 0.72);
      puff.castShadow = true;
      headGroup.add(puff);
    }
  }

  // Head Accessories
  let catEarLeft: THREE.Object3D | null = null;
  let catEarRight: THREE.Object3D | null = null;

  if (a.headAccessory === 'catEars') {
    for (const s of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(s * headRadius * 0.62, headRadius * 0.90, 0.02);
      const outerGeo = track(disposables, new THREE.ConeGeometry(0.085, 0.19, 4));
      const outer = new THREE.Mesh(outerGeo, hairMat);
      outer.position.y = 0.07;
      outer.rotation.z = s * -0.25;
      outer.castShadow = true;
      earPivot.add(outer);
      const innerGeo = track(disposables, new THREE.ConeGeometry(0.05, 0.12, 4));
      const inner = new THREE.Mesh(innerGeo, accessoryMat);
      inner.position.set(s * 0.008, 0.06, 0.028);
      inner.rotation.z = s * -0.25;
      earPivot.add(inner);
      headGroup.add(earPivot);
      if (s === -1) catEarLeft = earPivot;
      else catEarRight = earPivot;
    }
  } else if (a.headAccessory === 'headphones') {
    const bandGeo = track(disposables, new THREE.TorusGeometry(headRadius * 1.12, 0.028, 10, 28, Math.PI));
    const band = new THREE.Mesh(bandGeo, darkTrimMat);
    band.position.y = 0.04;
    headGroup.add(band);
    for (const s of [-1, 1]) {
      const cupGeo = track(disposables, new THREE.CylinderGeometry(0.095, 0.095, 0.07, 18));
      const cup = new THREE.Mesh(cupGeo, accessoryMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(s * headRadius * 1.12, 0.01, 0);
      cup.castShadow = true;
      headGroup.add(cup);
      const padGeo = track(disposables, new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18));
      const pad = new THREE.Mesh(padGeo, darkTrimMat);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(s * headRadius * 1.04, 0.01, 0);
      headGroup.add(pad);
    }
  } else if (a.headAccessory === 'glasses') {
    const frameGeo = track(disposables, new THREE.TorusGeometry(headRadius * 0.25, 0.012, 8, 22));
    for (const s of [-1, 1]) {
      const frame = new THREE.Mesh(frameGeo, accessoryMat);
      frame.position.set(s * eyeX, eyeY, headRadius * 0.94);
      headGroup.add(frame);
    }
    const bridgeGeo = track(disposables, new THREE.BoxGeometry(eyeX * 0.95, 0.015, 0.015));
    const bridge = new THREE.Mesh(bridgeGeo, accessoryMat);
    bridge.position.set(0, eyeY + 0.01, headRadius * 0.94);
    headGroup.add(bridge);
  } else if (a.headAccessory === 'visor') {
    const visorGeo = track(disposables, new THREE.CylinderGeometry(headRadius * 1.04, headRadius * 1.04, 0.11, 24, 1, true, -Math.PI * 0.34, Math.PI * 0.68));
    const visorMat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        color: a.accessoryColor,
        emissive: a.accessoryColor,
        emissiveIntensity: 0.3,
        roughness: 0.12,
        metalness: 0.6,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, eyeY + 0.01, 0.02);
    headGroup.add(visor);
  } else if (a.headAccessory === 'halo') {
    const haloGeo = track(disposables, new THREE.TorusGeometry(0.18, 0.018, 10, 32));
    const haloMat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        color: a.accessoryColor,
        emissive: a.accessoryColor,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.8,
      })
    );
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, headRadius * 1.48, -0.02);
    headGroup.add(halo);
  } else if (a.headAccessory === 'horns') {
    for (const s of [-1, 1]) {
      const hornGeo = track(disposables, new THREE.ConeGeometry(0.048, 0.24, 8));
      const horn = new THREE.Mesh(hornGeo, accessoryMat);
      horn.position.set(s * headRadius * 0.56, headRadius * 0.96, 0.08);
      horn.rotation.z = s * -0.45;
      horn.rotation.x = 0.2;
      horn.castShadow = true;
      headGroup.add(horn);
    }
  } else if (a.headAccessory === 'crown') {
    const bandGeo = track(disposables, new THREE.CylinderGeometry(0.15, 0.13, 0.09, 12));
    const crown = new THREE.Mesh(bandGeo, accessoryMat);
    crown.position.set(0, headRadius * 1.15, 0);
    crown.castShadow = true;
    headGroup.add(crown);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const tipGeo = track(disposables, new THREE.ConeGeometry(0.032, 0.08, 4));
      const tip = new THREE.Mesh(tipGeo, accessoryMat);
      tip.position.set(Math.cos(ang) * 0.135, headRadius * 1.36, Math.sin(ang) * 0.135);
      headGroup.add(tip);
    }
  } else if (a.headAccessory === 'beanie') {
    const beanieGeo = track(disposables, new THREE.SphereGeometry(headRadius * 1.12, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48));
    const beanie = new THREE.Mesh(beanieGeo, accessoryMat);
    beanie.position.y = 0.04;
    headGroup.add(beanie);
    const cuffGeo = track(disposables, new THREE.TorusGeometry(headRadius * 1.09, 0.042, 10, 24));
    const cuff = new THREE.Mesh(cuffGeo, darkTrimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.10;
    headGroup.add(cuff);
  } else if (a.headAccessory === 'ribbon') {
    const knotGeo = track(disposables, new THREE.SphereGeometry(0.042, 10, 10));
    const knot = new THREE.Mesh(knotGeo, accessoryMat);
    knot.position.set(headRadius * 0.56, headRadius * 0.88, 0.08);
    headGroup.add(knot);
    for (const s of [-1, 1]) {
      const wingGeo = track(disposables, new THREE.ConeGeometry(0.06, 0.14, 6));
      const bow = new THREE.Mesh(wingGeo, accessoryMat);
      bow.position.set(headRadius * 0.56 + s * 0.07, headRadius * 0.90, 0.08);
      bow.rotation.z = s * Math.PI * 0.42;
      headGroup.add(bow);
    }
  }

  root.scale.setScalar(a.heightScale);
  root.position.set(character.position.x, 0, character.position.z);
  root.rotation.y = character.facingYaw;

  return {
    id: character.id,
    root,
    bodyPivot,
    torsoGroup,
    headGroup,
    leftArmPivot: leftArm.shoulder,
    rightArmPivot: rightArm.shoulder,
    leftForearmPivot: leftArm.forearmPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot,
    rightLegPivot,
    leftEyelid: leftEye.eyelid,
    rightEyelid: rightEye.eyelid,
    leftBrow,
    rightBrow,
    leftEyeBall: leftEye.eyeBall,
    rightEyeBall: rightEye.eyeBall,
    leftBlush,
    rightBlush,
    mouthGroup,
    mouthOpenMesh,
    mouthSmileLeft,
    mouthSmileRight,
    hairSwayPivots,
    wingLeftPivot,
    wingRightPivot,
    capePivot,
    floatingOrb,
    catEarLeft,
    catEarRight,
    selectionRing,
    shadowPlane,
    baseScale: a.heightScale,
    baseBrowY: eyeY + headRadius * 0.34,
    baseOrbY: torsoH * 1.15,
    appearanceHash: hashAppearance(a),
    disposables,
    vel: new THREE.Vector3(),
    posY: 0,
    velY: 0,
    hairSpringAngle: 0,
    hairSpringVel: 0,
    blinkTimer: 1.5 + Math.random() * 3.0,
    blinkDuration: 0,
    isBlinking: false,
    doubleBlinkQueued: false,
    saccadeTimer: 0.8 + Math.random() * 1.8,
    saccadeTargetX: 0,
    saccadeTargetY: 0,
    actionName: 'none',
    actionTimer: 0,
    currentHappiness: character.mood.happiness,
    currentAnger: character.mood.anger,
    currentSadness: character.mood.sadness,
    currentSurprise: character.mood.surprise,
    currentMouthOpen: 0,
    currentBlink: 0,
    currentBrowRaise: 0,
    currentHeadYaw: 0,
    currentHeadPitch: 0,
    currentHeadRoll: 0,
  };
}

export function disposeAvatarRig(rig: AvatarRig) {
  for (const item of rig.disposables) {
    item.dispose();
  }
  rig.disposables.length = 0;
}
