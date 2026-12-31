import { describe, expect, it } from "vitest";

import { mentionedSkills } from "./mentioned-skills";

const skills = (...names: string[]) => names.map((name) => ({ name }));
const found = (text: string, ...names: string[]) => mentionedSkills(text, skills(...names)).map((skill) => skill.name);

describe("mentionedSkills", () => {
  it("finds a skill's whole name, in any case", () => {
    expect(found("Servizio ai tavoli e supporto in cucina", "Servizio ai tavoli", "HACCP")).toEqual(["Servizio ai tavoli"]);
    expect(found("Built with KAFKA and redis", "Kafka", "Redis")).toEqual(["Kafka", "Redis"]);
  });

  it("doesn't find a name inside a longer word", () => {
    expect(found("Integrated Google and JavaScript", "Go", "Java")).toEqual([]);
    expect(found("Wrote Go, then Java.", "Go", "Java")).toEqual(["Go", "Java"]);
  });

  it("takes a name's punctuation literally", () => {
    expect(found("Fixed a C++ build", "C++", "C#")).toEqual(["C++"]);
    expect(found("Used Node.js", "Node.js")).toEqual(["Node.js"]);
    expect(found("Used Nodeyjs", "Node.js")).toEqual([]);
    expect(found("Handled GCP Pub/Sub events", "GCP Pub/Sub")).toEqual(["GCP Pub/Sub"]);
  });

  it("treats accented letters as part of a word", () => {
    expect(found("Più sicurezza", "Pi")).toEqual([]);
  });

  it("skips a blank name", () => {
    expect(found("anything", "  ")).toEqual([]);
  });
});
