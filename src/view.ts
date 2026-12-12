/**
 * v0.4.0: screen and scale. The game draws at 1920x1080 and the main camera zooms the world by ZOOM, so every
 * gameplay number (speeds, jump, ledges, tiles) keeps its value and the world simply grows with the hero:
 * the 48 px physics hero is shown 160 px tall (the rigs and the painted kit are drawn for that), i.e. a
 * rig/kit pixel is exactly one screen pixel. The camera shows VIEW_W x VIEW_H world units (~6.75 hero heights tall).
 */
export const SCREEN_W = 1920;
export const SCREEN_H = 1080;
/** Screen px per world unit. 160 px hero / 50 world units (the rig's display height, 5/16 of the 160 px art in the kit). */
export const ZOOM = 3.2;
export const VIEW_W = SCREEN_W / ZOOM;
export const VIEW_H = SCREEN_H / ZOOM;
/** World units per art pixel (rigs and kit are painted at screen scale). */
export const ART = 1 / ZOOM;
/**
 * Phaser zooms the camera about the screen centre, so worldView = scroll + (OFFX, OFFY). A parallax layer with
 * scroll factor sf shows world point (scroll*sf + OFF) at the screen's top-left.
 */
export const OFFX = (SCREEN_W - VIEW_W) / 2;
export const OFFY = (SCREEN_H - VIEW_H) / 2;
/** Camera scrollY that rests on the base ground of a world H units tall. */
export const restScrollY = (H: number) => H - VIEW_H - OFFY;

/** v0.5.2: names and signs are drawn at 1.6x their 960x540-era size (the global in-world text factor, 1.4, is ~2.15x). Hit numbers, "!" and the "E:" prompt keep the global one. */
export const NAME_K = 0.52; // v0.5.3: WebGL now draws text at the canvas size (2x the old 1.04 look); halve it so labels land at ~1.6x the old WebGL size (~18 px)
