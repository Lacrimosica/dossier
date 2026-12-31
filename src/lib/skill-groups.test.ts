import { describe, expect, it } from "vitest";

import { hasSkillLabels, inGroups, skillCategoryLines, skillNamesIn, skillsText, withoutSkillLabels, withSkill } from "./skill-groups";

const groups = [
  { id: "seo", name: " Technical SEO " },
  { id: "ai", name: "AI search" },
  { id: "unnamed", name: "" },
];
const skill = (name: string, groupId: string | null = null) => ({ name, groupId });
const skills = [skill("GEO", "ai"), skill("Figma"), skill("Crawl budget", "seo"), skill("AEO", "ai"), skill("HTML & CSS", "gone"), skill("Log analysis", "seo"), skill("Notion", "unnamed")];

describe("skill groups on resumes (#280)", () => {
  it("puts skills in the groups' order, then those without a group, as Profile → Skills shows them", () => {
    expect(inGroups(skills, groups).map(({ name }) => name)).toEqual(["Crawl budget", "Log analysis", "GEO", "AEO", "Figma", "HTML & CSS", "Notion"]);
  });

  it("writes a line per group where its first skill comes, and one without a label, last, for the rest", () => {
    expect(skillsText(skills, groups)).toBe("AI search: GEO · AEO\nTechnical SEO: Crawl budget · Log analysis\nFigma · HTML & CSS · Notion");
    expect(skillsText([skill("Figma"), skill("Prototyping")], groups)).toBe("Figma · Prototyping");
    expect(skillsText([], groups)).toBe("");
  });

  it("reads the skill names without the labels", () => {
    expect(skillNamesIn("AI search: GEO · AEO\n\n Technical SEO: Crawl budget \nFigma · HTML & CSS")).toEqual(["GEO", "AEO", "Crawl budget", "Figma", "HTML & CSS"]);
    expect(skillNamesIn("")).toEqual([]);
    expect(withoutSkillLabels("Cloud: Docker\nFigma")).toBe("Docker\nFigma");
    expect(hasSkillLabels("Cloud: Docker")).toBe(true);
    expect(hasSkillLabels("Docker · Figma")).toBe(false);
  });

  it("knows the profile's groups by name, with a comma in them too, and still splits what runs on after them", () => {
    expect(skillCategoryLines("Sales, marketing: HubSpot · Ahrefs", ["Sales, marketing"])).toEqual([{ label: "Sales, marketing", skills: "HubSpot · Ahrefs" }]);
    expect(skillCategoryLines("Backend: NestJS. Frontend: React", ["Backend"])).toEqual([
      { label: "Backend", skills: "NestJS" },
      { label: "Frontend", skills: "React" },
    ]);
  });

  it("adds a skill to its group's line, or a new one before the skills without a group", () => {
    const text = "AI search: GEO\nFigma";
    expect(withSkill(text, skill("AEO", "ai"), groups)).toBe("AI search: GEO · AEO\nFigma");
    expect(withSkill(text, skill("Crawl budget", "seo"), groups)).toBe("AI search: GEO\nTechnical SEO: Crawl budget\nFigma");
    expect(withSkill(text, skill("Notion"), groups)).toBe("AI search: GEO\nFigma · Notion");
    expect(withSkill("AI search: GEO", skill("Notion"), groups)).toBe("AI search: GEO\nNotion");
    expect(withSkill("", skill("AEO", "ai"), groups)).toBe("AI search: AEO");
    // A resume tailored before there were groups stays one list.
    expect(withSkill("Figma · Notion", skill("AEO", "ai"), groups)).toBe("Figma · Notion · AEO");
  });
});
