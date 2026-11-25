import type { Metadata } from "next";

import { ResumeDocument } from "@/components/documents/resume-document";
import { verifyPrintAccess } from "@/lib/pdf/print-access";
import { calendarDay } from "@/lib/application-documents";
import { loadProfile, loadSignature } from "@/lib/profile-data";
import { resumeFooter } from "@/lib/resume-footer";
import { baseShowsRoleLocations, footerFor } from "@/lib/settings";
import { loadSettings } from "@/lib/settings-data";
import { loadTheme } from "@/lib/theme-data";
import { BUILT_IN_THEMES, printCss } from "@/lib/themes";

export const metadata: Metadata = { title: "Base resume", robots: { index: false } };

/** The base resume on its own, for the PDF renderer (E5-5) to print. */
export default async function PrintBaseResumePage() {
  await verifyPrintAccess("/print/base");
  const [profile, settings, signature] = await Promise.all([loadProfile(), loadSettings(), loadSignature()]);
  const theme = (await loadTheme(settings.baseThemeId)) ?? BUILT_IN_THEMES[0];

  return (
    <>
      <style>{printCss(theme, settings.paper)}</style>
      <ResumeDocument
        theme={theme}
        profile={profile}
        paper={settings.paper}
        includeReferences={settings.includeRefs}
        showLocations={baseShowsRoleLocations(settings.roleLocations)}
        language={settings.resumeLanguage}
        footer={resumeFooter(footerFor(settings, settings.resumeLanguage), {
          language: settings.resumeLanguage,
          date: calendarDay(),
          dateFormat: settings.dateFormat,
          city: profile.basics.city,
          name: profile.basics.name,
          signature,
        })}
      />
    </>
  );
}
