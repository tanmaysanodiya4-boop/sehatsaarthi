import React from "react";
import { notFound } from "next/navigation";
import { loadCityDeepReport } from "@/lib/insightsServer";
import CityDeepReportClient from "@/components/CityDeepReportClient";

export const dynamic = "force-dynamic";

export default async function CityDeepReportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const report = await loadCityDeepReport(slug);
  if (!report) {
    notFound();
  }
  return <CityDeepReportClient report={report} />;
}
