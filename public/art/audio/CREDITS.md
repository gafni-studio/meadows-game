# Meadows audio manifest

Prepared 2026-12-25 (Asia/Jerusalem). All sources are CC0 1.0 (public domain dedication). Nothing is committed to the repo yet.

Processing: ffmpeg. Music: original seamless loop lengths preserved (no tail-over-head crossfade), 4 ms edge de-click fade, two-pass loudness normalized to -18 LUFS, exported as OGG Vorbis q3 (primary) and MP3 112 kbps (fallback). SFX: silence trimmed, 2 ms fade-in and 30 ms fade-out, peak normalized per file (see Peak), mono, OGG Vorbis q4 (primary) and MP3 96 kbps (fallback).

Note: the files were chosen by pack, title, tags, duration and waveform/loudness checks. Nobody has listened to them yet, so Oded or the designer should audition the set before it ships.

## Music (one loop per playable area)

| File | Area | Source track | Pack / author | Source URL | License | Duration | Loudness | Size ogg / mp3 |
|---|---|---|---|---|---|---|---|---|
| final/music/music_meadow_town.ogg (+ .mp3) | meadow_town (Meadow Town) | Town1 - Home Town | Juhani Junkala, JRPG Music Pack #2 [Towns] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-2-towns | CC0 1.0 | 88.0 s | -18.0 LUFS | 1172 / 1203 KB |
| final/music/music_meadow_west.ogg (+ .mp3) | meadow_west (Meadow West) | Calm3 - Peaceful Days | Juhani Junkala, JRPG Music Pack #4 [Calm] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-4-calm | CC0 1.0 | 62.0 s | -18.0 LUFS | 716 / 848 KB |
| final/music/music_meadow_east.ogg (+ .mp3) | meadow_east (Meadow East) | Exploration1 - Grasslands | Juhani Junkala, JRPG Music Pack #1 [Exploration] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-1-exploration | CC0 1.0 | 69.49 s | -18.1 LUFS | 1047 / 951 KB |
| final/music/music_sunny_pasture.ogg (+ .mp3) | sunny_pasture (Sunny Pasture) | Calm5 - Summer Memories | Juhani Junkala, JRPG Music Pack #4 [Calm] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-4-calm | CC0 1.0 | 63.45 s | -18.0 LUFS | 854 / 868 KB |
| final/music/music_dirt_banks_west.ogg (+ .mp3) | dirt_banks_west (Dirt Banks West, riverbank) | Exploration4 - Prairie Nights | Juhani Junkala, JRPG Music Pack #1 [Exploration] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-1-exploration | CC0 1.0 | 90.9 s | -18.0 LUFS | 1236 / 1243 KB |
| final/music/music_dirt_banks_east.ogg (+ .mp3) | dirt_banks_east (Dirt Banks East, cave) | Exploration3 - Tha'el Mines | Juhani Junkala, JRPG Music Pack #1 [Exploration] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-1-exploration | CC0 1.0 | 58.0 s | -18.0 LUFS | 762 / 793 KB |
| final/music/music_whisperwood.ogg (+ .mp3) | whisperwood (Whisperwood) | Evil5 - Whispers From Beyond | Juhani Junkala, JRPG Music Pack #3 [Evil] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-3-evil | CC0 1.0 | 79.13 s | -18.1 LUFS | 877 / 1082 KB |

Areas in `src/world/areas.ts`: meadow_town, meadow_west, meadow_east, sunny_pasture, dirt_banks_west, dirt_banks_east, whisperwood. Meadow Shrine, Dusk Margin and Stump Hollow are in the layout data but not playable yet.

## Sound effects

