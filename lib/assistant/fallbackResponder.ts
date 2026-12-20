import type { ConversationSafetyAnalysis } from "../symptomEngine";
import type { ConversationPlan } from "./conversationManager";
import type {
  AssistantFallbackReason,
  AssistantLang,
  ClarificationTopic,
  ExtractedFacts,
  StructuredAssistantResponse,
} from "./types";

function buildNaturalFollowUp(
  topic: ClarificationTopic,
  specialty: string,
  facts: ExtractedFacts,
  lang: AssistantLang
): { ack: string; question: string } {
  const symptoms = facts.symptoms;
  const hasAbdominal = symptoms.includes("abdominal_pain");
  const hasRightSide =
    facts.bodyLocations.includes("abdomen_right") ||
    facts.qualifiers.includes("right side");
  const hasLeftSide =
    facts.bodyLocations.includes("abdomen_left") ||
    facts.qualifiers.includes("left side");

  if (topic === "chief_complaint") {
    if (lang === "hi") {
      return {
        ack: "बिल्कुल, मैं सही डॉक्टर चुनने में आपकी मदद कर सकता हूँ।",
        question: "आपको या परिवार में किसी को मुख्य रूप से क्या तकलीफ या लक्षण हो रहे हैं?",
      };
    }
    if (lang === "hinglish") {
      return {
        ack: "Bilkul, main sahi doctor chunne mein aapki madad kar sakta hoon.",
        question: "Aapko ya parivar mein kisi ko kya health dikkat ya lakshan ho rahe hain?",
      };
    }
    return {
      ack: "I would be glad to help you find the right specialist.",
      question: "What symptoms or health concern are you or your family member experiencing right now?",
    };
  }

  if (topic === "body_location") {
    if (hasAbdominal) {
      if (lang === "hi") {
        return {
          ack: "अच्छा, पेट में दर्द हो रहा है।",
          question: "पेट में किस जगह दर्द महसूस हो रहा है — दाईं तरफ, बाईं तरफ, ऊपर या पूरे पेट में?",
        };
      }
      if (lang === "hinglish") {
        return {
          ack: "Achha, pet mein dard ho raha hai.",
          question: "Pet mein kis jagah dard ho raha hai — right side, left side, upar ya poore pet mein?",
        };
      }
      return {
        ack: "I hear you're having stomach pain.",
        question: "Which part of your stomach hurts most — right side, left side, upper, or lower area?",
      };
    }
    if (lang === "hi") {
      return {
        ack: "समझ गया।",
        question: "यह दर्द या तकलीफ शरीर के किस खास हिस्से में ज्यादा महसूस हो रही है?",
      };
    }
    if (lang === "hinglish") {
      return {
        ack: "Samajh gaya.",
        question: "Yeh dard ya takleef kis khaas jagah par zyada mehsoos ho rahi hai?",
      };
    }
    return {
      ack: "Got it.",
      question: "Where exactly is the discomfort centered?",
    };
  }

  if (topic === "duration") {
    if (hasAbdominal && hasRightSide) {
      if (lang === "hi") {
        return {
          ack: "समझ गया, पेट के दाहिनी तरफ दर्द है।",
          question: "यह दर्द कब से शुरू हुआ है, और क्या इसके साथ बुखार या उल्टी जैसा कुछ है?",
        };
      }
      if (lang === "hinglish") {
        return {
          ack: "Samajh gaya, pet ke right side mein dard hai.",
          question: "Yeh kab se ho raha hai, aur kya saath mein bukhar ya ulti jaisa bhi lag raha hai?",
        };
      }
      return {
        ack: "Got it—pain on the right side of your stomach.",
        question: "Since when has this been happening, and do you also have any fever or nausea?",
      };
    }
    if (hasAbdominal && hasLeftSide) {
      if (lang === "hi") {
        return {
          ack: "समझ गया, पेट के बाईं तरफ दर्द है।",
          question: "यह कब से हो रहा है, और क्या इसके साथ बुखार या गैस जैसा कुछ है?",
        };
      }
      if (lang === "hinglish") {
        return {
          ack: "Samajh gaya, pet ke left side mein dard hai.",
          question: "Yeh kab se ho raha hai, aur kya saath mein bukhar ya ulti jaisa bhi lag raha hai?",
        };
      }
      return {
        ack: "Got it—pain on the left side of your stomach.",
        question: "How long have you had this pain, and do you have any fever or nausea?",
      };
    }
    if (lang === "hi") {
      return {
        ack: "मैं आपकी बात समझ गया।",
        question: "यह तकलीफ कितने दिनों या घंटों से है — क्या यह अचानक शुरू हुई या धीरे-धीरे बढ़ी?",
      };
    }
    if (lang === "hinglish") {
      return {
        ack: "Samajh gaya.",
        question: "Yeh takleef kab se ho rahi hai — kya yeh achanak shuru hui ya dheere-dheere badhi?",
      };
    }
    return {
      ack: "I understand.",
      question: "How long have you noticed these symptoms, and did they start suddenly or gradually?",
    };
  }

  if (topic === "red_flag_check") {
    if (symptoms.includes("high_bp")) {
      if (lang === "hi") {
        return {
          ack: "ब्लड प्रेशर बढ़ा हुआ आना चिंता की बात हो सकती है।",
          question: "क्या अभी इसके साथ सीने में दर्द, तेज सिर दर्द, चक्कर या धुंधला दिखने जैसा कुछ है, और आपकी BP रीडिंग कितनी आई है?",
        };
      }
      if (lang === "hinglish") {
        return {
          ack: "BP high aana dhyan dene wali baat hai.",
          question: "Kya iske saath seene mein dard, tez sir dard, chakkar ya dhundhla dikhne jaisa kuch ho raha hai, aur BP reading kitni aayi hai?",
        };
      }
      return {
        ack: "High blood pressure is worth checking carefully.",
        question: "Are you also having chest discomfort, severe headache, dizziness, or blurred vision, and what reading did you get?",
      };
    }
    if (lang === "hi") {
      return {
        ack: "आपकी बात समझी।",
        question: "क्या इसके साथ तेज दर्द, चक्कर या लगातार उल्टी जैसे कोई गंभीर लक्षण भी हो रहे हैं?",
      };
    }
    if (lang === "hinglish") {
      return {
        ack: "Samajh gaya.",
        question: "Kya saath mein tez dard, chakkar ya lagatar ulti jaise koi gambhir lakshan bhi lag rahe hain?",
      };
    }
    return {
      ack: "Thanks for sharing that.",
      question: "Are you having any warning symptoms along with this, like severe pain, dizziness, or persistent vomiting?",
    };
  }

  if (topic === "severity") {
    if (symptoms.includes("headache")) {
      if (lang === "hi") {
        return {
          ack: facts.duration
            ? `सिर में ${facts.duration} से दर्द रहना परेशान कर सकता है।`
            : "सिर दर्द की बात समझी।",
          question: "यह दर्द हल्का है या काफी तेज, और क्या रोशनी से परेशानी या जी मिचलाना भी लग रहा है?",
        };
      }
      if (lang === "hinglish") {
        return {
          ack: facts.duration
            ? `Achha, sir mein ${facts.duration} se dard chal raha hai.`
            : "Samajh gaya, sir mein dard ho raha hai.",
          question: "Yeh dard halka hai ya kaafi tez, aur kya chakkar ya roshni se chubhan jaisa bhi lag raha hai?",
        };
      }
      return {
        ack: facts.duration
          ? `Having a headache ${facts.duration} can be really uncomfortable.`
          : "I understand you're dealing with a headache.",
        question: "Is the pain mild or quite strong, and do you notice any dizziness or sensitivity to light?",
      };
    }
    if (lang === "hi") {
      return {
        ack: "समझ गया।",
        question: "तकलीफ कितनी तेज है — क्या यह हल्की है या रोज़मर्रा के काम और नींद में बाधा डाल रही है?",
      };
    }
    if (lang === "hinglish") {
      return {
        ack: "Samajh gaya.",
        question: "Yeh takleef halki hai ya itni tez hai ki roz ke kaam, chalne ya aaram karne mein dikkat aa rahi hai?",
      };
    }
    return {
      ack: "Got it.",
      question: "How intense is it right now—mild, moderate, or strong enough to affect daily movement or sleep?",
    };
  }

  if (topic === "associated_symptoms") {
    if (specialty === "Neurology") {
      if (lang === "hi") {
        return {
          ack: "समझ गया।",
          question: "क्या इसके साथ चक्कर, जी मिचलाना या दिखने में धुंधलापन भी महसूस हो रहा है?",
        };
      }
      if (lang === "hinglish") {
        return {
          ack: "Samajh gaya.",
          question: "Kya iske saath chakkar, ulti ka mann ya dekhne mein dhundhlapan bhi lag raha hai?",
        };
      }
      return {
        ack: "I see.",
        question: "Are you also experiencing dizziness, nausea, or any blurred vision?",
      };
    }
    if (lang === "hi") {
      return {
        ack: "समझ गया।",
        question: "क्या इसके साथ बुखार, उल्टी या ज़्यादा कमजोरी जैसा कोई और लक्षण भी है?",
      };
    }
    if (lang === "hinglish") {
      return {
        ack: "Samajh gaya.",
        question: "Kya iske saath bukhar, ulti ya bahut kamzori jaisa koi aur lakshan bhi mehsoos ho raha hai?",
      };
    }
    return {
      ack: "Got it.",
      question: "Do you notice any other symptoms alongside this, such as fever, nausea, or unusual tiredness?",
    };
  }

  if (lang === "hi") {
    return {
      ack: "समझ गया।",
      question: "यह लक्षण किस उम्र के व्यक्ति को हैं, और क्या पहले से शुगर या BP जैसी कोई समस्या है?",
    };
  }
  if (lang === "hinglish") {
    return {
      ack: "Samajh gaya.",
      question: "Yeh lakshan kis umar ke vyakti ko hain, aur kya pehle se BP ya sugar jaisi koi bimari hai?",
    };
  }
  return {
    ack: "Got it.",
    question: "May I ask the patient's approximate age and whether there is any history of diabetes or blood pressure?",
  };
}

