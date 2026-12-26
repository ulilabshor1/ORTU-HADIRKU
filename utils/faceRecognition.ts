import * as faceapi from '@vladmandic/face-api';
import {
  calculateFaceConfidence,
  euclideanDistance,
  findBestStudentMatch,
  StudentFaceMatch,
} from './faceMatcher';

export { calculateFaceConfidence, euclideanDistance, findBestStudentMatch };
export type { StudentFaceMatch };

let modelsLoaded = false;
let loadingPromise: Promise<void> | null = null;

const MODEL_URL = './models';

export const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
};

// Calibrated detector options for smooth classroom & mobile camera detection
const DETECTOR_OPTIONS = () =>
  new faceapi.TinyFaceDetectorOptions({
    inputSize: 416,
    scoreThreshold: 0.4,
  });

export const loadFaceModels = async (): Promise<void> => {
  if (modelsLoaded) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      modelsLoaded = true;
    } catch (err) {
      loadingPromise = null;
      throw new Error('Gagal memuat model AI FaceAccess. Pastikan koneksi/asset model tersedia.');
    }
  })();

  return loadingPromise;
};

export const areFaceModelsLoaded = (): boolean => modelsLoaded;

export interface DetectedFaceResult {
  descriptor: number[];
  box: { x: number; y: number; width: number; height: number };
  score: number;
}

export const detectSingleFace = async (
  input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): Promise<DetectedFaceResult | null> => {
  await loadFaceModels();

  const detection = await faceapi
    .detectSingleFace(input, DETECTOR_OPTIONS())
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  const { x, y, width, height } = detection.detection.box;
  return {
    descriptor: Array.from(detection.descriptor),
    box: { x, y, width, height },
    score: detection.detection.score,
  };
};

export const detectAllFaces = async (
  input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): Promise<DetectedFaceResult[]> => {
  await loadFaceModels();

  const detections = await faceapi
    .detectAllFaces(input, DETECTOR_OPTIONS())
    .withFaceLandmarks()
    .withFaceDescriptors();

  return detections.map((det) => {
    const { x, y, width, height } = det.detection.box;
    return {
      descriptor: Array.from(det.descriptor),
      box: { x, y, width, height },
      score: det.detection.score,
    };
  });
};

export const extractDescriptorFromImageSrc = async (src: string): Promise<number[] | null> => {
  if (!src) return null;
  await loadFaceModels();

  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = async () => {
      try {
        const result = await detectSingleFace(img);
        resolve(result ? result.descriptor : null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
};

export const captureVideoFrameDataUrl = (
  video: HTMLVideoElement,
  box?: { x: number; y: number; width: number; height: number }
): string => {
  const canvas = document.createElement('canvas');
  if (box && video.videoWidth > 0 && video.videoHeight > 0) {
    const pad = Math.max(box.width, box.height) * 0.35;
    const sx = Math.max(0, box.x - pad);
    const sy = Math.max(0, box.y - pad);
    const sw = Math.min(video.videoWidth - sx, box.width + pad * 2);
    const sh = Math.min(video.videoHeight - sy, box.height + pad * 2);
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 256, 256);
    }
  } else {
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, 256, 256);
    }
  }
  return canvas.toDataURL('image/jpeg', 0.85);
};