| File | Event | Source file(s) | Pack / author | Source URL | License | Duration | Peak | Size ogg / mp3 |
|---|---|---|---|---|---|---|---|---|
| final/sfx/sfx_hit.ogg (+ .mp3) | Hit: weapon connects with a mob | impactWood_medium_001.ogg | Kenney, Impact Sounds | https://kenney.nl/assets/impact-sounds | CC0 1.0 | 0.202 s | -3.0999999046325684 dBFS | 4.8 / 3.1 KB |
| final/sfx/sfx_crit.ogg (+ .mp3) | Critical hit | impactWood_heavy_002.ogg, jingles_HIT14.ogg | Kenney, Impact Sounds + Kenney, Music Jingles | https://kenney.nl/assets/impact-sounds , https://kenney.nl/assets/music-jingles | CC0 1.0 | 0.404 s | -1.899999976158142 dBFS | 7.1 / 5.6 KB |
| final/sfx/sfx_swing_1.ogg (+ .mp3) | Swing whoosh, chain hit 1 (slash) | Gentle Swish.wav | Ben Burnes (Abstraction), Micro Pack - Organic Wooshes | https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds/tree/main/Micro%20Pack%20-%20Organic%20Wooshes | CC0 1.0 | 0.486 s | -6.0 dBFS | 8.2 / 6.5 KB |
| final/sfx/sfx_swing_2.ogg (+ .mp3) | Swing whoosh, chain hit 2 (slash) | Swish 2.wav | Ben Burnes (Abstraction), Micro Pack - Organic Wooshes | https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds/tree/main/Micro%20Pack%20-%20Organic%20Wooshes | CC0 1.0 | 0.514 s | -6.800000190734863 dBFS | 8.4 / 6.8 KB |
| final/sfx/sfx_swing_finisher.ogg (+ .mp3) | Swing whoosh, chain hit 3 finisher (smash) | Swish 3.wav, impactSoft_heavy_001.ogg | Ben Burnes (Abstraction), Micro Pack - Organic Wooshes + Kenney, Impact Sounds | https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds/tree/main/Micro%20Pack%20-%20Organic%20Wooshes , https://kenney.nl/assets/impact-sounds | CC0 1.0 | 0.68 s | -3.200000047683716 dBFS | 9.5 / 8.9 KB |
| final/sfx/sfx_dash.ogg (+ .mp3) | Shift dash | Classic Swish 2.wav | Ben Burnes (Abstraction), Micro Pack - Organic Wooshes | https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds/tree/main/Micro%20Pack%20-%20Organic%20Wooshes | CC0 1.0 | 0.34 s | -5.0 dBFS | 6.1 / 3.8 KB |
| final/sfx/sfx_jump.ogg (+ .mp3) | Jump | cloth4.ogg | Kenney, RPG Audio | https://kenney.nl/assets/rpg-audio | CC0 1.0 | 0.384 s | -8.399999618530273 dBFS | 7.1 / 5.2 KB |
| final/sfx/sfx_hurt.ogg (+ .mp3) | Hero getting hit | impactPunch_medium_001.ogg | Kenney, Impact Sounds | https://kenney.nl/assets/impact-sounds | CC0 1.0 | 0.254 s | -2.9000000953674316 dBFS | 5.8 / 3.7 KB |
| final/sfx/sfx_miss.ogg (+ .mp3) | Miss / attack hits nothing | Swish 4.wav | Ben Burnes (Abstraction), Micro Pack - Organic Wooshes | https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds/tree/main/Micro%20Pack%20-%20Organic%20Wooshes | CC0 1.0 | 0.204 s | -10.699999809265137 dBFS | 5.5 / 3.1 KB |
| final/sfx/sfx_mob_death.ogg (+ .mp3) | Mob death | creature_die_01.ogg | rubberduck, 80 CC0 RPG SFX, OpenGameArt | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | 0.728 s | -5.199999809265137 dBFS | 6.7 / 9.2 KB |
| final/sfx/sfx_cast.ogg (+ .mp3) | Skill cast (bolt etc.) | spell_01.ogg | rubberduck, 80 CC0 RPG SFX, OpenGameArt | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | 0.542 s | -5.699999809265137 dBFS | 8.3 / 7.1 KB |
| final/sfx/sfx_loot_pickup.ogg (+ .mp3) | Loot / item pickup | dropLeather.ogg | Kenney, RPG Audio | https://kenney.nl/assets/rpg-audio | CC0 1.0 | 0.32 s | -8.199999809265137 dBFS | 6.3 / 4.6 KB |
| final/sfx/sfx_coin_pickup.ogg (+ .mp3) | Coin pickup | handleCoins2.ogg | Kenney, RPG Audio | https://kenney.nl/assets/rpg-audio | CC0 1.0 | 0.319 s | -8.399999618530273 dBFS | 7.5 / 4.6 KB |
| final/sfx/sfx_sell.ogg (+ .mp3) | Sell item in shop | handleCoins.ogg | Kenney, RPG Audio | https://kenney.nl/assets/rpg-audio | CC0 1.0 | 0.733 s | -6.900000095367432 dBFS | 11.7 / 9.5 KB |
| final/sfx/sfx_buy.ogg (+ .mp3) | Buy item in shop (extra) | item_coins_01.ogg | rubberduck, 80 CC0 RPG SFX, OpenGameArt | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | 0.368 s | -8.399999618530273 dBFS | 6.7 / 5.2 KB |
| final/sfx/sfx_add_attribute.ogg (+ .mp3) | Add attribute point (+ on STR/INT/AGI/SPI) | pluck_001.ogg | Kenney, Interface Sounds | https://kenney.nl/assets/interface-sounds | CC0 1.0 | 0.1 s | -8.300000190734863 dBFS | 4.5 / 1.9 KB |
| final/sfx/sfx_ui_click.ogg (+ .mp3) | UI click / button / select | click_001.ogg | Kenney, Interface Sounds | https://kenney.nl/assets/interface-sounds | CC0 1.0 | 0.055 s | -10.5 dBFS | 4.1 / 1.6 KB |
| final/sfx/sfx_ui_open.ogg (+ .mp3) | UI window open (inventory, journal, shop, dialogue) | bookOpen.ogg | Kenney, RPG Audio | https://kenney.nl/assets/rpg-audio | CC0 1.0 | 0.151 s | -9.300000190734863 dBFS | 5.3 / 2.5 KB |
| final/sfx/sfx_ui_close.ogg (+ .mp3) | UI window close | bookClose.ogg | Kenney, RPG Audio | https://kenney.nl/assets/rpg-audio | CC0 1.0 | 0.2 s | -8.800000190734863 dBFS | 5.5 / 3.1 KB |
| final/sfx/sfx_levelup.ogg (+ .mp3) | Level up | jingles_PIZZI07.ogg | Kenney, Music Jingles | https://kenney.nl/assets/music-jingles | CC0 1.0 | 1.324 s | -5.0 dBFS | 12.7 / 16.3 KB |
| final/sfx/sfx_quest_accept.ogg (+ .mp3) | Quest accepted | jingles_PIZZI01.ogg | Kenney, Music Jingles | https://kenney.nl/assets/music-jingles | CC0 1.0 | 0.99 s | -7.0 dBFS | 11.5 / 12.3 KB |
| final/sfx/sfx_quest_complete.ogg (+ .mp3) | Quest complete (reward card) | jingles_PIZZI13.ogg | Kenney, Music Jingles | https://kenney.nl/assets/music-jingles | CC0 1.0 | 0.872 s | -4.800000190734863 dBFS | 10.2 / 11.1 KB |
| final/sfx/sfx_potion.ogg (+ .mp3) | Potion use | plop_01.ogg | rubberduck, 100 CC0 SFX, OpenGameArt | https://opengameart.org/content/100-cc0-sfx | CC0 1.0 | 0.108 s | -7.400000095367432 dBFS | 4.7 / 2.2 KB |
| final/sfx/sfx_upgrade_success.ogg (+ .mp3) | Gear upgrade / skill train success | jingles_PIZZI10.ogg | Kenney, Music Jingles | https://kenney.nl/assets/music-jingles | CC0 1.0 | 0.781 s | -5.900000095367432 dBFS | 9.8 / 9.8 KB |
| final/sfx/sfx_portal.ogg (+ .mp3) | Portal / area travel | spell_02.ogg | rubberduck, 80 CC0 RPG SFX, OpenGameArt | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | 0.434 s | -7.300000190734863 dBFS | 7.3 / 5.9 KB |

