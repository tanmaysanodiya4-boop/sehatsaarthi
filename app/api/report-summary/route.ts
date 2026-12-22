import { NextRequest, NextResponse } from "next/server";

const GEMINI_TIMEOUT_MS = 7_000;

interface SafeTestStatus {
  name: string;
  status: string;
}

function stripIdentifiers(input: string): string {
  return input
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, "")
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "")
    .trim();
}

/**
 * Optional Gemini plain-language summary rewriter for lab reports.
 * Receives ONLY sanitized test names and status labels (zero numeric readings,
 * patient names, phone numbers, or IDs). Falls back to static explanation.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const lang = body.lang === "hi" ? "hi" : "en";
    const fallbackSummary = String(body.fallbackSummary ?? "");
    const specialty = stripIdentifiers(String(body.specialty ?? "General Medicine"));
    const items = Array.isArray(body.items)
      ? (body.items as SafeTestStatus[])
          .slice(0, 20)
          .map((it) => ({
            name: stripIdentifiers(String(it.name ?? "")).slice(0, 60),
            status: String(it.status ?? "normal").slice(0, 20),
          }))
          .filter((it) => it.name.length > 0)
      : [];

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

    if (!apiKey || items.length === 0) {
      return NextResponse.json({
        summary: fallbackSummary,
        source: "static",
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    const statusLines = items
      .map((it) => `${it.name}: ${it.status}`)
      .join("; ");

    const prompt = [
      "You are SehatSaarthi's patient-friendly health navigator for Tier 2/3 India.",
      lang === "hi"
        ? "Rewrite this lab status overview in 2-3 calm, simple Hindi (Devanagari) sentences."
        : "Rewrite this lab status overview in 2-3 calm, simple English sentences.",
      "Do NOT diagnose any condition, do NOT mention medicine names, and do NOT invent any numbers.",
      `Suggest consulting a ${specialty} doctor for any flagged items.`,
      `Test statuses (no personal data): ${statusLines}`,
    ].join(" ");

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 160 },
          }),
          signal: controller.signal,
        }
      );

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error("Empty Gemini text");

      return NextResponse.json({
        summary: text,
        source: "gemini",
      });
    } catch {
      return NextResponse.json({
        summary: fallbackSummary,
        source: "static",
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 }
    );
  }
}
