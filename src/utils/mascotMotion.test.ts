import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBlinkOpenness,
  createParticleSeeds,
  easeInOutCubic,
  sampleEyePose,
  sampleParticleFrame,
} from './mascotMotion';

test('easeInOutCubic stays bounded [0, 1] and is symmetric', () => {
  assert.equal(easeInOutCubic(-0.5), 0);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeInOutCubic(1.5), 1);
});

test('computeBlinkOpenness closes smoothly during blink window and opens afterward', () => {
  const openAtIdle = computeBlinkOpenness(1000, 'idle');
  assert.equal(openAtIdle, 1);

  const midBlinkIdle = computeBlinkOpenness(95, 'idle');
  assert.ok(midBlinkIdle < 0.25, `expected lid to close mid-blink, got ${midBlinkIdle}`);
  assert.ok(midBlinkIdle >= 0.05);

  const midBlinkProcessing = computeBlinkOpenness(88, 'processing');
  assert.ok(midBlinkProcessing < 0.25, `expected processing blink closure, got ${midBlinkProcessing}`);
});

test('sampleEyePose moves eyes across distinct positions while processing', () => {
  const p1 = sampleEyePose(0, 'processing');
  const p2 = sampleEyePose(1360, 'processing');
  assert.notEqual(
    Math.round(p1.pupilX * 100),
    Math.round(p2.pupilX * 100),
    'processing eyes should move smoothly across waypoints'
  );
  assert.ok(p1.pupilX >= -2.5 && p1.pupilX <= 2.5);
  assert.ok(p2.pupilY >= -2.0 && p2.pupilY <= 2.0);
});

test('sampleEyePose tracks pointer offset in idle mode within safe bounds', () => {
  const pose = sampleEyePose(500, 'idle', { x: 5, y: -5 });
  assert.equal(pose.pupilX, 2.0);
  assert.equal(pose.pupilY, -1.4);
});

test('particle seeds and sampling produce smooth bounded glowing frames', () => {
  const seeds = createParticleSeeds(14);
  assert.equal(seeds.length, 14);

  const inactive = sampleParticleFrame(seeds[0], 1000, 0);
  assert.equal(inactive.opacity, 0);
  assert.equal(inactive.scale, 0);

  const activeA = sampleParticleFrame(seeds[0], 500, 1);
  const activeB = sampleParticleFrame(seeds[0], 1400, 1);
  assert.ok(activeA.opacity > 0.2 && activeA.opacity <= 1);
  assert.notEqual(Math.round(activeA.x * 100), Math.round(activeB.x * 100));
});

test('negative elapsedMs never produces undefined eye pose or NaN values', () => {
  const pose = sampleEyePose(-12, 'processing');
  assert.ok(Number.isFinite(pose.pupilX));
  assert.ok(Number.isFinite(pose.pupilY));
  assert.ok(pose.lidOpen >= 0.05 && pose.lidOpen <= 1);
});
