import type { Metadata } from "next";

import { calendarDay } from "@/lib/application-documents";
import { loadProfile, loadSignature } from "@/lib/profile-data";
import { resumeFooter } from "@/lib/resume-footer";
import { baseShowsRoleLocations, maxPages, footerFor } from "@/lib/settings";
import { loadSettings } from "@/lib/settings-data";
import { loadThemes, loadThemeUsage } from "@/lib/theme-data";

import { ResumeWorkspace } from "./resume-workspace";

export const metadata: Metadata = { title: "Base resume" };

/** The base resume: a live preview of the profile in the chosen theme (RES-1). */
export default async function BaseResumePage() {
  const [profile, themes, settings, usage, signature] = await Promise.all([loadProfile(), loadThemes(), loadSettings(), loadThemeUsage(), loadSignature()]);
  return (
    <ResumeWorkspace
      profile={profile}
      themes={themes}
      usage={usage}
      baseThemeId={settings.baseThemeId}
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
      maxPages={maxPages(settings.pageLimit)}
    />
  );
}
