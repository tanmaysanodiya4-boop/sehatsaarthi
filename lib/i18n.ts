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
    comparePage: {
      title: "Hospital Comparison & Decision Support",
      subtitle:
        "Compare 2–3 hospitals side-by-side with live preference weighting, ML cost estimates, and transparent rationale.",
      noteBanner:
        "Recommendation is based on indicative synthetic data. Please consult a doctor.",
      emptyTitle: "Select at least 2 hospitals to compare",
      emptyDesc:
        "Pick 2 or 3 hospitals from Hospital Discovery to see side-by-side costs, required facilities, and personalized rankings.",
      goToHospitalsBtn: "Browse Hospitals",
      configTitle: "Comparison Context",
      slidersTitle: "Your Priorities (Live Ranking)",
      sliders: {
        lowCost: "Low Cost",
        nearby: "Nearby Distance",
        quality: "Quality & Rating",
        facilities: "Facilities & Emergency",
      },
      recommendationTitle: "Our Recommendation",
      scoreLabel: "Match Score",
      whyRecommended: "Why recommended",
      tradeOffLabel: "Trade-off",
      saveToPlanBtn: "Save to my plan",
      savedToPlanNotice: "Saved to pending plan (sehat_pending_plan).",
      badges: {
        bestValue: "Best value",
        lowestCost: "Lowest cost",
        nearest: "Nearest",
      },
      charts: {
        costBarTitle: "Estimated Cost Comparison",
        radarTitle: "Normalized Criteria Profile (0–100)",
        axes: {
          cost: "Cost",
          distance: "Distance",
          rating: "Rating",
          facilities: "Facilities",
          emergency: "Emergency",
          specialty: "Specialty",
        },
      },
      tableTitle: "Side-by-Side Comparison",
      swipeHint: "Swipe horizontally to compare cards",
      rows: {
        costRange: "Estimated Cost Range",
        mlPoint: "ML Estimate",
        itemized: "Itemized Breakdown",
        distance: "Distance",
        rating: "Rating",
        specialties: "Specialties",
        requiredFacilities: "Required Facilities",
        emergency: "24x7 Emergency",
        actions: "Actions",
      },
      yesLabel: "Available",
      noLabel: "Not listed",
      removeHospital: "Remove",
      addMoreHospitals: "Change hospitals",
    },
    assistantPage: {
      title: "AI Healthcare Navigator",
      subtitle:
        "Describe your symptoms or care question in English, Hindi, or Hinglish to get specialty guidance, urgency, and next steps.",
      disclaimer:
        "Guidance only. Not a diagnosis. In an emergency call 108.",
      clearChat: "Clear chat",
      welcomeMsg:
        "Namaste! Tell me what symptoms you or a family member are experiencing, or ask about treatment costs. I will suggest the right medical specialty and next steps.",
      chips: [
        "I have fever and body ache",
        "Knee pain while walking",
        "How much does a cataract surgery cost?",
        "seene mein dard aur pasina aa raha hai",
      ],
      inputPlaceholder: "Type symptoms in English, Hindi, or Hinglish...",
      sendBtn: "Send",
      micStart: "Voice input",
      micListening: "Listening...",
      typing: "Analyzing symptoms...",
      urgencyLabels: {
        emergency: "Emergency — Seek Immediate Care",
        urgent: "Urgent — See Doctor Within 24h",
        routine: "Routine — OPD Consultation",
      },
      nextStepsLabel: "Recommended Next Steps",
      howMadeLabel: "How this answer was made",
      sourceLabels: {
        rules: "Rule-based",
        gemini: "Rules + Gemini",
      },
      whySuggestion: "Matched keywords",
      findSpecialtyPrefix: "Find",
      hospitalsSuffix: "hospitals",
      estimateCostBtn: "Estimate cost",
      emergencyCardTitle: "Immediate Emergency Action",
      call108Btn: "Call 108",
      call112Btn: "112",
      emergencyHospitalsBtn: "Find Nearest Emergency Hospitals",
      teleManasBtn: "Call Tele-MANAS 14416",
    },
    upcomingBanner: {
      title: "Upcoming Health Plan Reminders",
      today: "Today",
      tomorrow: "Tomorrow",
      overdue: "Overdue",
      openPlan: "Open My Plan",
    },
    planPage: {
      title: "My Personalized Health Plan",
      subtitle:
        "Plan consultations, track budgets and expenses, and manage follow-up reminders privately on your device.",
      footerDisclaimer:
        "Estimates are indicative. Your data never leaves your device.",
      pendingPromptTitle: "Create plan from your selection?",
      pendingCreateBtn: "Create Plan Now",
      pendingDismissBtn: "Dismiss",
      newPlanBtn: "Create New Plan",
      emptyTitle: "No health plans created yet",
      emptyDesc:
        "Create a treatment plan to auto-generate a care checklist, track expenses against your budget, and set calendar reminders.",
      plansListTitle: "Your Saved Plans",
      backToList: "All Plans",
      createFormTitle: "New Healthcare Plan",
      treatmentLabel: "Treatment",
      hospitalLabel: "Hospital (Optional)",
      anyHospital: "Not decided yet",
      cityLabel: "City",
      roomLabel: "Room Category",
      budgetLabel: "Target Budget (₹)",
      targetDateLabel: "Target Care Date",
      createBtn: "Create Health Plan",
      cancelBtn: "Cancel",
      deletePlanBtn: "Delete Plan",
      checklistTitle: "Care Checklist & Reminders",
      addChecklistPlaceholder: "Add custom checkpoint (e.g., Fasting blood sugar)...",
      addChecklistBtn: "Add Step",
      dueLabel: "Due",
      estLabel: "Est.",
      exportIcsPlan: "Download Plan Calendar (.ics)",
      exportIcsItem: ".ics",
      enableNotifsBtn: "Enable Browser Reminders",
      notifsEnabled: "Browser notifications enabled",
      notifsDenied: "Notifications blocked in browser settings",
      expensesTitle: "Expense Tracker & Budget",
      spentLabel: "Spent",
      budgetWord: "Budget",
      remainingLabel: "Remaining",
      overBudgetLabel: "Over budget by",
      addExpenseTitle: "Add Expense",
      amountLabel: "Amount (₹)",
      dateLabel: "Date",
      noteLabel: "Note (Optional)",
      addExpenseBtn: "Add Expense",
      expenseChartTitle: "Expenses by Category",
      noExpenses: "No expenses recorded yet.",
      categories: {
        consultation: "Consultation",
        diagnostics: "Diagnostics",
        procedure: "Procedure",
        medicines: "Medicines",
        travel: "Travel",
        other: "Other",
      },
      profileTitle: "Basic Health Profile (Local Vault)",
      consentText:
        "Stored only on this device; you can delete it anytime.",
      nameLabel: "Name (Optional)",
      ageBandLabel: "Age Band",
      conditionsLabel: "Known Conditions (Optional)",
      insuranceLabel: "Has Health Insurance / PM-JAY?",
      saveProfileBtn: "Save Profile Locally",
      profileSavedMsg: "Saved locally on this device.",
      deleteAllBtn: "Delete All My Data",
      deleteAllConfirm: "All local health plans, expenses, and profile data cleared.",
      printBtn: "Share / Download Summary",
      progressLabel: "Progress",
      completedWord: "done",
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
    comparePage: {
      title: "अस्पताल तुलना और निर्णय सहायता",
      subtitle:
        "अपनी प्राथमिकताओं के अनुसार 2–3 अस्पतालों की लागत, सुविधाओं और रैंकिंग की तुलना करें।",
      noteBanner:
        "अनुशंसा सांकेतिक सिंथेटिक डेटा पर आधारित है। कृपया डॉक्टर से परामर्श लें।",
      emptyTitle: "तुलना के लिए कम से कम 2 अस्पताल चुनें",
      emptyDesc:
        "लागत, आवश्यक सुविधाओं और रैंकिंग की तुलना देखने के लिए अस्पताल खोज पेज से 2 या 3 अस्पताल चुनें।",
      goToHospitalsBtn: "अस्पताल खोजें",
      configTitle: "तुलना सेटिंग्स",
      slidersTitle: "आपकी प्राथमिकताएं (लाइव रैंकिंग)",
      sliders: {
        lowCost: "कम खर्च",
        nearby: "कम दूरी",
        quality: "गुणवत्ता और रेटिंग",
        facilities: "सुविधाएं और आपातकाल",
      },
      recommendationTitle: "हमारी अनुशंसा",
      scoreLabel: "स्कोर",
      whyRecommended: "क्यों अनुशंसित है",
      tradeOffLabel: "मुख्य अंतर",
      saveToPlanBtn: "मेरे प्लान में सहेजें",
      savedToPlanNotice: "प्रारंभिक प्लान में सहेजा गया (sehat_pending_plan)।",
      badges: {
        bestValue: "सर्वोत्तम मूल्य",
        lowestCost: "सबसे कम खर्च",
        nearest: "सबसे नज़दीक",
      },
      charts: {
        costBarTitle: "अनुमानित खर्च तुलना",
        radarTitle: "मानकीकृत मापदंड प्रोफ़ाइल (0–100)",
        axes: {
          cost: "खर्च",
          distance: "दूरी",
          rating: "रेटिंग",
          facilities: "सुविधाएं",
          emergency: "आपातकाल",
          specialty: "विशेषज्ञता",
        },
      },
      tableTitle: "अस्पतालों की विस्तृत तुलना",
      swipeHint: "अन्य कार्ड देखने के लिए बाएँ/दाएँ स्वाइप करें",
      rows: {
        costRange: "अनुमानित खर्च सीमा",
        mlPoint: "ML अनुमान",
        itemized: "मद-वार विवरण",
        distance: "दूरी",
        rating: "रेटिंग",
        specialties: "विशेषज्ञता",
        requiredFacilities: "आवश्यक सुविधाएं",
        emergency: "24x7 आपातकाल",
        actions: "कार्रवाई",
      },
      yesLabel: "उपलब्ध",
      noLabel: "उपलब्ध नहीं",
      removeHospital: "हटाएं",
      addMoreHospitals: "अस्पताल बदलें",
    },
    assistantPage: {
      title: "AI स्वास्थ्य नेविगेटर",
      subtitle:
        "सही विशेषज्ञ, तात्कालिकता और अगले कदम जानने के लिए अपने लक्षण हिंदी, अंग्रेज़ी या हिंग्लिश में बताएं।",
      disclaimer:
        "केवल मार्गदर्शन। यह चिकित्सकीय निदान नहीं है। आपातकाल में 108 पर कॉल करें।",
      clearChat: "चैट साफ़ करें",
      welcomeMsg:
        "नमस्ते! बताएं आपको या परिवार के किसी सदस्य को क्या लक्षण हैं, या इलाज के खर्च के बारे में पूछें। मैं सही विशेषज्ञ और अगले कदम बताऊंगा।",
      chips: [
        "मुझे बुखार और शरीर में दर्द है",
        "चलते समय घुटने में दर्द होता है",
        "मोतियाबिंद ऑपरेशन का खर्च कितना आता है?",
        "सीने में दर्द और सांस फूल रही है",
      ],
      inputPlaceholder: "लक्षण हिंदी, अंग्रेज़ी या हिंग्लिश में लिखें...",
      sendBtn: "भेजें",
      micStart: "आवाज़ से लिखें",
      micListening: "सुन रहा है...",
      typing: "लक्षणों का विश्लेषण हो रहा है...",
      urgencyLabels: {
        emergency: "आपातकाल — तुरंत सहायता लें",
        urgent: "अत्यावश्यक — 24 घंटे में डॉक्टर से मिलें",
        routine: "सामान्य — ओपीडी परामर्श",
      },
      nextStepsLabel: "सुझाए गए अगले कदम",
      howMadeLabel: "यह उत्तर कैसे तैयार हुआ",
      sourceLabels: {
        rules: "नियम-आधारित",
        gemini: "नियम + Gemini",
      },
      whySuggestion: "मेल खाने वाले शब्द",
      findSpecialtyPrefix: "खोजें:",
      hospitalsSuffix: "अस्पताल",
      estimateCostBtn: "खर्च अनुमान देखें",
      emergencyCardTitle: "तत्काल आपातकालीन कार्रवाई",
      call108Btn: "108 पर कॉल करें",
      call112Btn: "112",
      emergencyHospitalsBtn: "नज़दीकी आपातकालीन अस्पताल देखें",
      teleManasBtn: "Tele-MANAS 14416 पर कॉल करें",
    },
    upcomingBanner: {
      title: "आगामी हेल्थ प्लान रिमाइंडर",
      today: "आज",
      tomorrow: "कल",
      overdue: "बकाया",
      openPlan: "मेरा प्लान खोलें",
    },
    planPage: {
      title: "मेरा व्यक्तिगत हेल्थ प्लान",
      subtitle:
        "अपनी जांच चेकलिस्ट, बजट, खर्च और फॉलो-अप रिमाइंडर पूरी तरह अपने डिवाइस पर सुरक्षित रखें।",
      footerDisclaimer:
        "अनुमान केवल सांकेतिक हैं। आपका डेटा आपके डिवाइस से बाहर नहीं जाता।",
      pendingPromptTitle: "क्या आपके चयन से हेल्थ प्लान बनाएं?",
      pendingCreateBtn: "अभी प्लान बनाएं",
      pendingDismissBtn: "हटाएं",
      newPlanBtn: "नया प्लान बनाएं",
      emptyTitle: "अभी कोई हेल्थ प्लान नहीं बना है",
      emptyDesc:
        "जांच चेकलिस्ट बनाने, बजट के अनुसार खर्च ट्रैक करने और कैलेंडर रिमाइंडर सेट करने के लिए एक प्लान बनाएं।",
      plansListTitle: "आपके सहेजे गए प्लान",
      backToList: "सभी प्लान",
      createFormTitle: "नया हेल्थकेयर प्लान",
      treatmentLabel: "उपचार",
      hospitalLabel: "अस्पताल (वैकल्पिक)",
      anyHospital: "अभी तय नहीं",
      cityLabel: "शहर",
      roomLabel: "रूम श्रेणी",
      budgetLabel: "लक्षित बजट (₹)",
      targetDateLabel: "लक्षित तारीख",
      createBtn: "हेल्थ प्लान बनाएं",
      cancelBtn: "रद्द करें",
      deletePlanBtn: "प्लान हटाएं",
      checklistTitle: "केयर चेकलिस्ट और रिमाइंडर",
      addChecklistPlaceholder: "नया चरण जोड़ें (जैसे खाली पेट शुगर जांच)...",
      addChecklistBtn: "जोड़ें",
      dueLabel: "तारीख",
      estLabel: "अनुमान",
      exportIcsPlan: "पूरा कैलेंडर डाउनलोड करें (.ics)",
      exportIcsItem: ".ics",
      enableNotifsBtn: "ब्राउज़र रिमाइंडर चालू करें",
      notifsEnabled: "ब्राउज़र नोटिफिकेशन चालू हैं",
      notifsDenied: "ब्राउज़र सेटिंग्स में नोटिफिकेशन बंद हैं",
      expensesTitle: "खर्च ट्रैकर और बजट",
      spentLabel: "खर्च हुआ",
      budgetWord: "बजट",
      remainingLabel: "शेष बजट",
      overBudgetLabel: "बजट से अधिक",
      addExpenseTitle: "खर्च जोड़ें",
      amountLabel: "राशि (₹)",
      dateLabel: "तारीख",
      noteLabel: "विवरण (वैकल्पिक)",
      addExpenseBtn: "खर्च जोड़ें",
      expenseChartTitle: "श्रेणी के अनुसार खर्च",
      noExpenses: "अभी कोई खर्च दर्ज नहीं है।",
      categories: {
        consultation: "परामर्श",
        diagnostics: "जांच",
        procedure: "प्रक्रिया",
        medicines: "दवाइयां",
        travel: "यात्रा",
        other: "अन्य",
      },
      profileTitle: "बुनियादी स्वास्थ्य प्रोफ़ाइल (लोकल वॉल्ट)",
      consentText:
        "केवल इस डिवाइस पर सहेजा जाता है; आप इसे कभी भी हटा सकते हैं।",
      nameLabel: "नाम (वैकल्पिक)",
      ageBandLabel: "आयु वर्ग",
      conditionsLabel: "पूर्व स्वास्थ्य स्थितियां (वैकल्पिक)",
      insuranceLabel: "क्या स्वास्थ्य बीमा / आयुष्मान कार्ड है?",
      saveProfileBtn: "प्रोफ़ाइल सहेजें",
      profileSavedMsg: "इस डिवाइस पर सहेजा गया।",
      deleteAllBtn: "मेरा सारा डेटा हटाएं",
      deleteAllConfirm: "सभी स्थानीय हेल्थ प्लान, खर्च और प्रोफ़ाइल डेटा हटा दिए गए हैं।",
      printBtn: "सारांश साझा / PDF डाउनलोड करें",
      progressLabel: "प्रगति",
      completedWord: "पूर्ण",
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
