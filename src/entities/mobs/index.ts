import Phaser from 'phaser';
import type { MonsterDef } from '../../data/db';
import { Monster, MobOpts } from '../Monster';
import { HollowStag } from './HollowStag';
import { ElderCairn } from './ElderCairn';
import { Game } from '../../systems/GameState';
import { monsterHpMul } from '../../systems/Quests';

/** v0.3.0: the Hollow Stag (v0.5.100: and the Elder Cairn) has its own AI; every other mob is a Monster with its MOB_KIND. */
export function createMonster(scene: Phaser.Scene, def: MonsterDef, x: number, y: number, patrol?: [number, number], opts: MobOpts = {}): Monster {
  // v0.5.65: half HP during Antlers in the Mist (a copy of the def, so the HP bar, phase 2 and leash reset all use it)
  if (def.id === 'hollow_stag') {
    const stag = new HollowStag(scene, { ...def, hp: Math.round(def.hp * monsterHpMul(Game.player, def.id)) }, x, y, patrol, opts);
    stag.baseHp = def.hp;
    return stag;
  }
  if (def.id === 'elder_cairn') return new ElderCairn(scene, def, x, y, patrol, opts); // v0.5.100: Windcrest's mini-boss
  return new Monster(scene, def, x, y, patrol, opts);
}
