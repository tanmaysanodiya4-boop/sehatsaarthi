import { redirect } from "next/navigation";

/** The sample dashboard became the working demo hospital. Old links still open it. */
export default function SampleDashboardPage() {
  redirect("/hospital/demo");
}
