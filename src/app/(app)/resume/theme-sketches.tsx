import { useId, type ReactNode } from "react";

import {
  DateStyle,
  Density,
  HeaderStyle,
  HeadingStyle,
  MarkerScope,
  MarkerStyle,
  PeriodDisplay,
  PhotoBackground,
  PhotoPosition,
  PhotoShape,
  ThemeAlign,
  ThemeLayout,
  type CourseColumns,
  type EducationColumns,
  type SidebarStyle,
} from "@/generated/prisma/enums";
import { contrastRatio } from "@/lib/themes";

/*
 * Small drawings of what each theme setting does, for the Customize tab's
 * tiles: a crop of a white page in the documents' own ink (so it stays light
 * in the dark scheme, like the theme thumbnails). The part a setting changes
 * is drawn in the draft's accent and the rest in grey, so the eye goes
 * straight to what that setting controls. Words stay under each tile; these
 * are decoration (aria-hidden) and carry no text of their own.
 */

/** What the drawings take from the draft beyond the option they show. */
export type SketchContext = { accent: string; photoShape: PhotoShape; markerStyle: MarkerStyle };

const INK = "#1d1c1a";
const LINE = "#dedad2";
const RULE = "#d3cec4";
const PHOTO = "#d9d3c9";
const FIGURE = "#a69e92";
const W = 60;
const H = 40;

function Page({ children }: { children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden focusable="false" className="block h-auto w-full">
      <rect width={W} height={H} fill="#fff" />
      {children}
    </svg>
  );
}

/** A line of text, or a title in ink or the accent. */
function Bar({ x, y, w, h = 2.2, fill = LINE, opacity }: { x: number; y: number; w: number; h?: number; fill?: string; opacity?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} opacity={opacity} />;
}

/** A small-caps or capitals title: short, spaced letters. */
function Caps({ x, y, fill, h = 1.8, n = 5 }: { x: number; y: number; fill: string; h?: number; n?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, index) => (
        <rect key={index} x={x + index * 3.8} y={y} width={2.6} height={h} rx={0.4} fill={fill} />
      ))}
    </>
  );
}

/** A photo in the theme's shape: a figure on its background, clipped to the shape. */
function Photo({
  x,
  y,
  size,
  shape,
  background = PHOTO,
  figure = FIGURE,
  outline,
}: {
  x: number;
  y: number;
  size: number;
  shape: PhotoShape;
  background?: string;
  figure?: string;
  outline?: string;
}) {
  // Portraits are taller than they're wide; the rest are as wide as tall.
  const w = shape === PhotoShape.PORTRAIT ? size * 0.75 : size;
  const h = size;
  const left = x + (size - w) / 2;
  const rx = shape === PhotoShape.CIRCLE ? w / 2 : shape === PhotoShape.ROUNDED ? w * 0.22 : w * 0.04;
  // An id for the clip path, safe inside url(#…).
  const clip = `photo${useId().replace(/[^\w-]/g, "")}`;
  return (
    <>
      <clipPath id={clip}>
        <rect x={left} y={y} width={w} height={h} rx={rx} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect x={left} y={y} width={w} height={h} fill={background} />
        <circle cx={left + w / 2} cy={y + h * 0.42} r={w * 0.18} fill={figure} />
        <ellipse cx={left + w / 2} cy={y + h * 1.02} rx={w * 0.38} ry={h * 0.32} fill={figure} />
      </g>
      {outline && <rect x={left} y={y} width={w} height={h} rx={rx} fill="none" stroke={outline} strokeWidth={0.6} />}
    </>
  );
}

/** A sidebar column: a title and a few lines. */
function SidebarLines({ x, y, accent }: { x: number; y: number; accent: string }) {
  return (
    <>
      <Bar x={x} y={y} w={10} fill={accent} />
      <Bar x={x} y={y + 4.5} w={12} />
      <Bar x={x} y={y + 8.5} w={9} />
      <Bar x={x} y={y + 12.5} w={12} />
      <Bar x={x} y={y + 16.5} w={8} />
    </>
  );
}

