import { getTreatmentById } from "./data";
import { estimate } from "./costEstimator";
import type { City, HospitalType, RoomType, Treatment } from "./types";

export interface TemplateCheckpoint {
  titleEn: string;
  titleHi: string;
  offsetDays: number; // relative to targetDate (negative = before, positive = after)
  estimatedCost: number;
}

const SPECIALTY_DIAGNOSTICS: Record<
  string,
  { en: string; hi: string }
> = {
  Cardiology: {
    en: "ECG, 2D Echo & Lipid / Cardiac Blood Panel",
    hi: "ईसीजी, 2डी इको और कार्डियक ब्लड जांच",
  },
  Orthopedics: {
    en: "Digital X-Ray / MRI & Bone Profile Labs",
    hi: "डिजिटल एक्स-रे / एमआरआई और ब्लड जांच",
  },
  "Gynecology & Obstetrics": {
    en: "Obstetric Ultrasound, CBC & Blood Group Check",
    hi: "अल्ट्रासाउंड, सीबीसी और ब्लड ग्रुप जांच",
  },
  "General Surgery": {
    en: "Abdominal Ultrasound, CBC & Liver/Kidney Panel",
    hi: "पेट का अल्ट्रासाउंड और सीबीसी/लैब जांच",
  },
  Ophthalmology: {
    en: "Slit-Lamp Eye Exam & Biometry (IOL Power)",
    hi: "आंख की स्लिट-लैम्प जांच और बायोमेट्री",
  },
  Neurology: {
    en: "CT / MRI Brain & Neurological Baseline Labs",
    hi: "सीटी / एमआरआई ब्रेन और न्यूरोलॉजिकल जांच",
  },
  Urology: {
    en: "KUB Ultrasound, Urine Culture & Renal Function Test",
    hi: "केयूबी अल्ट्रासाउंड और किडनी फंक्शन जांच",
  },
  Nephrology: {
    en: "Serum Creatinine, Electrolytes & Viral Markers",
    hi: "सीरम क्रिएटिनिन और इलेक्ट्रोलाइट्स जांच",
  },
};

const TREATMENT_SPECIFIC_CHECKPOINTS: Record<string, TemplateCheckpoint[]> = {
  "trt-02": [
    {
      titleEn: "Referring Doctor Prescription & Contrast Safety Check",
      titleHi: "डॉक्टर की पर्ची और कंट्रास्ट सुरक्षा जांच",
      offsetDays: -1,
      estimatedCost: 500,
    },
    {
      titleEn: "MRI Brain / Spine Scan Session",
      titleHi: "एमआरआई ब्रेन / स्पाइन स्कैन",
      offsetDays: 0,
      estimatedCost: 5500,
    },
    {
      titleEn: "Radiology Report Review with Specialist",
      titleHi: "विशेषज्ञ के साथ रिपोर्ट समीक्षा",
      offsetDays: 2,
      estimatedCost: 500,
    },
  ],
  "trt-10": [
    {
      titleEn: "Nephrologist Review & Dialysis Access Check",
      titleHi: "नेफ्रोलॉजिस्ट परामर्श और डायलिसिस जांच",
      offsetDays: -1,
      estimatedCost: 400,
    },
    {
      titleEn: "Hemodialysis Session",
      titleHi: "हेमोडायलिसिस सत्र",
      offsetDays: 0,
      estimatedCost: 1600,
    },
    {
      titleEn: "Post-Session Vitals & Electrolyte Check",
      titleHi: "सत्र के बाद वाइटल्स और लैब जांच",
      offsetDays: 1,
      estimatedCost: 300,
    },
  ],
};

function addDaysToIsoDate(isoDate: string, offsetDays: number): string {
  const base = new Date(`${isoDate}T09:00:00`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + offsetDays);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

export interface GeneratedCheckpoint {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  reminderTime: string; // HH:mm
  estimatedCost: number;
  done: boolean;
}

/**
 * Generates an initial checklist for a treatment plan using /lib/data.ts
 * and /lib/costEstimator.ts (without touching /data JSON files directly).
 */
export function buildInitialChecklist(params: {
  treatmentId: string;
  city: City;
  hospitalType: HospitalType;
  roomType: RoomType;
  targetDate: string;
  lang: "en" | "hi";
}): GeneratedCheckpoint[] {
  const treatment: Treatment | undefined = getTreatmentById(params.treatmentId);
  const est = estimate({
    treatmentId: params.treatmentId,
    city: params.city,
    hospitalType: params.hospitalType,
    roomType: params.roomType,
  });

  const itemized = est?.itemized ?? {
    consultation: 600,
    diagnostics: 1500,
    procedure: 12000,
    medicines: 2000,
    followUp: 800,
  };

  const specific = TREATMENT_SPECIFIC_CHECKPOINTS[params.treatmentId];
  if (specific) {
    return specific.map((item, idx) => ({
      id: `chk-${Date.now()}-${idx}`,
      title: params.lang === "hi" ? item.titleHi : item.titleEn,
      dueDate: addDaysToIsoDate(params.targetDate, item.offsetDays),
      reminderTime: "09:30",
      estimatedCost: item.estimatedCost,
      done: false,
    }));
  }

  const diagSpec = treatment
    ? SPECIALTY_DIAGNOSTICS[treatment.specialty]
    : undefined;
  const diagEn = diagSpec?.en ?? "Required Blood Tests & Diagnostic Imaging";
  const diagHi = diagSpec?.hi ?? "आवश्यक ब्लड टेस्ट और इमेजिंग जांच";

  const isInpatient = (treatment?.typicalStayDays ?? 0) > 0;

  const templates: TemplateCheckpoint[] = [
    {
      titleEn: `Initial ${treatment?.specialty ?? "Specialist"} Consultation`,
      titleHi: `प्रारंभिक ${treatment?.specialty ?? "विशेषज्ञ"} परामर्श`,
      offsetDays: -4,
      estimatedCost: itemized.consultation,
    },
    {
      titleEn: diagEn,
      titleHi: diagHi,
      offsetDays: -3,
      estimatedCost: itemized.diagnostics,
    },
    ...(isInpatient
      ? [
          {
            titleEn: "Pre-procedure Fitness & Anesthesia Check",
            titleHi: "प्रक्रिया-पूर्व फिटनेस व एनेस्थीसिया जांच",
            offsetDays: -2,
            estimatedCost: Math.round(itemized.consultation * 0.6),
          },
        ]
      : []),
    {
      titleEn: "Aadhaar / PM-JAY Ayushman Card & Insurance Desk Verification",
      titleHi: "आधार / आयुष्मान कार्ड व बीमा दस्तावेज़ सत्यापन",
      offsetDays: -1,
      estimatedCost: 0,
    },
    {
      titleEn: treatment?.name ?? "Planned Medical Procedure",
      titleHi: `${treatment?.name ?? "निर्धारित उपचार"} (मुख्य प्रक्रिया)`,
      offsetDays: 0,
      estimatedCost: itemized.procedure + itemized.medicines,
    },
    {
      titleEn: "Post-treatment Follow-up Visit & Recovery Review",
      titleHi: "इलाज के बाद फॉलो-अप जांच और रिकवरी समीक्षा",
      offsetDays: isInpatient ? 7 : 3,
      estimatedCost: itemized.followUp,
    },
  ];

  return templates.map((item, idx) => ({
    id: `chk-${Date.now()}-${idx}`,
    title: params.lang === "hi" ? item.titleHi : item.titleEn,
    dueDate: addDaysToIsoDate(params.targetDate, item.offsetDays),
    reminderTime: "09:30",
    estimatedCost: item.estimatedCost,
    done: false,
  }));
}
