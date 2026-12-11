import Phaser from 'phaser';
import { Puppet } from '../../anim/Puppet';
import { MOB_RIGS, NPC_RIGS, HERO_HEIGHT } from '../../anim/clipMap';
import { monsterSlot, SPRITES } from '../../art/sprites';
import { ZOOM } from '../../view';
import type { WorldScene } from '../WorldScene';

/** v0.4.1: in-game display height (screen px) of a rig, so the viewer shows it at the size it has in play. */
export function viewHeight(rig: string): number {
  if (rig === 'hero' || rig === 'hero_climb') return HERO_HEIGHT;
  if (NPC_RIGS[rig]) return NPC_RIGS[rig].height;
  const mob = Object.entries(MOB_RIGS).find(([, m]) => m.rig === rig);
  if (mob) return (SPRITES[monsterSlot(mob[0])]?.h ?? 40) * ZOOM * mob[1].size;
  return 150;
}

/** Debug clip viewer: one character alone on a plain box (screen px, left of the menu), a clip on loop. */
export class ClipViewer {
  private bg: Phaser.GameObjects.Rectangle | null = null;
  private puppet: Puppet | null = null;
  private readonly tick = (_t: number, dt: number) => this.update(dt);

  constructor(private scene: WorldScene, private box = { cx: 640, cy: 520, w: 700, h: 640 }) {}

  show(rig: string, clip: string): void {
    if (!this.puppet || this.puppet.id !== rig) {
      this.puppet?.destroy();
      this.puppet = new Puppet(this.scene, rig, viewHeight(rig), 1001);
    }
    this.bg ??= this.scene.add.rectangle(0, 0, 10, 10, 0x2b303b).setStrokeStyle(1, 0xffffff, 0.5).setDepth(1000);
    this.scene.events.off('postupdate', this.tick);
    this.scene.events.on('postupdate', this.tick);
    this.puppet.play(clip, { loop: true, restart: true });
    this.update(0);
  }

  private update(dt: number): void {
    if (!this.bg || !this.puppet) return;
    const v = this.scene.cameras.main.worldView, b = this.box;
    const k = v.width / 1920; // world units per screen px
    const x = v.x + b.cx * k, y = v.y + b.cy * k;
    this.bg.setPosition(x, y).setSize(b.w * k, b.h * k);
    this.puppet.update(dt, x, y + this.puppet.height / 2);
  }

  stop(): void {
    this.scene.events.off('postupdate', this.tick);
    this.puppet?.destroy(); this.puppet = null;
    this.bg?.destroy(); this.bg = null;
  }
}
