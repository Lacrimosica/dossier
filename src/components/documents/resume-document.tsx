import { Fragment, type CSSProperties, type ReactNode } from "react";

import { CitationText } from "@/components/citation";
import { MarkerScope, PhotoBackground, PhotoPosition, PhotoShape, type PaperSize, type ThemeLayout } from "@/generated/prisma/enums";
import { HEADLINE_UNIT } from "@/lib/application-data";
import { cn } from "@/lib/cn";
import { documentLabels } from "@/lib/document-labels";
import { documentLanguage } from "@/lib/document-language";
import type { ProfileData } from "@/lib/profile";
import { resumeContent, type ResumeContent, type ResumeOptions } from "@/lib/resume-content";
import { PHOTO_SHAPES, resolveTheme, type ThemeData } from "@/lib/themes";
import type { ResumeFooter } from "@/lib/resume-footer";

import {
  ContactItem,
  ContactLine,
  DocumentPage,
  DocumentSection,
  LinkText,
  plainGroup,
  plainUnit,
  type GroupRenderer,
  type UnitRenderer,
} from "./document-page";
import styles from "./document.module.css";

type ResumeDocumentProps = ResumeOptions & {
  theme: ThemeData;
  profile: ProfileData;
  paper: PaperSize;
  /** Overrides the theme's layout, e.g. a tailored resume in a single column. */
  layout?: ThemeLayout;
  /** The language it's written in (SET-7), for its headings too; without one, it's read from the text and the headings are English. */
  language?: string | null;
  /** Draws each tailored part; the preview's adds editing (E8-3). */
  renderUnit?: UnitRenderer;
  /** Draws an employer's roles together; the preview's lets the chat take them on at once. */
  renderGroup?: GroupRenderer;
  /** Settings → "Resume footer", printed at the very end (resumeFooter); null leaves it off. */
  footer?: ResumeFooter | null;
};

/** Enough of a resume's own words to tell its script and direction. */
const sampleText = (content: ResumeContent) =>
  [
    content.name,
    content.headline,
    content.summary,
    ...content.experience.flatMap((section) => section.companies.flatMap((company) => company.roles.flatMap((role) => [role.role, ...role.bullets]))),
    ...content.projects.flatMap((project) => [project.name, ...project.bullets]),
  ].join(" ");

/**
 * A resume (RES-1, RES-6, APP-4), the same markup for the preview and the
 * PDF. The base resume passes the profile alone; a tailored resume also
 * passes its units, which replace the profile's text.
 *
 * Sections without content are left out. Each tailored part is drawn by
 * `renderUnit` with its unit id, for editing it in place (E8-3).
 */
