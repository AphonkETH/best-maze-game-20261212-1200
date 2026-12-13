// data.js — the atlas itself: 4 drowned realms, 12 campaign charts, the codex,
// achievements, and Mara the Tide-Archivist's dialogue. Pure data, no logic.

export const GUIDE_NAME = 'Mara, Tide-Archivist';

export const REALMS = [
  {
    id: 'shallows', name: 'I · The Glass Shallows', biome: 'sunlit flooded markets',
    desc: 'Market arcades under a metre of clear green water. Bells still ring when the tide turns.',
    palette: {
      deep: '#0a2e35', water: '#14555c', waterLight: '#1f7a7d', floor: '#1e4f52', floorAlt: '#1a4549',
      wall: '#8a6f4d', wallDark: '#5f4a30', wallLight: '#b08d5a', mortar: '#3d2f1e',
      accent: '#ffd98a', glow: '#ffe9b0', fog: '#123a3a', parchment: '#e8d9b0', ink: '#17323a',
      plant: '#3fae7a', coral: '#ff9d7a',
    },
  },
  {
    id: 'inkworks', name: 'II · The Inkworks', biome: 'scribe-halls in ink',
    desc: 'A thousand copyists wrote here. The water remembers every word and shows them back, backwards.',
    palette: {
      deep: '#10142e', water: '#1c2450', waterLight: '#2c3a7d', floor: '#1d2347', floorAlt: '#181e3d',
      wall: '#5a4a7a', wallDark: '#3a2f52', wallLight: '#7d68a3', mortar: '#241c38',
      accent: '#c9b8ff', glow: '#e3d9ff', fog: '#161b3d', parchment: '#e6dcf2', ink: '#1b1740',
      plant: '#5a7ad6', coral: '#b48cff',
    },
  },
  {
    id: 'furnace', name: 'III · The Drowned Furnaces', biome: 'warm forge-catacombs',
    desc: 'The forges never cooled; they only learned to breathe steam. Wardens here are half slag, half grudge.',
    palette: {
      deep: '#2e1208', water: '#57240f', waterLight: '#7d3a17', floor: '#3d2f33', floorAlt: '#34282d',
      wall: '#7a4a34', wallDark: '#4d2c1e', wallLight: '#a06a45', mortar: '#33190e',
      accent: '#ffb35c', glow: '#ffd9a0', fog: '#38180b', parchment: '#f0dcba', ink: '#3a1c0d',
      plant: '#c96a2e', coral: '#ff7a4d',
    },
  },
  {
    id: 'abyss', name: 'IV · The Cartographer’s Abyss', biome: 'the first map, deep below',
    desc: 'Where the Atlas was first inked. The streets here rearrange themselves to match whatever you believe.',
    palette: {
      deep: '#050d1f', water: '#0c1e42', waterLight: '#17336e', floor: '#101f3d', floorAlt: '#0d1a33',
      wall: '#3d4a6e', wallDark: '#252f47', wallLight: '#5a6d99', mortar: '#141c30',
      accent: '#8fd8ff', glow: '#c9f0ff', fog: '#081630', parchment: '#dbe7f5', ink: '#0d1c38',
      plant: '#2e8fae', coral: '#6ad6ff',
    },
  },
];

