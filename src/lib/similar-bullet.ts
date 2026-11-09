// Whether a line on a tailored resume reads like one of the profile entry's
// own bullets (.scratch/profile-backprop). Tailoring rewrites every bullet,
// so most lines on a resume are the profile's in other words; "Save points to
// profile" starts those unticked, so copying a rewrite back is a choice, not
// the default. It only decides what starts ticked: the person has the last say.

/** How much two bullets' words must overlap to read as the same point. */
const SAME_POINT = 0.6;

/** The words of a line, lowercased, without punctuation. */
function words(line: string): string[] {
  return line
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Whether `line` is one of `bullets` after lowercasing and dropping
 * punctuation, or shares at least 60% of their words (Jaccard), as a light
 * rewrite does.
 */
export function similarBullet(line: string, bullets: readonly string[]): boolean {
  const mine = new Set(words(line));
  if (mine.size === 0) return false;
  return bullets.some((bullet) => {
    const theirs = new Set(words(bullet));
    if (theirs.size === 0) return false;
    const shared = [...mine].filter((word) => theirs.has(word)).length;
    return shared / (mine.size + theirs.size - shared) >= SAME_POINT;
  });
}
