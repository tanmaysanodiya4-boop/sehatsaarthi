import { NextRequest, NextResponse } from "next/server";

/**
 * Optional plain-language Gemini rewrite for deterministic City Insights takeaways.
 * Strictly preserves numbers computed by code; falls back silently to deterministic text
 * if GEMINI_API_KEY is absent, times out, or fails.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      lang?: "en" | "hi";
      takeaways?: Array<{ id: string; text: string }>;
    };
    const lang = body.lang === "hi" ? "hi" : "en";
    const items = Array.isArray(body.takeaways) ? body.takeaways.slice(0, 6) : [];

    if (items.length === 0) {
      return NextResponse.json({ rewritten: [], source: "rules" });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    if (!apiKey) {
      return NextResponse.json({
        rewritten: items,
        source: "rules",
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const prompt = [
        `Rewrite each healthcare access bullet below into clear, friendly, Grade-8 plain language in ${lang === "hi" ? "Devanagari Hindi" : "English"}.`,
        `CRITICAL RULES:`,
        `1. Keep EVERY number, km distance, count, percentage, and rupee amount EXACTLY unchanged.`,
        `2. Never invent bed capacities, population figures, or diagnoses.`,
        `3. Keep cautious wording ("mapped records show", "no facility recorded within...").`,
        `Return ONLY a valid JSON array of objects: [{"id":"...","text":"..."}].`,
        `Input bullets: ${JSON.stringify(items)}`,
      ].join("\n");

      const resp = await fetch(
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
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
            },
          }),
          signal: controller.signal,
        }
      );

      if (!resp.ok) {
        return NextResponse.json({ rewritten: items, source: "rules" });
      }

      const data = (await resp.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const parsed = JSON.parse(rawText) as Array<{ id: string; text: string }>;
      if (!Array.isArray(parsed) || parsed.length !== items.length) {
        return NextResponse.json({ rewritten: items, source: "rules" });
      }

      return NextResponse.json({
        rewritten: parsed.map((p, idx) => ({
          id: items[idx].id,
          text: typeof p?.text === "string" && p.text.trim() ? p.text.trim() : items[idx].text,
        })),
        source: "gemini",
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return NextResponse.json({ rewritten: [], source: "rules" });
  }
}