function buildNaturalGuidanceSummary(plan: ConversationPlan, lang: AssistantLang): string {
  const facts = plan.updatedState.facts;
  const parts: string[] = [];

  if (facts.symptoms.includes("abdominal_pain")) {
    const sideEn = facts.bodyLocations.includes("abdomen_right")
      ? "right-sided stomach pain"
      : facts.bodyLocations.includes("abdomen_left")
      ? "left-sided stomach pain"
      : "stomach pain";
    const sideHi = facts.bodyLocations.includes("abdomen_right")
      ? "पेट के दाहिनी तरफ दर्द"
      : facts.bodyLocations.includes("abdomen_left")
      ? "पेट के बाईं तरफ दर्द"
      : "पेट में दर्द";
    const sideHinglish = facts.bodyLocations.includes("abdomen_right")
      ? "pet ke right side mein dard"
      : facts.bodyLocations.includes("abdomen_left")
      ? "pet ke left side mein dard"
      : "pet mein dard";
    parts.push(lang === "hi" ? sideHi : lang === "hinglish" ? sideHinglish : sideEn);
  }

  if (facts.symptoms.includes("fever")) {
    parts.push(lang === "hi" ? "बुखार" : lang === "hinglish" ? "bukhar" : "fever");
  }

  if (parts.length > 0 && facts.duration) {
    if (lang === "hi") {
      const durText = /(?:से|पहले)$/.test(facts.duration.trim())
        ? facts.duration.trim()
        : `${facts.duration.trim()} से`;
      return `आपने बताया कि ${durText} ${parts.join(" और ")} है।`;
    }
    if (lang === "hinglish") {
      const durText = /\b(?:se|ago|since)\b$/i.test(facts.duration.trim())
        ? facts.duration.trim()
        : `${facts.duration.trim()} se`;
      return `Samajh gaya — ${durText} ${parts.join(" aur ")} ho raha hai.`;
    }
    return `To recap, you have had ${parts.join(" and ")} ${facts.duration}.`;
  }

  const firstSummary = plan.reportedSummary[0];
  if (!firstSummary) return "";
  if (lang === "hi") return `आपकी बताई जानकारी को ध्यान में रखते हुए,`;
  if (lang === "hinglish") return `Aapne jo lakshan bataye hain unke hisaab se,`;
  return `Based on what you shared,`;
}