// algo: which maze generator carves the chart (see maze.js).
// keys: how many key-gate pairs (bronze, then silver, then gold) bar the way out.
export const CHARTS = [
  { id: 1,  realm: 0, name: 'Bellmarket Steps',      w: 21, h: 15, algo: 'backtracker', wardens: 1, keys: 1, portals: 1, currents: 4,  crumbles: 3,  seed: 'atlas-01-bellmarket',  blurb: 'Learn the lantern, the chart, and the gold way-out.' },
  { id: 2,  realm: 0, name: 'The Salt Arcade',       w: 23, h: 15, algo: 'prim',        wardens: 1, keys: 1, portals: 1, currents: 6,  crumbles: 4,  seed: 'atlas-02-saltarcade',  blurb: 'Currents tug at your ankles between the stalls.' },
  { id: 3,  realm: 0, name: 'Chapel of Low Water',   w: 25, h: 17, algo: 'kruskal',     wardens: 2, keys: 2, portals: 1, currents: 6,  crumbles: 5,  seed: 'atlas-03-chapel',      blurb: 'Silver joins bronze. The chapel bell counts your steps.' },
  { id: 4,  realm: 1, name: 'Scribe’s Descent',      w: 25, h: 17, algo: 'prim',        wardens: 2, keys: 2, portals: 2, currents: 8,  crumbles: 5,  seed: 'atlas-04-scribes',     blurb: 'Portal rings stitch the copyists’ halls together.' },
  { id: 5,  realm: 1, name: 'The Margin Vaults',     w: 27, h: 17, algo: 'wilson',      wardens: 2, keys: 2, portals: 2, currents: 8,  crumbles: 7,  seed: 'atlas-05-margin',      blurb: 'Everything important was written in the margins.' },
  { id: 6,  realm: 1, name: 'Index of Drowned Names',w: 27, h: 19, algo: 'division',    wardens: 3, keys: 3, portals: 2, currents: 10, crumbles: 7,  seed: 'atlas-06-index',       blurb: 'Gold gates now. Do not read your own name aloud.' },
  { id: 7,  realm: 2, name: 'Slagwater Crossing',    w: 29, h: 19, algo: 'kruskal',     wardens: 3, keys: 3, portals: 2, currents: 12, crumbles: 9,  seed: 'atlas-07-slagwater',   blurb: 'Bridges crumble over water warm enough to cook in.' },
  { id: 8,  realm: 2, name: 'The Bellows Deep',      w: 29, h: 19, algo: 'backtracker', wardens: 3, keys: 3, portals: 2, currents: 12, crumbles: 9,  seed: 'atlas-08-bellows',     blurb: 'Sluices breathe in and out. Time your crossing.' },
  { id: 9,  realm: 2, name: 'Forge of the Ninth Tide',w: 31, h: 21, algo: 'wilson',     wardens: 4, keys: 3, portals: 3, currents: 14, crumbles: 11, seed: 'atlas-09-ninthtide',   blurb: 'The last forge still rings its anvil, slowly.' },
  { id: 10, realm: 3, name: 'Meridian Trench',       w: 31, h: 21, algo: 'division',    wardens: 4, keys: 3, portals: 3, currents: 14, crumbles: 11, seed: 'atlas-10-meridian',    blurb: 'North is a rumour here. Trust the compass needle.' },
  { id: 11, realm: 3, name: 'The Unfinished Coast',  w: 33, h: 21, algo: 'prim',        wardens: 5, keys: 3, portals: 3, currents: 16, crumbles: 13, seed: 'atlas-11-coast',       blurb: 'The coastline was never finished. Neither are you.' },
  { id: 12, realm: 3, name: 'Heart of the Atlas',    w: 35, h: 23, algo: 'wilson',      wardens: 5, keys: 3, portals: 3, currents: 18, crumbles: 15, seed: 'atlas-12-heart',       blurb: 'Draw the last street yourself, cartographer.' },
];

export const KEY_KINDS = ['bronze', 'silver', 'gold'];
export const KEY_COLORS = { bronze: '#d08a4e', silver: '#cfd8e3', gold: '#ffd23e' };

export const CODEX = [
  { tab: 'Creatures', name: 'Ink-Blot Warden', icon: 'warden',
    text: 'A drowned bailiff made of spilled ink. Patrols its rounds, chases what it sees, searches where it lost you, and flees a flare. Its state is written above its head — read it.' },
  { tab: 'Creatures', name: 'Mara, Tide-Archivist', icon: 'guide',
    text: 'Keeper of the Atlas and your guide. She annotates your chart in the margin and pretends not to worry. She worries constantly.' },
  { tab: 'Creatures', name: 'The Ghost Cartographer', icon: 'ghost',
    text: 'Your own best run, remembered by the water. On a retry it races you street for street. Beat it and it becomes you, faster.' },
  { tab: 'Items', name: 'Bronze / Silver / Gold Keys', icon: 'key',
    text: 'Each key opens gates of its own metal, in order along the way out. The chart marks a key with a diamond of its colour once inked.' },
  { tab: 'Items', name: 'Portal Rings', icon: 'portal',
    text: 'Paired brass rings sunk in the street. Step in one, step out of its twin. Wardens cannot follow — ink does not travel well.' },
  { tab: 'Items', name: 'Echo Hint', icon: 'echo',
    text: 'Press E to let the street remember the way out: a fading dotted path inks itself toward the gold gate. Charges are limited; ink is precious.' },
  { tab: 'Items', name: 'Flare', icon: 'flare',
    text: 'Press F to burn a flare: a burst of light that inks the chart around you and stuns or scatters wardens. Beautiful. Loud. Brief.' },
  { tab: 'Items', name: 'Chalk Marks', icon: 'chalk',
    text: 'Press C to chalk an arrow on the street. Marks appear on your chart, so a dead end only fools you once.' },
  { tab: 'Items', name: 'Compass Roses, Ink & Relics', icon: 'rose',
    text: 'Collectibles of the drowned city. Roses steady the needle, ink feeds your chart, relics are worth a fortune to exactly one collector: Mara.' },
  { tab: 'Hazards', name: 'Currents & Sluice Gates', icon: 'current',
    text: 'Currents push you along their arrows. Sluice gates open and close on a tide-timer shown by their lamps — cross on the green.' },
  { tab: 'Hazards', name: 'Crumbling Bridges', icon: 'crumble',
    text: 'Cracked causeways hold for a breath, then drop you in the deep. Keep moving; they regrow, sulkily, after a while.' },
  { tab: 'Realms', name: 'The Four Drowned Realms', icon: 'realm',
    text: 'Glass Shallows, Inkworks, Drowned Furnaces, Cartographer’s Abyss. Three charts each, twelve in all, each carved by a different hand.' },
];

