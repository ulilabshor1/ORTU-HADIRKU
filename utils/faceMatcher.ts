import { Student } from '../types';

export interface StudentFaceMatch {
  student: Student;
  distance: number;
  confidence: number;
}

export const euclideanDistance = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
};

// Calibrated confidence mapping:
// distance <= 0.54 => confidence > 50% (accepted smoothly for same person across varied lighting)
// distance >= 0.60 => confidence <= 45% (safely rejected for different people)
export const calculateFaceConfidence = (distance: number): number => {
  return Math.max(0, Math.min(99, Math.round((1 - distance / 1.1) * 100)));
};

export const findBestStudentMatch = (
  descriptor: number[] | Float32Array,
  students: Student[],
  minConfidence: number = 51
): StudentFaceMatch | null => {
  const enrolled = students.filter(
    (s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128
  );

  if (enrolled.length === 0) return null;

  let bestStudent: Student | null = null;
  let bestDistance = Infinity;

  for (const student of enrolled) {
    const target = student.faceDescriptor!;
    const dist = euclideanDistance(descriptor, target);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestStudent = student;
    }
  }

  if (bestStudent) {
    const confidence = calculateFaceConfidence(bestDistance);
    if (confidence >= minConfidence) {
      return {
        student: bestStudent,
        distance: bestDistance,
        confidence,
      };
    }
  }

  return null;
};
