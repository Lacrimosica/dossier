import { describe, expect, it } from "vitest";

import { documentLabels } from "@/lib/document-labels";
import { demoProfile, demoResumeUnits } from "@/lib/demo-profile";
import type { ProfileData } from "@/lib/profile";

import { contactHref, contactItems, displayLink, resumeContent } from "./resume-content";
import { skillCategoryLines } from "./skill-groups";

const today = new Date(2026, 8, 28);

/** Every company on the resume, whichever heading it's under. */
const companies = (content: ReturnType<typeof resumeContent>) => content.experience.flatMap((section) => section.companies);

describe("contactItems", () => {
  const { basics } = demoProfile();

  it("lists email, phone, city and country, website and LinkedIn", () => {
    expect(contactItems(basics, today)).toEqual([
      "jane.doe@example.com",
      "+31 6 1234 5678",
      "Rotterdam, Netherlands",
      "example.com",
      "linkedin.com/in/janedoe-example",
    ]);
  });

  it("adds the age or the date of birth only when chosen", () => {
    expect(contactItems({ ...basics, birthOnResumes: "age" }, today).at(-1)).toBe("Age 34");
    expect(contactItems({ ...basics, birthOnResumes: "age", dob: "" }, today)).toHaveLength(5);
    expect(contactItems({ ...basics, birthOnResumes: "date" }, today).at(-1)).toBe("Born April 18, 1992");
    expect(contactItems({ ...basics, birthOnResumes: "date" }, today, documentLabels("German")).at(-1)).toBe("Geboren am 18. April 1992");
    expect(contactItems({ ...basics, birthOnResumes: "date", dob: "" }, today)).toHaveLength(5);
  });

  it("shows a pasted web address short", () => {
    const pasted = { ...basics, website: "https://www.example.com/", linkedin: "https://www.linkedin.com/in/janedoe-example/" };
    expect(contactItems(pasted, today).slice(3)).toEqual(["example.com", "linkedin.com/in/janedoe-example"]);
  });

  it("skips what's empty", () => {
    expect(contactItems({ ...basics, phone: " ", city: "", website: "" }, today)).toEqual([
      "jane.doe@example.com",
      "Netherlands",
      "linkedin.com/in/janedoe-example",
    ]);
  });
});

describe("contactHref", () => {
  it("writes to an email, calls a phone number and opens a web address", () => {
    expect(contactHref("jane.doe@example.com")).toBe("mailto:jane.doe@example.com");
    expect(contactHref("+31 6 1234 5678")).toBe("tel:+31612345678");
    expect(contactHref("(030) 123-4567")).toBe("tel:0301234567");
    expect(contactHref("linkedin.com/in/janedoe-example")).toBe("https://linkedin.com/in/janedoe-example");
    expect(contactHref("https://example.com/work?x=1")).toBe("https://example.com/work?x=1");
  });

  it("opens nothing for a place, an age, a birth date or a script", () => {
    expect(contactHref("Rotterdam, Netherlands")).toBeNull();
    expect(contactHref("Netherlands")).toBeNull();
    expect(contactHref("Age 34")).toBeNull();
    expect(contactHref("Geboren am 18. April 1992")).toBeNull();
    expect(contactHref("javascript:alert(1)")).toBeNull();
  });
});

