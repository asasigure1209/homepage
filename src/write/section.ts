import { find } from './dom';
import type { Section } from './post';

/** 開いているページで書くものの種類。ページごとに決まっていて、混ざらない */
export const section = find('desk').dataset.section as Section;