export function ResumeDocument({
  theme,
  profile,
  paper,
  layout,
  language,
  renderUnit = plainUnit,
  renderGroup = plainGroup,
  footer,
  ...options
}: ResumeDocumentProps) {
  const resolved = resolveTheme(theme, layout);
  const labels = documentLabels(language);
  const content = resumeContent(profile, { ...options, dateFormat: resolved.dateFormat, periodDisplay: resolved.periodDisplay }, labels);
  const { lang, dir } = documentLanguage(language, sampleText(content));
  const { shape, position, background } = resolved.photo;
  // A theme's background goes behind the cutout; without one, the photo shows as taken.
  const cutout = background && content.photoCutout ? background : null;
  const heads = { timeline: resolved.timeline, stacked: resolved.stacked };
  // Which companies carry the marker. With only the promoted ones marked, the
  // others still step in as far, so all of Experience keeps one left edge.
  // Whole sections are marked from the page's class, as the section doesn't know its theme.
  const companyMarks = resolved.marker && resolved.markerScope !== MarkerScope.SECTIONS;
  const severalRolesMark = companyMarks ? styles.marked : undefined;
  const oneRoleMark = companyMarks ? (resolved.markerScope === MarkerScope.COMPANIES ? styles.marked : styles.markAligned) : undefined;
  const skillsLine = (skills: string[]) => (
    <p className={styles.entrySkills}>
      <span className={styles.accent}>{`${labels.skills} · `}</span>
      {skills.join(", ")}
    </p>
  );
  const photo = (size: "header" | "sidebar", className?: string) =>
    content.photo && (
      <ResumePhoto key="photo" src={cutout ? content.photoCutout! : content.photo} name={content.name} shape={shape} size={size} background={cutout} className={className} />
    );

  const sidebar = [
    position === PhotoPosition.SIDEBAR && photo("sidebar"),
    resolved.split && content.contacts.length > 0 && (
      <DocumentSection key="contact" title={labels.contact}>
        <ul className={styles.contactList}>
          {content.contacts.map((item, index) => (
            <li key={index}>
              <ContactItem item={item} />
            </li>
          ))}
        </ul>
      </DocumentSection>
    ),
    content.skills && (
      <DocumentSection key="skills" title={labels.skills}>
        {renderUnit({
          id: "skills",
          // A line per skill group (#280) or category, its label first, as it was written.
          children: content.skillLines ? (
            <div className={styles.skillLines}>
              {content.skillLines.map((line, index) => (
                <p key={index}>
                  {line.label && <strong className={styles.skillLabel}>{`${line.label}: `}</strong>}
                  {line.skills}
                </p>
              ))}
            </div>
          ) : (
            <p>{content.skills}</p>
          ),
        })}
      </DocumentSection>
    ),
    content.languages && (
      <DocumentSection key="languages" title={labels.languages}>
        {renderUnit({ id: "languages", children: <p>{content.languages}</p> })}
      </DocumentSection>
    ),
    content.interests && (
      <DocumentSection key="interests" title={labels.interests}>
        {renderUnit({ id: "interests", children: <p>{content.interests}</p> })}
      </DocumentSection>
    ),
  ].filter(Boolean);

  const main = [
    content.summary && (
      <DocumentSection key="summary" title={labels.profile}>
        {renderUnit({ id: "summary", children: <p className={styles.summary}>{content.summary}</p> })}
      </DocumentSection>
    ),
    // A heading per experience group, then "Experience" for the roles without one (.scratch/experience-groups).
    ...content.experience.map((section) => (
      <DocumentSection key={section.groupId === null ? "experience" : `experience-group:${section.groupId}`} title={section.title}>
        {section.companies.map((company) => {
          const role = (entry: (typeof company.roles)[number], className: string, organisation: string, place: string, nested = false) =>
            renderUnit({
              id: `experience:${entry.id}`,
              className,
              head: <EntryHead title={entry.role} organisation={organisation} place={place} dates={entry.dates} nested={nested} {...heads} />,
              children: (
                <>
                  {entry.descriptor && <p className={styles.descriptor}>{entry.descriptor}</p>}
                  {entry.bullets.length > 0 && (
                    <ul className={styles.bullets}>
                      {entry.bullets.map((bullet, index) => (
                        <li key={index}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                  {entry.skills.length > 0 && skillsLine(entry.skills)}
                </>
              ),
            });
          if (company.roles.length === 1) {
            const [only] = company.roles;
            return <Fragment key={only.id}>{role(only, cn(styles.entry, oneRoleMark), company.company, company.location)}</Fragment>;
          }
          // A promotion: the company once, with its whole span, then each role (companyGroups).
          return (
            <Fragment key={company.roles[0].id}>
              {renderGroup({
                ids: company.roles.map((entry) => `experience:${entry.id}`),
                className: cn(styles.entry, severalRolesMark),
                children: (
                  <>
                    {/* A stacked head would give the place a line of its own, between the company and its first role, so it ends that role's line, where a single role's place goes. */}
                    <EntryHead title={company.company} place={heads.stacked ? "" : company.location} dates={company.dates} {...heads} />
                    {company.roles.map((entry, index) => (
                      <Fragment key={entry.id}>{role(entry, styles.companyRole, "", entry.location || (heads.stacked && index === 0 ? company.location : ""), true)}</Fragment>
                    ))}
                    {/* The Skills per company switch: every role's, once, after the last. */}
                    {company.skills.length > 0 && skillsLine(company.skills)}
                  </>
                ),
              })}
            </Fragment>
          );
        })}
      </DocumentSection>
    )),
    content.projects.length > 0 && (
      <DocumentSection key="projects" title={labels.projects}>
        {content.projects.map((project) => (
          <Fragment key={project.id}>
            {renderUnit({
              id: `project:${project.id}`,
              className: styles.entry,
              head: (
                <EntryHead
                  title={project.name}
                  at={project.link && <LinkText text={project.link} href={project.href} />}
                  dates={project.dates}
                  {...heads}
                />
              ),
              children: (
                <>
                  {project.bullets.length > 0 && (
                    <ul className={styles.bullets}>
                      {project.bullets.map((bullet, index) => (
                        <li key={index}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                  {project.skills.length > 0 && (
                    <p className={styles.entrySkills}>
                      <span className={styles.accent}>{`${labels.skills} · `}</span>
                      {project.skills.join(", ")}
                    </p>
                  )}
                </>
              ),
            })}
          </Fragment>
        ))}
      </DocumentSection>
    ),
    content.education.length > 0 && (
      <DocumentSection key="education" title={labels.education}>
        <EntryColumns columns={resolved.educationColumns}>
        {content.education.map((entry) => (
          <Fragment key={entry.id}>
            {renderUnit({
              id: `education:${entry.id}`,
              className: styles.entry,
              head: (
                <EntryHead
                  title={entry.degree}
                  organisation={entry.school}
                  place={entry.location}
                  // In two columns a note joins the dates' line: on a line of its own, a
                  // degree with one would run a line past one without, and the short
                  // column would look like a bigger gap before the next section.
                  dates={resolved.educationColumns ? [entry.dates, entry.notes].filter(Boolean).join(" · ") : entry.dates}
                  // As with courses: no timeline or stacked head in a column this narrow.
                  {...(resolved.educationColumns ? { timeline: false, stacked: false } : heads)}
                />
              ),
              children: !resolved.educationColumns && entry.notes && <p className={styles.muted}>{entry.notes}</p>,
            })}
          </Fragment>
        ))}
        </EntryColumns>
      </DocumentSection>
    ),
    content.courses.length > 0 && (
      <DocumentSection key="courses" title={labels.courses}>
        <EntryColumns columns={resolved.courseColumns}>
        {content.courses.map((entry) => (
          <Fragment key={entry.id}>
            {renderUnit({
              id: `course:${entry.id}`,
              // A course is a line or two, not a role: the duration joins the
              // title line, notes and link share one small line, and courses
              // sit as close as publications do.
              className: styles.course,
              head: (
                <EntryHead
                  title={entry.name}
                  at={
                    (entry.provider || entry.duration) && (
                      <>
                        {entry.provider}
                        {entry.provider && entry.duration && " · "}
                        {entry.duration && <span className={styles.nowrap}>{entry.duration}</span>}
                      </>
                    )
                  }
                  dates={entry.dates}
                  // In two columns the dates go under the name, whatever the date style.
                  {...(resolved.courseColumns ? { timeline: false, stacked: false } : heads)}
                />
              ),
              children: (entry.notes || entry.link) && (
                <p className={styles.courseDetails}>
                  {entry.notes}
                  {entry.notes && entry.link && " · "}
                  {entry.link && <LinkText text={entry.link} href={entry.href} />}
                </p>
              ),
            })}
          </Fragment>
        ))}
        </EntryColumns>
      </DocumentSection>
    ),
    content.publications.length > 0 && (
      <DocumentSection key="publications" title={labels.publications}>
        {content.publications.map((entry) => (
          <Fragment key={entry.id}>
            {renderUnit({
              id: `publication:${entry.id}`,
              className: styles.publication,
              children: (
                <p>
                  <CitationText text={entry.citation} />
                  {entry.link && (
                    <>
                      {" "}
                      <LinkText text={entry.link} href={entry.href} className={styles.link} />
                    </>
                  )}
                </p>
              ),
            })}
          </Fragment>
        ))}
      </DocumentSection>
    ),
    content.references.length > 0 && (
      <DocumentSection key="references" title={labels.references}>
        <div className={styles.references}>
          {content.references.map((reference) => (
            <div key={reference.id}>
              <p className={styles.entryTitle}>{reference.name}</p>
              {reference.role && <p className={styles.muted}>{reference.role}</p>}
              {reference.contact && <p>{reference.contact}</p>}
            </div>
          ))}
        </div>
      </DocumentSection>
    ),
  ].filter(Boolean);

  // Reading order matches what you see: the sidebar comes first in sidebar
  // layouts (and keeps its column even when empty) unless it's at the end of
  // the line, and its sections follow the main ones in a single column.
  const columns = !resolved.split
    ? [main, sidebar].filter((sections) => sections.length > 0)
    : resolved.sidebarEnd
      ? [main, sidebar]
      : [sidebar, main];
  // A tinted sidebar is drawn as a panel, unless there's nothing in it.
  const panel = resolved.tintedSidebar && sidebar.length > 0 ? sidebar : null;

  const title = (
    <>
      <h1 className={styles.name}>{content.name}</h1>
      {/* A bold header goes straight from the name to the contacts, as the resumes it comes from do. */}
      {content.headline && !resolved.boldHeader && renderUnit({ id: HEADLINE_UNIT, children: <p className={styles.headline}>{content.headline}</p> })}
      {!resolved.split && content.contacts.length > 0 && <ContactLine items={content.contacts} separator={resolved.contactSeparator} />}
    </>
  );
  // A photo beside the name puts the name, headline and contacts in a block of their own.
  const beside = content.photo && (position === PhotoPosition.HEADER_START || position === PhotoPosition.HEADER_END);

  return (
    <DocumentPage theme={resolved} paper={paper} lang={lang} dir={dir} label="Resume">
      <header className={cn(styles.header, beside && styles.headerWithPhoto)}>
        {position === PhotoPosition.ABOVE_NAME && photo("header", styles.photoAbove)}
        {position === PhotoPosition.HEADER_START && photo("header")}
        {beside ? <div className={styles.headerText}>{title}</div> : title}
        {position === PhotoPosition.HEADER_END && photo("header")}
      </header>
      <div className={styles.columns}>
        {columns.map((sections, index) => (
          <div key={index} className={cn(styles.column, sections === panel && styles.sidebarPanel)}>
            {sections}
          </div>
        ))}
      </div>
      {footer && (
        <div className={styles.resumeFooter}>
          {footer.text && <p className={styles.privacyConsent}>{footer.text}</p>}
          {(footer.placeDate || footer.signature || footer.name) && (
            <div className={styles.footerSignOff}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL, which next/image can't optimise, printed to PDF */}
              {footer.signature && <img src={footer.signature} alt="Signature" className={styles.signature} />}
              {footer.name && <p className={styles.signedName}>{footer.name}</p>}
              {footer.placeDate && <p className={styles.placeDate}>{footer.placeDate}</p>}
            </div>
          )}
        </div>
      )}
    </DocumentPage>
  );
}

const SHAPE_CLASSES: Record<PhotoShape, string | undefined> = {
  [PhotoShape.CIRCLE]: styles.photoCircle,
  [PhotoShape.ROUNDED]: styles.photoRounded,
  [PhotoShape.SQUARE]: undefined,
  [PhotoShape.PORTRAIT]: undefined,
};

const BACKGROUND_CLASSES: Record<Exclude<PhotoBackground, "ORIGINAL">, string | undefined> = {
  [PhotoBackground.WHITE]: styles.photoOnWhite,
  [PhotoBackground.TINT]: styles.photoOnTint,
};

/**
 * The profile photo (#224) in the theme's shape, at its size in the header or
 * the sidebar; a cutout on the theme's background (photo-background spec).
 */
function ResumePhoto({
  src,
  name,
  shape,
  size,
  background,
  className,
}: {
  src: string;
  name: string;
  shape: PhotoShape;
  size: "header" | "sidebar";
  background: Exclude<PhotoBackground, "ORIGINAL"> | null;
  className?: string;
}) {
  const { width, height } = PHOTO_SHAPES[shape][size];
  return (
    // A data URL drawn as it is, in the preview and in the PDF: there's nothing for next/image to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      className={cn(styles.photo, SHAPE_CLASSES[shape], background && BACKGROUND_CLASSES[background], className)}
      style={{ "--photo-width": width, "--photo-height": height } as CSSProperties}
    />
  );
}

/** "Sep 2015 – May 2018" that, in a narrow column, only wraps after the dash. */
const breakAfterDash = (dates: string) =>
  dates
    .split(" – ")
    .map((part) => part.replaceAll(" ", " "))
    .join(" – ");

/**
 * "Senior Product Designer, Northwind Logistics · Rotterdam" with the dates
 * at the end of the line, or before it in a timeline column (the dates come
 * first then, so they float into the column next to the title). `at` is what
 * follows the title, e.g. a project's link; `organisation` is a company or
 * school, which a stacked head leads with.
 *
 * Stacked, the organisation (or else the title) and the dates make the first
 * line, and the title (or `at`) and the place a second one in italics. A role
 * under its company after a promotion is that second line alone, its dates
 * after its title.
 *
 * A role may have no title or place, e.g. remote work or only a company
 * (.scratch/optional-role-fields), so each line is built from the parts
 * there are: the organisation stands in for a missing title, and nothing
 * empty is drawn, no stray separator, blank line or half-empty second line.
 */
/** Degrees or courses one under another, as the section lays them out, or in two columns (the theme's Education and Courses). */
function EntryColumns({ columns, children }: { columns: boolean; children: ReactNode }) {
  return columns ? <div className={styles.entryColumns}>{children}</div> : children;
}

function EntryHead({
  title,
  organisation,
  at = organisation,
  place,
  dates,
  timeline,
  stacked,
  nested = false,
}: {
  title: string;
  organisation?: string;
  at?: ReactNode;
  place?: string;
  dates: string;
  timeline: boolean;
  stacked: boolean;
  nested?: boolean;
}) {
  if (stacked) {
    const placeSpan = place && <span className={styles.place}>{place}</span>;
    // The grid puts every even cell at the end of the line, so a place or
    // dates without a cell before them get an empty one to stay there.
    const gap = <span />;
    if (nested) {
      const line = title && dates ? `${title} | ${dates}` : title || dates;
      if (!line && !placeSpan) return null;
      return (
        <div className={styles.entryHead}>
          {line ? <p className={styles.entrySubtitle}>{line}</p> : gap}
          {placeSpan}
        </div>
      );
    }
    const [lead, second] = (organisation ? [organisation, title] : [title, at]).filter(Boolean);
    if (!lead) {
      // Nothing to name it by: the place and the dates make one line.
      if (!placeSpan && !dates) return null;
      return (
        <div className={styles.entryHead}>
          {placeSpan || gap}
          <span className={styles.dates}>{dates}</span>
        </div>
      );
    }
    return (
      <div className={styles.entryHead}>
        <p className={styles.entryTitle}>{lead}</p>
        {/* Always there, empty or not, so the second line starts in the first column. */}
        <span className={styles.dates}>{dates}</span>
        {second ? <p className={styles.entrySubtitle}>{second}</p> : placeSpan && gap}
        {placeSpan}
      </div>
    );
  }
  // Without a title, the organisation is the name and `at` (which is the organisation unless given) isn't repeated.
  const name = title || organisation;
  const rest = !title && at === organisation ? undefined : at;
  const where = rest && place ? <>{rest}{" · "}{place}</> : rest || place;
  const datesSpan = dates && <span className={styles.dates}>{timeline ? breakAfterDash(dates) : dates}</span>;
  if (!name && !where && !datesSpan) return null;
  return (
    <div className={styles.entryHead}>
      {timeline && datesSpan}
      {(name || where) && (
        <p>
          {name && <span className={styles.entryTitle}>{name}</span>}
          {name && where && ", "}
          {where}
        </p>
      )}
      {!timeline && datesSpan}
    </div>
  );
}