/** Main-column sections: a title in the accent, then lines. */
function MainLines({ x, w, y = 12, accent }: { x: number; w: number; y?: number; accent: string }) {
  return (
    <>
      <Bar x={x} y={y} w={12} fill={accent} />
      <Bar x={x} y={y + 5} w={w} />
      <Bar x={x} y={y + 9} w={w} />
      <Bar x={x} y={y + 13} w={w * 0.72} />
      <Bar x={x} y={y + 18} w={10} fill={accent} />
      <Bar x={x} y={y + 23} w={w} />
    </>
  );
}

export function LayoutSketch({ value, accent }: { value: ThemeLayout; accent: string }) {
  if (value === ThemeLayout.SINGLE)
    return (
      <Page>
        <Bar x={6} y={5} w={20} h={3} fill={INK} />
        <MainLines x={6} w={48} accent={accent} />
      </Page>
    );
  if (value === ThemeLayout.SIDE_HEADINGS)
    return (
      <Page>
        <Bar x={6} y={5} w={20} h={3} fill={INK} />
        <Bar x={6} y={12} w={9} fill={accent} />
        <Bar x={19} y={12} w={35} />
        <Bar x={19} y={16} w={35} />
        <Bar x={19} y={20} w={26} />
        <Bar x={6} y={27} w={9} fill={accent} />
        <Bar x={19} y={27} w={35} />
        <Bar x={19} y={31} w={28} />
      </Page>
    );
  const end = value === ThemeLayout.SPLIT_END;
  return (
    <Page>
      <Bar x={5} y={5} w={20} h={3} fill={INK} />
      <rect x={end ? 38.5 : 21} y={11} width={0.6} height={26} fill={RULE} />
      <SidebarLines x={end ? 43 : 5} y={12} accent={accent} />
      <MainLines x={end ? 5 : 25} w={30} accent={accent} />
    </Page>
  );
}

export function SidebarSketch({ value, accent }: { value: SidebarStyle; accent: string }) {
  const tinted = value === "TINTED";
  return (
    <Page>
      <Bar x={5} y={5} w={20} h={3} fill={INK} />
      {tinted ? (
        <rect x={2} y={10} width={18} height={28} rx={1.5} fill={accent} opacity={0.14} />
      ) : (
        <rect x={21} y={11} width={0.6} height={26} fill={RULE} />
      )}
      <SidebarLines x={5} y={13} accent={accent} />
      <MainLines x={25} w={30} y={13} accent={LINE} />
    </Page>
  );
}

export function AlignSketch({ value, accent }: { value: ThemeAlign; accent: string }) {
  const center = value === ThemeAlign.CENTER;
  return (
    <Page>
      <Bar x={center ? 17 : 6} y={8} w={26} h={4} fill={accent} />
      <Bar x={center ? 20 : 6} y={15.5} w={20} />
      {[0, 10, 20].map((step) => (
        <Bar key={step} x={(center ? 16 : 6) + step} y={21} w={8} h={1.8} />
      ))}
      <rect x={6} y={27} width={48} height={0.6} fill={RULE} />
      <Bar x={6} y={31} w={48} />
      <Bar x={6} y={35} w={40} />
    </Page>
  );
}