## License evidence

| Pack | Page | Saved evidence |
|---|---|---|
| Juhani Junkala, JRPG Music Pack #1 [Exploration] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-1-exploration | licenses/oga_jrpg-pack-1-exploration.html, licenses/junkala_jrpg1_INFO.txt |
| Juhani Junkala, JRPG Music Pack #2 [Towns] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-2-towns | licenses/oga_jrpg-pack-2-towns.html |
| Juhani Junkala, JRPG Music Pack #3 [Evil] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-3-evil | licenses/oga_jrpg-pack-3-evil.html |
| Juhani Junkala, JRPG Music Pack #4 [Calm] (uploaded by SubspaceAudio), OpenGameArt | https://opengameart.org/content/jrpg-pack-4-calm | licenses/oga_jrpg-pack-4-calm.html, licenses/junkala_jrpg4_INFO.txt |
| Kenney, RPG Audio | https://kenney.nl/assets/rpg-audio | licenses/kenney_rpg-audio.html, licenses/kenney_rpgaudio_License.txt |
| Kenney, Interface Sounds | https://kenney.nl/assets/interface-sounds | licenses/kenney_interface-sounds.html, licenses/kenney_interfacesounds_License.txt |
| Kenney, Impact Sounds | https://kenney.nl/assets/impact-sounds | licenses/kenney_impact-sounds.html, licenses/kenney_impactsounds_License.txt |
| Kenney, Music Jingles | https://kenney.nl/assets/music-jingles | licenses/kenney_music-jingles.html, licenses/kenney_musicjingles_License.txt |
| rubberduck, 80 CC0 RPG SFX, OpenGameArt | https://opengameart.org/content/80-cc0-rpg-sfx | licenses/oga_80-cc0-rpg-sfx.html |
| rubberduck, 100 CC0 SFX, OpenGameArt | https://opengameart.org/content/100-cc0-sfx | licenses/oga_100-cc0-sfx.html |
| Ben Burnes (Abstraction), Micro Pack - Organic Wooshes | https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds/tree/main/Micro%20Pack%20-%20Organic%20Wooshes | licenses/organic_wooshes_README.txt (pack readme: "public domain (Creative Commons 0)") |

