import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** Shown to admins in place of any page that sells a plan. */
export function TeamNoPlans({ hi }: { hi: boolean }) {
  return (
    <section className="mx-auto max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <h1 className="text-xl font-bold text-slate-900">{hi ? "एडमिन को प्लान की ज़रूरत नहीं" : "Admins do not need a plan"}</h1>
      <p className="text-sm text-slate-600">
        {hi ? "आपके खाते से सब कुछ खुला है। हर अस्पताल और उसका प्लान एडमिन पेज पर है।" : "Everything is open on your account. Every hospital and its plan is on the admin page."}
      </p>
      <Link href="/admin" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800">
        {hi ? "एडमिन पेज खोलें" : "Open admin page"} <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
