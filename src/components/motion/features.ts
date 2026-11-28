// Loaded after the page is interactive (see MotionProvider), so Motion's
// animation engine is never part of the first download. domAnimation covers
// animations, variants, exit, hover/tap/focus and in-view.
import { domAnimation } from 'motion/react';

export default domAnimation;
