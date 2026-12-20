"use client";

import { GitCompare } from "lucide-react";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export default function ComparePage() {
  return (
    <PlaceholderPage
      featureKey="compare"
      icon={<GitCompare className="h-7 w-7" />}
    />
  );
}
