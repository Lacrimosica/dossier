import type { DateFormat, PaperSize, Tone } from "@/generated/prisma/enums";
import type { DocumentData } from "@/lib/application-documents";
import type { ProfileData } from "@/lib/profile";
import { withoutSidebar } from "@/lib/themes";
import type { ResumeFooter } from "@/lib/resume-footer";

import { CoverLetterDocument } from "./cover-letter-document";
import type { GroupRenderer, UnitRenderer } from "./document-page";
import { ResumeDocument } from "./resume-document";

// An application's tailored documents, drawn the same way on its page and
// for its PDFs (E8-8); only the page passes a unit renderer.

export function TailoredResume({
  resume,
  profile,
  paper,
  followThemeLayout,
  showPhoto,
  showLocations,
  profileGroupOrder,
  companySkills,
  skillCategories,
  footer,
  language,
  includeReferences,
  renderUnit,
  renderGroup,
}: {
  resume: DocumentData;
  profile: ProfileData;
  paper: PaperSize;
  /** The theme's own layout, sidebar included; otherwise its sidebar folds into a single column (APP-4). */
  followThemeLayout: boolean;
  /** The application's Photo switch (#224); null follows the profile. */
  showPhoto: boolean | null;
  /** Each role's and degree's location (Settings → "Locations on resumes", or the Locations switch). */
  showLocations: boolean;
  /** The Group order switch: the experience groups in the profile's order, not the units'. */
  profileGroupOrder: boolean;
  /** The Skills per company switch: a promotion's skills once, after its last role. */
  companySkills: boolean;
  /** The Skill categories switch: the skills a line per category, each led by its label. */
  skillCategories: boolean;
  /** Settings → "Resume footer", for this resume's language; null leaves it off. */
  footer: ResumeFooter | null;
  language: string;
  includeReferences: boolean;
  renderUnit?: UnitRenderer;
  renderGroup?: GroupRenderer;
}) {
  return (
    <ResumeDocument
      theme={resume.theme}
      profile={profile}
      paper={paper}
      units={resume.units}
      layout={followThemeLayout ? undefined : withoutSidebar(resume.theme.layout)}
      showPhoto={showPhoto}
      showLocations={showLocations}
      profileGroupOrder={profileGroupOrder}
      companySkills={companySkills}
      skillCategories={skillCategories}
      footer={footer}
      language={language}
      includeReferences={includeReferences}
      renderUnit={renderUnit}
      renderGroup={renderGroup}
    />
  );
}

export function TailoredLetter({
  letter,
  profile,
  paper,
  company,
  location,
  tone,
  date,
  dateFormat,
  language,
  renderUnit,
}: {
  letter: DocumentData;
  profile: ProfileData;
  paper: PaperSize;
  company: string;
  location: string;
  tone: Tone;
  date: Date;
  dateFormat: DateFormat;
  language: string;
  renderUnit?: UnitRenderer;
}) {
  return (
    <CoverLetterDocument
      theme={letter.theme}
      paper={paper}
      basics={profile.basics}
      units={letter.units}
      company={company}
      location={location}
      tone={tone}
      date={date}
      dateFormat={dateFormat}
      language={language}
      renderUnit={renderUnit}
    />
  );
}
