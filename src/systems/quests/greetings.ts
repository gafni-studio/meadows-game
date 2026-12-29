/**
 * Casual chat: a few lore lines per NPC when they have no quest to advance (moved out of Quests.ts in v0.5.92).
 * The dialogue window rotates through them two pages at a time (`ui/dialogue.ts`). Reveal rules: one small fact per line.
 */
export const GREETINGS: Record<string, string[]> = {
  ila: ['Not yet. My bench is for those who have seen a little more of the world.', 'Come back once you’re strong enough. Calden will see to you until then.'],
  tamsin: [
    'Mm. One, two, three. Sorry, counting. It helps.',
    'Four numbers hold you up. STR is the arm: heavier blows. INT is the mind: stronger spells and a deeper well of mana.',
    'AGI is the feet: quicker, harder to catch. SPI is the quiet: it steadies the spirit and the mending. A little of each, until you know which you are.',
    'The Magician’s Path throws things from far away and spends a great deal of mana doing it. Come back once you can swing a blade.',
  ],
  pell: [
    'Sunfield sits easy, for now. Out the west gate is honest work — mice and sheep leave you be unless you hit them. Crows at the far end, though.',
    'Past the west meadow is Sunny Pasture. Same grass, rougher company. A boar or two.',
    'Out the east gate it’s all hills. Crows and sheep on the slopes, boars on the terraces, and a bull in the grove with a temper.',
    'Past that, the Banks: moles along the river, and a cave beyond it where the beetles keep a little warmth.',
    'Sell junk to Mara. Train with Calden. If you want something slower than a swing, Ila’s bench is the place.',
  ],
  wren: [
    'Wind’s from the bog today. Smells like rain and old leaves.',
    'Stay off the moss that breathes. Watch the lights. Come back before dark.',
    'East of the Veil Glade there is a little chapel in the alders, and a keeper who has been asking about a cold altar. Worth a look.', // v0.5.78: the chapel (was a camp)
  ],
  // v0.5.92 (#256): the Keeper and Kestrel no longer share one travel line
  shrine_keeper: ['The chapel keeps its own counsel. I keep the path.', 'Any road you have walked once, I can set your feet on again. The chapel asks nothing for it.'],
  // v0.5.37: Solhaven. v0.5.92: Orion knows the east arch is open; Lyra keeps the northern-embers hint as one chat line.
  orion: ['Solhaven was built in terraces so that every lantern could see the next.', 'Four old arches ring the city. The east one stands open again; the roads behind the other three stay sealed, for now.'],
  torin: ['Gear tells the truth about its owner. Bring me what you carry and I will make it stronger.'],
  lyra: ['Draughts for the road, scrolls for the way home. Have a look, have a sniff.', 'Embers still drift down from the northern ruins now and then. I keep a wet cloth on the top shelf.'],
  // v0.5.100: Keeper Tomas (Solhaven, then the Watchman's Shelter)
  keeper_tomas: ['The wind never stops up there. You learn to listen to it.', 'A watchman keeps his igniter even when there is nothing left to light. Habit.'],
  kestrel: ['The gate is open, the road is long. Walk it well.', 'Been somewhere before? I can have you back there. My gate charges no fee.'],
  calden: [
    'A swing is a conversation. The post doesn’t lie, and neither do I.',
    'Bring Monster Essence and Training Scrolls when you want a rank. Nature, Elemental, Spiritual — those want their own essence.',
  ],
};
