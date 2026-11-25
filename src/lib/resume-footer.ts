import type { DateFormat } from "@/generated/prisma/enums";
import { knownLanguage } from "@/lib/document-language";
import { letterDate } from "@/lib/letter-frame";
import type { FooterVersion } from "@/lib/settings";

/** What a resume prints at its foot: the footer's text with the signature beside it, the place and date under the signature. */
export type ResumeFooter = {
  text: string;
  /** "Torino, 13 novembre 2026", or null when the version leaves it off. */
  placeDate: string | null;
  /** The signature's data URL, or null when the version leaves it off or there's none yet. */
  signature: string | null;
  /** The name printed under the signature, or null when the version isn't signed. */
  name: string | null;
};

/**
 * The footer for a resume from its version (footerFor): the date in the
 * resume's language (a name; null is English) and the place typed, or else
 * the profile's city. `date` is the day the application was sent, or today.
 */
export function resumeFooter(
  version: FooterVersion | null,
  {
    language,
    date,
    dateFormat,
    city,
    signature,
    name,
  }: { language: string | null; date: Date; dateFormat: DateFormat; city: string; signature: string | null; name: string },
): ResumeFooter | null {
  if (!version) return null;
  const place = version.place.trim() || city.trim();
  const when = letterDate(date, dateFormat, knownLanguage(language)?.tag);
  const footer = {
    text: version.text.trim(),
    placeDate: version.placeDate ? [place, when].filter(Boolean).join(", ") : null,
    signature: version.signature ? signature : null,
    // Printed under the signature, as on a signed form; it also stands in for one not drawn yet.
    name: version.signature ? name.trim() || null : null,
  };
  return footer.text || footer.placeDate || footer.signature || footer.name ? footer : null;
}
