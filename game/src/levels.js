// The five charted depths of the Sunken Atlas, and the margin notes of Old
// Marrow, the rival cartographer who inked this drowned world first and
// cannot resist annotating your progress.

export const DEPTHS = [
  {
    name: 'Depth I — The Shallows of Ink',
    short: 'The Shallows of Ink',
    cols: 21, rows: 15, braid: 0.16,
    blots: 1, keys: 1, roses: 6, fragments: 1, flares: 2, hearts: 1,
    currents: 1, bridges: 2, stakes: 1,
    parTime: 75, parSteps: 95,
    flavor: 'The water here is only ankle-deep in secrets.',
    ink: '#175263', deep: '#0d3542', parchment: '#eed9a4', floor: '#f4e3b2',
    accent: '#c98a2d',
  },
  {
    name: 'Depth II — The Currents of Vellum',
    short: 'The Currents of Vellum',
    cols: 25, rows: 17, braid: 0.2,
    blots: 2, keys: 1, roses: 8, fragments: 1, flares: 3, hearts: 1,
    currents: 3, bridges: 3, stakes: 1,
    parTime: 105, parSteps: 135,
    flavor: 'Rivers run uphill here. The map insists on it.',
    ink: '#14495e', deep: '#0b2f40', parchment: '#ecd3a0', floor: '#f2dfae',
    accent: '#b97a24',
  },
  {
    name: 'Depth III — The Folded Coast',
    short: 'The Folded Coast',
    cols: 29, rows: 19, braid: 0.22,
    blots: 3, keys: 2, roses: 10, fragments: 2, flares: 3, hearts: 2,
    currents: 4, bridges: 4, stakes: 2,
    parTime: 140, parSteps: 180,
    flavor: 'Someone folded this coastline twice. It remembers.',
    ink: '#123f57', deep: '#092a3c', parchment: '#e9cd97', floor: '#efdaa6',
    accent: '#a96f1f',
  },
  {
    name: 'Depth IV — The Drowned Meridian',
    short: 'The Drowned Meridian',
    cols: 33, rows: 21, braid: 0.24,
    blots: 4, keys: 2, roses: 12, fragments: 2, flares: 4, hearts: 2,
    currents: 5, bridges: 5, stakes: 2,
    parTime: 180, parSteps: 235,
    flavor: 'North is a rumor the compass repeats out of habit.',
    ink: '#103650', deep: '#072434', parchment: '#e6c78e', floor: '#ecd49d',
    accent: '#9c641b',
  },
  {
    name: 'Depth V — The Last Blank Page',
    short: 'The Last Blank Page',
    cols: 37, rows: 23, braid: 0.26,
    blots: 5, keys: 3, roses: 14, fragments: 3, flares: 5, hearts: 2,
    currents: 6, bridges: 6, stakes: 3,
    parTime: 230, parSteps: 300,
    flavor: 'Every atlas ends with a page nobody dared to finish.',
    ink: '#0d2d47', deep: '#051d2c', parchment: '#e2bf84', floor: '#e8cd93',
    accent: '#8f5a16',
  },
];

/** Old Marrow's margin notes, keyed by what just happened. */
export const MARROW = {
  start: [
    'Marrow: "Chart it all, child. The blank parts bite."',
    'Marrow: "I inked this place. Mind you do not smudge it."',
    'Marrow: "A map is just a maze that confessed."',
  ],
  key: [
    'Marrow: "Brass! The ink-gates respect brass."',
    'Marrow: "One key, one gate. Arithmetic even you can do."',
  ],
  gate: [
    'Marrow: "Through! I sealed that gate in my youth."',
    'Marrow: "Hmph. That lock cost me a winter."',
  ],
  rose: [
    'Marrow: "A compass rose. Pretty. Useless. Keep it."',
    'Marrow: "You collect directions. I collect destinations."',
  ],
  fragment: [
    'Marrow: "That fragment is MY handwriting!"',
    'Marrow: "Stealing my charts now? Bold."',
  ],
  flare: [
    'Marrow: "Flares! The blots hate a honest light."',
    'Marrow: "Right-click to throw. Aim like you mean it."',
  ],
  hurt: [
    'Marrow: "The blots edit with their teeth."',
    'Marrow: "Ink on your coat. It never washes out."',
  ],
  current: [
    'Marrow: "The current writes faster than you walk."',
    'Marrow: "Swim, cartographer. Or be carried. Same ink."',
  ],
  bridge: [
    'Marrow: "That bridge held me once. Once."',
    'Marrow: "Crumbling vellum. Cross quickly, regret slowly."',
  ],
  stake: [
    'Marrow: "A survey stake. Even I approve of those."',
    'Marrow: "Mark where you stood. The water forgets."',
  ],
  exitSeen: [
    'Marrow: "Gold! The gate out. Do not dawdle now."',
    'Marrow: "You see it. So do the blots, probably."',
  ],
  halfCharted: [
    'Marrow: "Half the page charted. Half the teeth avoided."',
    'Marrow: "Your chart grows. So does my respect. Slightly."',
  ],
  win: [
    'Marrow: "Charted. Sealed. Yours. Curse you, well done."',
    'Marrow: "I could not have inked it faster. Do not quote me."',
  ],
  lost: [
    'Marrow: "The page turns you over. Try again."',
    'Marrow: "Drowned, but neatly. Again, child."',
  ],
};

export const STORY = [
  'The great atlas of the drowned world was inked by Old Marrow,',
  'who charted five depths and then, politely, vanished.',
  '',
  'You are the cartographer sent to finish the last blank page.',
  'Walk the parchment. Fill the chart. Find the gold gate out —',
  'before the ink-blots finish editing you.',
];
