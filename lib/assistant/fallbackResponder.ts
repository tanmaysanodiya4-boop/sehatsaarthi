import type { ConversationSafetyAnalysis } from "../symptomEngine";
import type { ConversationPlan } from "./conversationManager";
import type {
  AssistantFallbackReason,
  AssistantLang,
  ClarificationTopic,
  StructuredAssistantResponse,
} from "./types";

function buildTargetedQuestion(
  topic: ClarificationTopic,
  specialty: string,
  symptoms: string[],
  lang: AssistantLang
): string {
  // Symptom-aware Hinglish / Hindi / English single follow-up questions
  if (topic === "chief_complaint") {
    if (lang === "hi") {
      return "कृपया बताएं कि मुख्य रूप से क्या तकलीफ हो रही है (जैसे बुखार, दर्द, चक्कर या सांस की दिक्कत) और यह शरीर के किस हिस्से में है?";
    }
    if (lang === "hinglish") {
      return "Kripya batayein ki aapko mukhya roop se kya takleef ho rahi hai (jaise bukhar, dard, chakkar ya koi purani dikkat) aur kis hisse mein hai?";
    }
    return "Could you share what main symptom or health concern you are experiencing and where it is located?";
  }

  if (topic === "red_flag_check") {
    if (symptoms.includes("high_bp")) {
      if (lang === "hi") {
        return "क्या अभी आपको सीने में दर्द, तेज सिर दर्द, चक्कर या धुंधला दिखने जैसा कोई लक्षण है, और आपकी BP रीडिंग लगभग कितनी आ रही है?";
      }
      if (lang === "hinglish") {
        return "Kya saath mein seene mein dard, tez sir dard, chakkar ya dhundhla dikhne jaisa kuch ho raha hai, aur BP reading kitni aayi hai?";
      }
      return "Are you also experiencing chest discomfort, severe headache, dizziness, or blurred vision, and what BP reading did you get?";
    }
    if (lang === "hi") {
      return "क्या इसके साथ कोई गंभीर लक्षण जैसे तेज दर्द, चक्कर, बेहोशी या लगातार उल्टी हो रही है?";
    }
    if (lang === "hinglish") {
      return "Kya iske saath koi tez dard, chakkar, ghabrahat ya lagatar ulti jaise lakshan bhi ho rahe hain?";
    }
    return "Are you having any warning symptoms alongside this, such as severe pain, dizziness, fever, or persistent vomiting?";
  }

  if (topic === "body_location") {
    if (lang === "hi") {
      return "यह दर्द या तकलीफ शरीर के किस खास हिस्से में महसूस हो रही है (जैसे ऊपर, नीचे, दाईं या बाईं तरफ)?";
    }
    if (lang === "hinglish") {
      return "Yeh dard ya takleef kis khaas jagah par zyada hai (jaise upar, neeche, right ya left side)?";
    }
    return "Where exactly is the discomfort centered (for example, upper, lower, left, or right side)?";
  }

  if (topic === "duration") {
    if (symptoms.includes("abdominal_pain")) {
      if (lang === "hi") {
        return "यह दर्द कब से शुरू हुआ है, और क्या इसके साथ बुखार, उल्टी या खाना खाने के बाद दर्द बढ़ने जैसा कुछ है?";
      }
      if (lang === "hinglish") {
        return "Yeh dard kab se shuru hua hai, aur kya saath mein bukhar ya ulti jaisa kuch bhi lag raha hai?";
      }
      return "When did this pain start, and do you also have fever, nausea, or vomiting?";
    }
    if (lang === "hi") {
      return "यह समस्या कितने दिनों या घंटों से चल रही है — क्या यह अचानक शुरू हुई या धीरे-धीरे बढ़ी?";
    }
    if (lang === "hinglish") {
      return "Yeh takleef kab se hai — kya yeh achanak shuru hui ya dheere-dheere badhi hai?";
    }
    return "How long have you had these symptoms, and did they start suddenly or gradually?";
  }

  if (topic === "severity") {
    if (lang === "hi") {
      return "तकलीफ कितनी तेज है — क्या यह हल्की है या रोज़मर्रा के काम (जैसे चलना, सोना या बात करना) में बाधा डाल रही है?";
    }
    if (lang === "hinglish") {
      return "Yeh takleef halki hai ya itni tez hai ki roz ke kaam, chalne ya aaram karne mein dikkat aa rahi hai?";
    }
    return "How intense is the discomfort right now—mild, moderate, or severe enough to disturb sleep or daily movement?";
  }

  if (topic === "associated_symptoms") {
    if (specialty === "Neurology") {
      if (lang === "hi") {
        return "क्या इसके साथ चक्कर, रोशनी से परेशानी, जी मिचलाना या दिखने में धुंधलापन भी हो रहा है?";
      }
      if (lang === "hinglish") {
        return "Kya iske saath chakkar, roshni se chubhan, ulti ka mann ya dekhne mein dhundhlapan bhi ho raha hai?";
      }
      return "Are you also noticing dizziness, nausea, sensitivity to light, or any blurred vision?";
    }
    if (lang === "hi") {
      return "क्या इसके साथ बुखार, उल्टी, कमजोरी या कोई अन्य लक्षण भी महसूस हो रहे हैं?";
    }
    if (lang === "hinglish") {
      return "Kya iske saath bukhar, ulti, kamzori ya koi aur lakshan bhi mehsoos ho rahe hain?";
    }
    return "Are you experiencing any other symptoms along with this, such as fever, nausea, or unusual fatigue?";
  }

  if (lang === "hi") {
    return "यह लक्षण किस उम्र के व्यक्ति को हैं, और क्या कोई पहले से चल रही बीमारी (जैसे शुगर/BP) है?";
  }
  if (lang === "hinglish") {
    return "Yeh lakshan kis umar ke vyakti ko hain, aur kya pehle se koi bimari (jaise BP ya sugar) hai?";
  }
  return "May I ask the patient's approximate age group and whether there are any known conditions like diabetes or high BP?";
}

