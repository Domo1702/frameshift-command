import media from '../../data/powerplay-media.json';
import { powerKey } from './powerplay';

const portraits = new Map(media.portraits.map((portrait) => [portrait.key, portrait]));
export const powerPortrait = (power?: string | null) => portraits.get(powerKey(power));
