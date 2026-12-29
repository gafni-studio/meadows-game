/**
 * v0.5.76: Phaser hot-path patches (issue #199 profile).
 *
 * Depth sort: any depth write or any object added / removed flags the scene's display list, and the next render re-sorts all
 * ~450 children with a merge sort that allocates. Puppets re-layer parts as clips swap draw order and combat FX come and go, so
 * that happened nearly every frame (`sortByDepth` was a top-3 CPU hotspot). The list is almost always still sorted, or off by
 * one or two objects, so: one linear pass to check, a stable insertion sort when only a few are out of place, and Phaser's own
 * sort only for a real shuffle (scene build).
 */
import type PhaserNS from 'phaser'; // type only: the module stays loadable in tests

type Obj = { _depth: number };
/** Pure: stable in-place insertion sort by `_depth` if `list` has at most `maxOut` descents; true if it sorted, false if it gave up (list untouched). */
export function sortNearlySorted(list: Obj[], maxOut = 24): boolean {
  let out = 0;
  for (let i = 1; i < list.length; i++) if (list[i - 1]._depth > list[i]._depth && ++out > maxOut) return false;
  if (!out) return true;
  for (let i = 1; i < list.length; i++) {
    const o = list[i], d = o._depth;
    if (list[i - 1]._depth <= d) continue;
    let j = i - 1;
    while (j >= 0 && list[j]._depth > d) { list[j + 1] = list[j]; j--; }
    list[j + 1] = o;
  }
  return true;
}

export function installPhaserPatches(Phaser: typeof PhaserNS): void {
  const DL = Phaser.GameObjects.DisplayList.prototype as unknown as { depthSort: () => void; sortChildrenFlag: boolean; list: Obj[] };
  const full = DL.depthSort;
  DL.depthSort = function (this: typeof DL) {
    if (!this.sortChildrenFlag) return;
    if (sortNearlySorted(this.list)) this.sortChildrenFlag = false;
    else full.call(this);
  };
}
