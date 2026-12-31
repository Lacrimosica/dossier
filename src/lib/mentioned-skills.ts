import type { SkillItem } from "@/lib/profile";

/** Regular expression characters in a skill's name, like the two in "C++", mean themselves. */
const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The skills a role's or project's text names, whole and in any case, so "Go"
 * isn't found in "Google" nor "Java" in "JavaScript". Plain matching, with no
 * AI: it can only offer the person's own skills, and only they attach one
 * (.scratch/skill-groups).
 */
export function mentionedSkills<T extends Pick<SkillItem, "name">>(text: string, skills: readonly T[]): T[] {
  return skills.filter(({ name }) => {
    const trimmed = name.trim();
    return trimmed !== "" && new RegExp(`(?<![\\p{L}\\p{N}])${escaped(trimmed)}(?![\\p{L}\\p{N}])`, "iu").test(text);
  });
}
