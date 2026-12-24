/** Names people know for the services in our data. */
export const SERVICE_NAMES: Record<string, { en: string; hi: string }> = {
  emergency_24x7: { en: "24-hour emergency", hi: "24 घंटे इमरजेंसी" },
  icu: { en: "ICU", hi: "ICU" },
  nicu: { en: "Newborn ICU", hi: "नवजात ICU" },
  ot: { en: "Operation theatre", hi: "ऑपरेशन थिएटर" },
  cath_lab: { en: "Heart cath lab", hi: "हार्ट कैथ लैब" },
  dialysis: { en: "Dialysis", hi: "डायलिसिस" },
  mri: { en: "MRI", hi: "MRI" },
  ct: { en: "CT scan", hi: "CT स्कैन" },
  xray: { en: "X-ray", hi: "एक्स-रे" },
  trauma: { en: "Accident care", hi: "दुर्घटना इलाज" },
  dental: { en: "Dental", hi: "दाँतों का इलाज" },
  eye_ot: { en: "Eye operations", hi: "आँख का ऑपरेशन" },
  lab: { en: "Lab tests", hi: "लैब जाँच" },
  pharmacy: { en: "Medical store", hi: "दवा दुकान" },
  blood_bank: { en: "Blood bank", hi: "ब्लड बैंक" },
  ambulance: { en: "Ambulance", hi: "एम्बुलेंस" },
  maternity: { en: "Delivery", hi: "डिलीवरी" },
};

export const serviceName = (key: string, hi: boolean) => SERVICE_NAMES[key]?.[hi ? "hi" : "en"] ?? key.replace(/_/g, " ");
