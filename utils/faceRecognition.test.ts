import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFaceConfidence, findBestStudentMatch } from './faceMatcher';
import { Student } from '../types';

const makeDescriptor = (base: number): number[] => Array.from({ length: 128 }, () => base);

test('calculateFaceConfidence maps euclidean distance to calibrated confidence', () => {
  assert.equal(calculateFaceConfidence(0), 99);
  assert.equal(calculateFaceConfidence(0.54) > 50, true);
  assert.equal(calculateFaceConfidence(0.6) <= 45, true);
  assert.equal(calculateFaceConfidence(2.0), 0);
});

test('findBestStudentMatch finds matching enrolled student and rejects unknown faces', () => {
  const students: Student[] = [
    { id: 's1', name: 'Ani', rollNumber: '001', faceDescriptor: makeDescriptor(0.1) },
    { id: 's2', name: 'Budi', rollNumber: '002', faceDescriptor: makeDescriptor(0.5) },
  ];

  const matched = findBestStudentMatch(makeDescriptor(0.105), students, 51);
  assert.ok(matched);
  assert.equal(matched.student.id, 's1');
  assert.ok(matched.confidence >= 90);

  const unmatched = findBestStudentMatch(makeDescriptor(-0.8), students, 51);
  assert.equal(unmatched, null);
});
