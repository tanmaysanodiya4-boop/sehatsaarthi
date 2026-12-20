"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Lang = "en" | "hi";

const STORAGE_KEY = "sehatsaarthi_lang";

export const dictionaries = {
  en: {
    brandName: "SehatSaarthi",
    tagline: "Right hospital. Right cost. No confusion.",
    subtitle:
      "AI-powered healthcare navigation, transparent cost estimates, and hospital discovery designed for Tier 2 & Tier 3 India.",
    disclaimer: "Indicative information only. Not a medical diagnosis.",
    emergencyBtn: "Emergency – Call 108",
    emergencySub: "24x7 National Ambulance & Emergency Response",
    startAssistantBtn: "Start Symptom Navigation",
    exploreHospitalsBtn: "Explore Hospitals",
    nav: {
      home: "Home",
      assistant: "Assistant",
      cost: "Cost",
      hospitals: "Hospitals",
      compare: "Compare",
      plan: "My Plan",
    },
    stats: {
      hospitals: "30 Seeded Hospitals",
      cities: "Bhopal · Indore · Jabalpur",
      treatments: "20 Treatments & Packages",
      transparent: "Transparent Cost Ranges",
    },
    modulesHeading: "Navigate Your Care Step-by-Step",
    modulesSubheading:
      "Everything you need to understand symptoms, check fair costs, and pick the right hospital.",
    openModule: "Open",
    comingSoonBadge: "Coming Soon",
    comingSoonDesc:
      "This module is scaffolded and ready for full feature implementation in the next milestone.",
    backHome: "Back to Home",
    features: {
      assistant: {
        title: "AI Care Assistant",
        desc: "Describe symptoms in English or Hindi to find the right medical specialty, urgency, and next steps.",
      },
      cost: {
        title: "Cost Estimator",
        desc: "Itemized treatment estimates across city tier, hospital type, and room category with confidence bands.",
      },
      hospitals: {
        title: "Hospital Discovery",
        desc: "Find nearby hospitals in Bhopal, Indore, and Jabalpur with specialty, emergency, and budget filters.",
      },
      compare: {
        title: "Compare Hospitals",
        desc: "Side-by-side comparison of cost, facilities, and ratings with clear recommendation reasoning.",
      },
      plan: {
        title: "My Health Plan",
        desc: "Save your treatment budget, consultation checklist, expenses, and follow-up reminders locally.",
      },
    },
    costPage: {
      badge: "ML-Powered Cost Predictor",
      title: "Intelligent Medical Cost Estimator",
      subtitle:
        "Trained on 3,000 synthetic Tier 2/3 clinical episodes using Gradient Boosted Trees for realistic cost ranges and transparent breakdowns.",
      formTitle: "Configure Treatment & Care Setting",
      treatmentLabel: "Treatment / Procedure (20 seeded)",
      treatmentSearchPlaceholder: "Search treatment or specialty...",
      noTreatmentMatch: "No matching treatment found",
      cityLabel: "City",
      hospitalTypeLabel: "Hospital Category",
      roomTypeLabel: "Room Category",
      ageBandLabel: "Patient Age Band (Optional)",
      stayDaysLabel: "Typical Stay",
      daysUnit: "days",
      outpatientLabel: "Daycare / OPD",
      estimateBtn: "Calculate ML Estimate",
      calculating: "Calculating...",
      estimatedRangeTitle: "Estimated Total Cost Range",
      mlEstimateLabel: "ML Prediction",
      formulaBaselineLabel: "Formula Baseline",
      confidenceTitle: "Prediction Confidence",
      supportPrefix: "Training support:",
      supportSuffix: "similar cases",
      confidenceLevels: {
        High: "High Confidence",
        Moderate: "Moderate Confidence",
        Low: "Low Confidence (Rare Combo)",
      },
      itemizedTitle: "Itemized Cost Breakdown",
      breakdownChartTitle: "Cost Share Visualization",
      componentCol: "Component",
      shareCol: "Share",
      amountCol: "Estimated Amount",
      breakdownLabels: {
        consultation: "Doctor Consultation",
        diagnostics: "Diagnostics & Labs",
        procedure: "Procedure / OT",
        medicines: "Medicines & Consumables",
        followUp: "Follow-up & Recovery",
      },
      hiddenCostsTitle: "Possible Extra / Out-of-Pocket Costs",
      hiddenCostsSub:
        "Plan ahead for variable expenses that commonly arise during care.",
      probabilityLabel: "Likelihood",
      xaiTitle: "Why This Estimate? (Explainable AI)",
      xaiSub:
        "Global feature importances from our 120-tree Gradient Boosting model showing what drives medical pricing.",
      featureLabels: {
        stay_days: "Length of Hospital Stay",
        treatment_id: "Treatment / Procedure Complexity",
        hospital_type: "Hospital Category (Govt / Trust / Private)",
        room_type: "Room & Ward Selection",
        city: "City Cost Index",
        patient_age_band: "Patient Age Group",
        city_tier: "City Tier",
      },
      cityCompareTitle: "Compare Cost Across Cities",
      cityCompareSub:
        "Same treatment & hospital settings across Bhopal, Indore, and Jabalpur.",
      savePlanBtn: "Save to My Plan",
      savedStubNotice:
        "Saved to draft preview — full My Plan persistence will connect in the next milestone.",
      findHospitalsBtn: "Find Hospitals for This",
      sourceNote: "Indicative estimate from a synthetic dataset. Not a quote.",
      hospitalTypes: {
        government: "Government",
        trust: "Trust / Charitable",
        private: "Private",
      },
      roomTypes: {
        general: "General Ward",
        "semi-private": "Semi-Private",
        private: "Private Room",
      },
      cities: {
        Bhopal: "Bhopal",
        Indore: "Indore",
        Jabalpur: "Jabalpur",
      },
    },
    hospitalsPage: {
      title: "Hospital & Emergency Discovery",
      subtitle:
        "Discover 30 hospitals across Bhopal, Indore, and Jabalpur with live distance, treatment cost estimates, and map pins.",
      emergencyToggleOn: "Emergency Mode: ON",
      emergencyToggleOff: "Emergency Mode",
      emergencyBannerTitle: "Emergency Care Active — Nearest 24x7 Hospitals",
      call108: "Call 108 (Ambulance)",
      call112: "112 (Emergency)",
      firstAidReminder:
        "Stay calm. Do not drive yourself if chest pain or severe bleeding.",
      topEmergencyHeading: "Top 3 Nearest 24x7 Emergency Hospitals",
      allEmergencyHeading: "Other Emergency-Ready Hospitals",
      useMyLocation: "Use my location",
      locating: "Locating...",
      gpsActivePrefix: "Using GPS location",
      gpsDeniedFallback:
        "Location permission denied or unavailable. Showing city centre:",
      cityCenterLabel: "City Centre",
      youLabel: "Location Reference",
      treatmentActiveLabel: "Filtered for treatment:",
      clearTreatment: "Clear",
      filtersBtn: "Filters",
      filtersTitle: "Filter Hospitals",
      applyFiltersBtn: "Show Results",
      resetFilters: "Reset filters",
      searchPlaceholder: "Search hospital name or specialty...",
      sortLabel: "Sort by",
      sortOptions: {
        nearest: "Nearest",
        cheapest: "Cheapest",
        rating: "Highest Rated",
      },
      specialtyLabel: "Specialties",
      hospitalTypeLabel: "Hospital Type",
      allTypes: "All",
      maxDistanceLabel: "Max Distance",
      anyDistance: "Any",
      maxCostLabel: "Max Estimated Cost",
      anyCost: "Any",
      emergencyOnlyLabel: "24x7 Emergency Available Only",
      minRatingLabel: "Minimum Rating",
      facilitiesLabel: "Facilities",
      resultsCountSuffix: "hospitals found",
      kmAway: "km away",
      estCost: "Est. Cost",
      bedsLabel: "beds",
      emergencyBadge: "24x7 Emergency",
      callBtn: "Call",
      directionsBtn: "Directions",
      addToCompare: "Add to compare",
      addedToCompare: "Added to compare",
      compareLimitNote: "Max 3 hospitals",
      compareBarLabel: "Compare",
      compareClear: "Clear",
      emptyTitle: "No hospitals match your current filters",
      emptyDesc:
        "Try widening the distance or cost slider, or clear some specialty/facility filters.",
      types: {
        government: "Government",
        trust: "Trust",
        private: "Private",
      },
    },
    footerNote:
      "SehatSaarthi uses synthetic, indicative data for Tier 2/3 healthcare navigation. No login required.",
  },
  hi: {
    brandName: "सेहतसारथी",
    tagline: "सही अस्पताल। सही खर्च। कोई उलझन नहीं।",
    subtitle:
      "टियर 2 और टियर 3 भारत के लिए AI-आधारित स्वास्थ्य नेविगेशन, पारदर्शी खर्च अनुमान और अस्पताल खोज मंच।",
    disclaimer: "केवल सांकेतिक जानकारी। यह चिकित्सकीय निदान नहीं है।",
    emergencyBtn: "आपातकाल – 108 पर कॉल करें",
    emergencySub: "24x7 राष्ट्रीय एम्बुलेंस एवं आपातकालीन सेवा",
    startAssistantBtn: "लक्षण नेविगेशन शुरू करें",
    exploreHospitalsBtn: "अस्पताल खोजें",
    nav: {
      home: "होम",
      assistant: "सहायक",
      cost: "खर्च",
      hospitals: "अस्पताल",
      compare: "तुलना",
      plan: "मेरा प्लान",
    },
    stats: {
      hospitals: "30 सूचीबद्ध अस्पताल",
      cities: "भोपाल · इंदौर · जबलपुर",
      treatments: "20 उपचार एवं पैकेज",
      transparent: "पारदर्शी खर्च सीमा",
    },
    modulesHeading: "कदम-दर-कदम सही इलाज चुनें",
    modulesSubheading:
      "लक्षण समझने, उचित खर्च जांचने और सही अस्पताल चुनने के सभी टूल एक जगह।",
    openModule: "खोलें",
    comingSoonBadge: "जल्द आ रहा है",
    comingSoonDesc:
      "यह मॉड्यूल तैयार है और अगले चरण में इसकी पूरी सुविधाएं जोड़ी जाएंगी।",
    backHome: "होम पर लौटें",
    features: {
      assistant: {
        title: "AI स्वास्थ्य सहायक",
        desc: "सही विशेषज्ञ, तात्कालिकता और अगले कदम जानने के लिए हिंदी या अंग्रेज़ी में लक्षण बताएं।",
      },
      cost: {
        title: "खर्च अनुमानक",
        desc: "शहर, अस्पताल श्रेणी और रूम के अनुसार जांच, प्रक्रिया व दवाइयों का विस्तृत खर्च देखें।",
      },
      hospitals: {
        title: "अस्पताल खोजें",
        desc: "भोपाल, इंदौर और जबलपुर में विशेषज्ञता, आपातकाल और बजट के अनुसार अस्पताल खोजें।",
      },
      compare: {
        title: "अस्पताल तुलना",
        desc: "लागत, सुविधाओं और रेटिंग की तुलना करें और स्पष्ट सिफारिश कारण जानें।",
      },
      plan: {
        title: "मेरा हेल्थ प्लान",
        desc: "अपना इलाज बजट, जांच चेकलिस्ट, खर्च और फॉलो-अप रिमाइंडर सुरक्षित रखें।",
      },
    },
    costPage: {
      badge: "ML-आधारित खर्च अनुमानक",
      title: "बुद्धिमान चिकित्सा खर्च अनुमानक",
      subtitle:
        "3,000 सिंथेटिक टियर 2/3 डेटा मामलों पर प्रशिक्षित ग्रेडिएंट बूस्टेड ट्री मॉडल द्वारा यथार्थवादी खर्च सीमा और विवरण।",
      formTitle: "उपचार और अस्पताल श्रेणी चुनें",
      treatmentLabel: "उपचार / प्रक्रिया (20 उपलब्ध)",
      treatmentSearchPlaceholder: "उपचार या विशेषज्ञता खोजें...",
      noTreatmentMatch: "कोई मिलता उपचार नहीं मिला",
      cityLabel: "शहर",
      hospitalTypeLabel: "अस्पताल श्रेणी",
      roomTypeLabel: "रूम श्रेणी",
      ageBandLabel: "रोगी की आयु वर्ग (वैकल्पिक)",
      stayDaysLabel: "अनुमानित भर्ती",
      daysUnit: "दिन",
      outpatientLabel: "ओपीडी / डेकेयर",
      estimateBtn: "ML खर्च गणना करें",
      calculating: "गणना हो रही है...",
      estimatedRangeTitle: "अनुमानित कुल खर्च सीमा",
      mlEstimateLabel: "ML अनुमान",
      formulaBaselineLabel: "फॉर्मूला आधार",
      confidenceTitle: "अनुमान विश्वास स्तर",
      supportPrefix: "डेटा आधार:",
      supportSuffix: "समान मामले",
      confidenceLevels: {
        High: "उच्च विश्वास",
        Moderate: "मध्यम विश्वास",
        Low: "कम विश्वास (दुर्लभ संयोजन)",
      },
      itemizedTitle: "मद-वार खर्च विवरण",
      breakdownChartTitle: "खर्च विभाजन चार्ट",
      componentCol: "मद",
      shareCol: "हिस्सा",
      amountCol: "अनुमानित राशि",
      breakdownLabels: {
        consultation: "डॉक्टर परामर्श",
        diagnostics: "जांच व लैब टेस्ट",
        procedure: "प्रक्रिया / ऑपरेशन",
        medicines: "दवाइयां व सामग्री",
        followUp: "फॉलो-अप व देखभाल",
      },
      hiddenCostsTitle: "संभावित अतिरिक्त खर्च",
      hiddenCostsSub:
        "इलाज के दौरान आने वाले संभावित अतिरिक्त खर्च के लिए पहले से तैयार रहें।",
      probabilityLabel: "संभावना",
      xaiTitle: "यह अनुमान क्यों? (व्याख्यात्मक AI)",
      xaiSub:
        "हमारे 120-ट्री ग्रेडिएंट बूस्टिंग मॉडल से प्रमुख कारकों का प्रभाव।",
      featureLabels: {
        stay_days: "अस्पताल में भर्ती के दिन",
        treatment_id: "उपचार / प्रक्रिया की जटिलता",
        hospital_type: "अस्पताल श्रेणी (सरकारी / ट्रस्ट / निजी)",
        room_type: "रूम व वार्ड चयन",
        city: "शहर लागत सूचकांक",
        patient_age_band: "रोगी आयु वर्ग",
        city_tier: "शहर श्रेणी",
      },
      cityCompareTitle: "शहरों के बीच खर्च तुलना",
      cityCompareSub:
        "भोपाल, इंदौर और जबलपुर में समान उपचार और श्रेणी का तुलनात्मक खर्च।",
      savePlanBtn: "मेरे प्लान में सहेजें",
      savedStubNotice:
        "ड्राफ्ट में सहेजा गया — 'मेरा प्लान' पेज से पूर्ण जुड़ाव अगले चरण में जोड़ा जाएगा।",
      findHospitalsBtn: "इसके लिए अस्पताल खोजें",
      sourceNote: "सिंथेटिक डेटासेट पर आधारित सांकेतिक अनुमान। यह कोटेशन नहीं है।",
      hospitalTypes: {
        government: "सरकारी",
        trust: "ट्रस्ट / धर्मार्थ",
        private: "निजी",
      },
      roomTypes: {
        general: "जनरल वार्ड",
        "semi-private": "सेमी-प्राइवेट",
        private: "प्राइवेट रूम",
      },
      cities: {
        Bhopal: "भोपाल",
        Indore: "इंदौर",
        Jabalpur: "जबलपुर",
      },
    },
    hospitalsPage: {
      title: "अस्पताल और आपातकाल खोज",
      subtitle:
        "भोपाल, इंदौर और जबलपुर के 30 अस्पतालों को दूरी, अनुमानित इलाज खर्च और मानचित्र पिन के साथ खोजें।",
      emergencyToggleOn: "आपातकाल मोड: चालू",
      emergencyToggleOff: "आपातकाल मोड",
      emergencyBannerTitle: "आपातकालीन सेवा सक्रिय — सबसे नज़दीकी 24x7 अस्पताल",
      call108: "108 पर कॉल करें (एम्बुलेंस)",
      call112: "112 (आपातकाल)",
      firstAidReminder:
        "शांत रहें। सीने में दर्द या अधिक रक्तस्राव होने पर स्वयं गाड़ी न चलाएं।",
      topEmergencyHeading: "शीर्ष 3 सबसे नज़दीकी 24x7 आपातकालीन अस्पताल",
      allEmergencyHeading: "अन्य आपातकाल-सक्षम अस्पताल",
      useMyLocation: "मेरा स्थान उपयोग करें",
      locating: "स्थान खोजा जा रहा है...",
      gpsActivePrefix: "GPS स्थान सक्रिय",
      gpsDeniedFallback:
        "स्थान अनुमति अस्वीकृत या अनुपलब्ध। शहर केंद्र दिखाया जा रहा है:",
      cityCenterLabel: "शहर केंद्र",
      youLabel: "स्थान संदर्भ",
      treatmentActiveLabel: "उपचार के अनुसार फ़िल्टर:",
      clearTreatment: "हटाएं",
      filtersBtn: "फ़िल्टर",
      filtersTitle: "अस्पताल फ़िल्टर करें",
      applyFiltersBtn: "परिणाम देखें",
      resetFilters: "फ़िल्टर रीसेट करें",
      searchPlaceholder: "अस्पताल या विशेषज्ञता खोजें...",
      sortLabel: "क्रमबद्ध करें",
      sortOptions: {
        nearest: "सबसे नज़दीकी",
        cheapest: "सबसे किफ़ायती",
        rating: "सर्वोच्च रेटिंग",
      },
      specialtyLabel: "विशेषज्ञता",
      hospitalTypeLabel: "अस्पताल श्रेणी",
      allTypes: "सभी",
      maxDistanceLabel: "अधिकतम दूरी",
      anyDistance: "कोई भी",
      maxCostLabel: "अधिकतम अनुमानित खर्च",
      anyCost: "कोई भी",
      emergencyOnlyLabel: "केवल 24x7 आपातकाल उपलब्ध",
      minRatingLabel: "न्यूनतम रेटिंग",
      facilitiesLabel: "सुविधाएं",
      resultsCountSuffix: "अस्पताल मिले",
      kmAway: "किमी दूर",
      estCost: "अनुमानित खर्च",
      bedsLabel: "बेड",
      emergencyBadge: "24x7 आपातकाल",
      callBtn: "कॉल करें",
      directionsBtn: "दिशा-निर्देश",
      addToCompare: "तुलना में जोड़ें",
      addedToCompare: "तुलना में जुड़ा",
      compareLimitNote: "अधिकतम 3 अस्पताल",
      compareBarLabel: "तुलना करें",
      compareClear: "साफ़ करें",
      emptyTitle: "आपकी शर्तों से मेल खाने वाला कोई अस्पताल नहीं मिला",
      emptyDesc:
        "दूरी या खर्च सीमा बढ़ाएं, या कुछ विशेषज्ञता व सुविधा फ़िल्टर हटाएं।",
      types: {
        government: "सरकारी",
        trust: "ट्रस्ट",
        private: "निजी",
      },
    },
    footerNote:
      "सेहतसारथी टियर 2/3 स्वास्थ्य मार्गदर्शन के लिए सांकेतिक डेटा का उपयोग करता है। लॉगिन आवश्यक नहीं।",
  },
} as const;

export type Dictionary = (typeof dictionaries)[Lang];

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: Dictionary;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(
  undefined
);

/**
 * Provides EN / Hindi language state persisted in localStorage.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "hi") {
        setLangState(saved);
      }
    } catch {
      // Ignore storage access failures in restricted environments
    }
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access failures
    }
  };

  const toggleLang = () => {
    setLang(lang === "en" ? "hi" : "en");
  };

  return React.createElement(
    LanguageContext.Provider,
    {
      value: {
        lang,
        setLang,
        toggleLang,
        t: dictionaries[lang],
      },
    },
    children
  );
}

/**
 * Hook to access current language ('en' | 'hi'), toggle, and translations.
 */
export function useLang(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLang must be used inside a LanguageProvider");
  }
  return ctx;
}
