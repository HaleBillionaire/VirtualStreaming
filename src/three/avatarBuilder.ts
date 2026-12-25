import * as THREE from 'three';
import type { CharacterAppearance, ExpressionAction, VTuberCharacter } from '../types/vtuber';
import { DEFAULT_PROPORTIONS } from '../data/presets';
import {
  createContactShadowTexture,
  createEyeTexture,
  createRuneCircleTexture,
  createRuneFurTexture,
  createStarCapeTexture,
} from './textures';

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
  leftEyeSocket: THREE.Group;
  rightEyeSocket: THREE.Group;
  leftClosedLash: THREE.Mesh;
  rightClosedLash: THREE.Mesh;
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
  tailPivot: THREE.Object3D | null;
  wingLeftPivot: THREE.Object3D | null;
  wingRightPivot: THREE.Object3D | null;
  capePivot: THREE.Object3D | null;
  floatingOrb: THREE.Object3D | null;
  runeHaloOuter: THREE.Object3D | null;
  runeHaloInner: THREE.Object3D | null;
  orbitOrbsGroup: THREE.Group | null;
  handOrbGroup: THREE.Object3D | null;
  floorAuraMesh: THREE.Mesh | null;
  animalEarLeft: THREE.Object3D | null;
  animalEarRight: THREE.Object3D | null;
  selectionRing: THREE.Mesh;
  shadowPlane: THREE.Mesh;
  baseScale: number;
  baseEyeY: number;
  baseBrowY: number;
  baseOrbY: number;
  baseEyeScaleY: number;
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
  actionName: ExpressionAction;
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
  const p = { ...DEFAULT_PROPORTIONS, ...(a.proportions ?? {}) };
  const disposables: Array<{ dispose: () => void }> = [];

  const root = new THREE.Group();
  root.name = `avatar_${character.id}`;

  const isFruit = a.species === 'fruit';
  const isAnimal = a.species === 'animal';
  const isChibi = a.build === 'chibi';
  const isTall = a.build === 'tall';
  const isSlim = a.build === 'slim';

  const torsoW = (isChibi ? 0.34 : isSlim ? 0.30 : isTall ? 0.35 : 0.34) * p.torsoWidth;
  const torsoH = (isChibi ? 0.34 : isTall ? 0.56 : 0.48) * p.torsoHeight;
  const legH = (isChibi ? 0.34 : isTall ? 0.68 : 0.58) * p.legLength;
  const headRadius = (isFruit ? 0.31 : isChibi ? 0.295 : 0.255) * p.headScale;
  const shoulderHalf = torsoW * 0.64 * p.shoulderWidth;

  // Materials with explicit roughness separation (>= 0.25 between skin/cloth/hair/metal)
  const runeHex = a.runeColor || '#4ade80';
  const runeFurTex = a.runeMarkings
    ? track(disposables, createRuneFurTexture(a.skinTone, runeHex))
    : null;
  const skinMat = track(
    disposables,
    new THREE.MeshStandardMaterial({
      color: a.runeMarkings ? '#ffffff' : a.skinTone,
      map: runeFurTex ?? undefined,
      emissive: a.runeMarkings ? new THREE.Color(runeHex) : new THREE.Color('#000000'),
      emissiveMap: runeFurTex ?? undefined,
      emissiveIntensity: a.runeMarkings ? 0.35 : 0,
      roughness: isFruit ? 0.42 : 0.72,
      metalness: 0.0,
    })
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
  const leafMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: '#22a046', roughness: 0.55, metalness: 0.0 })
  );
  const browMat = track(
    disposables,
    new THREE.MeshStandardMaterial({
      color: isFruit ? '#1f2937' : new THREE.Color(a.hairColor).multiplyScalar(0.55),
      roughness: 0.8,
      metalness: 0.0,
    })
  );
  const blushMat = track(
    disposables,
    new THREE.MeshBasicMaterial({
      color: '#ff6b81',
      transparent: true,
      opacity: THREE.MathUtils.clamp(a.blush * 0.68, 0, 0.72),
      depthWrite: false,
    })
  );
  const mouthInMat = track(disposables, new THREE.MeshBasicMaterial({ color: '#45141e' }));
  const lipMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#9c4352', roughness: 0.45 }));

  // Soft contact shadow plane directly at ground y = 0.008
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

  // Active character selection ring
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

  // Optional glowing arcane floor circle aura (for runeHalo / orbitOrbs / arcaneMage!)
  let floorAuraMesh: THREE.Mesh | null = null;
  if (a.headAccessory === 'runeHalo' || a.backAccessory === 'orbitOrbs' || a.outfit === 'arcaneMage') {
    const auraTex = track(disposables, createRuneCircleTexture(a.runeColor || a.accessoryColor || '#34d399'));
    const auraGeo = track(disposables, new THREE.PlaneGeometry(2.15, 2.15));
    const auraMat = track(
      disposables,
      new THREE.MeshBasicMaterial({
        map: auraTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    floorAuraMesh = new THREE.Mesh(auraGeo, auraMat);
    floorAuraMesh.rotation.x = -Math.PI / 2;
    floorAuraMesh.position.y = 0.018;
    root.add(floorAuraMesh);
  }

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs
  const legSpread = isChibi ? 0.105 : 0.115 * p.torsoWidth;
  const createLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legSpread, legH, 0);

    const legR = (isSlim ? 0.068 : 0.078) * p.limbThickness;
    const thighGeo = track(disposables, new THREE.CapsuleGeometry(legR, Math.max(0.08, legH * 0.62), 6, 12));
    const legMesh = new THREE.Mesh(thighGeo, isFruit ? bottomMat : bottomMat);
    legMesh.position.y = -legH * 0.42;
    legMesh.castShadow = true;
    pivot.add(legMesh);

    const shoeBaseGeo = track(disposables, new THREE.BoxGeometry(0.145 * p.limbThickness, 0.095, 0.23));
    const shoeBase = new THREE.Mesh(shoeBaseGeo, shoeMat);
    shoeBase.position.set(0, -legH + 0.055, 0.045);
    shoeBase.castShadow = true;
    pivot.add(shoeBase);

    const soleGeo = track(disposables, new THREE.BoxGeometry(0.155 * p.limbThickness, 0.032, 0.245));
    const sole = new THREE.Mesh(soleGeo, darkTrimMat);
    sole.position.set(0, -legH + 0.016, 0.045);
    pivot.add(sole);

    const strapGeo = track(disposables, new THREE.BoxGeometry(0.15 * p.limbThickness, 0.025, 0.08));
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

  if (a.outfit === 'dress' || a.outfit === 'idolSkirt') {
    const flare = p.skirtFlare;
    const skirtGeo = track(
      disposables,
      new THREE.CylinderGeometry(torsoW * 0.56, torsoW * 1.18 * flare, torsoH * 0.72, 22)
    );
    const skirt = new THREE.Mesh(skirtGeo, bottomMat);
    skirt.position.y = 0.04;
    skirt.castShadow = true;
    torsoGroup.add(skirt);

    const hemGeo = track(disposables, new THREE.TorusGeometry(torsoW * 1.14 * flare, 0.022, 8, 28));
    const hem = new THREE.Mesh(hemGeo, accentMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = -torsoH * 0.30;
    torsoGroup.add(hem);

    if (a.outfit === 'idolSkirt') {
      const tierGeo = track(disposables, new THREE.TorusGeometry(torsoW * 0.90 * flare, 0.018, 8, 24));
      const tier = new THREE.Mesh(tierGeo, accentMat);
      tier.rotation.x = Math.PI / 2;
      tier.position.y = -torsoH * 0.08;
      torsoGroup.add(tier);
    }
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
  const chestGeo = track(disposables, new THREE.CapsuleGeometry(torsoW * 0.54, Math.max(0.08, torsoH * 0.45), 8, 18));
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

    const pocketGeo = track(disposables, new THREE.BoxGeometry(0.24 * p.torsoWidth, 0.11, 0.06));
    const pocket = new THREE.Mesh(pocketGeo, accentMat);
    pocket.position.set(0, torsoH * 0.34, torsoW * 0.36);
    torsoGroup.add(pocket);

    for (const s of [-1, 1]) {
      const cordGeo = track(disposables, new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6));
      const cord = new THREE.Mesh(cordGeo, accentMat);
      cord.position.set(s * 0.05, torsoH * 0.74, torsoW * 0.42);
      torsoGroup.add(cord);
    }
  } else if (a.outfit === 'kimono') {
    for (const s of [-1, 1]) {
      const lapelGeo = track(disposables, new THREE.BoxGeometry(0.08, torsoH * 0.75, 0.04));
      const lapel = new THREE.Mesh(lapelGeo, accentMat);
      lapel.position.set(s * 0.07, torsoH * 0.62, torsoW * 0.36);
      lapel.rotation.z = s * -0.32;
      torsoGroup.add(lapel);
    }
    const obiGeo = track(disposables, new THREE.CylinderGeometry(torsoW * 0.62, torsoW * 0.62, 0.14, 18));
    const obi = new THREE.Mesh(obiGeo, accentMat);
    obi.position.set(0, torsoH * 0.25, 0);
    torsoGroup.add(obi);

    const bowGeo = track(disposables, new THREE.BoxGeometry(0.24, 0.16, 0.10));
    const bow = new THREE.Mesh(bowGeo, accentMat);
    bow.position.set(0, torsoH * 0.26, -torsoW * 0.48);
    torsoGroup.add(bow);
  } else if (a.outfit === 'streetJacket' || a.outfit === 'cyberVest') {
    for (const s of [-1, 1]) {
      const lapelGeo = track(disposables, new THREE.BoxGeometry(0.09, torsoH * 0.78, 0.05));
      const lapel = new THREE.Mesh(lapelGeo, accentMat);
      lapel.position.set(s * 0.105 * p.torsoWidth, torsoH * 0.58, torsoW * 0.36);
      lapel.rotation.z = s * 0.08;
      torsoGroup.add(lapel);
    }
    const collarGeo = track(disposables, new THREE.CylinderGeometry(0.14, 0.17, 0.09, 16, 1, true));
    const collar = new THREE.Mesh(collarGeo, darkTrimMat);
    collar.position.set(0, torsoH * 0.97, 0);
    torsoGroup.add(collar);
    if (a.outfit === 'cyberVest') {
      const plateGeo = track(disposables, new THREE.BoxGeometry(0.25 * p.torsoWidth, 0.18, 0.05));
      const plate = new THREE.Mesh(plateGeo, darkTrimMat);
      plate.position.set(0, torsoH * 0.62, torsoW * 0.40);
      torsoGroup.add(plate);
      const badgeGeo = track(disposables, new THREE.BoxGeometry(0.10, 0.025, 0.02));
      const badge = new THREE.Mesh(badgeGeo, accessoryMat);
      badge.position.set(0, torsoH * 0.64, torsoW * 0.44);
      torsoGroup.add(badge);
    }
  } else if (a.outfit === 'blazer') {
    const shirtGeo = track(disposables, new THREE.BoxGeometry(0.14, torsoH * 0.55, 0.05));
    const shirtMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 }));
    const shirt = new THREE.Mesh(shirtGeo, shirtMat);
    shirt.position.set(0, torsoH * 0.68, torsoW * 0.36);
    torsoGroup.add(shirt);
    const tieGeo = track(disposables, new THREE.ConeGeometry(0.036, 0.22, 4));
    const tie = new THREE.Mesh(tieGeo, accentMat);
    tie.position.set(0, torsoH * 0.68, torsoW * 0.42);
    tie.rotation.z = Math.PI;
    torsoGroup.add(tie);
  } else if (a.outfit === 'sweater') {
    const turtleneckGeo = track(disposables, new THREE.CylinderGeometry(0.115, 0.14, 0.11, 16));
    const turtleneck = new THREE.Mesh(turtleneckGeo, accentMat);
    turtleneck.position.set(0, torsoH * 0.96, 0);
    torsoGroup.add(turtleneck);
  } else if (a.outfit === 'dress' || a.outfit === 'idolSkirt') {
    const ribbonGeo = track(disposables, new THREE.BoxGeometry(0.15, 0.05, 0.04));
    const ribbon = new THREE.Mesh(ribbonGeo, accentMat);
    ribbon.position.set(0, torsoH * 0.78, torsoW * 0.40);
    torsoGroup.add(ribbon);
  } else if (a.outfit === 'arcaneMage') {
    // High dramatic flared mage collar (purple interior + gold outer trim)
    const collarGeo = track(
      disposables,
      new THREE.CylinderGeometry(torsoW * 1.18, torsoW * 0.56, 0.24, 18, 1, true, Math.PI * 0.65, Math.PI * 1.7)
    );
    const collarMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: a.outfitPrimary, roughness: 0.52, metalness: 0.2, side: THREE.DoubleSide })
    );
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.set(0, torsoH * 1.02, -0.02);
    torsoGroup.add(collar);

    const collarRimGeo = track(
      disposables,
      new THREE.TorusGeometry(torsoW * 1.14, 0.018, 8, 28, Math.PI * 1.7)
    );
    const collarRim = new THREE.Mesh(collarRimGeo, accentMat);
    collarRim.position.set(0, torsoH * 1.14, -0.02);
    collarRim.rotation.x = Math.PI / 2;
    collarRim.rotation.z = Math.PI * 0.65;
    torsoGroup.add(collarRim);

    // Ornate layered gold-trimmed shoulder pauldrons with glowing emerald gems
    const gemMat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        color: a.runeColor || '#34d399',
        emissive: a.runeColor || '#10b981',
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.5,
      })
    );
    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(
        track(disposables, new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        accentMat
      );
      pauldron.position.set(s * shoulderHalf * 1.04, torsoH * 0.88, 0);
      pauldron.rotation.z = s * -0.45;
      pauldron.scale.set(1.25, 0.88, 1.12);
      torsoGroup.add(pauldron);

      const pGem = new THREE.Mesh(track(disposables, new THREE.OctahedronGeometry(0.036, 0)), gemMat);
      pGem.position.set(s * shoulderHalf * 0.88, torsoH * 0.84, torsoW * 0.36);
      torsoGroup.add(pGem);
    }

    // Center diamond chest crest
    const crest = new THREE.Mesh(track(disposables, new THREE.OctahedronGeometry(0.055, 0)), gemMat);
    crest.scale.set(0.85, 1.25, 0.5);
    crest.position.set(0, torsoH * 0.72, torsoW * 0.44);
    torsoGroup.add(crest);

    // Draped mage front tabard skirt with gold border
    const tabard = new THREE.Mesh(
      track(disposables, new THREE.BoxGeometry(torsoW * 0.62, torsoH * 0.72, 0.03)),
      clothMat
    );
    tabard.position.set(0, -torsoH * 0.12, torsoW * 0.46);
    tabard.rotation.x = -0.14;
    torsoGroup.add(tabard);

    const tabardTrim = new THREE.Mesh(
      track(disposables, new THREE.BoxGeometry(torsoW * 0.66, 0.04, 0.036)),
      accentMat
    );
    tabardTrim.position.set(0, -torsoH * 0.44, torsoW * 0.50);
    torsoGroup.add(tabardTrim);

    // Belt emerald diamond buckle
    const beltGem = new THREE.Mesh(track(disposables, new THREE.OctahedronGeometry(0.048, 0)), gemMat);
    beltGem.position.set(0, 0.095, torsoW * 0.56);
    torsoGroup.add(beltGem);
  }

  // Animal tail with secondary spring sway!
  let tailPivot: THREE.Object3D | null = null;
  if (isAnimal && a.animalKind !== 'frog') {
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.14, -torsoW * 0.44);
    if (a.animalKind === 'bunny' || a.animalKind === 'bear') {
      const puffGeo = track(disposables, new THREE.SphereGeometry(0.12, 14, 14));
      const puff = new THREE.Mesh(puffGeo, hairMat);
      puff.position.set(0, 0.03, -0.09);
      tailPivot.add(puff);
    } else if (a.animalKind === 'fox' || a.animalKind === 'shiba') {
      const tailGeo = track(disposables, new THREE.CapsuleGeometry(0.11, 0.44, 8, 12));
      const tail = new THREE.Mesh(tailGeo, skinMat);
      tail.position.set(0, 0.12, -0.22);
      tail.rotation.x = -0.85;
      tail.castShadow = true;
      tailPivot.add(tail);
      const tipGeo = track(disposables, new THREE.ConeGeometry(0.105, 0.22, 10));
      const tip = new THREE.Mesh(tipGeo, hairMat);
      tip.position.set(0, 0.34, -0.40);
      tip.rotation.x = -0.85;
      tailPivot.add(tip);
    } else {
      // Cat slender curved tail
      const tailGeo = track(disposables, new THREE.CapsuleGeometry(0.045, 0.48, 6, 10));
      const tail = new THREE.Mesh(tailGeo, skinMat);
      tail.position.set(0, 0.18, -0.18);
      tail.rotation.x = -0.6;
      tailPivot.add(tail);
    }
    torsoGroup.add(tailPivot);
  }

  // Back accessories
  let wingLeftPivot: THREE.Object3D | null = null;
  let wingRightPivot: THREE.Object3D | null = null;
  let capePivot: THREE.Object3D | null = null;
  let floatingOrb: THREE.Object3D | null = null;
  let orbitOrbsGroup: THREE.Group | null = null;

  if (a.backAccessory === 'backpack') {
    const packGeo = track(disposables, new THREE.BoxGeometry(0.28, 0.32, 0.14));
    const pack = new THREE.Mesh(packGeo, darkTrimMat);
    pack.position.set(0, torsoH * 0.60, -torsoW * 0.48);
    pack.castShadow = true;
    torsoGroup.add(pack);
    const flapGeo = track(disposables, new THREE.BoxGeometry(0.29, 0.10, 0.15));
    const flap = new THREE.Mesh(flapGeo, accentMat);
    flap.position.set(0, torsoH * 0.74, -torsoW * 0.49);
    torsoGroup.add(flap);
  } else if (a.backAccessory === 'wings') {
    const makeWing = (side: -1 | 1) => {
      const wg = new THREE.Group();
      wg.position.set(side * 0.12, torsoH * 0.72, -torsoW * 0.42);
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
      wg.add(mesh);
      return wg;
    };
    wingLeftPivot = makeWing(-1);
    wingRightPivot = makeWing(1);
    torsoGroup.add(wingLeftPivot, wingRightPivot);
  } else if (a.backAccessory === 'cape') {
    capePivot = new THREE.Group();
    capePivot.position.set(0, torsoH * 0.92, -torsoW * 0.38);
    const capeGeo = track(disposables, new THREE.BoxGeometry(0.46, 0.68, 0.032));
    const cape = new THREE.Mesh(capeGeo, accentMat);
    cape.position.set(0, -0.34, -0.04);
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    capePivot.add(cape);
    torsoGroup.add(capePivot);
  } else if (a.backAccessory === 'starCape') {
    capePivot = new THREE.Group();
    capePivot.position.set(0, torsoH * 0.94, -torsoW * 0.36);
    const starTex = track(disposables, createStarCapeTexture(a.outfitPrimary || '#311b58', '#67e8f9'));
    const starMat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        map: starTex,
        emissive: '#38bdf8',
        emissiveMap: starTex,
        emissiveIntensity: 0.32,
        roughness: 0.62,
        side: THREE.DoubleSide,
      })
    );
    const wideCapeGeo = track(
      disposables,
      new THREE.CylinderGeometry(0.24, 0.68, 0.96, 18, 1, true, Math.PI * 0.58, Math.PI * 0.84)
    );
    const wideCape = new THREE.Mesh(wideCapeGeo, starMat);
    wideCape.position.set(0, -0.44, 0.08);
    wideCape.rotation.x = 0.24;
    wideCape.castShadow = true;
    capePivot.add(wideCape);
    torsoGroup.add(capePivot);
  } else if (a.backAccessory === 'orbitOrbs') {
    orbitOrbsGroup = new THREE.Group();
    orbitOrbsGroup.position.set(0, torsoH * 0.68, 0);
    const orbSpecs = [
      { color: '#38bdf8', angle: 0, radius: 0.82, yOff: 0.28 },
      { color: '#c084fc', angle: (Math.PI * 2) / 3, radius: 0.86, yOff: 0.16 },
      { color: '#4ade80', angle: (Math.PI * 4) / 3, radius: 0.80, yOff: -0.05 },
    ];
    for (const spec of orbSpecs) {
      const orbNode = new THREE.Group();
      orbNode.position.set(Math.cos(spec.angle) * spec.radius, spec.yOff, Math.sin(spec.angle) * spec.radius);
      const sphere = new THREE.Mesh(
        track(disposables, new THREE.SphereGeometry(0.085, 16, 16)),
        track(
          disposables,
          new THREE.MeshStandardMaterial({
            color: spec.color,
            emissive: spec.color,
            emissiveIntensity: 1.1,
            roughness: 0.12,
          })
        )
      );
      orbNode.add(sphere);
      const haloRing = new THREE.Mesh(
        track(disposables, new THREE.TorusGeometry(0.135, 0.012, 8, 24)),
        track(disposables, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 }))
      );
      haloRing.rotation.x = Math.PI / 2.2;
      orbNode.add(haloRing);
      orbitOrbsGroup.add(orbNode);
    }
    torsoGroup.add(orbitOrbsGroup);
  } else if (a.backAccessory === 'floatingOrb') {
    floatingOrb = new THREE.Group();
    floatingOrb.position.set(0.56, torsoH * 1.15, -0.08);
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

  // Arms (respecting armLength, limbThickness, sleeveStyle)
  let handOrbGroup: THREE.Object3D | null = null;
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * shoulderHalf, torsoH * 0.84, 0);

    const upperLen = (isChibi ? 0.19 : 0.27) * p.armLength;
    const armR = 0.056 * p.limbThickness;
    const upperMat = a.sleeveStyle === 'sleeveless' ? skinMat : clothMat;
    const upperGeo = track(disposables, new THREE.CapsuleGeometry(armR, Math.max(0.06, upperLen * 0.65), 6, 10));
    const upperMesh = new THREE.Mesh(upperGeo, upperMat);
    upperMesh.position.y = -upperLen * 0.45;
    upperMesh.castShadow = true;
    shoulder.add(upperMesh);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.y = -upperLen;
    shoulder.add(forearmPivot);

    const foreLen = (isChibi ? 0.18 : 0.25) * p.armLength;
    const foreMat = a.sleeveStyle === 'full' ? clothMat : skinMat;
    const foreGeo = track(disposables, new THREE.CapsuleGeometry(armR * 0.86, Math.max(0.06, foreLen * 0.62), 6, 10));
    const foreMesh = new THREE.Mesh(foreGeo, foreMat);
    foreMesh.position.y = -foreLen * 0.42;
    foreMesh.castShadow = true;
    forearmPivot.add(foreMesh);

    if (a.sleeveStyle !== 'sleeveless') {
      const cuffGeo = track(disposables, new THREE.CylinderGeometry(armR * 1.02, armR * 0.98, 0.055, 12));
      const cuff = new THREE.Mesh(cuffGeo, accentMat);
      cuff.position.y = -0.02;
      forearmPivot.add(cuff);
    }

    const handGeo = track(disposables, new THREE.SphereGeometry(0.052 * p.limbThickness, 12, 12));
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -foreLen * 0.92;
    hand.castShadow = true;
    forearmPivot.add(hand);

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
      } else if (a.handProp === 'arcaneOrb') {
        const orbColor = a.runeColor || a.accessoryColor || '#4ade80';
        const spellGroup = new THREE.Group();
        spellGroup.position.set(0, 0.08, 0.09);
        const core = new THREE.Mesh(
          track(disposables, new THREE.SphereGeometry(0.068, 16, 16)),
          track(
            disposables,
            new THREE.MeshStandardMaterial({
              color: orbColor,
              emissive: orbColor,
              emissiveIntensity: 1.2,
              roughness: 0.1,
            })
          )
        );
        spellGroup.add(core);
        const r1 = new THREE.Mesh(
          track(disposables, new THREE.TorusGeometry(0.11, 0.008, 6, 24)),
          track(disposables, new THREE.MeshBasicMaterial({ color: '#fde68a' }))
        );
        r1.rotation.x = Math.PI / 2.2;
        spellGroup.add(r1);
        const r2 = new THREE.Mesh(
          track(disposables, new THREE.TorusGeometry(0.095, 0.007, 6, 24)),
          track(disposables, new THREE.MeshBasicMaterial({ color: orbColor }))
        );
        r2.rotation.y = Math.PI / 2.5;
        spellGroup.add(r2);
        propGroup.add(spellGroup);
        handOrbGroup = spellGroup;
      }
      forearmPivot.add(propGroup);
    }

    return { shoulder, forearmPivot };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torsoGroup.add(leftArm.shoulder, rightArm.shoulder);

  // Neck
  const neckGeo = track(disposables, new THREE.CylinderGeometry(0.068, 0.078, 0.12, 12));
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = torsoH + 0.05;
  torsoGroup.add(neck);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.y = torsoH + headRadius * 0.90 + 0.08;
  torsoGroup.add(headGroup);

  // Head Shape varies by Species!
  if (isFruit) {
    if (a.fruitKind === 'strawberry') {
      const fruitGeo = track(disposables, new THREE.SphereGeometry(headRadius, 28, 24));
      const fruitMesh = new THREE.Mesh(fruitGeo, skinMat);
      fruitMesh.scale.set(0.98, 1.12, 0.96);
      fruitMesh.castShadow = true;
      headGroup.add(fruitMesh);
      // Cute seeds
      const seedGeo = track(disposables, new THREE.SphereGeometry(0.014, 6, 6));
      const seedMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.4 }));
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        if (Math.sin(ang) > 0.35 && Math.abs(Math.cos(ang)) < 0.72) continue; // keep face clear
        const sy = ((i % 3) - 1) * headRadius * 0.32;
        const sr = headRadius * (0.94 - Math.abs(sy) * 0.25);
        const seed = new THREE.Mesh(seedGeo, seedMat);
        seed.position.set(Math.cos(ang) * sr, sy, Math.sin(ang) * sr);
        headGroup.add(seed);
      }
      // Leafy strawberry calyx crown
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const lGeo = track(disposables, new THREE.ConeGeometry(0.11, 0.26, 4));
        const leaf = new THREE.Mesh(lGeo, leafMat);
        leaf.position.set(Math.cos(ang) * 0.14, headRadius * 1.06, Math.sin(ang) * 0.14);
        leaf.rotation.z = -Math.cos(ang) * 1.2;
        leaf.rotation.x = Math.sin(ang) * 1.2;
        headGroup.add(leaf);
      }
      const stemGeo = track(disposables, new THREE.CylinderGeometry(0.022, 0.028, 0.14, 8));
      const stem = new THREE.Mesh(stemGeo, leafMat);
      stem.position.y = headRadius * 1.24;
      headGroup.add(stem);
    } else if (a.fruitKind === 'pineapple') {
      const fruitGeo = track(disposables, new THREE.CapsuleGeometry(headRadius * 0.88, headRadius * 0.42, 10, 18));
      const fruitMesh = new THREE.Mesh(fruitGeo, skinMat);
      fruitMesh.castShadow = true;
      headGroup.add(fruitMesh);
      // Tall spiky frond crown
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        const fGeo = track(disposables, new THREE.ConeGeometry(0.075, 0.34, 4));
        const frond = new THREE.Mesh(fGeo, leafMat);
        frond.position.set(Math.cos(ang) * 0.09, headRadius * 1.22, Math.sin(ang) * 0.09);
        frond.rotation.z = -Math.cos(ang) * 0.42;
        frond.rotation.x = Math.sin(ang) * 0.42;
        headGroup.add(frond);
      }
    } else if (a.fruitKind === 'avocado') {
      const fruitGeo = track(disposables, new THREE.SphereGeometry(headRadius, 28, 24));
      const fruitMesh = new THREE.Mesh(fruitGeo, skinMat);
      fruitMesh.scale.set(0.95, 1.18, 0.90);
      fruitMesh.castShadow = true;
      headGroup.add(fruitMesh);
      // Glossy brown seed pit on chest belly
      const pitGeo = track(disposables, new THREE.SphereGeometry(torsoW * 0.36, 18, 16));
      const pitMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.25, metalness: 0.1 }));
      const pit = new THREE.Mesh(pitGeo, pitMat);
      pit.position.set(0, torsoH * 0.45, torsoW * 0.36);
      pit.scale.set(1, 1.1, 0.55);
      torsoGroup.add(pit);
      const leafGeo = track(disposables, new THREE.SphereGeometry(0.08, 8, 8));
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.scale.set(1.4, 0.3, 0.8);
      leaf.position.set(0.08, headRadius * 1.18, 0);
      leaf.rotation.z = 0.4;
      headGroup.add(leaf);
    } else if (a.fruitKind === 'watermelon') {
      const fruitGeo = track(disposables, new THREE.SphereGeometry(headRadius, 28, 24));
      const rindMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.48 }));
      const fruitMesh = new THREE.Mesh(fruitGeo, rindMat);
      fruitMesh.scale.set(1.08, 0.98, 0.96);
      fruitMesh.castShadow = true;
      headGroup.add(fruitMesh);
      const faceSliceGeo = track(disposables, new THREE.CircleGeometry(headRadius * 0.80, 24));
      const faceSlice = new THREE.Mesh(faceSliceGeo, skinMat);
      faceSlice.position.set(0, 0, headRadius * 0.84);
      headGroup.add(faceSlice);
    } else {
      // Orange / Peach
      const fruitGeo = track(disposables, new THREE.SphereGeometry(headRadius, 28, 24));
      const fruitMesh = new THREE.Mesh(fruitGeo, skinMat);
      fruitMesh.scale.set(1.05, 0.96, 0.98);
      fruitMesh.castShadow = true;
      headGroup.add(fruitMesh);
      const stemGeo = track(disposables, new THREE.CylinderGeometry(0.02, 0.024, 0.14, 8));
      const stemMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 }));
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = headRadius * 1.04;
      headGroup.add(stem);
      const lGeo = track(disposables, new THREE.SphereGeometry(0.085, 8, 8));
      const leaf = new THREE.Mesh(lGeo, leafMat);
      leaf.scale.set(1.5, 0.28, 0.8);
      leaf.position.set(0.11, headRadius * 1.06, 0);
      leaf.rotation.z = 0.35;
      headGroup.add(leaf);
    }
  } else {
    const headGeo = track(disposables, new THREE.SphereGeometry(headRadius, 28, 24));
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.scale.set(1.02, 0.98, 0.95);
    headMesh.castShadow = true;
    headGroup.add(headMesh);
  }

  // Ears & Snout
  if (!isFruit) {
    for (const s of [-1, 1]) {
      const earGeo = track(disposables, new THREE.SphereGeometry(0.048, 10, 10));
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(s * headRadius * 0.98, -0.01, 0);
      ear.scale.set(0.55, 1.0, 0.72);
      headGroup.add(ear);
    }
  }

  if (isAnimal) {
    if (a.animalKind !== 'frog') {
      const snoutGeo = track(disposables, new THREE.SphereGeometry(headRadius * 0.32, 16, 14));
      const snoutMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#f8f5f0', roughness: 0.72 }));
      const snout = new THREE.Mesh(snoutGeo, snoutMat);
      snout.position.set(0, -headRadius * 0.25, headRadius * 0.80);
      snout.scale.set(1.25, 0.82, 0.75);
      headGroup.add(snout);

      const noseBtnGeo = track(disposables, new THREE.SphereGeometry(0.032, 10, 10));
      const noseBtn = new THREE.Mesh(noseBtnGeo, darkTrimMat);
      noseBtn.position.set(0, -headRadius * 0.14, headRadius * 1.04);
      headGroup.add(noseBtn);
    }
  } else if (!isFruit) {
    const noseGeo = track(disposables, new THREE.ConeGeometry(0.016, 0.032, 6));
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, -0.028, headRadius * 0.94);
    headGroup.add(nose);
  }

  // ---- BULLETPROOF ANIME / VROID BLINKING EYES ----
  const eyeTex = track(disposables, createEyeTexture(a.eyeColor, a.eyeStyle, maxAniso));
  const eyeMat = track(disposables, new THREE.MeshBasicMaterial({ map: eyeTex }));
  const eyeR = headRadius * 0.24 * p.eyeSize;
  const eyeGeo = track(disposables, new THREE.SphereGeometry(eyeR, 18, 16));
  const lashGeo = track(disposables, new THREE.BoxGeometry(eyeR * 2.0, 0.026 * p.eyeSize, 0.03));

  const eyeX = headRadius * 0.35 * p.eyeSpacing;
  const baseEyeY = headRadius * (isFruit ? 0.06 : 0.08);
  const eyeZ = headRadius * 0.82;

  const makeEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * eyeX, baseEyeY, eyeZ);
    headGroup.add(eyeSocket);

    const eyeBall = new THREE.Mesh(eyeGeo, eyeMat);
    eyeBall.rotation.y = -Math.PI / 2 + side * 0.2;
    eyeBall.scale.set(1.0, 1.04, 0.44);
    eyeSocket.add(eyeBall);

    // Crisp dark closed-eyelash line that sweeps across when blinking
    const closedLash = new THREE.Mesh(lashGeo, darkTrimMat);
    closedLash.position.set(side * eyeX, baseEyeY + eyeR * 0.85, eyeZ + eyeR * 0.56);
    closedLash.rotation.y = side * 0.18;
    closedLash.rotation.z = side * -0.06;
    headGroup.add(closedLash);

    return { eyeSocket, eyeBall, closedLash };
  };

  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);

  // Expressive eyebrows
  const browGeo = track(disposables, new THREE.BoxGeometry(headRadius * 0.42, 0.026 * a.browThickness, 0.03));
  const baseBrowY = baseEyeY + headRadius * 0.35 + p.browHeight;
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-eyeX, baseBrowY, headRadius * 0.90);
  leftBrow.rotation.y = -0.22;
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(eyeX, baseBrowY, headRadius * 0.90);
  rightBrow.rotation.y = 0.22;
  headGroup.add(rightBrow);

  // Blush cheeks
  const blushGeo = track(disposables, new THREE.CircleGeometry(headRadius * 0.145, 16));
  const leftBlush = new THREE.Mesh(blushGeo, blushMat);
  leftBlush.position.set(-headRadius * 0.48, -headRadius * 0.17, headRadius * 0.84);
  leftBlush.rotation.y = -0.45;
  leftBlush.scale.set(1.25, 0.65, 1);
  headGroup.add(leftBlush);

  const rightBlush = new THREE.Mesh(blushGeo, blushMat);
  rightBlush.position.set(headRadius * 0.48, -headRadius * 0.17, headRadius * 0.84);
  rightBlush.rotation.y = 0.45;
  rightBlush.scale.set(1.25, 0.65, 1);
  headGroup.add(rightBlush);

  // Mouth
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -headRadius * 0.34, headRadius * (isAnimal && a.animalKind !== 'frog' ? 1.01 : 0.91));
  headGroup.add(mouthGroup);

  const mouthOpenGeo = track(disposables, new THREE.CircleGeometry(0.056, 16));
  const mouthOpenMesh = new THREE.Mesh(mouthOpenGeo, mouthInMat);
  mouthOpenMesh.scale.set(1.15, 0.08, 1);
  mouthGroup.add(mouthOpenMesh);

  const lipSegGeo = track(disposables, new THREE.BoxGeometry(0.048, 0.014, 0.018));
  const mouthSmileLeft = new THREE.Mesh(lipSegGeo, lipMat);
  mouthSmileLeft.position.set(-0.022, 0, 0.008);
  mouthGroup.add(mouthSmileLeft);

  const mouthSmileRight = new THREE.Mesh(lipSegGeo, lipMat);
  mouthSmileRight.position.set(0.022, 0, 0.008);
  mouthGroup.add(mouthSmileRight);

  // Animal species ears (with spring wiggle!)
  let animalEarLeft: THREE.Object3D | null = null;
  let animalEarRight: THREE.Object3D | null = null;

  if (isAnimal) {
    for (const s of [-1, 1]) {
      const earPivot = new THREE.Group();
      if (a.animalKind === 'bunny') {
        earPivot.position.set(s * headRadius * 0.48, headRadius * 0.92, -0.02);
        const earGeo = track(disposables, new THREE.CapsuleGeometry(0.068, 0.38, 8, 12));
        const ear = new THREE.Mesh(earGeo, skinMat);
        ear.position.y = 0.22;
        ear.rotation.z = s * -0.14;
        ear.castShadow = true;
        earPivot.add(ear);
        const inGeo = track(disposables, new THREE.CapsuleGeometry(0.038, 0.28, 6, 8));
        const inMat = track(disposables, new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.7 }));
        const inner = new THREE.Mesh(inGeo, inMat);
        inner.position.set(0, 0.21, 0.045);
        inner.rotation.z = s * -0.14;
        earPivot.add(inner);
      } else if (a.animalKind === 'bear') {
        earPivot.position.set(s * headRadius * 0.72, headRadius * 0.80, -0.02);
        const earGeo = track(disposables, new THREE.SphereGeometry(0.11, 14, 14));
        const ear = new THREE.Mesh(earGeo, skinMat);
        ear.scale.set(1, 1, 0.55);
        earPivot.add(ear);
      } else if (a.animalKind === 'frog') {
        earPivot.position.set(s * headRadius * 0.52, headRadius * 0.86, 0.14);
        const domeGeo = track(disposables, new THREE.SphereGeometry(0.125, 14, 14));
        earPivot.add(new THREE.Mesh(domeGeo, skinMat));
      } else {
        // Fox / Cat / Shiba pointed ears
        earPivot.position.set(s * headRadius * 0.62, headRadius * 0.90, 0.02);
        const outerGeo = track(disposables, new THREE.ConeGeometry(0.095, 0.24, 4));
        const outer = new THREE.Mesh(outerGeo, skinMat);
        outer.position.y = 0.09;
        outer.rotation.z = s * -0.25;
        outer.castShadow = true;
        earPivot.add(outer);
        const innerGeo = track(disposables, new THREE.ConeGeometry(0.055, 0.15, 4));
        const inner = new THREE.Mesh(innerGeo, hairMat);
        inner.position.set(s * 0.008, 0.08, 0.032);
        inner.rotation.z = s * -0.25;
        earPivot.add(inner);
      }
      headGroup.add(earPivot);
      if (s === -1) animalEarLeft = earPivot;
      else animalEarRight = earPivot;
    }
  }

  // Hair System (skipped on fruit species for clean fruit silhouettes!)
  const hairSwayPivots: THREE.Object3D[] = [];
  if (!isFruit) {
    const hv = p.hairVolume;
    const hl = p.hairLength;

    const capGeo = track(
      disposables,
      new THREE.SphereGeometry(headRadius * 1.09 * hv, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.60)
    );
    const hairCap = new THREE.Mesh(capGeo, hairMat);
    hairCap.rotation.x = -0.18;
    hairCap.position.y = 0.02;
    hairCap.castShadow = true;
    headGroup.add(hairCap);

    // VRoid-style Bang styles
    if (a.bangStyle === 'straight') {
      for (let i = -2; i <= 2; i++) {
        const bGeo = track(disposables, new THREE.BoxGeometry(headRadius * 0.24, headRadius * 0.34, 0.06));
        const b = new THREE.Mesh(bGeo, i === 0 ? hairHighlightMat : hairMat);
        b.position.set(i * headRadius * 0.24, headRadius * 0.56, headRadius * 0.84 - Math.abs(i) * 0.05);
        headGroup.add(b);
      }
    } else if (a.bangStyle === 'parted') {
      for (const s of [-1, 1]) {
        const bGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.28, headRadius * 0.58, 7));
        const b = new THREE.Mesh(bGeo, hairMat);
        b.position.set(s * headRadius * 0.38, headRadius * 0.56, headRadius * 0.78);
        b.rotation.x = Math.PI + 0.14;
        b.rotation.z = s * 0.35;
        headGroup.add(b);
      }
    } else if (a.bangStyle === 'spiky') {
      for (let i = -2; i <= 2; i++) {
        const bGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.20, headRadius * 0.62, 6));
        const b = new THREE.Mesh(bGeo, Math.abs(i) === 1 ? hairHighlightMat : hairMat);
        b.position.set(i * headRadius * 0.26, headRadius * 0.62, headRadius * 0.82 - Math.abs(i) * 0.04);
        b.rotation.x = Math.PI + 0.32;
        b.rotation.z = -i * 0.22;
        headGroup.add(b);
      }
    } else {
      // Swept default
      for (let i = -2; i <= 2; i++) {
        const bangGeo = track(disposables, new THREE.ConeGeometry(headRadius * 0.21, headRadius * 0.52, 7));
        const bang = new THREE.Mesh(bangGeo, i === 0 ? hairHighlightMat : hairMat);
        bang.position.set(i * headRadius * 0.26, headRadius * 0.56, headRadius * 0.80 - Math.abs(i) * 0.04);
        bang.rotation.x = Math.PI + 0.18;
        bang.rotation.z = -0.22 - i * 0.08;
        headGroup.add(bang);
      }
    }

    // Side locks (sway live with spring physics!)
    for (const s of [-1, 1]) {
      const lockPivot = new THREE.Group();
      lockPivot.position.set(s * headRadius * 0.90, 0.16, headRadius * 0.34);
      const lockGeo = track(disposables, new THREE.CapsuleGeometry(headRadius * 0.12 * hv, headRadius * 0.72 * hl, 6, 10));
      const lock = new THREE.Mesh(lockGeo, hairMat);
      lock.position.set(0, -0.18, 0);
      lock.rotation.z = s * -0.12;
      lockPivot.add(lock);
      headGroup.add(lockPivot);
      hairSwayPivots.push(lockPivot);
    }

    if (a.hairStyle === 'bob') {
      const backPivot = new THREE.Group();
      backPivot.position.set(0, 0.02, -headRadius * 0.62);
      const backGeo = track(
        disposables,
        new THREE.CylinderGeometry(headRadius * 0.96 * hv, headRadius * 1.12 * hv, headRadius * 1.15 * hl, 16, 1, false, Math.PI * 0.25, Math.PI * 1.5)
      );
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
      ponyPivot.add(new THREE.Mesh(track(disposables, new THREE.TorusGeometry(0.055, 0.018, 8, 16)), accessoryMat));
      const tail = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(headRadius * 0.34 * hv, headRadius * 1.9 * hl, 10)), hairMat);
      tail.position.set(0, -headRadius * 0.85 * hl, -0.08);
      tail.rotation.x = Math.PI + 0.16;
      tail.castShadow = true;
      ponyPivot.add(tail);
      const tip = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(headRadius * 0.20 * hv, headRadius * 0.72 * hl, 10)), hairHighlightMat);
      tip.position.set(0, -headRadius * 1.48 * hl, -0.18);
      tip.rotation.x = Math.PI + 0.16;
      ponyPivot.add(tip);
      headGroup.add(ponyPivot);
      hairSwayPivots.push(ponyPivot);
    } else if (a.hairStyle === 'twinTails') {
      for (const s of [-1, 1]) {
        const ttPivot = new THREE.Group();
        ttPivot.position.set(s * headRadius * 0.98, headRadius * 0.42, -headRadius * 0.25);
        ttPivot.add(new THREE.Mesh(track(disposables, new THREE.TorusGeometry(0.048, 0.016, 8, 14)), accessoryMat));
        const tail = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(headRadius * 0.28 * hv, headRadius * 2.1 * hl, 10)), hairMat);
        tail.position.set(s * 0.08, -headRadius * 0.92 * hl, -0.05);
        tail.rotation.x = Math.PI;
        tail.rotation.z = s * 0.22;
        tail.castShadow = true;
        ttPivot.add(tail);
        const tip = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(headRadius * 0.18 * hv, headRadius * 0.75 * hl, 10)), hairHighlightMat);
        tip.position.set(s * 0.21, -headRadius * 1.62 * hl, -0.05);
        tip.rotation.x = Math.PI;
        tip.rotation.z = s * 0.22;
        ttPivot.add(tip);
        headGroup.add(ttPivot);
        hairSwayPivots.push(ttPivot);
      }
    } else if (a.hairStyle === 'longWave') {
      const wavePivot = new THREE.Group();
      wavePivot.position.set(0, 0.0, -headRadius * 0.56);
      const wave = new THREE.Mesh(track(disposables, new THREE.BoxGeometry(headRadius * 1.95 * hv, headRadius * 2.25 * hl, headRadius * 0.65)), hairMat);
      wave.position.y = -headRadius * 0.98 * hl;
      wave.castShadow = true;
      wavePivot.add(wave);
      const streak = new THREE.Mesh(track(disposables, new THREE.BoxGeometry(headRadius * 1.85 * hv, headRadius * 0.45, headRadius * 0.68)), hairHighlightMat);
      streak.position.y = -headRadius * 1.85 * hl;
      wavePivot.add(streak);
      headGroup.add(wavePivot);
      hairSwayPivots.push(wavePivot);
    } else if (a.hairStyle === 'spiky') {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const spike = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(headRadius * 0.28 * hv, headRadius * 0.85 * hl, 6)), i % 3 === 0 ? hairHighlightMat : hairMat);
        spike.position.set(Math.cos(ang) * headRadius * 0.56, headRadius * 0.88, Math.sin(ang) * headRadius * 0.56);
        spike.rotation.z = -Math.cos(ang) * 0.65;
        spike.rotation.x = Math.sin(ang) * 0.65;
        spike.castShadow = true;
        headGroup.add(spike);
      }
    } else if (a.hairStyle === 'curly') {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const puff = new THREE.Mesh(track(disposables, new THREE.SphereGeometry(headRadius * 0.42 * hv, 10, 10)), i % 4 === 0 ? hairHighlightMat : hairMat);
        puff.position.set(Math.cos(ang) * headRadius * 0.72, headRadius * 0.48 + (i % 2) * 0.08, Math.sin(ang) * headRadius * 0.72);
        puff.castShadow = true;
        headGroup.add(puff);
      }
    }
  }

  // Head Accessories
  let runeHaloOuter: THREE.Object3D | null = null;
  let runeHaloInner: THREE.Object3D | null = null;
  if (a.headAccessory === 'catEars' && !isAnimal) {
    for (const s of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(s * headRadius * 0.62, headRadius * 0.90, 0.02);
      const outer = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(0.085, 0.19, 4)), hairMat);
      outer.position.y = 0.07;
      outer.rotation.z = s * -0.25;
      earPivot.add(outer);
      const inner = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(0.05, 0.12, 4)), accessoryMat);
      inner.position.set(s * 0.008, 0.06, 0.028);
      inner.rotation.z = s * -0.25;
      earPivot.add(inner);
      headGroup.add(earPivot);
      if (s === -1) animalEarLeft = earPivot;
      else animalEarRight = earPivot;
    }
  } else if (a.headAccessory === 'headphones') {
    const band = new THREE.Mesh(track(disposables, new THREE.TorusGeometry(headRadius * 1.12, 0.028, 10, 28, Math.PI)), darkTrimMat);
    band.position.y = 0.04;
    headGroup.add(band);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(track(disposables, new THREE.CylinderGeometry(0.095, 0.095, 0.07, 18)), accessoryMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(s * headRadius * 1.12, 0.01, 0);
      headGroup.add(cup);
      const pad = new THREE.Mesh(track(disposables, new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18)), darkTrimMat);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(s * headRadius * 1.04, 0.01, 0);
      headGroup.add(pad);
    }
  } else if (a.headAccessory === 'glasses') {
    const frameGeo = track(disposables, new THREE.TorusGeometry(eyeR * 1.05, 0.012, 8, 22));
    for (const s of [-1, 1]) {
      const frame = new THREE.Mesh(frameGeo, accessoryMat);
      frame.position.set(s * eyeX, baseEyeY, headRadius * 0.98);
      headGroup.add(frame);
    }
    const bridge = new THREE.Mesh(track(disposables, new THREE.BoxGeometry(eyeX * 0.95, 0.015, 0.015)), accessoryMat);
    bridge.position.set(0, baseEyeY + 0.01, headRadius * 0.98);
    headGroup.add(bridge);
  } else if (a.headAccessory === 'visor') {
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
    const visor = new THREE.Mesh(
      track(disposables, new THREE.CylinderGeometry(headRadius * 1.06, headRadius * 1.06, 0.11, 24, 1, true, -Math.PI * 0.34, Math.PI * 0.68)),
      visorMat
    );
    visor.position.set(0, baseEyeY + 0.01, 0.02);
    headGroup.add(visor);
  } else if (a.headAccessory === 'halo') {
    const haloMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: a.accessoryColor, emissive: a.accessoryColor, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.8 })
    );
    const halo = new THREE.Mesh(track(disposables, new THREE.TorusGeometry(0.18, 0.018, 10, 32)), haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, headRadius * 1.48, -0.02);
    headGroup.add(halo);
  } else if (a.headAccessory === 'runeHalo') {
    const runeColor = a.runeColor || a.accessoryColor || '#34d399';
    const circleTex = track(disposables, createRuneCircleTexture(runeColor));
    const outerGeo = track(disposables, new THREE.PlaneGeometry(1.18, 1.18));
    const outerMat = track(
      disposables,
      new THREE.MeshBasicMaterial({
        map: circleTex,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.rotation.x = Math.PI / 2;
    outerMesh.position.set(0, headRadius * 1.56, -0.02);
    headGroup.add(outerMesh);
    runeHaloOuter = outerMesh;

    const innerGeo = track(disposables, new THREE.PlaneGeometry(0.76, 0.76));
    const innerMat = track(
      disposables,
      new THREE.MeshBasicMaterial({
        map: circleTex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.rotation.x = Math.PI / 2;
    innerMesh.position.set(0, headRadius * 1.42, -0.02);
    headGroup.add(innerMesh);
    runeHaloInner = innerMesh;
  } else if (a.headAccessory === 'horns') {
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(0.048, 0.24, 8)), accessoryMat);
      horn.position.set(s * headRadius * 0.56, headRadius * 0.96, 0.08);
      horn.rotation.z = s * -0.45;
      horn.rotation.x = 0.2;
      headGroup.add(horn);
    }
  } else if (a.headAccessory === 'crown') {
    const crown = new THREE.Mesh(track(disposables, new THREE.CylinderGeometry(0.15, 0.13, 0.09, 12)), accessoryMat);
    crown.position.set(0, headRadius * 1.15, 0);
    headGroup.add(crown);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const tip = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(0.032, 0.08, 4)), accessoryMat);
      tip.position.set(Math.cos(ang) * 0.135, headRadius * 1.36, Math.sin(ang) * 0.135);
      headGroup.add(tip);
    }
  } else if (a.headAccessory === 'beanie') {
    const beanie = new THREE.Mesh(track(disposables, new THREE.SphereGeometry(headRadius * 1.12, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48)), accessoryMat);
    beanie.position.y = 0.04;
    headGroup.add(beanie);
    const cuff = new THREE.Mesh(track(disposables, new THREE.TorusGeometry(headRadius * 1.09, 0.042, 10, 24)), darkTrimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.10;
    headGroup.add(cuff);
  } else if (a.headAccessory === 'ribbon') {
    const knot = new THREE.Mesh(track(disposables, new THREE.SphereGeometry(0.042, 10, 10)), accessoryMat);
    knot.position.set(headRadius * 0.56, headRadius * 0.88, 0.08);
    headGroup.add(knot);
    for (const s of [-1, 1]) {
      const bow = new THREE.Mesh(track(disposables, new THREE.ConeGeometry(0.06, 0.14, 6)), accessoryMat);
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
    leftEyeSocket: leftEye.eyeSocket,
    rightEyeSocket: rightEye.eyeSocket,
    leftClosedLash: leftEye.closedLash,
    rightClosedLash: rightEye.closedLash,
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
    tailPivot,
    wingLeftPivot,
    wingRightPivot,
    capePivot,
    floatingOrb,
    runeHaloOuter,
    runeHaloInner,
    orbitOrbsGroup,
    handOrbGroup,
    floorAuraMesh,
    animalEarLeft,
    animalEarRight,
    selectionRing,
    shadowPlane,
    baseScale: a.heightScale,
    baseEyeY,
    baseBrowY,
    baseOrbY: torsoH * 1.15,
    baseEyeScaleY: 1.0,
    appearanceHash: hashAppearance(a),
    disposables,
    vel: new THREE.Vector3(),
    posY: 0,
    velY: 0,
    hairSpringAngle: 0,
    hairSpringVel: 0,
    blinkTimer: 1.2 + Math.random() * 2.5,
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
