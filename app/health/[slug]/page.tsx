import React from "react";
import { notFound } from "next/navigation";
import {
  getAllConditions,
  getConditionBySlug,
  getTreatmentById,
} from "@/lib/data";
import type { HealthCondition, Treatment } from "@/lib/types";
import { ConditionDetailClient } from "@/components/ConditionDetailClient";

export function generateStaticParams(): Array<{ slug: string }> {
  return getAllConditions().map((condition) => ({
    slug: condition.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const condition = getConditionBySlug(slug);
  if (!condition) {
    return { title: "Condition Not Found | SehatSaarthi" };
  }
  return {
    title: `${condition.name.en} | Health Library | SehatSaarthi`,
    description: condition.summary.en,
  };
}

export default async function ConditionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const condition = getConditionBySlug(slug);
  if (!condition) {
    notFound();
  }

  const relatedConditions = condition.relatedSlugs
    .map((relSlug) => getConditionBySlug(relSlug))
    .filter((item): item is HealthCondition => Boolean(item));

  const linkedTreatments = condition.treatmentIds
    .map((id) => getTreatmentById(id))
    .filter((item): item is Treatment => Boolean(item));

  return (
    <ConditionDetailClient
      condition={condition}
      relatedConditions={relatedConditions}
      linkedTreatments={linkedTreatments}
    />
  );
}