export function HeaderStyleSketch({ value, accent }: { value: HeaderStyle; accent: string }) {
  const body = (
    <>
      <Bar x={6} y={30} w={48} />
      <Bar x={6} y={34} w={40} />
    </>
  );
  if (value === HeaderStyle.BANNER) {
    const onAccent = contrastRatio(accent, "#ffffff") >= contrastRatio(accent, INK) ? "#ffffff" : INK;
    return (
      <Page>
        <rect width={W} height={24} fill={accent} />
        <Bar x={6} y={7} w={24} h={3.6} fill={onAccent} />
        <Bar x={6} y={13.5} w={18} fill={onAccent} opacity={0.6} />
        {[0, 10, 20].map((step) => (
          <Bar key={step} x={6 + step} y={18} w={8} h={1.8} fill={onAccent} opacity={0.6} />
        ))}
        {body}
      </Page>
    );
  }
  const bold = value === HeaderStyle.BOLD;
  return (
    <Page>
      {/* Bold: a bigger name over the contacts, without the headline. */}
      <Bar x={6} y={6.5} w={bold ? 34 : 24} h={bold ? 5.4 : 3.6} fill={INK} />
      {!bold && <Bar x={6} y={13.5} w={18} />}
      {[0, 10, 20].map((step) => (
        <Bar key={step} x={6 + step} y={bold ? 15.5 : 18} w={8} h={1.8} />
      ))}
      <rect x={6} y={24} width={48} height={0.8} fill={accent} />
      {body}
    </Page>
  );
}

export function PhotoShapeSketch({ value }: { value: PhotoShape }) {
  return (
    <Page>
      <Photo x={17} y={7} size={26} shape={value} />
    </Page>
  );
}

export function PhotoPositionSketch({ value, accent, photoShape }: { value: PhotoPosition; accent: string; photoShape: PhotoShape }) {
  const photo = (x: number, y: number, size = 10) => (
    <Photo x={x} y={y} size={size} shape={photoShape} background={accent} figure="#fff" />
  );
  const text = (x: number, y: number) => (
    <>
      <Bar x={x} y={y} w={22} h={3.4} fill={INK} />
      <Bar x={x} y={y + 6} w={16} />
      <Bar x={x} y={y + 10.5} w={20} h={1.8} />
    </>
  );
  const body = (
    <>
      <Bar x={6} y={30} w={48} />
      <Bar x={6} y={34} w={40} />
    </>
  );
  if (value === PhotoPosition.SIDEBAR)
    return (
      <Page>
        <Bar x={5} y={5} w={20} h={3} fill={INK} />
        <rect x={21} y={11} width={0.6} height={26} fill={RULE} />
        {photo(5, 12, 11)}
        <Bar x={5} y={27} w={12} />
        <Bar x={5} y={31} w={9} />
        <MainLines x={25} w={30} accent={LINE} />
      </Page>
    );
  if (value === PhotoPosition.ABOVE_NAME)
    return (
      <Page>
        {photo(6, 3, 9)}
        <Bar x={6} y={15} w={22} h={3.4} fill={INK} />
        <Bar x={6} y={21} w={16} />
        {body}
      </Page>
    );
  const start = value === PhotoPosition.HEADER_START;
  return (
    <Page>
      {photo(start ? 6 : 44, 5)}
      {text(start ? 19 : 6, 6)}
      {body}
    </Page>
  );
}

export function PhotoBackgroundSketch({ value, accent, photoShape }: { value: PhotoBackground; accent: string; photoShape: PhotoShape }) {
  // As taken: the room behind you; the others go behind the cutout.
  const background = value === PhotoBackground.ORIGINAL ? "#bcc8b6" : value === PhotoBackground.TINT ? `color-mix(in srgb, ${accent} 18%, #fff)` : "#fff";
  return (
    <Page>
      <Photo
        x={17}
        y={7}
        size={26}
        shape={photoShape}
        background={background}
        figure={value === PhotoBackground.ORIGINAL ? "#8a8276" : FIGURE}
        outline={value === PhotoBackground.WHITE ? RULE : undefined}
      />
    </Page>
  );
}

