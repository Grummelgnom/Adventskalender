import * as THREE from 'three';
import type { SurpriseType } from '../calendar/adventData';
import { createStripeTexture } from './textures';

/**
 * Erzeugt für jedes Türchen eine mehrteilige, detaillierte 3D-Überraschung
 * (3–8 Einzelteile pro Motiv), verankert auf Bodenhöhe y = 0.
 */
export function buildSurpriseMesh(
  type: SurpriseType,
  maxAnisotropy: number,
): THREE.Group {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c767,
    roughness: 0.22,
    metalness: 0.85,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc92534,
    roughness: 0.35,
    metalness: 0.1,
  });
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x1e6b43,
    roughness: 0.65,
    metalness: 0.05,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fc,
    roughness: 0.72,
    metalness: 0.02,
  });

  switch (type) {
    case 'gift': {
      // Geschenkpaket mit Deckel, Kreuzband und Schleife
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.16), redMat);
      box.position.y = 0.065;
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.175, 0.035, 0.175),
        redMat,
      );
      lid.position.y = 0.14;
      const ribbonA = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.165, 0.032),
        goldMat,
      );
      ribbonA.position.y = 0.082;
      const ribbonB = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.165, 0.18),
        goldMat,
      );
      ribbonB.position.y = 0.082;
      const bowLeft = new THREE.Mesh(
        new THREE.TorusGeometry(0.032, 0.01, 8, 16),
        goldMat,
      );
      bowLeft.position.set(-0.028, 0.175, 0);
      bowLeft.rotation.y = Math.PI / 4;
      const bowRight = bowLeft.clone();
      bowRight.position.x = 0.028;
      bowRight.rotation.y = -Math.PI / 4;
      group.add(box, lid, ribbonA, ribbonB, bowLeft, bowRight);
      break;
    }

    case 'snowman': {
      // Schneemann mit 3 Kugeln, Zylinderhut, Karottennase und rotem Schal
      const base = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 16, 12),
        snowMat,
      );
      base.position.y = 0.06;
      const torso = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 16, 12),
        snowMat,
      );
      torso.position.y = 0.145;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 16, 12),
        snowMat,
      );
      head.position.y = 0.21;

      const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.038, 0.011, 8, 16),
        redMat,
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.178;

      const carrotMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        roughness: 0.5,
      });
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.008, 0.036, 8),
        carrotMat,
      );
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.21, 0.042);

      const hatMat = new THREE.MeshStandardMaterial({
        color: 0x1e2230,
        roughness: 0.6,
      });
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.008, 16),
        hatMat,
      );
      brim.position.y = 0.242;
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.042, 16),
        hatMat,
      );
      crown.position.y = 0.264;
      group.add(base, torso, head, scarf, nose, brim, crown);
      break;
    }

    case 'bell': {
      // Gedrechselte goldene Weihnachtsglocke mit Klöppel und Schleife
      const pts = [
        new THREE.Vector2(0.001, 0.16),
        new THREE.Vector2(0.045, 0.145),
        new THREE.Vector2(0.056, 0.09),
        new THREE.Vector2(0.078, 0.02),
        new THREE.Vector2(0.09, 0.005),
        new THREE.Vector2(0.072, 0.005),
      ];
      const bellBody = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), goldMat);
      bellBody.position.y = 0.03;

      const clapper = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 12, 10),
        goldMat,
      );
      clapper.position.y = 0.024;

      const topRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.022, 0.007, 8, 16),
        redMat,
      );
      topRing.position.y = 0.2;
      group.add(bellBody, clapper, topRing);
      break;
    }

    case 'candycane': {
      // Gebogene Zuckerstange entlang einer Spline-Kurve
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.015, 0),
        new THREE.Vector3(0, 0.165, 0),
        new THREE.Vector3(0.022, 0.215, 0),
        new THREE.Vector3(0.06, 0.21, 0),
        new THREE.Vector3(0.075, 0.175, 0),
      ]);
      const stripeTex = createStripeTexture('#fff8f4', '#d92638', maxAnisotropy);
      const caneMat = new THREE.MeshStandardMaterial({
        map: stripeTex,
        roughness: 0.25,
        metalness: 0.05,
      });
      const cane = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.02, 10, false),
        caneMat,
      );
      cane.position.x = -0.025;
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.055, 0.016, 16),
        goldMat,
      );
      stand.position.y = 0.008;
      group.add(stand, cane);
      break;
    }

    case 'candle': {
      // Wachskerze auf Messingteller mit leuchtender Flamme
      const saucer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.065, 0.018, 20),
        goldMat,
      );
      saucer.position.y = 0.009;
      const waxMat = new THREE.MeshStandardMaterial({
        color: 0xfbf4e4,
        roughness: 0.48,
      });
      const wax = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.044, 0.15, 16),
        waxMat,
      );
      wax.position.y = 0.092;
      const wick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.018, 6),
        new THREE.MeshStandardMaterial({ color: 0x222222 }),
      );
      wick.position.y = 0.175;
      const flameMat = new THREE.MeshStandardMaterial({
        color: 0xffdf7a,
        emissive: 0xff9a1f,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      });
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.016, 0.044, 10),
        flameMat,
      );
      flame.position.y = 0.2;
      group.add(saucer, wax, wick, flame);
      break;
    }

    case 'bauble': {
      // Festliche Christbaumkugel mit Krone auf einem kleinen Sockel
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.055, 0.02, 16),
        goldMat,
      );
      stand.position.y = 0.01;
      const baubleMat = new THREE.MeshPhysicalMaterial({
        color: 0xb91c2c,
        roughness: 0.14,
        metalness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 20, 16),
        baubleMat,
      );
      sphere.position.y = 0.1;
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.006, 8, 24),
        goldMat,
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.1;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 0.024, 12),
        goldMat,
      );
      cap.position.y = 0.185;
      const hook = new THREE.Mesh(
        new THREE.TorusGeometry(0.014, 0.004, 6, 14),
        goldMat,
      );
      hook.position.y = 0.208;
      group.add(stand, sphere, band, cap, hook);
      break;
    }

    case 'minitree': {
      // Kleiner Miniatur-Tannenbaum im Goldtopf mit Stern
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.032, 0.042, 14),
        goldMat,
      );
      pot.position.y = 0.021;
      const tier1 = new THREE.Mesh(
        new THREE.ConeGeometry(0.088, 0.095, 14),
        greenMat,
      );
      tier1.position.y = 0.085;
      const tier2 = new THREE.Mesh(
        new THREE.ConeGeometry(0.068, 0.085, 14),
        greenMat,
      );
      tier2.position.y = 0.135;
      const tier3 = new THREE.Mesh(
        new THREE.ConeGeometry(0.046, 0.07, 14),
        greenMat,
      );
      tier3.position.y = 0.18;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.022, 0),
        goldMat,
      );
      star.position.y = 0.228;
      group.add(pot, tier1, tier2, tier3, star);
      break;
    }

    case 'drum': {
      // Spielzeugtrommel mit goldenen Ringen und gekreuzten Trommelstöcken
      const bodyMat = new THREE.MeshStandardMaterial({
        map: createStripeTexture('#a91d2d', '#f5e7cc', maxAnisotropy),
        roughness: 0.42,
      });
      const drumBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.1, 20),
        bodyMat,
      );
      drumBody.position.y = 0.055;
      const topRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.081, 0.008, 8, 24),
        goldMat,
      );
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.105;
      const bottomRim = topRim.clone();
      bottomRim.position.y = 0.008;

      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.078, 0.078, 0.006, 20),
        snowMat,
      );
      head.position.y = 0.106;

      const stickMat = new THREE.MeshStandardMaterial({
        color: 0xdcb47c,
        roughness: 0.6,
      });
      const stick1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, 0.13, 8),
        stickMat,
      );
      stick1.position.set(0, 0.12, 0);
      stick1.rotation.set(0.3, 0, 1.25);
      const stick2 = stick1.clone();
      stick2.rotation.set(-0.3, 0, -1.25);
      group.add(drumBody, topRim, bottomRim, head, stick1, stick2);
      break;
    }
  }

  return group;
}
