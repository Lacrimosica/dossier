import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocumentKind } from "@/generated/prisma/enums";
import { unitsSchema } from "@/lib/application-data";
import { readJson } from "@/lib/application-documents";
import { prisma } from "@/lib/prisma";
import { loadProfile } from "@/lib/profile-data";
import { compareResumes } from "@/lib/resume-compare";

import { CompareScreen, type ComparedApplication } from "./compare-screen";

export const metadata: Metadata = { title: "Compare resumes" };

const HAS_RESUME = { documents: { some: { kind: DocumentKind.RESUME } } };

/** Two applications' tailored resumes side by side, to take parts of one into the other (.scratch/resume-compare). */
export default async function ComparePage({ params, searchParams }: PageProps<"/applications/[id]/compare">) {
  const [{ id }, { with: picked }] = await Promise.all([params, searchParams]);
  const rows = await prisma.application.findMany({
    // Agent drafts only show on the Agent screen until they're approved (#195), but one can be compared from its own page.
    where: { ...HAS_RESUME, OR: [{ id }, { awaitingReview: false }] },
    select: { id: true, title: true, company: true, language: true, archivedAt: true },
    orderBy: { updatedAt: "desc" },
  });
  const nameOf = (row: (typeof rows)[number]): ComparedApplication => ({
    id: row.id,
    title: `${row.title.trim() || "Untitled application"}${row.archivedAt ? " (archived)" : ""}`,
    company: row.company.trim() || row.title.trim() || "Untitled application",
    language: row.language.trim(),
  });
  const row = rows.find((entry) => entry.id === id);
  if (!row) notFound();
  const other = typeof picked === "string" && picked !== id ? rows.find((entry) => entry.id === picked) : undefined;

  const unitsOf = async (applicationId: string) => {
    const document = await prisma.document.findUnique({
      where: { applicationId_kind: { applicationId, kind: DocumentKind.RESUME } },
      select: { units: true },
    });
    return readJson(unitsSchema, document?.units) ?? [];
  };
  const parts = other ? compareResumes(...(await Promise.all([unitsOf(id), unitsOf(other.id), loadProfile()]))) : null;

  return (
    <CompareScreen
      // Another pair starts with nothing picked.
      key={`${id}:${other?.id ?? ""}`}
      here={nameOf(row)}
      there={other ? nameOf(other) : null}
      others={rows.filter((entry) => entry.id !== id).map(nameOf)}
      parts={parts}
    />
  );
}