/** A section title in a heading style, at height y. */
function Heading({ value, y, accent }: { value: HeadingStyle; y: number; accent: string }) {
  switch (value) {
    case HeadingStyle.RULE:
      return (
        <>
          <Bar x={6} y={y} w={16} h={2.8} fill={accent} />
          <rect x={6} y={y + 5} width={48} height={0.7} fill={accent} opacity={0.5} />
        </>
      );
    case HeadingStyle.CAPS:
      return <Caps x={6} y={y + 0.5} fill={accent} />;
    case HeadingStyle.PLAIN:
      return <Bar x={6} y={y - 0.6} w={21} h={4} fill={accent} />;
    case HeadingStyle.BAR:
      return (
        <>
          <rect x={6} y={y - 0.9} width={1.6} height={3.6} fill={accent} />
          <Caps x={10} y={y} fill={accent} />
        </>
      );
    case HeadingStyle.BAND:
      return (
        <>
          <rect x={4} y={y - 2} width={52} height={5.8} fill={accent} opacity={0.14} />
          <Caps x={7.5} y={y} fill={accent} />
        </>
      );
    case HeadingStyle.CAPS_RULE:
      return (
        <>
          <Caps x={6} y={y} fill={accent} h={2.6} n={6} />
          <rect x={6} y={y + 5} width={48} height={0.7} fill={accent} />
        </>
      );
  }
}

export function HeadingSketch({ value, accent }: { value: HeadingStyle; accent: string }) {
  return (
    <Page>
      <Heading value={value} y={5} accent={accent} />
      <Bar x={6} y={13.5} w={48} />
      <Bar x={6} y={17.5} w={38} />
      <Heading value={value} y={25} accent={accent} />
      <Bar x={6} y={33.5} w={48} />
    </Page>
  );
}

export function DateStyleSketch({ value, accent }: { value: DateStyle; accent: string }) {
  const entry = (y: number) => {
    if (value === DateStyle.TIMELINE)
      return (
        <g key={y}>
          <Bar x={6} y={y} w={10} fill={accent} />
          <Bar x={20} y={y} w={22} h={2.6} fill={INK} />
          <Bar x={20} y={y + 5} w={34} />
          <Bar x={20} y={y + 9} w={28} />
        </g>
      );
    if (value === DateStyle.STACKED)
      return (
        <g key={y}>
          <Bar x={6} y={y} w={22} h={2.6} fill={INK} />
          <Bar x={6} y={y + 4.5} w={13} fill={accent} />
          <Bar x={6} y={y + 9} w={46} />
        </g>
      );
    return (
      <g key={y}>
        <Bar x={6} y={y} w={22} h={2.6} fill={INK} />
        <Bar x={42} y={y} w={12} fill={accent} />
        <Bar x={6} y={y + 5} w={46} />
        <Bar x={6} y={y + 9} w={38} />
      </g>
    );
  };
  return <Page>{[6, 22].map(entry)}</Page>;
}

export function PeriodSketch({ value, accent }: { value: PeriodDisplay; accent: string }) {
  // Dates: a range. Length: something short, like "2 yrs". Both: the two side by side.
  const period = (y: number) =>
    value === PeriodDisplay.DATES ? (
      <Bar x={40} y={y} w={14} fill={accent} />
    ) : value === PeriodDisplay.LENGTH ? (
      <Bar x={47} y={y} w={7} fill={accent} />
    ) : (
      <>
        <Bar x={33} y={y} w={12} fill={accent} />
        <Bar x={47} y={y} w={7} fill={accent} opacity={0.55} />
      </>
    );
  return (
    <Page>
      {[6, 22].map((y) => (
        <g key={y}>
          <Bar x={6} y={y} w={20} h={2.6} fill={INK} />
          {period(y)}
          <Bar x={6} y={y + 5} w={46} />
          <Bar x={6} y={y + 9} w={36} />
        </g>
      ))}
    </Page>
  );
}