function summarizeLeadIn(plan: ConversationPlan, lang: AssistantLang): string {
  const firstSummary = plan.reportedSummary[0];
  if (!firstSummary) return "";
  if (lang === "hi") return `आपकी बताई जानकारी (${firstSummary}) को समझा है।`;
  if (lang === "hinglish") return `Aapki batayi baat (${firstSummary}) note kar li hai.`;
  return `Thank you—I noted your details (${firstSummary}).`;
}

/**
 * Shared deterministic multi-turn rule responder used when Gemini is skipped
 * (no consent, no API key, emergency bypass, validation failure, or offline client).
 */
export function buildRuleFallbackResponse(params: {
  safety: ConversationSafetyAnalysis;
  plan: ConversationPlan;
  fallbackReason?: AssistantFallbackReason;
}): StructuredAssistantResponse {
  const { safety, plan, fallbackReason = "no_api_key" } = params;
  const lang = plan.updatedState.preferredReplyLang;
  const specialty = safety.primarySpecialty;

  // 1. Self-harm crisis
  if (safety.isSelfHarm && safety.compassionateMessage) {
    return {
      reply: safety.compassionateMessage,
      replyLang: lang,
      assistantAction: "self_harm_bypass",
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
        ? `आपातकालीन संकेत मिले हैं (${safety.redFlags[0] ?? "गंभीर लक्षण"})। कृपया तुरंत 108 या 112 पर कॉल करें और नज़दीकी 24x7 आपातकालीन अस्पताल (${specialty} सुविधा) पहुंचें। स्वयं वाहन न चलाएं। यह मार्गदर्शन है, निदान नहीं।`
        : lang === "hinglish"
        ? `Turant dhyan dene wale lakshan mile hain (${safety.redFlags[0] ?? "emergency sanket"}). Kripya bina deri 108 ya 112 par call karein aur nazdeeki 24x7 emergency hospital (${specialty} suvidha wale) jayein. Khud gaadi na chalayein. Yeh sirf guidance hai, diagnosis nahi.`
        : `Emergency warning signs noted (${safety.redFlags[0] ?? "severe symptoms"}). Please call 108 or 112 immediately and go to the nearest 24x7 emergency hospital equipped for ${specialty}. Do not drive yourself. This is urgent navigation guidance, not a medical diagnosis.`;

    return {
      reply: emergencyReply,
      replyLang: lang,
      assistantAction: "emergency_bypass",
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

  // 3. Adaptive follow-up or ambiguity clarification (1 concise question)
  if (
    (plan.assistantAction === "ask_followup" ||
      plan.assistantAction === "clarify_ambiguity") &&
    plan.nextQuestionTopic
  ) {
    const question = buildTargetedQuestion(
      plan.nextQuestionTopic,
      specialty,
      plan.updatedState.facts.symptoms,
      lang
    );
    const leadIn = summarizeLeadIn(plan, lang);
    const reply =
      plan.assistantAction === "clarify_ambiguity"
        ? lang === "hi"
          ? `सही विभाग (${specialty} या अन्य विशेषज्ञ) बताने के लिए एक छोटी जानकारी चाहिए: ${question}`
          : lang === "hinglish"
          ? `Sahi doctor aur vibhag batane ke liye ek chhota sawal: ${question}`
          : `To help point you to the right specialist, could you clarify one detail? ${question}`
        : `${leadIn} ${question}`.trim();

    return {
      reply,
      replyLang: lang,
      assistantAction: plan.assistantAction,
      followUpQuestion: question,
      followUpTopic: plan.nextQuestionTopic,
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

  // 4. Full navigation guidance with summary & specialty reasoning
  const leadIn = summarizeLeadIn(plan, lang);
  const urgencyAdvice =
    safety.urgency === "urgent"
      ? lang === "hi"
        ? "इसे 24 घंटे के भीतर डॉक्टर को दिखाना उचित रहेगा।"
        : lang === "hinglish"
        ? "Behtar hoga ki aap 24 ghanton ke andar doctor ko dikha lein."
        : "Because of the reported symptoms, consulting a doctor within 24 hours is advised."
      : lang === "hi"
      ? "आप सामान्य ओपीडी अपॉइंटमेंट लेकर जांच करा सकते हैं।"
      : lang === "hinglish"
      ? "Aap OPD appointment lekar iski jaanch kara sakte hain."
      : "An OPD consultation is a good next step to evaluate this properly.";

  const reply =
    lang === "hi"
      ? `${leadIn} ${plan.specialtyReasoning} इसलिए ${specialty} विभाग से परामर्श लेना उचित रहेगा। ${urgencyAdvice} यह केवल नेविगेशन मार्गदर्शन है, चिकित्सकीय निदान नहीं।`
      : lang === "hinglish"
      ? `${leadIn} ${plan.specialtyReasoning} Isliye ${specialty} doctor se milna sahi rahega. ${urgencyAdvice} Yeh sirf guidance hai, medical diagnosis nahi.`
      : `${leadIn} ${plan.specialtyReasoning} Consulting ${specialty} is recommended. ${urgencyAdvice} This is healthcare navigation guidance only, not a diagnosis.`;

  return {
    reply: reply.trim(),
    replyLang: lang,
    assistantAction: "give_guidance",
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
