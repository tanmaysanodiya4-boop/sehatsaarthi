"use client";

import { ClipboardList } from "lucide-react";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export default function PlanPage() {
  return (
    <PlaceholderPage
      featureKey="plan"
      icon={<ClipboardList className="h-7 w-7" />}
    />
  );
}
