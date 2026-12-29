// 形は、100×100の箱の下端に立つ、輪郭線のない絵
export const shapes = {
  book: {
    back: 'sky',
    ground: 'sky-deep',
    shape:
      '<rect x="12" y="74" width="76" height="26" rx="7" fill="var(--art-mist)"/><rect x="24" y="82" width="52" height="10" rx="5" fill="#fff"/><rect x="20" y="48" width="64" height="26" rx="7" fill="var(--art-coral)"/><rect x="32" y="56" width="40" height="10" rx="5" fill="#fff"/>',
  },
  umbrella: {
    back: 'mist',
    ground: 'near',
    shape:
      '<path d="M50 56v34a8 8 0 0 0 16 0" fill="none" stroke="var(--art-sky-deep)" stroke-width="6" stroke-linecap="round"/><path d="M6 60a44 44 0 0 1 88 0q-15-11-29 0q-15-11-30 0q-14-11-29 0z" fill="var(--art-coral)"/>',
  },
  drink: {
    back: 'mist',
    ground: 'near',
    shape:
      '<circle cx="70" cy="64" r="12" fill="none" stroke="#fff" stroke-width="7"/><path d="M20 42h48v34a24 24 0 0 1-24 24 24 24 0 0 1-24-24z" fill="#fff"/>',
  },
  music: {
    back: 'mist',
    ground: 'near',
    shape:
      '<circle cx="50" cy="62" r="38" fill="var(--art-sky-deep)"/><circle cx="50" cy="62" r="15" fill="var(--art-coral)"/><circle cx="50" cy="62" r="4" fill="#fff"/>',
  },
  nature: {
    back: 'mist',
    ground: 'near',
    shape:
      '<path d="M50 74c-3-26-14-44-34-50 0 24 12 42 34 50z" fill="var(--art-sky)"/><path d="M50 74c0-32 12-52 34-60 2 30-10 52-34 60z" fill="var(--art-sky-deep)"/><path d="M32 100h36l6-28H26z" fill="var(--art-coral)"/>',
  },
};

type ShapeName = keyof typeof shapes;
const shapeNames = Object.keys(shapes) as ShapeName[];

export const sceneNames = ['after-rain', 'puddle', 'sigureni'] as const;

/** 記事とお気に入りに付けられる絵。Scene が大きく、Cover が小さく描く */
export const artNames = [...sceneNames, ...shapeNames] as const;
export type ArtName = (typeof artNames)[number];