/**
 * Natural, intent-first deterministic rule responder.
 * Produces warm conversational replies across greetings, emotional stress, slang checks,
 * general health questions, cost/hospital navigation, adaptive follow-ups, and emergencies.
 */
export function buildRuleFallbackResponse(params: {
  safety: ConversationSafetyAnalysis;
  plan: ConversationPlan;
  fallbackReason?: AssistantFallbackReason;
}): StructuredAssistantResponse {
  const { safety, plan, fallbackReason = "no_api_key" } = params;
  const lang = plan.updatedState.preferredReplyLang;
  const specialty = plan.updatedState.lastSuggestedSpecialty ?? safety.primarySpecialty;

  // 1. Self-harm crisis
  if (safety.isSelfHarm && safety.compassionateMessage) {
    return {
      reply: safety.compassionateMessage,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: "self_harm_bypass",
      showClinicalCards: true,
      reportedSummary: plan.reportedSummary,
      unknownsAndAssumptions: plan.unknownsAndAssumptions,
      specialty,
      specialtyReasoning: plan.specialtyReasoning,
      urgency: "emergency",
      nextSteps: safety.nextSteps,
      redFlags: safety.redFlags,
      source: "rules",
      fallbackReason: "self_harm_bypass",
      matchedKeywords: safety.matchedKeywords,
      isSelfHarm: true,
      state: plan.updatedState,
    };
  }

  // 2. Emergency bypass (never delayed by conversational follow-ups)
  if (safety.urgency === "emergency") {
    const emergencyReply =
      lang === "hi"
        ? `यह लक्षण तुरंत ध्यान देने वाले हैं (${safety.redFlags[0] ?? "आपातकालीन संकेत"})। कृपया देर किए बिना 108 या 112 पर कॉल करें और नज़दीकी 24x7 आपातकालीन अस्पताल (${specialty} सुविधा) पहुंचें। खुद गाड़ी न चलाएं।`
        : lang === "hinglish"
        ? `Yeh lakshan turant emergency care maangte hain (${safety.redFlags[0] ?? "gambhir sanket"}). Kripya bina deri 108 ya 112 par call karein aur nazdeeki 24x7 emergency hospital (${specialty} facility) jayein. Khud gaadi bilkul na chalayein.`
        : `These symptoms need urgent emergency care (${safety.redFlags[0] ?? "warning signs"}). Please call 108 or 112 right away and go to the nearest 24x7 emergency hospital equipped for ${specialty}. Do not drive yourself.`;

    return {
      reply: emergencyReply,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: "emergency_bypass",
      showClinicalCards: true,
      reportedSummary: plan.reportedSummary,
      unknownsAndAssumptions: plan.unknownsAndAssumptions,
      specialty,
      specialtyReasoning: plan.specialtyReasoning,
      urgency: "emergency",
      nextSteps: safety.nextSteps,
      redFlags: safety.redFlags,
      source: "rules",
      fallbackReason: "emergency_bypass",
      matchedKeywords: safety.matchedKeywords,
      suggestedTreatmentId: safety.suggestedTreatmentId,
      relatedCondition: plan.relatedCondition,
      isSelfHarm: false,
      state: plan.updatedState,
    };
  }

  // 3. Casual greeting
  if (plan.intent === "casual_greeting") {
    const reply =
      lang === "hi"
        ? "नमस्ते! मैं बिल्कुल ठीक हूँ, पूछने के लिए धन्यवाद। बताइए—किसी स्वास्थ्य समस्या, सही डॉक्टर या इलाज के खर्च में मैं आपकी क्या मदद कर सकता हूँ?"
        : lang === "hinglish"
        ? "Namaste! Main bilkul theek hoon, poochhne ke liye shukriya. Bataiye—kisi health dikkat, sahi doctor, ya hospital kharch ke baare mein madad chahiye?"
        : "Hey! I'm doing well, thanks for asking. I'm SehatSaarthi—here whenever you want to talk through symptoms, understand care options, or check hospitals and treatment costs. How can I help you today?";

    return {
      reply,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: "conversational_reply",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialty: "General Medicine",
      specialtyReasoning: "",
      urgency: "routine",
      nextSteps: [],
      source: "rules",
      fallbackReason,
      matchedKeywords: [],
      isSelfHarm: false,
      state: plan.updatedState,
    };
  }

  // 4. Emotional stress expression
  if (plan.intent === "emotional_expression") {
    const question =
      lang === "hi"
        ? "क्या आप बताना चाहेंगे कि किस बात से इतनी परेशानी हो रही है — कोई स्वास्थ्य चिंता या कुछ और?"
        : lang === "hinglish"
        ? "Kya aap batana chahenge ki kis baat ko lekar itna pareshan hain — koi health chinta ya koi aur baat?"
        : "Would you like to share what's weighing on you—is it a health worry or something else going on?";

    const reply =
      lang === "hi"
        ? `मैं समझ सकता हूँ, जब मन पर बहुत तनाव होता है तो सब कुछ भारी लगने लगता है। ${question}`
        : lang === "hinglish"
        ? `Samajh sakta hoon, jab tension zyada hoti hai to bahut bhaari lagta hai. ${question}`
        : `It sounds like you're dealing with a lot of stress right now. ${question}`;

    return {
      reply,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: "empathy_check",
      showClinicalCards: false,
      followUpQuestion: question,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialty: "General Medicine",
      specialtyReasoning: "",
      urgency: "routine",
      nextSteps: [],
      source: "rules",
      fallbackReason,
      matchedKeywords: safety.matchedKeywords,
      isSelfHarm: false,
      state: plan.updatedState,
    };
  }

  // 5. Slang / exhaustion idiom check ("I am dead yaar")
  if (plan.intent === "slang_or_idiom_check") {
    const question =
      lang === "hi"
        ? "क्या बस काम की बहुत थकान या मज़ाक है, या सच में तबीयत खराब लग रही है?"
        : lang === "hinglish"
        ? "Bas kaam ki thakan ya mazaak hai na, ya sach mein kuch bura ya tabiyat kharab lag rahi hai?"
        : "Are you just exhausted from a long day, or is something genuinely making you feel unwell?";

    const reply =
      lang === "hi"
        ? `लगता है आज थकान कुछ ज़्यादा ही हो गई है! ${question}`
        : lang === "hinglish"
        ? `Lagta hai aaj thakan kuch zyada hi ho gayi hai! ${question}`
        : `Sounds like you're completely worn out! ${question} If anything feels wrong physically or emotionally, I'm right here to listen and help.`;

    return {
      reply,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: "empathy_check",
      showClinicalCards: false,
      followUpQuestion: question,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialty: "General Medicine",
      specialtyReasoning: "",
      urgency: "routine",
      nextSteps: [],
      source: "rules",
      fallbackReason,
      matchedKeywords: safety.matchedKeywords,
      isSelfHarm: false,
      state: plan.updatedState,
    };
  }

  // 6. General Health Question (answered directly using curated /lib/data.ts)
  if (plan.intent === "general_health_question") {
    const brief = plan.conditionBrief;
    let reply: string;

    if (brief) {
      const summary = lang === "hi" ? brief.summary.hi : brief.summary.en;
      const causes =
        lang === "hi"
          ? brief.causesTop.hi.join(", ")
          : brief.causesTop.en.join(", ");
      if (lang === "hi") {
        reply = `${brief.name.hi}: ${summary}${causes ? ` आम कारणों में ${causes} शामिल हो सकते हैं।` : ""} आमतौर पर इसके लिए ${brief.specialty} विशेषज्ञ मदद करते हैं। यदि आपको या घर में किसी को इसके लक्षण दिख रहे हैं तो बताएं, या नीचे दिए गए लिंक से विस्तार से पढ़ें।`;
      } else if (lang === "hinglish") {
        reply = `${brief.name.en} ke baare mein: ${brief.summary.en}${causes ? ` Aam kaaran mein ${causes} shaamil ho sakte hain.` : ""} Iske liye aksar ${brief.specialty} doctor salah dete hain. Agar aapko ya ghar mein kisi ko yeh lakshan lag rahe hain to bataiye, warna neeche guide aur cost option dekh sakte hain.`;
      } else {
        reply = `${brief.name.en}: ${summary}${causes ? ` Common contributing factors include ${causes.toLowerCase()}.` : ""} Specialists in ${brief.specialty} usually handle evaluation for this. Let me know if you or someone at home is experiencing these symptoms, or use the links below to explore further.`;
      }
    } else {
      reply =
        lang === "hi"
          ? "आप किस स्वास्थ्य विषय या स्थिति के बारे में जानना चाहते हैं? आप चाहें तो हेल्थ लाइब्रेरी में भी सरल भाषा में पढ़ सकते हैं।"
          : lang === "hinglish"
          ? "Aap kis health condition ya samasya ke baare mein jaanna chahte hain? Naam bataiye to main saral bhasha mein samjha sakta hoon."
          : "Could you tell me which health topic or condition you'd like explained? I'll share a simple overview right away.";
    }

    return {
      reply,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: "answer_general",
      showClinicalCards: Boolean(brief),
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialty: brief?.specialty ?? specialty,
      specialtyReasoning: plan.specialtyReasoning,
      urgency: "routine",
      nextSteps: brief ? safety.nextSteps : [],
      source: "rules",
      fallbackReason,
      matchedKeywords: safety.matchedKeywords,
      suggestedTreatmentId: brief?.treatmentId ?? safety.suggestedTreatmentId,
      relatedCondition: plan.relatedCondition,
      isSelfHarm: false,
      state: plan.updatedState,
    };
  }

  // 7. Adaptive single follow-up or ambiguity clarification
  if (
    (plan.assistantAction === "ask_followup" ||
      plan.assistantAction === "clarify_ambiguity") &&
    plan.nextQuestionTopic
  ) {
    const { ack, question } = buildNaturalFollowUp(
      plan.nextQuestionTopic,
      specialty,
      plan.updatedState.facts,
      lang
    );

    const urgentNote =
      safety.urgency === "urgent"
        ? lang === "hi"
          ? " साथ ही, इन लक्षणों को देखते हुए 24 घंटे के भीतर डॉक्टर से मिलना सुरक्षित रहेगा।"
          : lang === "hinglish"
          ? " Saath hi, in lakshanon ko dekhte hue 24 ghanton ke andar doctor ko dikhana behtar rahega."
          : " Because these symptoms need timely attention, planning to see a doctor within 24 hours is sensible."
        : "";

    const reply = `${ack} ${question}${urgentNote}`.trim();

    return {
      reply,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: plan.assistantAction,
      showClinicalCards: safety.urgency === "urgent",
      followUpQuestion: question,
      followUpTopic: plan.nextQuestionTopic,
      reportedSummary: plan.reportedSummary,
      unknownsAndAssumptions: plan.unknownsAndAssumptions,
      specialty,
      specialtyReasoning: plan.specialtyReasoning,
      urgency: safety.urgency,
      nextSteps: safety.urgency === "urgent" ? safety.nextSteps : [],
      redFlags: safety.redFlags,
      source: "rules",
      fallbackReason,
      matchedKeywords: safety.matchedKeywords,
      suggestedTreatmentId: safety.suggestedTreatmentId,
      relatedCondition: plan.relatedCondition,
      isSelfHarm: false,
      state: plan.updatedState,
    };
  }

  // 8. Cost / Hospital / Full Guidance response
  if (plan.intent === "cost_navigation") {
    const reply =
      lang === "hi"
        ? `इस उपचार या परामर्श के अनुमानित खर्च की जांच के लिए आप नीचे दिए गए "खर्च अनुमान देखें" बटन का उपयोग कर सकते हैं — वहां शहर, अस्पताल श्रेणी और कमरे के प्रकार के अनुसार सटीक अनुमान और PM-JAY बचत दिखती है। संबंधित विशेषज्ञ विभाग ${specialty} है।`
        : lang === "hinglish"
        ? `Iska estimated kharcha dekhne ke liye aap neeche "Estimate cost" par click kar sakte hain — wahan city, hospital type aur room ke hisaab se realistic range aur Asli Kharcha break-up mil jayega. Iske liye ${specialty} department ke hospitals check karein.`
        : `To check realistic pricing tailored to your city, hospital type, and room choice, open the Cost Estimator below. You can also explore ${specialty} hospitals nearby—exact hospital quotes should always be confirmed with the hospital directly.`;

    return {
      reply,
      replyLang: lang,
      intent: plan.intent,
      assistantAction: "give_guidance",
      showClinicalCards: true,
      reportedSummary: plan.reportedSummary,
      unknownsAndAssumptions: plan.unknownsAndAssumptions,
      specialty,
      specialtyReasoning: plan.specialtyReasoning,
      urgency: safety.urgency,
      nextSteps: safety.nextSteps,
      redFlags: safety.redFlags,
      source: "rules",
      fallbackReason,
      matchedKeywords: safety.matchedKeywords,
      suggestedTreatmentId: safety.suggestedTreatmentId,
      relatedCondition: plan.relatedCondition,
      isSelfHarm: false,
      state: plan.updatedState,
    };
  }

  const leadIn = buildNaturalGuidanceSummary(plan, lang);
  const urgencyAdvice =
    safety.urgency === "urgent"
      ? lang === "hi"
        ? "इन लक्षणों को देखते हुए 24 घंटे के भीतर डॉक्टर को दिखाना उचित रहेगा।"
        : lang === "hinglish"
        ? "In lakshanon ko dekhte hue agle 24 ghanton ke andar doctor ko dikhana sahi rahega."
        : "Given what you've described, consulting a doctor within 24 hours is a safe next step."
      : lang === "hi"
      ? "आप सामान्य ओपीडी परामर्श लेकर जांच करवा सकते हैं।"
      : lang === "hinglish"
      ? "Aap OPD appointment lekar iski jaanch kara sakte hain."
      : "Booking an OPD visit is a practical next step to have this checked.";

  const reply =
    lang === "hi"
      ? `${leadIn} ${plan.specialtyReasoning} इसलिए ${specialty} विभाग से परामर्श लेना सही रहेगा। ${urgencyAdvice} कृपया ध्यान दें कि यह नेविगेशन मार्गदर्शन है, चिकित्सकीय निदान नहीं।`
      : lang === "hinglish"
      ? `${leadIn} ${plan.specialtyReasoning} Isliye ${specialty} doctor ko dikhana sahi rahega. ${urgencyAdvice} Yeh sirf madad ke liye guidance hai, medical diagnosis nahi.`
      : `${leadIn} ${plan.specialtyReasoning} Consulting ${specialty} would be the right step. ${urgencyAdvice} This is navigation guidance only, not a medical diagnosis.`;

  return {
    reply: reply.trim(),
    replyLang: lang,
    intent: plan.intent,
    assistantAction: "give_guidance",
    showClinicalCards: true,
    reportedSummary: plan.reportedSummary,
    unknownsAndAssumptions: plan.unknownsAndAssumptions,
    specialty,
    specialtyReasoning: plan.specialtyReasoning,
    urgency: safety.urgency,
    nextSteps: safety.nextSteps,
    redFlags: safety.redFlags,
    source: "rules",
    fallbackReason,
    matchedKeywords: safety.matchedKeywords,
    suggestedTreatmentId: safety.suggestedTreatmentId,
    relatedCondition: plan.relatedCondition,
    isSelfHarm: false,
    state: plan.updatedState,
  };
}
