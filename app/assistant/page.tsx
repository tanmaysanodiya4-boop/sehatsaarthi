"use client";

import { Stethoscope } from "lucide-react";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export default function AssistantPage() {
  return (
    <PlaceholderPage
      featureKey="assistant"
      icon={<Stethoscope className="h-7 w-7" />}
    />
  );
}