/** Degrees or courses, one under another or side by side. */
export function ColumnsSketch({ value, accent }: { value: CourseColumns | EducationColumns; accent: string }) {
  const block = (x: number, y: number, w: number) => (
    <g key={`${x}-${y}`}>
      <Bar x={x} y={y} w={w * 0.8} h={2.6} fill={accent} />
      <Bar x={x} y={y + 5} w={w * 0.55} />
      <Bar x={x} y={y + 9} w={w} />
    </g>
  );
  return (
    <Page>
      {value === "TWO"
        ? [block(6, 6, 22), block(32, 6, 22), block(6, 22, 22), block(32, 22, 22)]
        : [block(6, 6, 40), block(6, 22, 40)]}
    </Page>
  );
}

/** A marker on a block from top to bottom: a line down its side, or a tint behind it. */
function Marker({ style, top, bottom, accent }: { style: MarkerStyle; top: number; bottom: number; accent: string }) {
  if (style === MarkerStyle.LINE) return <rect x={6} y={top} width={1.2} height={bottom - top} fill={accent} />;
  if (style === MarkerStyle.TINT) return <rect x={4} y={top - 1.5} width={52} height={bottom - top + 3} rx={1.5} fill={accent} opacity={0.14} />;
  return null;
}

export function MarkerSketch({ value, accent }: { value: MarkerStyle; accent: string }) {
  const x = value === MarkerStyle.NONE ? 6 : 10;
  return (
    <Page>
      <Marker style={value} top={5} bottom={35.5} accent={accent} />
      <Bar x={x} y={6} w={22} h={2.6} fill={INK} />
      {[11, 24].map((y) => (
        <g key={y}>
          <Bar x={x} y={y} w={18} fill="#bdb7ad" />
          <Bar x={x} y={y + 4} w={50 - x} />
          <Bar x={x} y={y + 8} w={32} />
        </g>
      ))}
    </Page>
  );
}

export function MarkerScopeSketch({ value, accent, markerStyle }: { value: MarkerScope; accent: string; markerStyle: MarkerStyle }) {
  const companies = value !== MarkerScope.MULTI_ROLE;
  const sections = value === MarkerScope.SECTIONS;
  const x = markerStyle === MarkerStyle.TINT ? 8 : 10;
  return (
    <Page>
      <Bar x={6} y={3} w={12} h={1.8} fill={LINE} />
      {/* A company with two roles, then one with a single role… */}
      <Marker style={markerStyle} top={7.5} bottom={19.5} accent={accent} />
      <Bar x={x} y={8} w={20} h={2.4} fill={INK} />
      <Bar x={x + 3} y={12.5} w={16} />
      <Bar x={x + 3} y={16.5} w={16} />
      {companies && <Marker style={markerStyle} top={22} bottom={28} accent={accent} />}
      <Bar x={x} y={22.5} w={20} h={2.4} fill={INK} />
      <Bar x={x} y={26} w={30} />
      {/* …and another section's entry. */}
      <Bar x={6} y={31} w={10} h={1.8} fill={LINE} />
      {sections && <Marker style={markerStyle} top={34.5} bottom={39} accent={accent} />}
      <Bar x={x} y={35} w={18} h={2.4} fill={INK} />
    </Page>
  );
}

export function DensitySketch({ value, accent }: { value: Density; accent: string }) {
  // The page's margins and the space between lines, as the three spacings set them.
  const { pad, gap } = { [Density.COMPACT]: { pad: 4, gap: 3.4 }, [Density.REGULAR]: { pad: 7, gap: 4.4 }, [Density.AIRY]: { pad: 10, gap: 5.6 } }[value];
  const width = W - pad * 2;
  const rows: ReactNode[] = [];
  for (let y = pad, index = 0; y + 2.2 <= H - pad * 0.5; y += gap, index++) {
    const heading = index % 5 === 0;
    rows.push(<Bar key={index} x={pad} y={y} w={heading ? 12 : index % 5 === 4 ? width * 0.7 : width} fill={heading ? accent : LINE} />);
  }
  return <Page>{rows}</Page>;
}
