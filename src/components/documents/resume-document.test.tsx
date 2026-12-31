import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { demoProfile, demoResumeUnits } from "@/lib/demo-profile";
import { LANGUAGE_SAMPLES, sampleProfile } from "@/lib/language-samples";
import { BUILT_IN_THEMES } from "@/lib/themes";

import { ResumeDocument } from "./resume-document";

const themes = BUILT_IN_THEMES;
const theme = (id: string) => themes.find((entry) => entry.id === id)!;
const profile = demoProfile();
const today = new Date(2026, 8, 28);

const sectionTitles = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

describe("ResumeDocument", () => {
  it.each(themes.map((entry) => [entry.name, entry] as const))("renders the demo profile in %s", (_, entry) => {
    const { container } = render(<ResumeDocument theme={entry} profile={profile} paper="A4" today={today} />);
    expect(container.firstChild).toMatchSnapshot();
  });

  it("ends with the footer when there is one, after both columns", () => {
    const line = "Autorizzo il trattamento dei dati personali contenuti nel mio curriculum vitae.";
    const { container } = render(
      <ResumeDocument theme={theme("modern")} profile={profile} paper="A4" today={today} footer={{ text: line, placeDate: null, signature: null, name: null }} />,
    );
    const paragraph = screen.getByText(line);
    expect([...container.querySelectorAll("p")].at(-1)).toBe(paragraph);
    expect(paragraph.closest("[class*=column]")).toBeNull();
    expect(screen.queryByAltText("Signature")).not.toBeInTheDocument();
  });

  it("signs the footer with the place and date beside the signature", () => {
    const signature = "data:image/png;base64,iVBORw0KGgo=";
    render(
      <ResumeDocument
        theme={theme("editorial")}
        profile={profile}
        paper="A4"
        today={today}
        footer={{ text: "Autorizzo.", placeDate: "Torino, 13 novembre 2026", signature, name: "Jane Doe" }}
      />,
    );
    const place = screen.getByText("Torino, 13 novembre 2026");
    expect(screen.getByText("Autorizzo.").compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(place.parentElement).toContainElement(screen.getByAltText("Signature"));
    expect(screen.getByAltText("Signature")).toHaveAttribute("src", signature);
    // The name is printed under the signature.
    const name = screen.getAllByText("Jane Doe").at(-1)!;
    expect(screen.getByAltText("Signature").compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(name.parentElement).toContainElement(screen.getByAltText("Signature"));
  });

  it("puts contact details in the header of single-column layouts", () => {
    render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} />);
    expect(screen.getByText("jane.doe@example.com").closest("p")?.textContent).toBe(
      "jane.doe@example.com  ·  +31 6 1234 5678  ·  Rotterdam, Netherlands  ·  example.com  ·  linkedin.com/in/janedoe-example",
    );
    // Each shows its short address and opens the full one; the place opens nothing.
    expect(screen.getByRole("link", { name: "jane.doe@example.com" })).toHaveAttribute("href", "mailto:jane.doe@example.com");
    expect(screen.getByRole("link", { name: "+31 6 1234 5678" })).toHaveAttribute("href", "tel:+31612345678");
    expect(screen.getByRole("link", { name: "linkedin.com/in/janedoe-example" })).toHaveAttribute("href", "https://linkedin.com/in/janedoe-example");
    expect(screen.queryByRole("link", { name: "Rotterdam, Netherlands" })).toBeNull();
    expect(sectionTitles()).toEqual(["Profile", "Experience", "Projects", "Education", "Courses & certificates", "Publications", "Skills", "Languages", "Interests"]);
  });

  it("lists contact details first in the sidebar of sidebar layouts", () => {
    render(<ResumeDocument theme={theme("modern")} profile={profile} paper="A4" today={today} />);
    expect(sectionTitles()).toEqual(["Contact", "Skills", "Languages", "Interests", "Profile", "Experience", "Projects", "Education", "Courses & certificates", "Publications"]);
    const contact = screen.getByRole("heading", { name: "Contact" }).parentElement!;
    expect(within(contact).getAllByRole("listitem").map((item) => item.textContent)).toContain("example.com");
    expect(within(contact).getByRole("link", { name: "example.com" })).toHaveAttribute("href", "https://example.com/");
  });

  it("renders a sidebar theme in a single column when asked", () => {
    render(<ResumeDocument theme={theme("modern")} profile={profile} paper="A4" layout="SINGLE" today={today} />);
    expect(sectionTitles()).toEqual(["Profile", "Experience", "Projects", "Education", "Courses & certificates", "Publications", "Skills", "Languages", "Interests"]);
  });

  it("reads a sidebar at the end of the line after the main column, on its tinted panel", () => {
    render(<ResumeDocument theme={theme("studio")} profile={profile} paper="A4" today={today} />);
    expect(sectionTitles()).toEqual(["Profile", "Experience", "Projects", "Education", "Courses & certificates", "Publications", "Contact", "Skills", "Languages", "Interests"]);
    const panel = screen.getByRole("heading", { name: "Contact" }).closest("section")!.parentElement!;
    expect(panel.className).toMatch(/sidebarPanel/);
    expect(screen.getByRole("heading", { name: "Profile" }).closest("section")!.parentElement!.className).not.toMatch(/sidebarPanel/);
  });

  it("leaves out the tinted panel when the sidebar has nothing in it", () => {
    const noContacts = { email: "", phone: "", city: "", country: "", website: "", linkedin: "", birthOnResumes: "none" as const };
    const empty = { ...profile, basics: { ...profile.basics, ...noContacts }, skills: [], languages: [], interests: [] };
    const { container } = render(<ResumeDocument theme={theme("studio")} profile={empty} paper="A4" today={today} />);
    expect(container.innerHTML).not.toMatch(/sidebarPanel/);
  });

  it("puts each role's dates before its title in a timeline", () => {
    render(<ResumeDocument theme={theme("chronicle")} profile={profile} paper="A4" today={today} />);
    expect(screen.getByText("UX Designer").closest("[data-unit]")).toHaveTextContent("Sep 2015 – May 2018UX Designer, Studio Brik");
    expect(screen.getByRole("article", { name: "Resume" }).className).toMatch(/timeline/);
  });

  it("puts courses in two columns when the theme says so, each with its dates after its name, even in a timeline", () => {
    const courses = () => screen.getByRole("heading", { name: "Courses & certificates" }).closest("section")!;
    const { unmount } = render(<ResumeDocument theme={theme("chronicle")} profile={profile} paper="A4" today={today} />);
    expect(courses().innerHTML).not.toMatch(/entryColumns/);
    expect(screen.getByText("Accessibility for Designers").closest("[data-unit]")).toHaveTextContent(/^Mar 2023 – May 2023Accessibility for Designers/);
    unmount();

    render(<ResumeDocument theme={{ ...theme("chronicle"), courseColumns: "TWO" }} profile={profile} paper="A4" today={today} />);
    const grid = courses().querySelector("[class*=entryColumns]")!;
    expect([...grid.children].map((child) => child.getAttribute("data-unit"))).toEqual(profile.courses.map((entry) => `course:${entry.id}`));
    expect(screen.getByText("Accessibility for Designers").closest("[data-unit]")).toHaveTextContent(/^Accessibility for Designers.*Mar 2023 – May 2023/);
  });

  it("marks what the theme says: companies with several roles, all companies or whole sections", () => {
    const [first, second] = profile.experience;
    const promoted = { ...profile, experience: [{ ...first, id: "lead", company: second.company }, ...profile.experience.slice(1)] };
    const page = () => screen.getByRole("article", { name: "Resume" });
    const blocks = (mark: string) => page().querySelectorAll(`[class*=${mark}]`).length;
    const draw = (markerStyle: "NONE" | "LINE" | "TINT", markerScope: "MULTI_ROLE" | "COMPANIES" | "SECTIONS") =>
      render(<ResumeDocument theme={{ ...theme("editorial"), markerStyle, markerScope }} profile={promoted} paper="A4" today={today} />);

    let view = draw("NONE", "COMPANIES");
    expect(page().className).not.toMatch(/mark/);
    expect(blocks("marked")).toBe(0);
    view.unmount();

    view = draw("LINE", "MULTI_ROLE");
    expect(page().className).toMatch(/markLine/);
    expect(blocks("marked")).toBe(1);
    // The other companies line up with the marked one, without a line.
    expect(blocks("markAligned")).toBeGreaterThan(0);
    view.unmount();

    view = draw("TINT", "COMPANIES");
    expect(page().className).toMatch(/markTint/);
    expect(blocks("marked")).toBeGreaterThan(1);
    expect(blocks("markAligned")).toBe(0);
    view.unmount();

    view = draw("LINE", "SECTIONS");
    expect(page().className).toMatch(/markSections/);
    expect(blocks("marked")).toBe(0);
    view.unmount();
  });

  it("puts degrees in two columns when the theme says so, each with its name before its dates, even in a timeline", () => {
    const education = () => screen.getByRole("heading", { name: "Education" }).closest("section")!;
    const [degree] = profile.education;
    const unit = () => screen.getByText(degree.degree).closest("[data-unit]")!;
    const { unmount } = render(<ResumeDocument theme={theme("chronicle")} profile={profile} paper="A4" today={today} />);
    expect(education().innerHTML).not.toMatch(/entryColumns/);
    expect(unit().textContent!.startsWith(degree.degree)).toBe(false);
    unmount();

    render(<ResumeDocument theme={{ ...theme("chronicle"), educationColumns: "TWO" }} profile={profile} paper="A4" today={today} />);
    const grid = education().querySelector("[class*=entryColumns]")!;
    expect([...grid.children].map((child) => child.getAttribute("data-unit"))).toEqual(profile.education.map((entry) => `education:${entry.id}`));
    expect(unit().textContent!.startsWith(degree.degree)).toBe(true);
  });

  it("keeps a degree's note on a line of its own, but on the dates' line in two columns", () => {
    const [degree, ...rest] = profile.education;
    const noted = { ...profile, education: [{ ...degree, notes: "Voto finale: 97/110" }, ...rest] };
    const { unmount } = render(<ResumeDocument theme={theme("editorial")} profile={noted} paper="A4" today={today} />);
    expect(screen.getByText("Voto finale: 97/110").tagName).toBe("P");
    unmount();

    render(<ResumeDocument theme={{ ...theme("editorial"), educationColumns: "TWO" }} profile={noted} paper="A4" today={today} />);
    expect(screen.getByText(/ · Voto finale: 97\/110$/).className).toMatch(/dates/);
  });

  it("leads a stacked head with the company or school and its dates, the title and place in italics under them", () => {
    render(<ResumeDocument theme={theme("brief")} profile={profile} paper="A4" today={today} showLocations />);
    const [northwind] = profile.experience;
    const head = screen.getByText(northwind.company).parentElement!;
    expect([...head.children].map((cell) => cell.textContent)).toEqual([northwind.company, "Mar 2021 – Present", northwind.role, northwind.location]);
    expect(head.children[2].className).toMatch(/entrySubtitle/);
    expect(screen.getByText("jane.doe@example.com").closest("p")?.textContent).toMatch(/^jane\.doe@example\.com \| \+31/);
    const page = screen.getByRole("article", { name: "Resume" });
    expect(page.querySelector('[data-unit="headline"]')).toBeNull();
    expect(page.className).toMatch(/boldHeader/);
    expect(page.className).toMatch(/stacked/);
  });

  it("puts a promoted role's dates after its title in a stacked head", () => {
    const [northwind, ...rest] = profile.experience;
    const promoted = {
      ...profile,
      experience: [{ ...northwind, id: "lead", role: "Lead Product Designer", startYear: 2023, startMonth: 4 }, { ...northwind, current: false, endYear: 2023, endMonth: 3 }, ...rest],
    };
    render(<ResumeDocument theme={theme("brief")} profile={promoted} paper="A4" today={today} />);
    expect(screen.getByText(/^Lead Product Designer/)).toHaveTextContent("Lead Product Designer | Apr 2023 – Present");
  });

  it("ends a promoted company's first role line with its place in a stacked head, leaving no line between them", () => {
    const [northwind, ...rest] = profile.experience;
    const promoted = {
      ...profile,
      experience: [{ ...northwind, id: "lead", role: "Lead Product Designer", startYear: 2023, startMonth: 4 }, { ...northwind, current: false, endYear: 2023, endMonth: 3 }, ...rest],
    };
    render(<ResumeDocument theme={theme("brief")} profile={promoted} paper="A4" today={today} showLocations />);
    const company = screen.getByText(northwind.company).parentElement!;
    expect([...company.children].map((cell) => cell.textContent)).toEqual([northwind.company, "Mar 2021 – Present"]);
    const first = screen.getByText(/^Lead Product Designer/).parentElement!;
    expect([...first.children].map((cell) => cell.textContent)).toEqual(["Lead Product Designer | Apr 2023 – Present", northwind.location]);
    const second = screen.getByText(new RegExp(`^${northwind.role} \\|`)).parentElement!;
    expect(second.children).toHaveLength(1);
  });

  it("prints a promotion's skills once after its last role with the skills per company switch", () => {
    const [northwind, ...rest] = profile.experience;
    const promoted = {
      ...profile,
      experience: [{ ...northwind, id: "lead", role: "Lead Product Designer", startYear: 2023, startMonth: 4 }, { ...northwind, current: false, endYear: 2023, endMonth: 3 }, ...rest],
    };
    const names = northwind.skillIds.map((id) => profile.skills.find((skill) => skill.id === id)!.name).join(", ");
    const { container } = render(<ResumeDocument theme={theme("editorial")} profile={promoted} paper="A4" today={today} companySkills />);
    const group = container.querySelector('[data-unit="experience:lead"]')!.parentElement!;
    const lines = [...group.querySelectorAll("p")].filter((line) => line.textContent?.startsWith("Skills · "));
    expect(lines.map((line) => line.textContent)).toEqual([`Skills · ${names}`]);
    // After both roles, not inside either.
    expect(lines[0].closest("[data-unit]")).toBeNull();
    expect(group.lastElementChild).toBe(lines[0]);
  });

  it("prints the skills a line per category, label first, with the skill categories switch", () => {
    const units = [{ id: "skills", label: "Skills", text: "Design: Figma, Sketch. Research: Interviews\nGit" }];
    const { container, rerender } = render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} units={units} />);
    const lines = () => [...container.querySelectorAll('[data-unit="skills"] p')].map((line) => line.textContent);
    expect(lines()).toEqual(["Design: Figma, Sketch. Research: Interviews\nGit"]);
    rerender(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} units={units} skillCategories />);
    expect(lines()).toEqual(["Design: Figma, Sketch", "Research: Interviews", "Git"]);
    expect(screen.getByText("Design:", { exact: false, selector: "strong" })).toBeInTheDocument();
  });

  describe("a role without a title or place (.scratch/optional-role-fields)", () => {
    const [northwind, ...rest] = profile.experience;
    const withRole = (change: Partial<typeof northwind>) => ({ ...profile, experience: [{ ...northwind, ...change }, ...rest] });
    const head = (container: HTMLElement) => container.querySelector(`[data-unit="experience:${northwind.id}"] [class*=entryHead]`)!;
    const emptyElements = (element: Element) => [...element.querySelectorAll("*")].filter((child) => !child.textContent?.trim());

    it.each(["editorial", "chronicle"])("names it by its company, in bold, in %s", (id) => {
      const { container } = render(<ResumeDocument theme={theme(id)} profile={withRole({ role: "", location: "" })} paper="A4" today={today} showLocations />);
      const name = screen.getByText(northwind.company);
      expect(name.className).toMatch(/entryTitle/);
      expect(name.parentElement).toHaveTextContent(new RegExp(`^${northwind.company}$`));
      expect(emptyElements(head(container))).toEqual([]);
    });

    it("puts the place after the company when there's no title", () => {
      render(<ResumeDocument theme={theme("editorial")} profile={withRole({ role: "" })} paper="A4" today={today} showLocations />);
      expect(screen.getByText(northwind.company).parentElement).toHaveTextContent(new RegExp(`^${northwind.company}, ${northwind.location}$`));
    });

    it.each(["editorial", "chronicle"])("draws only the dates when there's nothing else, in %s", (id) => {
      const { container } = render(<ResumeDocument theme={theme(id)} profile={withRole({ role: "", company: "", location: "" })} paper="A4" today={today} />);
      expect(head(container).querySelector("p")).toBeNull();
      expect(head(container)).toHaveTextContent(/^Mar 2021 –\s?Present$/);
      expect(emptyElements(head(container))).toEqual([]);
    });

    it("keeps a stacked head to one line when there's only a place", () => {
      const { container } = render(<ResumeDocument theme={theme("brief")} profile={withRole({ role: "", company: "", location: "Remote" })} paper="A4" today={today} showLocations />);
      expect([...head(container).children].map((cell) => cell.textContent)).toEqual(["Remote", "Mar 2021 – Present"]);
    });

    it("leaves the second stacked line out without a title or place", () => {
      const { container } = render(<ResumeDocument theme={theme("brief")} profile={withRole({ role: "", location: "" })} paper="A4" today={today} showLocations />);
      expect([...head(container).children].map((cell) => cell.textContent)).toEqual([northwind.company, "Mar 2021 – Present"]);
    });

    it("keeps the place at the end of the second stacked line without a title", () => {
      const { container } = render(<ResumeDocument theme={theme("brief")} profile={withRole({ role: "" })} paper="A4" today={today} showLocations />);
      const cells = [...head(container).children];
      expect(cells.map((cell) => cell.textContent)).toEqual([northwind.company, "Mar 2021 – Present", "", northwind.location]);
      expect(cells[2].tagName).toBe("SPAN");
    });

    it("prints a promoted role without a title as its dates alone, with no stray bar", () => {
      const promoted = {
        ...profile,
        experience: [{ ...northwind, id: "lead", role: "Lead Product Designer", startYear: 2023, startMonth: 4 }, { ...northwind, role: "", current: false, endYear: 2023, endMonth: 3 }, ...rest],
      };
      render(<ResumeDocument theme={theme("brief")} profile={promoted} paper="A4" today={today} />);
      // The whole line, so a leading "|" would fail it.
      expect(screen.getByText("Mar 2021 – Mar 2023", { normalizer: (text) => text }).className).toMatch(/entrySubtitle/);
    });
  });

  it("marks the page with the theme's structure, and gives a banner its text colour", () => {
    render(<ResumeDocument theme={theme("atlas")} profile={profile} paper="A4" today={today} />);
    const page = screen.getByRole("article", { name: "Resume" });
    expect(page.className).toMatch(/banner/);
    expect(page.className).toMatch(/centered/);
    expect(page.style.getPropertyValue("--on-accent")).toBe("#ffffff");
  });

  it("keeps side headings in a single column", () => {
    render(<ResumeDocument theme={theme("folio")} profile={profile} paper="A4" today={today} />);
    expect(sectionTitles()).toEqual(["Profile", "Experience", "Projects", "Education", "Courses & certificates", "Publications", "Skills", "Languages", "Interests"]);
    expect(screen.getByRole("article", { name: "Resume" }).className).toMatch(/sideHeadings/);
  });

  it("prints a promotion's roles under the company once, and locations when asked", () => {
    const [northwind, ...rest] = profile.experience;
    const promoted = {
      ...profile,
      experience: [
        { ...northwind, id: "lead", role: "Lead Product Designer", startYear: 2023, startMonth: 4 },
        { ...northwind, current: false, endYear: 2023, endMonth: 3 },
        ...rest,
      ],
    };
    const { container, rerender } = render(<ResumeDocument theme={theme("editorial")} profile={promoted} paper="A4" today={today} />);
    const heads = () => [...container.querySelectorAll("section:nth-of-type(2) p")].map((line) => line.textContent).filter((text) => text?.includes("Northwind") || text?.includes("Designer"));
    expect(heads().slice(0, 3)).toEqual(["Northwind Logistics", "Lead Product Designer", `${northwind.role}`]);

    rerender(<ResumeDocument theme={theme("editorial")} profile={promoted} paper="A4" today={today} showLocations />);
    expect(heads()[0]).toBe(`Northwind Logistics, ${northwind.location}`);
    expect(screen.getByText(new RegExp(`^${rest[0].role}$`)).parentElement).toHaveTextContent(`${rest[0].company} · ${rest[0].location}`);

    // The roles go to the group renderer together, so the chat can take them on at once.
    const groups: string[][] = [];
    rerender(
      <ResumeDocument
        theme={theme("editorial")}
        profile={promoted}
        paper="A4"
        today={today}
        renderGroup={({ ids, className, children }) => {
          groups.push(ids);
          return <div className={className}>{children}</div>;
        }}
      />,
    );
    expect(groups).toEqual([["experience:lead", `experience:${northwind.id}`]]);
  });

  it("shows the skills used in each role and the education notes", () => {
    render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} />);
    const role = screen.getByText("UX Designer").closest("[data-unit]")!;
    expect(role).toHaveAttribute("data-unit", "experience:e3");
    expect(role).toHaveTextContent("UX Designer, Studio BrikSep 2015 – May 2018");
    expect(role).toHaveTextContent("Skills · HTML & CSS, Interaction design");
    expect(screen.getByText("Thesis on trust in automated scheduling tools")).toBeInTheDocument();
  });

  it("prints a degree's location after its school when locations show (.scratch/education-locations)", () => {
    const [delft] = profile.education;
    const { rerender } = render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} />);
    expect(screen.getByText(new RegExp(`^${delft.degree}`)).closest("[data-unit]")).not.toHaveTextContent(`${delft.school} · ${delft.location}`);
    rerender(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} showLocations />);
    expect(screen.getByText(new RegExp(`^${delft.degree}`)).closest("[data-unit]")).toHaveTextContent(`${delft.school} · ${delft.location}`);
  });

  it("writes its headings, dates, levels and age in the document's language", () => {
    const withAge = { ...profile, basics: { ...profile.basics, birthOnResumes: "age" as const } };
    render(<ResumeDocument theme={theme("modern")} profile={withAge} paper="A4" today={today} language="German" includeReferences />);
    expect(sectionTitles()).toEqual(["Kontakt", "Kenntnisse", "Sprachen", "Interessen", "Profil", "Berufserfahrung", "Projekte", "Ausbildung", "Weiterbildung und Zertifikate", "Publikationen", "Referenzen"]);
    expect(screen.getByText("März 2021 – Heute")).toBeInTheDocument();
    expect(screen.getByText("UX Designer").closest("[data-unit]")).toHaveTextContent("Kenntnisse · HTML & CSS, Interaction design");
    expect(screen.getByText(/^Niederländisch: Muttersprache · Englisch: Fließend \(C2\)/)).toBeInTheDocument();
    expect(screen.getByText("34 Jahre")).toBeInTheDocument();
  });

  it("gives each experience group its heading as typed, then the roles without one under a translated Other experience (.scratch/experience-groups)", () => {
    const [northwind, fieldnote, brik] = profile.experience;
    const grouped = {
      ...profile,
      skillGroups: [],
      skillTracks: [],
      experienceGroups: [{ id: "np", name: "Esperienze nel terzo settore" }, { id: "tech", name: "Esperienze professionali" }],
      experience: [{ ...northwind, groupId: "tech" }, { ...fieldnote, groupId: "np" }, { ...brik, groupId: null }],
    };
    render(<ResumeDocument theme={theme("editorial")} profile={grouped} paper="A4" today={today} language="Italian" />);
    expect(sectionTitles().slice(1, 4)).toEqual(["Esperienze nel terzo settore", "Esperienze professionali", "Altre esperienze"]);
    expect(screen.getByRole("heading", { name: "Esperienze nel terzo settore" }).closest("section")).toHaveTextContent("Fieldnote");
  });

  it("writes dates in the theme's format, and a role's length where the theme's Period asks for it", () => {
    render(<ResumeDocument theme={{ ...theme("editorial"), dateFormat: "YEAR", periodDisplay: "BOTH" }} profile={profile} paper="A4" today={today} />);
    // Mar 2021 to Sep 2026, both months counted.
    expect(screen.getByText("2021 – Present · 5 yrs 7 mths")).toBeInTheDocument();
    // Projects keep their dates, without a length.
    expect(screen.getByText("Tidewater design tokens").closest("[data-unit]")).toHaveTextContent(/2023 – Present(?! ·)/);
  });

  it("keeps English headings for a language without its own", () => {
    render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} language="Hebrew" />);
    expect(sectionTitles()).toEqual(["Profile", "Experience", "Projects", "Education", "Courses & certificates", "Publications", "Skills", "Languages", "Interests"]);
    expect(screen.getByText("Mar 2021 – Present")).toBeInTheDocument();
  });

  it("adds references only when enabled", () => {
    const { rerender } = render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" />);
    expect(screen.queryByRole("heading", { name: "References" })).not.toBeInTheDocument();
    rerender(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" includeReferences />);
    expect(screen.getByRole("heading", { name: "References" })).toBeInTheDocument();
    expect(screen.getByText("Former manager, Northwind Logistics")).toBeInTheDocument();
  });

  it("puts the line about a role's company under its title, as written, tailored or not (#257)", () => {
    for (const units of [undefined, demoResumeUnits()]) {
      const { unmount } = render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" units={units} today={today} />);
      const line = screen.getByText("Freight platform for European carriers, 300 people");
      expect(line.previousElementSibling).toHaveTextContent("Senior Product Designer, Northwind Logistics");
      expect(line.nextElementSibling?.tagName).toBe("UL");
      // A role without one has nothing between its title and its points.
      const studio = screen.getByText("UX Designer").closest("[data-unit]")!;
      expect(studio.querySelector("ul")?.previousElementSibling).toHaveTextContent("UX Designer, Studio Brik");
      unmount();
    }
  });

  it("prints a line per skill group, led by its name, those without a group last (#280)", () => {
    const grouped = {
      ...profile,
      skillGroups: [{ id: "g1", name: "Tools", trackId: null }, { id: "g2", name: "Research", trackId: null }],
      skills: profile.skills.map((skill) => ({ ...skill, groupId: ["Figma", "Prototyping"].includes(skill.name) ? "g1" : skill.name === "User research" ? "g2" : null })),
    };
    render(<ResumeDocument theme={theme("editorial")} profile={grouped} paper="A4" today={today} />);
    const lines = [...document.querySelectorAll('[data-unit="skills"] p')];
    expect(lines.map((line) => line.textContent)).toEqual([
      "Tools: Prototyping · Figma",
      "Research: User research",
      "Interaction design · Design systems · HTML & CSS · Workshop facilitation",
    ]);
    expect(within(lines[0] as HTMLElement).getByText("Tools:", { selector: "strong" })).toBeInTheDocument();
    expect(lines[2].querySelector("strong")).toBeNull();
  });

  it("renders a tailored resume from its units", () => {
    render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" units={demoResumeUnits()} />);
    expect(screen.getByText(/^Senior product designer with nine years of making complex/).closest("[data-unit]")).toHaveAttribute(
      "data-unit",
      "summary",
    );
    expect(screen.getByText(/a dense, high-stakes workflow$/)).toBeInTheDocument();
  });

  it("draws each unit with the renderer it's given (E8-3)", () => {
    const { container } = render(
      <ResumeDocument
        theme={theme("editorial")}
        profile={profile}
        paper="A4"
        units={demoResumeUnits()}
        renderUnit={({ id, className, head, children }) => (
          <section className={className} data-testid={id}>
            {head}
            {children}
          </section>
        )}
      />,
    );
    // Every unit, in reading order: the main column, then skills, languages and interests.
    const ids = demoResumeUnits().map((unit) => unit.id);
    const drawn = [...container.querySelectorAll("[data-testid]")].map((element) => element.getAttribute("data-testid"));
    const side = ["skills", "languages", "interests"];
    expect(drawn).toEqual([...ids.filter((id) => !side.includes(id)), ...side]);
    // A role's title line comes apart from its text, so it can stay while the text is edited.
    expect(screen.getByTestId("experience:e3")).toHaveTextContent(/^UX Designer, Studio Brik/);
  });

  it("shows projects like roles, with their link, dates and skills (PRO-13)", () => {
    render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} />);
    const project = screen.getByText("Tidewater design tokens").closest("[data-unit]")!;
    expect(project).toHaveAttribute("data-unit", "project:p1");
    expect(project).toHaveTextContent("Tidewater design tokens, github.com/janedoe/tidewater");
    expect(within(project as HTMLElement).getByRole("link", { name: "github.com/janedoe/tidewater" })).toHaveAttribute("href", "https://github.com/janedoe/tidewater");
    expect(project).toHaveTextContent("Jan 2023 – Present");
    expect(project).toHaveTextContent("Built an open-source Figma plugin that turns design tokens into CSS variables");
    expect(project).toHaveTextContent("Skills · Design systems, Figma, HTML & CSS");
  });

  it("shows publications with their bold, italics and a link that opens (#218)", () => {
    render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} />);
    const publication = screen.getByRole("heading", { name: "Publications" }).closest("section")!;
    expect(publication).toHaveTextContent(
      "Doe, J., & Vermeer, K. (2016). Trust in automated scheduling: A field study with dispatch planners. Proceedings of the Delft Design Conference, 4, 112–121. doi.org/10.5555/12345678",
    );
    expect(within(publication).getByText("Doe, J.").tagName).toBe("STRONG");
    expect(within(publication).getByText("Proceedings of the Delft Design Conference").tagName).toBe("EM");
    expect(within(publication).getByRole("link", { name: "doi.org/10.5555/12345678" })).toHaveAttribute("href", "https://doi.org/10.5555/12345678");
  });

  it("leaves out empty sections", () => {
    render(
      <ResumeDocument
        theme={theme("modern")}
        profile={{ ...profile, basics: { ...profile.basics, summary: "" }, skills: [], languages: [], interests: [], projects: [], education: [], courses: [], publications: [] }}
        paper="A4"
      />,
    );
    expect(sectionTitles()).toEqual(["Contact", "Experience"]);
    expect(screen.queryByText(/^Skills · /)).not.toBeInTheDocument();
  });

  it("sizes the page for the paper", () => {
    const { rerender } = render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" />);
    const page = screen.getByRole("article", { name: "Resume" });
    expect(page.style.getPropertyValue("--page-height")).toBe("905");
    rerender(<ResumeDocument theme={theme("editorial")} profile={profile} paper="LETTER" />);
    expect(page.style.getPropertyValue("--page-height")).toBe("828");
  });

  it.each(LANGUAGE_SAMPLES.map((sample) => [sample.language, sample] as const))(
    "marks the %s sample with its language and direction (E5-8)",
    (language, sample) => {
      render(<ResumeDocument theme={theme("modern")} profile={sampleProfile(sample)} paper="A4" language={language} />);
      const page = screen.getByRole("article", { name: "Resume" });
      expect(page).toHaveAttribute("dir", ["Arabic", "Persian"].includes(language) ? "rtl" : "ltr");
      expect(page.getAttribute("lang")).toBeTruthy();
      expect(page).toHaveTextContent(sample.name);
    },
  );

  it("reads the direction of a base resume from the profile", () => {
    const persian = LANGUAGE_SAMPLES.find((sample) => sample.language === "Persian")!;
    render(<ResumeDocument theme={theme("editorial")} profile={sampleProfile(persian)} paper="A4" />);
    expect(screen.getByRole("article", { name: "Resume" })).toHaveAttribute("dir", "rtl");
  });

  it("keeps emails, phones and web addresses left to right inside a right-to-left document", () => {
    const persian = LANGUAGE_SAMPLES.find((sample) => sample.language === "Persian")!;
    render(<ResumeDocument theme={theme("editorial")} profile={sampleProfile(persian)} paper="A4" language="Persian" />);
    expect(screen.getByText("sample@example.com")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("+1 555 010 0000")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("تهران, ایران")).not.toHaveAttribute("dir");
  });

  it("leaves an English resume left to right, in the page's language", () => {
    render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" />);
    const page = screen.getByRole("article", { name: "Resume" });
    expect(page).toHaveAttribute("dir", "ltr");
    expect(page).not.toHaveAttribute("lang");
  });

  describe("the photo (#224)", () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const withPhoto = { ...profile, photo: { src: png, onResumes: true, cutout: null } };
    const photo = () => screen.queryByRole("img", { name: profile.basics.name });

    it("sits at the end of the header, beside the name, headline and contacts", () => {
      render(<ResumeDocument theme={theme("editorial")} profile={withPhoto} paper="A4" today={today} />);
      const header = photo()!.parentElement!;
      expect(header.tagName).toBe("HEADER");
      expect(header.className).toMatch(/headerWithPhoto/);
      expect(header.lastElementChild).toBe(photo());
      expect(header.firstElementChild).toHaveTextContent(profile.basics.headline);
      expect(photo()).toHaveAttribute("src", png);
      expect(photo()!.className).toMatch(/photoCircle/);
      expect(photo()!.style.getPropertyValue("--photo-width")).toBe("80");
    });

    it("goes where the theme puts it: the start of the header, above the name, or atop the sidebar", () => {
      const { unmount } = render(<ResumeDocument theme={theme("signal")} profile={withPhoto} paper="A4" today={today} />);
      expect(photo()!.parentElement!.firstElementChild).toBe(photo());
      unmount();

      const classic = render(<ResumeDocument theme={theme("classic")} profile={withPhoto} paper="A4" today={today} />);
      const header = photo()!.parentElement!;
      expect(header.firstElementChild).toBe(photo());
      expect(header.className).not.toMatch(/headerWithPhoto/);
      expect(photo()!.className).toMatch(/photoAbove/);
      classic.unmount();

      render(<ResumeDocument theme={theme("modern")} profile={withPhoto} paper="A4" today={today} />);
      const column = photo()!.parentElement!;
      expect(column.tagName).not.toBe("HEADER");
      expect(column.firstElementChild).toBe(photo());
      expect(within(column).getByRole("heading", { name: "Contact" })).toBeInTheDocument();
      expect(photo()!.className).toMatch(/photoRounded/);
      expect(photo()!.style.getPropertyValue("--photo-width")).toBe("104");
    });

    it("moves from the sidebar to the end of the header in a single column", () => {
      render(<ResumeDocument theme={theme("modern")} profile={withPhoto} paper="A4" layout="SINGLE" today={today} />);
      expect(photo()!.parentElement!.tagName).toBe("HEADER");
      expect(photo()!.parentElement!.lastElementChild).toBe(photo());
    });

    it("draws a portrait 3:4, without rounding", () => {
      render(<ResumeDocument theme={theme("chronicle")} profile={withPhoto} paper="A4" today={today} />);
      expect(photo()!.style.getPropertyValue("--photo-width")).toBe("72");
      expect(photo()!.style.getPropertyValue("--photo-height")).toBe("96");
      expect(photo()!.className).not.toMatch(/photoCircle|photoRounded/);
    });

    describe("its background (photo-background spec)", () => {
      const webp = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";
      const withCutout = { ...profile, photo: { src: png, onResumes: true, cutout: webp } };

      it("draws the cutout on white or the accent's tint", () => {
        const { unmount } = render(<ResumeDocument theme={{ ...theme("editorial"), photoBackground: "WHITE" }} profile={withCutout} paper="A4" today={today} />);
        expect(photo()).toHaveAttribute("src", webp);
        expect(photo()!.className).toMatch(/photoOnWhite/);
        expect(photo()!.className).toMatch(/photoCircle/);
        unmount();

        render(<ResumeDocument theme={{ ...theme("editorial"), photoBackground: "TINT" }} profile={withCutout} paper="A4" today={today} />);
        expect(photo()).toHaveAttribute("src", webp);
        expect(photo()!.className).toMatch(/photoOnTint/);
      });

      it("draws the photo as taken for a theme that says so, or without a cutout", () => {
        const { unmount } = render(<ResumeDocument theme={theme("editorial")} profile={withCutout} paper="A4" today={today} />);
        expect(photo()).toHaveAttribute("src", png);
        expect(photo()!.className).not.toMatch(/photoOn/);
        unmount();

        render(<ResumeDocument theme={{ ...theme("editorial"), photoBackground: "WHITE" }} profile={withPhoto} paper="A4" today={today} />);
        expect(photo()).toHaveAttribute("src", png);
        expect(photo()!.className).not.toMatch(/photoOn/);
      });

      it("keeps the cutout off with the photo", () => {
        render(<ResumeDocument theme={{ ...theme("editorial"), photoBackground: "WHITE" }} profile={withCutout} paper="A4" showPhoto={false} today={today} />);
        expect(photo()).toBeNull();
      });
    });

    it("follows Show on resumes, unless the application's switch says otherwise", () => {
      const hidden = { ...profile, photo: { src: png, onResumes: false, cutout: null } };
      const cases = [
        { profile: withPhoto, showPhoto: undefined, shown: true },
        { profile: withPhoto, showPhoto: null, shown: true },
        { profile: withPhoto, showPhoto: false, shown: false },
        { profile: hidden, showPhoto: undefined, shown: false },
        { profile: hidden, showPhoto: true, shown: true },
        { profile, showPhoto: true, shown: false },
      ];
      for (const { profile: entry, showPhoto, shown } of cases) {
        const { unmount } = render(<ResumeDocument theme={theme("editorial")} profile={entry} paper="A4" showPhoto={showPhoto} today={today} />);
        expect(photo() !== null).toBe(shown);
        unmount();
      }
    });

    it("leaves the header as it was without a photo", () => {
      render(<ResumeDocument theme={theme("editorial")} profile={profile} paper="A4" today={today} />);
      const header = screen.getByRole("heading", { level: 1 }).parentElement!;
      expect(header.tagName).toBe("HEADER");
      expect(header.className).not.toMatch(/headerWithPhoto/);
    });
  });
});
