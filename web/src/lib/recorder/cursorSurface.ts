// Maps window-space pointer coordinates onto the surface that was captured.
//
// Pointer events only report CSS pixels inside the browser viewport, but
// getDisplayMedia can capture a whole monitor or the entire browser window.
// Normalising by the window alone would place the recorded cursor somewhere it
// never was — the cursor would look real but be wrong, which is worse than not
// drawing it. These helpers are pure so the geometry is testable without a DOM.

export interface SurfaceRect {
  /** Added to a window X to get the X inside the captured surface. */
  left: number;
  /** Added to a window Y to get the Y inside the captured surface. */
  top: number;
  /** Surface size in CSS pixels. */
  width: number;
  height: number;
}

export interface WindowGeometry {
  innerWidth: number;
  innerHeight: number;
  outerWidth?: number;
  outerHeight?: number;
  screenX?: number;
  screenY?: number;
  screenWidth?: number;
  screenHeight?: number;
}

/**
 * Work out the captured surface's rectangle in window coordinates.
 * Returns null when the surface is the viewport itself, where normalising by
 * the window is already correct.
 */
export function resolveCursorSurface(
  displaySurface: string | undefined,
  srcW: number,
  srcH: number,
  win: WindowGeometry,
): SurfaceRect | null {
  const winW = Math.max(1, win.innerWidth);
  const winH = Math.max(1, win.innerHeight);
  const surface = displaySurface ?? 'monitor';
  const outerW = win.outerWidth || winW;
  const outerH = win.outerHeight || winH;

  if (surface === 'browser') {
    // Tab capture shows the viewport only.
    return null;
  }

  if (surface === 'window') {
    // The capture includes the tab strip and toolbar, so the viewport sits
    // below the top edge and slightly inside the side borders.
    if (Math.abs(outerW - winW) < 2 && Math.abs(outerH - winH) < 2) return null;
    const chromeTop = Math.max(0, outerH - winH);
    const chromeLeft = Math.max(0, (outerW - winW) / 2);
    return { left: chromeLeft, top: chromeTop, width: outerW, height: outerH };
  }

  // Monitor capture: the window is a rectangle somewhere on that screen.
  const screenW = win.screenWidth || outerW || winW;
  const screenH = win.screenHeight || outerH || winH;
  const winLeft = Math.max(0, Math.round(win.screenX ?? 0));
  const winTop = Math.max(0, Math.round(win.screenY ?? 0));
  const bodyLeft = winLeft + Math.max(0, (outerW - winW) / 2);
  const bodyTop = winTop + Math.max(0, outerH - winH);

  const aspectSrc = srcW / Math.max(1, srcH);
  const aspectScreen = screenW / Math.max(1, screenH);
  const looksLikeScreen = Math.abs(aspectSrc - aspectScreen) < 0.02;

  // Only trust the window offset when the window is plausibly on that screen
  // and the capture really is the screen. Multi-monitor and exotic scaling can
  // otherwise produce a confidently wrong position.
  if (looksLikeScreen && winLeft >= 0 && winTop >= 0 && winLeft < screenW && winTop < screenH) {
    const rect = { left: bodyLeft, top: bodyTop, width: screenW, height: screenH };
    // A fullscreen window on a one-screen desktop already matches the viewport,
    // so leave it alone rather than introduce rounding noise.
    const same =
      Math.abs(rect.width - winW) < 1 && Math.abs(rect.height - winH) < 1 &&
      Math.abs(rect.left) < 1 && Math.abs(rect.top) < 1;
    return same ? null : rect;
  }
  return null;
}

/** Normalise a window-space point into 0..1 on the captured surface. */
export function normalizePointer(
  clientX: number,
  clientY: number,
  surface: SurfaceRect | null,
  winWidth: number,
  winHeight: number,
): { x: number; y: number } {
  const w = Math.max(1, winWidth);
  const h = Math.max(1, winHeight);
  const x = surface ? (clientX + surface.left) / Math.max(1, surface.width) : clientX / w;
  const y = surface ? (clientY + surface.top) / Math.max(1, surface.height) : clientY / h;
  return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
}