describe("resumeContent", () => {
  const profile = demoProfile();

  it("builds the base resume from the profile", () => {
    const content = resumeContent(profile, { today });
    expect(content.name).toBe("Jane Doe");
    expect(companies(content).map((company) => [company.company, company.dates])).toEqual([
      ["Northwind Logistics", "Mar 2021 – Present"],
      ["Fieldnote", "Jun 2018 – Feb 2021"],
      ["Studio Brik", "Sep 2015 – May 2018"],
    ]);
    expect(companies(content)[0].roles[0].bullets).toHaveLength(3);
    expect(companies(content)[2].roles[0].skills).toEqual(["HTML & CSS", "Interaction design"]);
    expect(content.education[0]).toMatchObject({ dates: "2013 – 2015", notes: "Thesis on trust in automated scheduling tools" });
    expect(content.skills).toBe(
      "Interaction design · Design systems · Prototyping · User research · Figma · HTML & CSS · Workshop facilitation",
    );
    expect(content.languages).toBe("Dutch: Native · English: Fluent (C2) · German: Intermediate (B1)");
    expect(content.interests).toBe("Long-distance cycling · Risograph printing · Community garden volunteer");
  });

  it("includes references only when asked", () => {
    expect(resumeContent(profile).references).toEqual([]);
    expect(resumeContent(profile, { includeReferences: true }).references[0]).toEqual({
      id: "r1",
      name: "John Doe",
      role: "Former manager, Northwind Logistics",
      contact: "john.doe@example.com",
    });
  });

  it("leaves an empty profile empty, apart from a placeholder name", () => {
    const empty: ProfileData = {
      basics: { ...profile.basics, ...Object.fromEntries(Object.keys(profile.basics).map((key) => [key, ""])), birthOnResumes: "none" },
      skills: [],
      languages: [],
      interests: [],
      experience: [],
      skillGroups: [],
      skillTracks: [],
      experienceGroups: [],
      projects: [],
      education: [],
      courses: [],
      publications: [],
      references: [],
      facts: [],
      photo: null,
    };
    expect(resumeContent(empty)).toEqual({
      name: "Your name",
      headline: "",
      photo: null,
      photoCutout: null,
      contacts: [],
      summary: "",
      experience: [],
      projects: [],
      education: [],
      courses: [],
      publications: [],
      skills: "",
      skillLines: null,
      languages: "",
      interests: "",
      references: [],
    });
  });

  it("takes a tailored resume's text from its units", () => {
    const content = resumeContent(profile, { units: demoResumeUnits() });
    expect(content.summary).toMatch(/^Senior product designer with nine years of making complex/);
    expect(companies(content)[0].roles[0].bullets[0]).toBe(
      "Led the redesign of the carrier portal used daily by 4,000+ dispatchers: a dense, high-stakes workflow",
    );
    // Role skills still come from the profile (RES-6), unless the resume has its own.
    expect(companies(content)[0].roles[0].skills).toContain("Design systems");
    const role = demoResumeUnits().find((unit) => unit.id.startsWith("experience:"))!;
    const own = resumeContent(profile, { units: demoResumeUnits().map((unit) => (unit.id === role.id ? { ...unit, skills: ["Figma", "Kotlin"] } : unit)) });
    expect(companies(own)[0].roles[0].skills).toEqual(["Figma", "Kotlin"]);
    // So do role titles, unless the resume has its own, such as one translated from the chat.
    expect(companies(content)[0].roles[0].role).toBe(profile.experience.find((entry) => `experience:${entry.id}` === role.id)!.role);
    const titled = resumeContent(profile, { units: demoResumeUnits().map((unit) => (unit.id === role.id ? { ...unit, title: "Product designer senior" } : unit)) });
    expect(companies(titled)[0].roles[0].role).toBe("Product designer senior");
    // And places: the headline unit's is the contact line's "City, Country", a role's or degree's its location.
    expect(content.contacts).toContain("Rotterdam, Netherlands");
    const placed = resumeContent(
      profile,
      {
        showLocations: true,
        units: demoResumeUnits().map((unit) =>
          unit.id === "headline" ? { ...unit, place: "Rotterdam, Paesi Bassi" } : unit.id.startsWith("education:") ? { ...unit, place: "Altrove" } : unit,
        ),
      },
    );
    expect(placed.contacts).toContain("Rotterdam, Paesi Bassi");
    expect(placed.contacts).not.toContain("Rotterdam, Netherlands");
    expect(placed.education.map((entry) => entry.location)).toContain("Altrove");
    const degree = demoResumeUnits().find((unit) => unit.id.startsWith("education:"))!;
    const renamed = resumeContent(profile, { units: demoResumeUnits().map((unit) => (unit.id === degree.id ? { ...unit, title: "Laurea magistrale" } : unit)) });
    expect(renamed.education.find((entry) => `education:${entry.id}` === degree.id)?.degree).toBe("Laurea magistrale");
    expect(content.education.find((entry) => `education:${entry.id}` === degree.id)?.degree).toBe(
      profile.education.find((entry) => `education:${entry.id}` === degree.id)!.degree,
    );
    expect(content.skills).toMatch(/^Design systems · User research · Figma · /);
    expect(content.languages).toBe("Dutch: Native · English: Fluent (C2) · German: Intermediate (B1)");
    expect(content.interests).toBe("Long-distance cycling · Risograph printing · Community garden volunteer");
    // A tailored resume without an interests unit has none.
    expect(resumeContent(profile, { units: demoResumeUnits().filter((unit) => unit.id !== "interests") }).interests).toBe("");
  });

  it("takes the headline from a tailored resume's own, the profile's without one, and none when it was left out", () => {
    const units = demoResumeUnits();
    const withHeadline = (text: string | null) =>
      resumeContent(profile, { units: text === null ? units.filter((unit) => unit.id !== "headline") : units.map((unit) => (unit.id === "headline" ? { ...unit, text } : unit)) }).headline;
    expect(withHeadline(" Product Designer · Payments ")).toBe("Product Designer · Payments");
    // A version saved before resumes had their own headline.
    expect(withHeadline(null)).toBe(profile.basics.headline);
    expect(withHeadline("")).toBe("");
  });

  it("lays out projects like roles, with their link as a resume shows it (PRO-13)", () => {
    expect(resumeContent(profile).projects).toEqual([
      {
        id: "p1",
        name: "Tidewater design tokens",
        link: "github.com/janedoe/tidewater",
        href: "https://github.com/janedoe/tidewater",
        dates: "Jan 2023 – Present",
        bullets: profile.projects[0].bullets.split("\n"),
        skills: ["Design systems", "Figma", "HTML & CSS"],
      },
    ]);
    expect(displayLink("https://www.example.com/work/")).toBe("example.com/work");
    expect(displayLink(" http://github.com/jane ")).toBe("github.com/jane");
    // A tailored resume takes a project's bullets from its unit, and leaves out one without a unit.
    const tailored = resumeContent(profile, { units: [{ id: "project:p1", label: "Tidewater project", text: "Shipped a token pipeline" }] });
    expect(tailored.projects.map((project) => project.bullets)).toEqual([["Shipped a token pipeline"]]);
    const ownSkills = resumeContent(profile, { units: [{ id: "project:p1", label: "Tidewater project", text: "Shipped it", skills: [] }] });
    expect(ownSkills.projects[0].skills).toEqual([]);
    expect(resumeContent(profile, { units: [] }).projects).toEqual([]);
  });

  it("shows publications word for word, with their link, and not the ones kept off resumes (#218)", () => {
    expect(resumeContent(profile).publications).toEqual([
      {
        id: "u1",
        citation: profile.publications[0].citation,
        link: "doi.org/10.5555/12345678",
        href: "https://doi.org/10.5555/12345678",
      },
    ]);
    const hidden = { ...profile, publications: [{ ...profile.publications[0], onResumes: false }, { id: "u2", citation: " ", link: "", onResumes: true }] };
    expect(resumeContent(hidden).publications).toEqual([]);
    // A tailored resume takes the citation from its unit, and a DOI on its own opens at doi.org.
    const doi = { ...profile, publications: [{ ...profile.publications[0], link: "10.1038/s41388-024-03270-3" }] };
    expect(resumeContent(doi, { units: [{ id: "publication:u1", label: "Publication", text: "Doe, J. (2016). *Edited.*" }] }).publications).toEqual([
      { id: "u1", citation: "Doe, J. (2016). *Edited.*", link: "doi.org/10.1038/s41388-024-03270-3", href: "https://doi.org/10.1038/s41388-024-03270-3" },
    ]);
    expect(resumeContent(profile, { units: [] }).publications).toEqual([]);
  });

  it("lists courses & certificates apart from degrees, without the ones kept off resumes", () => {
    expect(resumeContent(profile).courses).toEqual([
      {
        id: "c1",
        name: "Accessibility for Designers",
        provider: "Deque University",
        dates: "Mar 2023 – May 2023",
        duration: "6 weekend sessions",
        link: "example.com/certificates/jane-doe-a11y",
        href: "https://example.com/certificates/jane-doe-a11y",
        notes: "WCAG 2.2 audits of real product flows",
      },
      { id: "c2", name: "UX Writing Workshop", provider: "Content Design London", dates: "Oct 2021", duration: "2 days", link: "", href: null, notes: "" },
    ]);
    const hidden = { ...profile, courses: [{ ...profile.courses[0], onResumes: false }, { ...profile.courses[1], name: " " }] };
    expect(resumeContent(hidden).courses).toEqual([]);
  });

  it("gives a tailored resume only the courses it has units for, in the profile's order, never a hidden one", () => {
    // The units are in order of relevance, which page-limit.ts trims by; the resume reads in the profile's order.
    const units = [
      { id: "course:c2", label: "UX Writing Workshop", text: "Microcopy for forms" },
      { id: "course:c1", label: "Accessibility for Designers", text: "" },
    ];
    expect(resumeContent(profile, { units }).courses.map((entry) => [entry.id, entry.notes])).toEqual([
      ["c1", ""],
      ["c2", "Microcopy for forms"],
    ]);
    const hidden = { ...profile, courses: profile.courses.map((entry) => ({ ...entry, onResumes: entry.id !== "c2" })) };
    expect(resumeContent(hidden, { units }).courses.map((entry) => entry.id)).toEqual(["c1"]);
    expect(resumeContent(profile, { units: [] }).courses).toEqual([]);
  });

  it("includes only the parts a tailored resume has units for, in their order", () => {
    const units = [
      { id: "experience:e2", label: "Fieldnote role", text: "Ran research" },
      { id: "experience:e1", label: "Northwind Logistics role", text: "Led the portal redesign" },
      { id: "experience:gone", label: "Deleted role", text: "Ignored" },
      { id: "education:d1", label: "MSc", text: "" },
    ];
    const content = resumeContent(profile, { units });
    expect(content.summary).toBe("");
    expect(companies(content).map((company) => [company.company, company.roles[0].bullets])).toEqual([
      ["Fieldnote", ["Ran research"]],
      ["Northwind Logistics", ["Led the portal redesign"]],
    ]);
    expect(content.education.map((entry) => entry.school)).toEqual(["TU Delft"]);
    expect(content.skills).toBe("");
    expect(content.languages).toBe("");
  });
  describe("roles at one company", () => {
    // Jane was promoted at Northwind: the demo's first role, split in two.
    const [northwind, ...rest] = profile.experience;
    const promoted: ProfileData = {
      ...profile,
      experience: [
        { ...northwind, id: "senior", role: "Lead Product Designer", startYear: 2023, startMonth: 4 },
        ...rest,
        { ...northwind, id: "junior", company: "  northwind logistics", current: false, endYear: 2023, endMonth: 3 },
      ],
    };

    it("prints a company's roles together under it, with the span they cover", () => {
      const content = resumeContent(promoted, { today });
      expect(companies(content).map((company) => [company.company, company.dates, company.roles.map((role) => role.id)])).toEqual([
        ["Northwind Logistics", "Mar 2021 – Present", ["senior", "junior"]],
        ["Fieldnote", "Jun 2018 – Feb 2021", [rest[0].id]],
        ["Studio Brik", "Sep 2015 – May 2018", [rest[1].id]],
      ]);
      expect(companies(content)[0].roles.map((role) => role.dates)).toEqual(["Apr 2023 – Present", "Mar 2021 – Mar 2023"]);
    });

    it("groups a tailored resume's roles the same way, whatever the order of its units", () => {
      const units = [
        { id: "experience:junior", label: "Northwind", text: "Ran research" },
        { id: `experience:${rest[0].id}`, label: "Fieldnote", text: "Shipped" },
        { id: "experience:senior", label: "Northwind", text: "Led the team" },
      ];
      const content = resumeContent(promoted, { units });
      expect(companies(content).map((company) => company.roles.map((role) => role.bullets[0]))).toEqual([
        ["Ran research", "Led the team"],
        ["Shipped"],
      ]);
    });

    it("shows locations only when asked: once for a company in one place, on each role after a move", () => {
      expect(companies(resumeContent(promoted)).every((company) => !company.location && company.roles.every((role) => !role.location))).toBe(true);

      const shown = companies(resumeContent(promoted, { showLocations: true }))[0];
      expect(shown.location).toBe(northwind.location.trim());
      expect(shown.roles.map((role) => role.location)).toEqual(["", ""]);

      const moved = { ...promoted, experience: promoted.experience.map((role) => (role.id === "senior" ? { ...role, location: "Remote" } : role)) };
      const split = companies(resumeContent(moved, { showLocations: true }))[0];
      expect(split.location).toBe("");
      expect(split.roles.map((role) => role.location)).toEqual(["Remote", northwind.location.trim()]);
    });

    it("gathers a promotion's skills after its last role when asked, once each", () => {
      const skilled = {
        ...promoted,
        experience: promoted.experience.map((role) => (role.id === "junior" ? { ...role, skillIds: [promoted.skills[0].id, promoted.skills[1].id] } : role.id === "senior" ? { ...role, skillIds: [promoted.skills[1].id] } : role)),
      };
      const [apart, , alone] = companies(resumeContent(skilled));
      expect(apart.skills).toEqual([]);
      expect(apart.roles.map((role) => role.skills)).toEqual([[promoted.skills[1].name], [promoted.skills[0].name, promoted.skills[1].name]]);

      const [gathered, , single] = companies(resumeContent(skilled, { companySkills: true }));
      expect(gathered.skills).toEqual([promoted.skills[1].name, promoted.skills[0].name]);
      expect(gathered.roles.every((role) => role.skills.length === 0)).toBe(true);
      // A company with one role keeps its skills under it.
      expect(single).toEqual(alone);
    });

    it("leaves a role without a location out of its company's places (.scratch/optional-role-fields)", () => {
      const remote = { ...promoted, experience: promoted.experience.map((role) => (role.id === "senior" ? { ...role, location: "  " } : role)) };
      const [company] = companies(resumeContent(remote, { showLocations: true }));
      expect(company.location).toBe(northwind.location.trim());
      expect(company.roles.map((role) => role.location)).toEqual(["", ""]);
    });
  });

  it("shows a degree's location only when locations show, and nothing for one without (.scratch/education-locations)", () => {
    const [delft, academy] = profile.education;
    const withPlaces = { ...profile, education: [{ ...delft, location: " Delft, Netherlands " }, { ...academy, location: "" }] };
    expect(resumeContent(withPlaces).education.map((entry) => entry.location)).toEqual(["", ""]);
    expect(resumeContent(withPlaces, { showLocations: true }).education.map((entry) => entry.location)).toEqual(["Delft, Netherlands", ""]);
    const units = [{ id: `education:${delft.id}`, label: delft.degree, text: "" }];
    expect(resumeContent(withPlaces, { units, showLocations: true }).education).toMatchObject([{ id: delft.id, location: "Delft, Netherlands" }]);
  });

  describe("experience groups (.scratch/experience-groups)", () => {
    const [northwind, fieldnote, brik] = profile.experience;
    const grouped: ProfileData = {
      ...profile,
      experienceGroups: [
        { id: "nonprofit", name: "Esperienze nel terzo settore" },
        { id: "tech", name: "  Esperienze professionali " },
      ],
      experience: [
        { ...northwind, groupId: "tech" },
        { ...fieldnote, groupId: "nonprofit" },
        { ...brik, groupId: null },
      ],
    };
    const headings = (content: ReturnType<typeof resumeContent>) =>
      content.experience.map((section) => [section.title, section.companies.map((company) => company.company)]);

    it("gives a profile without groups the one heading it always had", () => {
      const content = resumeContent(profile, {}, documentLabels("Italian"));
      expect(content.experience).toHaveLength(1);
      expect(content.experience[0]).toMatchObject({ groupId: null, title: "Esperienza professionale" });
    });

    it("puts each group under its own heading, as typed, in the groups' order, then the roles without one under Other experience", () => {
      expect(headings(resumeContent(grouped, {}, documentLabels("Italian")))).toEqual([
        ["Esperienze nel terzo settore", ["Fieldnote"]],
        ["Esperienze professionali", ["Northwind Logistics"]],
        ["Altre esperienze", ["Studio Brik"]],
      ]);
    });

    it("shows a tailored resume's own heading for a group, such as a translated one", () => {
      const units = [
        { id: `experience:${northwind.id}`, label: "Northwind role", text: "" },
        { id: `experience:${fieldnote.id}`, label: "Fieldnote role", text: "" },
        { id: "group:tech", label: "Esperienze professionali heading", text: "Professional experience" },
        { id: "group:nonprofit", label: "Esperienze nel terzo settore heading", text: "  " },
      ];
      expect(headings(resumeContent(grouped, { units }))).toEqual([
        ["Professional experience", ["Northwind Logistics"]],
        ["Esperienze nel terzo settore", ["Fieldnote"]],
      ]);
    });

    it("leaves out a group without roles, names an unnamed one like the section, and treats a removed group as none", () => {
      const content = resumeContent({
        ...grouped,
        skillGroups: [],
        skillTracks: [],
        experienceGroups: [{ id: "empty", name: "Volunteering" }, { id: "nonprofit", name: " " }],
      });
      expect(headings(content)).toEqual([
        ["Experience", ["Fieldnote"]],
        ["Other experience", ["Northwind Logistics", "Studio Brik"]],
      ]);
    });

    it("keeps a promotion together only within one group", () => {
      const split: ProfileData = {
        ...grouped,
        experience: [...grouped.experience, { ...northwind, id: "junior", groupId: "nonprofit", current: false, endYear: 2021, endMonth: 1 }],
      };
      expect(headings(resumeContent(split))).toEqual([
        ["Esperienze nel terzo settore", ["Fieldnote", "Northwind Logistics"]],
        ["Esperienze professionali", ["Northwind Logistics"]],
        ["Other experience", ["Studio Brik"]],
      ]);
    });

    it("titles an untitled career break in the resume's language, without a company or place, by date in its group", () => {
      const pause = { ...northwind, id: "pause", role: "", company: "Old employer", location: "Torino", careerBreak: true, groupId: "tech", startYear: 2026, startMonth: 1 };
      const content = resumeContent({ ...grouped, experience: [pause, ...grouped.experience] }, { showLocations: true }, documentLabels("Italian"));
      const [first] = content.experience.find((section) => section.groupId === "tech")!.companies;
      expect(first).toMatchObject({ company: "", location: "", roles: [{ id: "pause", role: "Pausa di carriera", location: "" }] });
      const titled = resumeContent({ ...grouped, experience: [{ ...pause, role: "Sabbatical" }] });
      expect(titled.experience[0].companies[0].roles[0].role).toBe("Sabbatical");
    });

    it("orders a tailored resume's headings by where their first role's unit is", () => {
      const units = [
        { id: `experience:${brik.id}`, label: "Studio Brik", text: "Built sites" },
        { id: `experience:${northwind.id}`, label: "Northwind", text: "Led the team" },
        { id: `experience:${fieldnote.id}`, label: "Fieldnote", text: "Ran research" },
      ];
      expect(headings(resumeContent(grouped, { units }))).toEqual([
        ["Other experience", ["Studio Brik"]],
        ["Esperienze professionali", ["Northwind Logistics"]],
        ["Esperienze nel terzo settore", ["Fieldnote"]],
      ]);
    });

    it("keeps the profile's group order on a tailored resume with the Group order switch on", () => {
      const units = [
        { id: `experience:${brik.id}`, label: "Studio Brik", text: "Built sites" },
        { id: `experience:${northwind.id}`, label: "Northwind", text: "Led the team" },
        { id: `experience:${fieldnote.id}`, label: "Fieldnote", text: "Ran research" },
      ];
      const content = resumeContent(grouped, { units, profileGroupOrder: true });
      expect(headings(content)).toEqual([
        ["Esperienze nel terzo settore", ["Fieldnote"]],
        ["Esperienze professionali", ["Northwind Logistics"]],
        ["Other experience", ["Studio Brik"]],
      ]);
      // The tailored text stays.
      expect(content.experience[0].companies[0].roles[0].bullets).toEqual(["Ran research"]);
    });
  });
});

