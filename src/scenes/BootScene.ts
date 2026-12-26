import Phaser from 'phaser';
import { preloadKits } from './world/kit';
import { preloadProps } from './world/kitProps';
import { preloadSprites, buildPlaceholderTextures } from '../art/SpriteFactory';
import { WEAPON_ART } from '../anim/weapons';
import { queueRigs } from '../anim/assets';
import { NPC_RIGS, MOB_RIGS } from '../anim/clipMap';
import { Game } from '../systems/GameState';
import { SPRITES } from '../art/sprites';
import { showTitle } from '../ui/title';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() { preloadSprites(this); preloadKits(this); preloadProps(this); for (const w of WEAPON_ART) this.load.image(w.key, w.file);
    // v0.5.33: every rig atlas loads once behind the loading screen, so each texture is uploaded to the GPU before play
    // (Phaser uploads on add) and a zone change never stalls on one. WorldScene.preload then finds them all present.
    queueRigs(this, ['hero', 'hero_climb', ...Object.keys(NPC_RIGS), ...Object.values(MOB_RIGS).map((m) => m.rig)]);
  }
  create() {
    buildPlaceholderTextures(this);
    // v0.4.0: the world is zoomed 3.2x; the old pixel sprites stay crisp (the painted kit and rigs are smoothed).
    for (const key of Object.keys(SPRITES)) if (!key.startsWith('icon.') && !SPRITES[key].file?.includes('/camp/')) // v0.5.29: the painted 320 px camp art is downscaled, keep it smooth
      this.textures.get(key)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    Game.load();
    const go = () => this.scene.start('World', { area: Game.player.area, x: Game.player.x });
    // v0.5.3: title screen first (`?notitle` skips it for tools)
    if (sessionStorage.getItem('meadows.fresh')) { sessionStorage.removeItem('meadows.fresh'); Game.newGameHint = true; go(); } // New game after erasing a save
    else if (new URLSearchParams(location.search).has('notitle')) go();
    else showTitle(go);
  }
}
