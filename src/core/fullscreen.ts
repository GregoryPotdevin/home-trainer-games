import { useEffect, useState } from 'react';

interface WebkitDocument extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  const el = document.documentElement as WebkitElement;
  return Boolean(
    (doc.fullscreenEnabled || doc.webkitFullscreenEnabled) &&
      (el.requestFullscreen || el.webkitRequestFullscreen),
  );
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export async function toggleFullscreen(): Promise<boolean> {
  if (!isFullscreenSupported()) return false;
  const doc = document as WebkitDocument;
  const el = document.documentElement as WebkitElement;
  try {
    if (isFullscreenActive()) {
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      return false;
    }
    if (el.requestFullscreen) await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    return true;
  } catch {
    // User gesture rejected or platform blocked fullscreen
    return isFullscreenActive();
  }
}

export function useFullscreen(): {
  supported: boolean;
  active: boolean;
  toggle: () => void;
} {
  const [supported] = useState(() => isFullscreenSupported());
  const [active, setActive] = useState(() => isFullscreenActive());

  useEffect(() => {
    const sync = () => setActive(isFullscreenActive());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  return {
    supported,
    active,
    toggle: () => {
      void toggleFullscreen();
    },
  };
}
