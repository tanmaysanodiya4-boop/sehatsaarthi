import { NextRequest, NextResponse } from "next/server";

const GEMINI_TIMEOUT_MS = 7_000;

/**
 * Optional Gemini plain-language summary polisher.
 * Privacy-first: receives ONLY aggregate numbers and flag counts from code
 * (never raw bill text, patient info, or hospital names). Falls back cleanly
 * to the deterministic summary when GEMINI_API_KEY is absent or fails.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const lang = body.lang === "hi" ? "hi" : "en";
    const fallbackSummary = String(body.fallbackSummary ?? "");
    const metrics = body.metrics as {
      fairPriceScore: number;
      totalBilled: number;
      expectedBenchmarkHigh: number;
      overchargeLow: number;
      overchargeHigh: number;
      redFlags: number;
      amberFlags: number;
      duplicates: number;
      miscExcess: boolean;
      medicinesExcess: boolean;
    };

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

    if (!apiKey || !metrics) {
      return NextResponse.json({
        summary: fallbackSummary,
        source: "code",
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    const prompt = [
      "You are SehatSaarthi's patient advocate for Tier 2/3 India.",
      lang === "hi"
        ? "Write a calm, clear 2-3 sentence summary in simple Hindi (Devanagari)."
        : "Write a calm, clear 2-3 sentence summary in simple English.",
      "Do NOT invent any numbers or accuse anyone of fraud; remind the patient that flags are indicative and they should request an itemized bill.",
      `Use ONLY these exact numbers from our analyzer: Fair Price Score=${metrics.fairPriceScore}/100, Total Billed=INR ${metrics.totalBilled}, Benchmark Upper=INR ${metrics.expectedBenchmarkHigh}, Indicative Overcharge Range=INR ${metrics.overchargeLow}-${metrics.overchargeHigh}, Red flags=${metrics.redFlags}, Amber flags=${metrics.amberFlags}, Duplicate lines=${metrics.duplicates}, High misc charges=${metrics.miscExcess}, High medicines share=${metrics.medicinesExcess}.`,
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
        source: "code",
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