Kenney packs were taken from the CC0 mirror https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds (commit f2b6264), because the kenney.nl download link needs a browser click. Each pack folder there still has Kenney's own License.txt saying CC0, and the kenney.nl pages saved here say "CC0 License". The Organic Wooshes pack has no reachable original page; its own readme says the sounds are public domain (CC0).

## Candidates downloaded but not used

- HoliznaCC0 Quiet Village collection (CC0, cozy lo-fi): tracks fade out at the end and are lo-fi rather than fantasy. https://opengameart.org/content/quiet-village-collection
- Écrivain, Meadow Thoughts (CC0, solo harp). https://opengameart.org/content/meadow-thoughts
- Kistol, Hot Springs Town (CC0, koto). https://opengameart.org/content/hot-springs-town
- Samza, Peaceful Forest (CC0). https://opengameart.org/content/peaceful-forest
- Forest Whisper Theme (CC0). https://opengameart.org/content/forest-whisper-theme
- beardalaxy, Mysterious Cave Theme Loop (CC0). https://opengameart.org/content/mysterious-cave-theme-loop
- Other Junkala tracks kept as alternates: Town2-4, Calm1/2/4/6, Exploration2/5/6, Evil1-4.
- Rejected for license: Indie Meditations (CC-BY 4.0), Sweater Weather (CC-BY 4.0), Contemplative Fantasy (CC-BY 4.0). Rejected for style: Apple Cider, Magic Town, Happy Adventure (chiptune).

Total size of the .ogg set: 6.7 MB.