export const ACHIEVEMENTS = [
  { id: 'first-chart',   name: 'First Ink',          desc: 'Finish any chart.' },
  { id: 'three-stars',   name: 'Par Perfect',        desc: 'Earn 3 stars on a chart.' },
  { id: 'realm-shallows',name: 'Shallows Surveyed',  desc: 'Finish all 3 Glass Shallows charts.' },
  { id: 'realm-abyss',   name: 'Abyss Annotated',    desc: 'Finish the Heart of the Atlas.' },
  { id: 'ghost-beater',  name: 'Outran Myself',      desc: 'Beat your ghost to the way-out.' },
  { id: 'chalk-10',      name: 'Chalk Talk',         desc: 'Drop 10 chalk marks in one run.' },
  { id: 'flare-stun',    name: 'Bright Idea',        desc: 'Stun a warden with a flare.' },
  { id: 'portal-5',      name: 'Ring Walker',        desc: 'Use portal rings 5 times in one run.' },
  { id: 'relic-3',       name: 'Relic Hunter',       desc: 'Collect 3 relics in one run.' },
  { id: 'chart-90',      name: 'Nearly the Whole Map', desc: 'Ink 90% of a chart before leaving.' },
  { id: 'daily',         name: 'Daily Diver',        desc: 'Finish a Daily Seed chart.' },
  { id: 'untouched',     name: 'Dry Boots',          desc: 'Finish a chart without losing a heart.' },
];

export const DIALOGUE = {
  start: [
    'Lantern up, cartographer. The gold gate is the way out — follow the needle.',
    'Ink what you walk. A chart half-drawn is a street half-drowned.',
    'Mind the wardens. Read the word above their heads; it never lies.',
  ],
  key: [
    'A key! Its gate will know you now.',
    'Good. Metal remembers metal, even underwater.',
  ],
  gate: [
    'Through! The Atlas approves of you today.',
    'That gate has waited a century for that key.',
  ],
  portal: [
    'Ring to ring. Hold your breath and your bearings.',
    'The street folded. Unfold yourself, quickly.',
  ],
  hurt: [
    'Ink on your boots! Shake it off and keep charting.',
    'That warden files its reports in bruises.',
  ],
  echo: [
    'Listen — the street is remembering the way out.',
    'An echo of every cartographer who made it. Follow it.',
  ],
  flare: [
    'Bright! Everything with eyes just blinked.',
    'There. Now the chart knows this corner too.',
  ],
  nearExit: [
    'The gold gate is close. I can hear its hinges.',
    'Nearly out. Do not admire the view now.',
  ],
  lost: [
    'A dead end is just a street that ends in punctuation.',
    'Chalk it, cartographer. Future you sends thanks.',
  ],
  victory: [
    'Charted, timed, counted, and out. Beautifully done.',
    'Another street of the drowned city, drawn back into the world.',
  ],
  daily: [
    'Today’s seed, today’s streets. The tide deals a new hand daily.',
  ],
  crumble: [
    'It held for a breath. It always only holds for a breath.',
  ],
  current: [
    'The current has opinions about where you are going.',
  ],
};

export const CONTROLS_HELP = [
  ['W A S D / Arrows', 'Walk the drowned streets'],
  ['Mouse click', 'Chart a path there (A* wayfinding)'],
  ['Shift (hold)', 'Sprint — drains stamina'],
  ['C', 'Drop a chalk mark (shown on chart)'],
  ['E', 'Echo hint — fading path to the way-out'],
  ['F', 'Flare — reveal + stun wardens'],
  ['R', 'Retry chart (your ghost races you)'],
  ['Tab / M', 'Codex & achievements / music on-off'],
  ['Esc / P', 'Pause & help overlay'],
  ['Enter', 'Confirm / next chart'],
];
