import type { Metadata } from "next";

import { isAiConfigured } from "@/lib/ai/config";
import { chatDraftSource, profileChatDraft } from "@/lib/profile-chat-draft";
import { loadProfile } from "@/lib/profile-data";
import { loadSettings } from "@/lib/settings-data";

import { ProfileEditor } from "./profile-editor";
import { sectionFromParam } from "./sections";

export const metadata: Metadata = { title: "Profile" };

/**
 * The profile editor; the current section is in `?section=` (E4-1). An
 * application's "Add it to my profile" links here with `?chat=…` and the chat
 * opens with a message ready (.scratch/profile-backprop).
 */
export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const [params, profile, settings, aiReady] = await Promise.all([searchParams, loadProfile(), loadSettings(), isAiConfigured()]);
  const { section } = params;
  const source = chatDraftSource(params);
  return (
    <ProfileEditor
      initial={profile}
      section={sectionFromParam(section)}
      order={{
        experience: settings.experienceOrder,
        projects: settings.projectOrder,
        education: settings.educationOrder,
        courses: settings.courseOrder,
      }}
      companiesKeptApart={settings.companiesKeptApart}
      aiReady={aiReady}
      strict={settings.strict}
      chatDraft={source ? ((await profileChatDraft(source)) ?? "") : null}
    />
  );
}
