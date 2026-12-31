import { Fragment, type CSSProperties, type ReactNode } from "react";

import { MarkerScope, MarkerStyle, type PaperSize } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import { hasRightToLeft, type TextDirection } from "@/lib/document-language";
import { CONTACT_SEPARATOR, contactHref } from "@/lib/resume-content";
import { PAPER_SIZES, SIDEBAR, type ResolvedTheme } from "@/lib/themes";

import styles from "./document.module.css";

/** The theme's numbers as the custom properties document.module.css reads. */
function themeStyle(theme: ResolvedTheme, paper: PaperSize): CSSProperties {
  const { density, heading, name } = theme;
  return {
    "--page-height": PAPER_SIZES[paper].pageHeight,
    "--paper-width": PAPER_SIZES[paper].widthMm,
    "--paper-height": PAPER_SIZES[paper].heightMm,
    "--pad-y": density.paddingY,
    "--pad-x": density.paddingX,
    "--gap": density.gap,
    "--item-gap": density.itemGap,
    "--font-size": density.fontSize,
    "--line-height": density.lineHeight,
    "--head-font": theme.headFamily,
    "--body-font": theme.bodyFamily,
    "--accent": theme.accent,
    "--name-size": name.size,
    "--name-weight": name.weight,
    "--heading-size": heading.size,
    "--heading-weight": heading.weight,
    "--heading-transform": heading.uppercase ? "uppercase" : "none",
    "--heading-tracking": heading.tracking,
    "--heading-rule": heading.rule ? 1 : 0,
    "--heading-padding": heading.padding,
    "--sidebar-width": SIDEBAR.width,
    "--sidebar-gap": SIDEBAR.gap,
    ...(theme.banner && { "--on-accent": theme.onAccent }),
  } as CSSProperties;
}

/** The theme's structure as classes on the page: layout, header, dates and section titles. */
function themeClasses(theme: ResolvedTheme) {
  return cn(
    theme.split && styles.split,
    theme.sidebarEnd && styles.sidebarEnd,
    theme.tintedSidebar && styles.tintedSidebar,
    theme.sideHeadings && styles.sideHeadings,
    theme.centered && styles.centered,
    theme.banner && styles.banner,
    theme.boldHeader && styles.boldHeader,
    theme.timeline && styles.timeline,
    theme.stacked && styles.stacked,
    theme.heading.marker === "bar" && styles.headingBar,
    theme.heading.marker === "band" && styles.headingBand,
    theme.marker === MarkerStyle.LINE && styles.markLine,
    theme.marker === MarkerStyle.TINT && styles.markTint,
    theme.marker && theme.markerScope === MarkerScope.SECTIONS && styles.markSections,
  );
}

/**
 * One white page of a document at the theme's size and spacing. Needs a `--u`
 * from its container: the preview's scale or the print route's paper width.
 * Right-to-left documents mirror the whole layout, sidebar included.
 */
export function DocumentPage({
  theme,
  paper,
  lang,
  dir,
  className,
  label,
  children,
}: {
  theme: ResolvedTheme;
  paper: PaperSize;
  /** The document's language tag, e.g. "fa"; picks Chinese, Japanese or Korean glyphs. */
  lang?: string;
  dir: TextDirection;
  className?: string;
  /** Accessible name, e.g. "Resume" or "Cover letter". */
  label: string;
  children: ReactNode;
}) {
  return (
    <article
      aria-label={label}
      lang={lang}
      dir={dir}
      className={cn(styles.page, themeClasses(theme), className)}
      style={themeStyle(theme, paper)}
    >
      {children}
    </article>
  );
}

/**
 * Draws one unit of a tailored document (APP-4): the element that holds it,
 * with the class the document gives it. `head` is a role's or degree's title
 * line, which isn't the unit's text; `children` shows the text. The preview
 * passes its own renderer, which adds the unit's toolbar and editor (E8-3);
 * printing uses `plainUnit`.
 */
export type UnitRenderer = (unit: { id: string; className?: string; head?: ReactNode; children: ReactNode }) => ReactNode;

/** A unit as printed: a block with its id in `data-unit`. */
export const plainUnit: UnitRenderer = ({ id, className, head, children }) => (
  <div className={className} data-unit={id}>
    {head}
    {children}
  </div>
);

/**
 * Draws an employer's roles under its one heading (companyGroups): `ids` are
 * its roles' units. The preview's lets the chat take them on together.
 */
export type GroupRenderer = (group: { ids: string[]; className?: string; children: ReactNode }) => ReactNode;

/** An employer's roles as printed. */
export const plainGroup: GroupRenderer = ({ className, children }) => <div className={className}>{children}</div>;

/** A section with a themed title. */
export function DocumentSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

/**
 * A contact detail, kept left to right when it has no right-to-left letters
 * (email, phone, web address), so it reads right inside a Persian document.
 */
export function Contact({ children }: { children: string }) {
  return <bdi dir={hasRightToLeft(children) ? undefined : "ltr"}>{children}</bdi>;
}

/**
 * A link that shows its short address ("github.com/jane") and opens the full
 * one, in the PDF too: recruiters click on screen, while ATS parsers and
 * printed copies still get the address as text. It keeps the colour around
 * it, so a theme doesn't turn blue and underlined. Without an href it's just
 * the text.
 */
export function LinkText({ text, href, className }: { text: string; href: string | null; className?: string }) {
  if (!href) return className ? <span className={className}><Contact>{text}</Contact></span> : <Contact>{text}</Contact>;
  return (
    // A web address opens beside the resume; an email or a phone number hands over to the app for it.
    <a href={href} {...(/^https?:/.test(href) && { target: "_blank", rel: "noreferrer" })} className={cn(styles.textLink, className)}>
      <Contact>{text}</Contact>
    </a>
  );
}

/** A contact detail that opens what it is: an email, a phone number or a web address. */
export const ContactItem = ({ item }: { item: string }) => <LinkText text={item} href={contactHref(item)} />;

/** Contact details on one line, separated by "  ·  " or the theme's separator. */
export function ContactLine({ items, separator = CONTACT_SEPARATOR }: { items: string[]; separator?: string }) {
  return (
    <p className={styles.contactLine}>
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 && separator}
          <ContactItem item={item} />
        </Fragment>
      ))}
    </p>
  );
}
