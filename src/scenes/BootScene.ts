import Phaser from 'phaser';
import { preloadKits } from './world/kit';
import { preloadProps } from './world/kitProps';
import { preloadSprites, buildPlaceholderTextures } from '../art/SpriteFactory';
import { Game } from '../systems/GameState';
import { SPRITES } from '../art/sprites';
import { preloadRigs } from '../anim/assets';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() { preloadSprites(this); preloadKits(this); preloadProps(this); preloadRigs(this); }
  create() {
    buildPlaceholderTextures(this);
    // v0.4.0: the world is zoomed 3.2x; the old pixel sprites stay crisp (the painted kit and rigs are smoothed).
    for (const key of Object.keys(SPRITES)) if (!key.startsWith('icon.')) this.textures.get(key)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    Game.load();
    this.scene.start('World', { area: Game.player.area, x: Game.player.x });
  }
}