describe("skillCategoryLines", () => {
  it("puts each category on its own line, led by its label", () => {
    expect(skillCategoryLines("Backend: TypeScript, NestJS\nFrontend: React · CSS")).toEqual([
      { label: "Backend", skills: "TypeScript, NestJS" },
      { label: "Frontend", skills: "React · CSS" },
    ]);
  });

  it("splits categories run on in one line", () => {
    expect(skillCategoryLines("Backend: TypeScript, NestJS. Sala e banco: Servizio ai tavoli; Tools: Figma.")).toEqual([
      { label: "Backend", skills: "TypeScript, NestJS" },
      { label: "Sala e banco", skills: "Servizio ai tavoli" },
      { label: "Tools", skills: "Figma" },
    ]);
  });

  it("keeps skills outside any category as a line without a label, and drops bullets", () => {
    expect(skillCategoryLines("- Design: Figma, Sketch\n\n• Git · Docker")).toEqual([
      { label: "Design", skills: "Figma, Sketch" },
      { label: "", skills: "Git · Docker" },
    ]);
  });

  it("leaves a plain list as it is", () => {
    expect(skillCategoryLines("Figma · Node.js · User research")).toEqual([{ label: "", skills: "Figma · Node.js · User research" }]);
  });

  it("prints a base resume's skill groups without a switch (#280)", () => {
    const profile = demoProfile();
    const grouped = { ...profile, skillGroups: [{ id: "g1", name: "Tools", trackId: null }], skills: profile.skills.map((skill) => ({ ...skill, groupId: skill.name === "Figma" ? "g1" : null })) };
    expect(resumeContent(grouped).skillLines?.[0]).toEqual({ label: "Tools", skills: "Figma" });
    expect(resumeContent(grouped).skillLines).toHaveLength(2);
    expect(resumeContent(profile).skillLines).toBeNull();
  });

  it("is only used with the Skill categories switch on", () => {
    const units = [{ id: "skills", label: "Skills", text: "Design: Figma\nResearch: Interviews" }];
    expect(resumeContent(demoProfile(), { units }).skillLines).toBeNull();
    expect(resumeContent(demoProfile(), { units, skillCategories: true }).skillLines).toEqual([
      { label: "Design", skills: "Figma" },
      { label: "Research", skills: "Interviews" },
    ]);
  });
});
