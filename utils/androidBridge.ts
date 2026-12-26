import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

export const isNativePlatform = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export const isAndroidNative = (): boolean => {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
};

export const initAndroidRuntime = (onBackButton: () => boolean | Promise<boolean>): (() => void) => {
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  if (isNativePlatform()) {
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    StatusBar.setBackgroundColor({ color: '#020617' }).catch(() => {});
    SplashScreen.hide().catch(() => {});

    CapApp.addListener('backButton', async () => {
      const handled = await onBackButton();
      if (!handled) {
        CapApp.minimizeApp().catch(() => {});
      }
    })
      .then((handle) => {
        listenerHandle = handle;
      })
      .catch(() => {});
  }

  return () => {
    if (listenerHandle) {
      listenerHandle.remove().catch(() => {});
    }
  };
};

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

export interface SaveFileOptions {
  filename: string;
  mimeType: string;
  blob?: Blob;
  base64Data?: string;
  textContent?: string;
  dialogTitle?: string;
}

/**
 * Unified cross-platform file save/export handler.
 * On Native Android (Capacitor APK): writes to Cache/Documents and invokes Android Share/Save sheet
 * because Android WebView blocks `blob:` `<a download>` links.
 * On Web/PWA: triggers clean Blob download without leaving dangling object URLs.
 */
export const saveAndShareFile = async (options: SaveFileOptions): Promise<boolean> => {
  const { filename, mimeType, blob, base64Data, textContent, dialogTitle } = options;

  if (isNativePlatform()) {
    try {
      let writeResult;
      if (textContent !== undefined) {
        writeResult = await Filesystem.writeFile({
          path: filename,
          data: textContent,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
          recursive: true,
        });
      } else {
        let base64 = base64Data || '';
        if (!base64 && blob) {
          const buffer = await blob.arrayBuffer();
          base64 = arrayBufferToBase64(buffer);
        }
        if (base64.includes(',')) {
          base64 = base64.split(',')[1];
        }
        writeResult = await Filesystem.writeFile({
          path: filename,
          data: base64,
          directory: Directory.Cache,
          recursive: true,
        });
      }

      await Share.share({
        title: dialogTitle || filename,
        url: writeResult.uri,
        dialogTitle: dialogTitle || `Simpan / Bagikan ${filename}`,
      });
      return true;
    } catch (err) {
      console.error('Android native file save error:', err);
      return false;
    }
  }

  // Web & PWA Browser Download
  try {
    let targetBlob = blob;
    if (!targetBlob && textContent !== undefined) {
      targetBlob = new Blob([textContent], { type: mimeType });
    } else if (!targetBlob && base64Data) {
      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const byteChars = atob(cleanBase64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNumbers[i] = byteChars.charCodeAt(i);
      }
      targetBlob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
    }

    if (!targetBlob) return false;

    const url = URL.createObjectURL(targetBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch (err) {
    console.error('Web file download error:', err);
    return false;
  }
};

/**
 * Safely opens external URLs (such as https://wa.me/...) without crashing Android WebView
 * or navigating away from the SPA.
 */
export const openExternalLink = (url: string): void => {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
