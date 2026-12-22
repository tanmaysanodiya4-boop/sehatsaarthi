/**
 * Finds the things a user names in a message: the health problem or treatment, the city,
 * and the hospital. Works for English, Hindi (Devanagari) and Hinglish with spelling mistakes
 * ("dibaties", "hamidiya", "pathri"). Pure functions, no network, no AI.
 */
import { editDistance, normalizeDevanagari } from "./hinglishNormalizer";

/* ------------------------------------------------------------------ */
/* Text helpers                                                         */
/* ------------------------------------------------------------------ */

const DEV_CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const DEV_VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au",
};
const DEV_SIGNS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};

/** Rough Hindi to Roman spelling, good enough for fuzzy name matching ("हमीदिया" -> "hamidiya"). */
export function romanize(text: string): string {
  const s = normalizeDevanagari(text);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (DEV_CONSONANTS[ch]) {
      const next = s[i + 1] ?? "";
      out += DEV_CONSONANTS[ch];
      const endsWord = !/[\u0900-\u097F]/.test(next);
      if (!DEV_SIGNS[next] && next !== "्" && next !== "ं" && !endsWord) out += "a";
      if (next === "ं") out += "a";
    } else if (DEV_VOWELS[ch]) out += DEV_VOWELS[ch];
    else if (DEV_SIGNS[ch]) out += DEV_SIGNS[ch];
    else if (ch === "ं") out += "n";
    else if (ch === "्" || ch === "ः") continue;
    else out += ch;
  }
  return out;
}

export function words(text: string): string[] {
  return normalizeDevanagari(text.toLowerCase())
    .replace(/\bc[\s-]*section\b/g, "csection")
    .replace(/\bx[\s-]*ray\b/g, "xray")
    .replace(/\bct[\s-]*scan\b/g, "ctscan")
    .replace(/['’.]/g, "")
    .split(/[^a-z0-9\u0900-\u097F]+/)
    .filter(Boolean);
}

/** Consonant frame of a word, so "dibaties", "daibitiz" and "diabetes" share one key. */
function frame(word: string): string {
  return word
    .replace(/ph/g, "f").replace(/(?:sh|chh|z|c(?=[eiy]))/g, "s").replace(/ck|q|c(?!h)/g, "k")
    .replace(/w/g, "v").replace(/([kgjtdbp])h/g, "$1").replace(/x/g, "ks")
    .replace(/(?!^)[aeiouy]/g, "").replace(/(?!^)h/g, "").replace(/(.)\1+/g, "$1");
}

/** 0 = no match, 1 = exact, lower for spelling variants. */
export function wordScore(typed: string, target: string): number {
  if (typed === target) return 1;
  if (target.length < 5 || typed.length < 4 || /[\u0900-\u097F]/.test(target)) return 0;
  const d = editDistance(typed, target);
  if (d === 1 && typed[0] === target[0]) return 0.9;
  if (target.length >= 8 && d === 2 && typed[0] === target[0]) return 0.8;
  if (target.length >= 6 && typed.length >= 6 && frame(typed) === frame(target) && frame(target).length >= 4) return 0.75;
  return 0;
}

/* ------------------------------------------------------------------ */
/* Health problems and treatments                                       */
/* ------------------------------------------------------------------ */

export interface CareProblem {
  key: string;
  en: string;
  hinglish: string;
  hi: string;
  treatmentId: string;
  specialty: string;
  /** Health Book page, when one exists. */
  slug?: string;
  /** Used instead of treatmentId when the user talks about an operation. */
  surgeryId?: string;
  /** Roman phrases (fuzzy matched) and Devanagari phrases (matched as typed). */
  aliases: string[];
}

type Row = [key: string, en: string, hinglish: string, hi: string, treatmentId: string, specialty: string, aliases: string, extra?: { slug?: string; surgeryId?: string }];

const ROWS: Row[] = [
  ["diabetes", "diabetes", "diabetes (sugar)", "डायबिटीज (शुगर)", "trt-122", "Endocrinology", "diabetes|diabetic|sugar ki bimari|sugar|shugar|madhumeh|शुगर|मधुमेह|डायबिटीज|डायबिटिज", { slug: "diabetes" }],
  ["thyroid", "thyroid problems", "thyroid", "थायराइड", "trt-122", "Endocrinology", "thyroid|थायराइड|थायरॉइड|थाइराइड", { slug: "thyroid-disorders" }],
  ["bp", "blood pressure", "BP", "ब्लड प्रेशर", "trt-01", "Cardiology", "blood pressure|high bp|low bp|bp|hypertension|ब्लड प्रेशर|बीपी|रक्तचाप", { slug: "hypertension" }],
  ["cholesterol", "high cholesterol", "cholesterol", "कोलेस्ट्रॉल", "trt-134", "Cardiology", "cholesterol|कोलेस्ट्रॉल|कोलेस्ट्राल", { slug: "high-cholesterol" }],
  ["heart", "heart problems", "dil ki bimari", "दिल की बीमारी", "trt-20", "Cardiology", "heart|dil ki bimari|dil ka|dil ke|hriday|cardiac|cardiology|cardiologist|हार्ट|दिल की|दिल का|दिल के|हृदय", { slug: "heart-disease" }],
  ["angioplasty", "angioplasty (stent)", "angioplasty (stent)", "एंजियोप्लास्टी (स्टेंट)", "trt-09", "Cardiology", "angioplasty|stent|एंजियोप्लास्टी|स्टेंट"],
  ["angiography", "angiography", "angiography", "एंजियोग्राफी", "trt-21", "Cardiology", "angiography|एंजियोग्राफी"],
  ["bypass", "heart bypass surgery", "bypass surgery", "बायपास सर्जरी", "trt-24", "Cardiology", "bypass|cabg|open heart|बायपास|बाईपास"],
  ["valve", "heart valve surgery", "heart valve surgery", "हार्ट वाल्व सर्जरी", "trt-25", "Cardiology", "heart valve|valve|वाल्व"],
  ["pacemaker", "pacemaker", "pacemaker", "पेसमेकर", "trt-22", "Cardiology", "pacemaker|पेसमेकर"],
  ["knee", "knee replacement", "ghutna badalne ka operation", "घुटना बदलने का ऑपरेशन", "trt-07", "Orthopedics", "knee replacement|knee surgery|knee operation|ghutna badal|ghutne ka operation|ghutna replacement|ghutne ka replacement|ghutno ka operation|ghutne ki surgery|ghutne ke operation|ghutno ke operation|ghutne badal|घुटने के ऑपरेशन|घुटने का ऑपरेशन|घुटना बदल|घुटने बदल|घुटना प्रत्यारोपण|नी रिप्लेसमेंट"],
  ["hip", "hip replacement", "hip replacement", "कूल्हा बदलने का ऑपरेशन", "trt-38", "Orthopedics", "hip replacement|hip surgery|kulha|kulhe ka|कूल्हा|कूल्हे"],
  ["acl", "ACL ligament surgery", "ligament ki surgery", "लिगामेंट सर्जरी", "trt-39", "Orthopedics", "acl|ligament|लिगामेंट"],
  ["fracture", "fracture", "haddi tootna (fracture)", "हड्डी टूटना (फ्रैक्चर)", "trt-11", "Orthopedics", "fracture|haddi tut|haddi toot|tuti haddi|haddi ka operation|फ्रैक्चर|हड्डी टूट|हड्डी का ऑपरेशन", { slug: "fracture-injury" }],
  ["spine", "slip disc / spine surgery", "slip disc / reedh ki surgery", "स्लिप डिस्क / रीढ़ की सर्जरी", "trt-40", "Orthopedics", "slip disc|slip disk|spine surgery|spine operation|reedh|स्लिप डिस्क|रीढ"],
  ["arthritis", "arthritis", "gathiya (arthritis)", "गठिया", "trt-01", "Orthopedics", "arthritis|gathiya|gathia|joint pain|jodo ka dard|jodo me dard|गठिया|जोडों का दर्द", { slug: "arthritis", surgeryId: "trt-07" }],
  ["back", "back pain", "kamar dard", "कमर दर्द", "trt-01", "Orthopedics", "back pain|kamar dard|kamar ka dard|कमर दर्द|कमर का दर्द", { slug: "back-pain", surgeryId: "trt-40" }],
  ["bone", "bone and joint care", "haddi ki problem", "हड्डी की समस्या", "trt-01", "Orthopedics", "haddi ka doctor|haddi ke doctor|haddi ka hospital|haddi wala|haddi wale|haddi|orthopedic|orthopaedic|ortho|bone|ghutne ka doctor|हड्डी"],
  ["cataract", "cataract surgery", "motiyabind ka operation", "मोतियाबिंद का ऑपरेशन", "trt-08", "Ophthalmology", "cataract|motiyabind|motiabind|motibind|मोतियाबिंद|मोतियाबिन्द|कैटरेक्ट", { slug: "cataract-eye-health" }],
  ["glaucoma", "glaucoma", "kala motia (glaucoma)", "काला मोतिया", "trt-110", "Ophthalmology", "glaucoma|kala motia|kala motiya|काला मोतिया|ग्लूकोमा", { surgeryId: "trt-55" }],
  ["eye", "eye check-up", "aankh ki jaanch", "आंख की जांच", "trt-111", "Ophthalmology", "eye|aankh|ankh|aankho|chashma|ophthalmologist|आंख|आँख|चश्मा"],
  ["delivery", "normal delivery", "normal delivery", "नॉर्मल डिलीवरी", "trt-05", "Gynecology & Obstetrics", "normal delivery|delivery|prasav|डिलीवरी|डिलिवरी|प्रसव"],
  ["csection", "C-section delivery", "C-section (operation wali delivery)", "सी-सेक्शन (ऑपरेशन से डिलीवरी)", "trt-06", "Gynecology & Obstetrics", "csection|cesarean|caesarean|cesarian|sizerian|lscs|operation wali delivery|operation se delivery|सिजेरियन|सी सेक्शन"],
  ["pregnancy", "pregnancy care", "pregnancy ki dekhbhal", "गर्भावस्था की देखभाल", "trt-51", "Gynecology & Obstetrics", "pregnancy|pregnant|garbhvati|garbhavastha|pet se hai|प्रेगनेंसी|प्रेग्नेंसी|गर्भवती|गर्भावस्था", { slug: "pregnancy-care" }],
  ["uterus", "uterus removal (hysterectomy)", "bachedani ka operation", "बच्चेदानी का ऑपरेशन", "trt-46", "Gynecology & Obstetrics", "hysterectomy|bachedani|bacchedani|bachchedani|uterus|बच्चेदानी"],
  ["fibroid", "fibroids", "bachedani ki gaanth (fibroid)", "फाइब्रॉइड", "trt-50", "Gynecology & Obstetrics", "fibroid|fibroids|rasoli|फाइब्रॉइड|रसौली"],
  ["ovarian", "ovarian cyst", "ovary ki gaanth", "ओवरी की गांठ", "trt-48", "Gynecology & Obstetrics", "ovarian cyst|ovary cyst|ovary|ओवरी|अंडाशय"],
  ["pcos", "PCOS / PCOD", "PCOS / PCOD", "पीसीओएस", "trt-123", "Gynecology & Obstetrics", "pcos|pcod|पीसीओएस|पीसीओडी", { slug: "pcos" }],
  ["women", "women's health", "mahila rog", "महिला रोग", "trt-01", "Gynecology & Obstetrics", "gynecologist|gynaecologist|gynec|gynae|lady doctor|mahila doctor|महिला रोग|स्त्री रोग"],
  ["periods", "period problems", "periods ki dikkat", "माहवारी की दिक्कत", "trt-01", "Gynecology & Obstetrics", "periods|period|mahavari|mc problem|माहवारी|पीरियड"],
  ["kidneystone", "kidney stones", "pathri (kidney stone)", "किडनी की पथरी", "trt-14", "Urology", "kidney stone|kidney stones|kidney ki pathri|gurde ki pathri|pathri|patri ka|stone ka operation|पथरी", { slug: "kidney-stones" }],
  ["gallbladder", "gallbladder stones", "pitt ki pathri (gallbladder)", "पित्त की पथरी", "trt-12", "General Surgery", "gallbladder|gall bladder|gallstone|gallstones|pitt ki pathri|pit ki pathri|पित्त की पथरी|पित्ताशय|गॉल ब्लैडर", { slug: "gallstones-hernia" }],
  ["dialysis", "dialysis", "dialysis", "डायलिसिस", "trt-10", "Nephrology", "dialysis|dialisis|डायलिसिस", { slug: "chronic-kidney-disease" }],
  ["kidney", "kidney disease", "kidney ki bimari", "किडनी की बीमारी", "trt-117", "Nephrology", "kidney ki bimari|kidney disease|kidney|gurda|gurde|nephrologist|किडनी|गुर्दे|गुर्दा", { slug: "chronic-kidney-disease" }],
  ["prostate", "prostate problems", "prostate", "प्रोस्टेट", "trt-61", "Urology", "prostate|gadood|प्रोस्टेट"],
  ["uti", "urine infection", "peshab ka infection", "पेशाब का इन्फेक्शन", "trt-116", "Urology", "urine infection|uti|peshab ka infection|peshab me jalan|urologist|पेशाब", { slug: "urinary-tract-infection" }],
  ["appendix", "appendix surgery", "appendix ka operation", "अपेंडिक्स का ऑपरेशन", "trt-04", "General Surgery", "appendix|appendicitis|apendix|अपेंडिक्स|अपेन्डिक्स", { slug: "appendicitis" }],
  ["hernia", "hernia surgery", "hernia ka operation", "हर्निया का ऑपरेशन", "trt-13", "General Surgery", "hernia|harnia|हर्निया", { slug: "gallstones-hernia" }],
  ["piles", "piles surgery", "piles (bawasir) ka operation", "बवासीर का ऑपरेशन", "trt-29", "General Surgery", "piles|bawasir|bavasir|babasir|haemorrhoid|hemorrhoids|बवासीर|पाइल्स"],
  ["fistula", "fissure / fistula surgery", "fissure / fistula ka operation", "भगंदर / फिशर का ऑपरेशन", "trt-30", "General Surgery", "fistula|fissure|bhagandar|भगंदर|फिशर|फिस्टुला"],
  ["hydrocele", "hydrocele surgery", "hydrocele ka operation", "हाइड्रोसील का ऑपरेशन", "trt-31", "General Surgery", "hydrocele|haidrosil|हाइड्रोसील"],
  ["varicose", "varicose veins", "varicose veins", "वैरिकोज वेन्स", "trt-35", "General Surgery", "varicose|वैरिकोज"],
  ["tonsil", "tonsil surgery", "tonsil ka operation", "टॉन्सिल का ऑपरेशन", "trt-16", "ENT", "tonsil|tonsils|टॉन्सिल|टांसिल"],
  ["sinus", "sinus surgery", "sinus", "साइनस", "trt-87", "ENT", "sinus|sinusitis|साइनस", { slug: "ear-throat-sinus" }],
  ["ent", "ear, nose and throat care", "kaan, naak, gala", "कान, नाक, गला", "trt-01", "ENT", "ent|ear|kaan|naak|gala|gale|कान|नाक|गला|गले", { slug: "ear-throat-sinus" }],
  ["rootcanal", "root canal", "root canal", "रूट कैनाल", "trt-17", "Dental", "root canal|rct|रूट कैनाल"],
  ["wisdom", "wisdom tooth removal", "akal daadh nikalwana", "अक्ल दाढ़ निकलवाना", "trt-90", "Dental", "wisdom tooth|akal dadh|akal daadh|akkal dadh|अक्ल दाढ"],
  ["dental", "dental care", "daant ka ilaaj", "दांत का इलाज", "trt-112", "Dental", "tooth|teeth|dental|dentist|daant|dant|दांत|दाँत", { slug: "oral-care" }],
  ["dengue", "dengue", "dengue", "डेंगू", "trt-15", "General Medicine", "dengue|dengu|डेंगू|डेंगु", { slug: "dengue" }],
  ["malaria", "malaria", "malaria", "मलेरिया", "trt-94", "General Medicine", "malaria|maleria|मलेरिया", { slug: "malaria" }],
  ["typhoid", "typhoid", "typhoid", "टाइफाइड", "trt-93", "General Medicine", "typhoid|taifaid|motijhara|टाइफाइड|टायफाइड", { slug: "typhoid" }],
  ["jaundice", "jaundice", "piliya (jaundice)", "पीलिया", "trt-95", "Gastroenterology", "jaundice|piliya|peeliya|hepatitis|पीलिया|हेपेटाइटिस", { slug: "jaundice-hepatitis" }],
  ["stomach", "stomach and liver care", "pet aur liver ki problem", "पेट और लिवर की समस्या", "trt-121", "Gastroenterology", "gastro|gastroenterologist|acidity|gastric|liver|pet ka doctor|pet ki bimari|एसिडिटी|लिवर|गैस की समस्या", { slug: "acidity-gerd" }],
  ["pneumonia", "pneumonia", "nimonia", "निमोनिया", "trt-75", "Pulmonology", "pneumonia|nimonia|निमोनिया"],
  ["asthma", "asthma", "dama (asthma)", "दमा (अस्थमा)", "trt-119", "Pulmonology", "asthma|dama|astma|chest specialist|pulmonologist|दमा|अस्थमा", { slug: "asthma" }],
  ["tb", "TB", "TB", "टीबी", "trt-01", "Pulmonology", "tb|tuberculosis|टीबी|टी बी|क्षय रोग", { slug: "tuberculosis" }],
  ["stroke", "stroke care", "lakwa (stroke) ka ilaaj", "लकवा (स्ट्रोक) का इलाज", "trt-19", "Neurology", "lakwa|paralysis|stroke|लकवा|पैरालिसिस", { slug: "stroke" }],
  ["migraine", "migraine", "migraine", "माइग्रेन", "trt-74", "Neurology", "migraine|maigrane|माइग्रेन", { slug: "migraine" }],
  ["epilepsy", "epilepsy", "mirgi (epilepsy)", "मिर्गी", "trt-118", "Neurology", "epilepsy|mirgi|मिर्गी", { slug: "epilepsy" }],
  ["neuro", "nerve and brain care", "dimaag aur nason ki problem", "दिमाग और नसों की समस्या", "trt-01", "Neurology", "neurologist|neuro|nason ka|nas ka doctor|न्यूरो|नसों"],
  ["chemo", "chemotherapy", "chemotherapy", "कीमोथेरेपी", "trt-124", "Oncology", "chemotherapy|chemo|kimo|कीमो|कीमोथेरेपी", { slug: "cancer-awareness" }],
  ["radiotherapy", "radiotherapy", "radiotherapy", "रेडियोथेरेपी", "trt-125", "Oncology", "radiotherapy|radiation|रेडियोथेरेपी", { slug: "cancer-awareness" }],
  ["cancer", "cancer care", "cancer", "कैंसर", "trt-126", "Oncology", "cancer|kancer|oncologist|कैंसर|कैन्सर", { slug: "cancer-awareness" }],
  ["mri", "MRI scan", "MRI scan", "एमआरआई", "trt-02", "Radiology & Diagnostics", "mri|एमआरआई"],
  ["ct", "CT scan", "CT scan", "सीटी स्कैन", "trt-03", "Radiology & Diagnostics", "ctscan|सीटी स्कैन"],
  ["xray", "X-ray", "X-ray", "एक्स-रे", "trt-138", "Radiology & Diagnostics", "xray|एक्स रे|एक्सरे"],
  ["ultrasound", "ultrasound", "sonography", "सोनोग्राफी", "trt-139", "Radiology & Diagnostics", "ultrasound|sonography|sonografi|usg|सोनोग्राफी|अल्ट्रासाउंड"],
  ["ecg", "ECG", "ECG", "ईसीजी", "trt-136", "Cardiology", "ecg|ekg|ईसीजी"],
  ["echo", "heart echo test", "echo test", "इको टेस्ट", "trt-137", "Cardiology", "echo|2d echo|echocardiography|इको"],
  ["bloodtest", "blood test", "khoon ki jaanch", "खून की जांच", "trt-132", "Pathology", "blood test|cbc|khoon ki jaanch|khoon ki janch|khoon ka test|खून की जांच|ब्लड टेस्ट"],
  ["endoscopy", "endoscopy", "endoscopy", "एंडोस्कोपी", "trt-100", "Gastroenterology", "endoscopy|एंडोस्कोपी"],
  ["depression", "mental health care", "mann ki sehat (mental health)", "मानसिक स्वास्थ्य", "trt-101", "Psychiatry", "depression|psychiatrist|mental health|mansik|anxiety|manochikitsak|डिप्रेशन|अवसाद|मानसिक|मनोचिकित्सक", { slug: "depression" }],
  ["deaddiction", "de-addiction care", "nasha mukti", "नशा मुक्ति", "trt-104", "Psychiatry", "nasha mukti|nasha chhud|sharab chhud|de addiction|deaddiction|rehab|नशा मुक्ति|नशा छुड|शराब छुड"],
  ["skin", "skin problems", "skin ki problem", "त्वचा की समस्या", "trt-108", "Dermatology", "skin|charm rog|twacha|dermatologist|khujli|त्वचा|चर्म|खुजली", { slug: "skin-problems" }],
  ["burn", "burns care", "jalne ka ilaaj", "जलने का इलाज", "trt-128", "Plastic & Burns", "burns|burn|जलने"],
  ["physio", "physiotherapy", "physiotherapy", "फिजियोथेरेपी", "trt-127", "Physiotherapy", "physiotherapy|physio|फिजियोथेरेपी"],
  ["vaccine", "child vaccination", "bachche ka tika", "बच्चों का टीकाकरण", "trt-85", "Pediatrics", "vaccination|vaccine|tika|tikakaran|टीका|टीकाकरण"],
  ["child", "child health", "bachche ki sehat", "बच्चों का इलाज", "trt-113", "Pediatrics", "pediatrician|paediatrician|child specialist|child doctor|bacho ka doctor|bachcho ka doctor|baccho ka doctor|bachon ka doctor|शिशु रोग|बच्चों का डॉक्टर|बच्चों के डॉक्टर", { slug: "pediatric-fever-infections" }],
  ["anaemia", "anaemia", "khoon ki kami (anaemia)", "खून की कमी", "trt-132", "General Medicine", "anaemia|anemia|khoon ki kami|hemoglobin|haemoglobin|खून की कमी|एनीमिया|हीमोग्लोबिन", { slug: "anaemia" }],
  ["obesity", "weight and obesity", "motapa / wajan", "मोटापा / वजन", "trt-01", "General Medicine", "obesity|weight loss|motapa|wajan|vajan|vajan kam|मोटापा|वजन", { slug: "obesity" }],
  ["loosemotion", "loose motions and dehydration", "dast (loose motion)", "दस्त", "trt-01", "General Medicine", "diarrhoea|diarrhea|loose motion|loose motions|dast|दस्त", { slug: "diarrhoea-dehydration" }],
  ["cold", "cold, cough and flu", "sardi-khansi", "सर्दी-खांसी", "trt-01", "General Medicine", "cold cough|common cold|flu|sardi|jukam|zukam|khansi|cough|सर्दी|जुकाम|खांसी", { slug: "cold-flu-cough" }],
  ["sleep", "sleep problems", "neend ki dikkat", "नींद की दिक्कत", "trt-01", "General Medicine", "insomnia|neend nahi|nind nahi|neend na|nind ni|neend ki|sleep|नींद", { slug: "sleep-disorders" }],
  ["hair", "hair fall", "baal jhadna", "बाल झड़ना", "trt-108", "Dermatology", "hair fall|hairfall|hair loss|baal jhad|bal jhad|balo ka jhadna|baal gir|गंजापन|बाल झड|बाल गिर"],
  ["allergy", "allergy", "allergy", "एलर्जी", "trt-109", "ENT", "allergy|alergy|elergy|एलर्जी", { slug: "allergies" }],
  ["fever", "fever", "bukhar", "बुखार", "trt-01", "General Medicine", "fever|bukhar|bukhaar|viral|बुखार|वायरल"],
];

export const CARE_PROBLEMS: CareProblem[] = ROWS.map(([key, en, hinglish, hi, treatmentId, specialty, aliases, extra]) => ({
  key, en, hinglish, hi, treatmentId, specialty, aliases: aliases.split("|"), ...extra,
}));

const SURGERY_RE = /\b(operation|opration|oparation|surgery|operate|replacement)\b|ऑपरेशन|आपरेशन|सर्जरी/i;

export interface ProblemMatch {
  problem: CareProblem;
  treatmentId: string;
  /** Word positions (in `words(text)`) that named it. */
  used: number[];
}

/** Everyday words that are one letter away from a health word ("cancel" is not cancer). */
const NOT_A_PROBLEM = new Set(["cancel", "virat", "heard", "earth", "burnt", "chalo"]);

/** Best health problem named in the text; longer and exact phrases win. */
export function findProblem(text: string): ProblemMatch | null {
  const all = words(text);
  // "baal bahut jhad rahe" should still match "baal jhad".
  const at = all.map((_, i) => i).filter((i) => !/^(bahut|bohot|bahot|bht|bhut|zyada|jyada|kafi|thoda|बहुत|ज्यादा)$/.test(all[i]));
  const tokens = at.map((i) => all[i]);
  const cities = new Set(findCities(tokens).flatMap((c) => c.used));
  let best: { m: ProblemMatch; score: number } | null = null;
  for (const problem of CARE_PROBLEMS) {
    for (const alias of problem.aliases) {
      const parts = words(alias);
      for (let i = 0; i + parts.length <= tokens.length; i++) {
        let sum = 0;
        for (let j = 0; j < parts.length; j++) {
          const dev = /[\u0900-\u097F]/.test(parts[j]);
          const s = dev && tokens[i + j].startsWith(parts[j])
            ? 1
            : NOT_A_PROBLEM.has(tokens[i + j]) ? 0
            : cities.has(i + j) && tokens[i + j] !== parts[j] ? 0 : wordScore(tokens[i + j], parts[j]);
          if (!s) { sum = 0; break; }
          sum += s;
        }
        if (!sum) continue;
        // Prefer exact, multi-word and longer names ("pitt ki pathri" over "pathri").
        const score = sum + (sum / parts.length === 1 ? 0.5 : 0) + alias.length / 100;
        if (!best || score > best.score) {
          best = {
            score,
            m: {
              problem,
              treatmentId: problem.surgeryId && SURGERY_RE.test(text) ? problem.surgeryId : problem.treatmentId,
              used: parts.map((_, j) => at[i + j]),
            },
          };
        }
      }
    }
  }
  return best?.m ?? null;
}

/* ------------------------------------------------------------------ */
/* Cities                                                               */
/* ------------------------------------------------------------------ */

const CITY_NAMES: Record<string, string> = {
  Bhopal: "bhopal|bhopaal|भोपाल", Indore: "indore|indor|इंदौर|इन्दौर", Jabalpur: "jabalpur|jabalpor|जबलपुर", Gwalior: "gwalior|gwaliyar|ग्वालियर",
  Ujjain: "ujjain|ujain|उज्जैन", Sagar: "sagar|सागर", Rewa: "rewa|रीवा", Satna: "satna|सतना", Betul: "betul|बैतूल", Dewas: "dewas|देवास",
  Ratlam: "ratlam|रतलाम", Vidisha: "vidisha|विदिशा", Sehore: "sehore|sihor|सीहोर", Chhindwara: "chhindwara|chindwara|छिंदवाड़ा|छिंदवाडा",
  Khandwa: "khandwa|खंडवा", Khargone: "khargone|खरगोन", Morena: "morena|मुरैना", Bhind: "bhind|भिंड", Shivpuri: "shivpuri|शिवपुरी",
  Guna: "guna|गुना", Damoh: "damoh|दमोह", Katni: "katni|कटनी", Seoni: "seoni|सिवनी", Mandla: "mandla|मंडला", Balaghat: "balaghat|बालाघाट",
  Narsinghpur: "narsinghpur|नरसिंहपुर", Shahdol: "shahdol|शहडोल", Neemuch: "neemuch|नीमच", Mandsaur: "mandsaur|मंदसौर", Dhar: "dhar|धार",
  Barwani: "barwani|बड़वानी", Burhanpur: "burhanpur|बुरहानपुर", Jhabua: "jhabua|झाबुआ", Datia: "datia|दतिया", Tikamgarh: "tikamgarh|टीकमगढ़",
  Chhatarpur: "chhatarpur|chatarpur|छतरपुर", Panna: "panna|पन्ना", Raisen: "raisen|रायसेन", Rajgarh: "rajgarh|राजगढ़", Shajapur: "shajapur|शाजापुर",
  Harda: "harda|हरदा", Hoshangabad: "hoshangabad|narmadapuram|होशंगाबाद|नर्मदापुरम", Singrauli: "singrauli|सिंगरौली", Sidhi: "sidhi|सीधी",
  Anuppur: "anuppur|अनूपपुर", Umaria: "umaria|उमरिया", Dindori: "dindori|डिंडोरी", Alirajpur: "alirajpur|अलीराजपुर", Ashoknagar: "ashoknagar|अशोकनगर",
  Sheopur: "sheopur|श्योपुर", Niwari: "niwari|निवाड़ी",
};
// Everyday words that are also place names or one letter away from one.
const NOT_A_CITY = new Set(["sidhi", "dhara", "sugar", "shugar", "sheher", "dhar"]);

export interface CityMatch {
  name: string;
  used: number[];
}

export function findCities(tokens: string[]): CityMatch[] {
  const out: CityMatch[] = [];
  tokens.forEach((tok, i) => {
    if (NOT_A_CITY.has(tok) && tokens[i + 1] !== "me" && tokens[i + 1] !== "mein") return;
    for (const [name, list] of Object.entries(CITY_NAMES)) {
      const hit = list.split("|").some((a) => {
        const alias = normalizeDevanagari(a);
        return tok === alias || (alias.length >= 6 && tok.length >= 6 && wordScore(tok, alias) >= 0.9);
      });
      if (hit && !out.some((c) => c.name === name)) out.push({ name, used: [i] });
    }
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Hospitals                                                            */
/* ------------------------------------------------------------------ */

export interface HospitalEntry {
  id: string;
  name: string;
  city: string;
  careLevel: number;
  specialties: string[];
  hasPhone?: boolean;
}

const HOSPITAL_WORD = /^(hospitals?|hospitl|hospitel|hosptal|hospitol|hspital|hosp|aspatal|aspataal|asptal|haspatal|clinic|nursing|nursinghome|अस्पताल|हॉस्पिटल|हास्पिटल|हॉस्पीटल|होस्पिटल|क्लिनिक|क्लीनिक)$/;

/** Words that never identify a hospital on their own. */
const GENERIC = new Set(
  ("hospital hospitals clinic clinics center centre medical medicare college and of the dr doctor research health healthcare care nursing home pvt ltd private limited " +
    "multispeciality multispecialty speciality specialty specialist super memorial institute trust maternity eye dental heart cardiac child children surgical general " +
    "district civil govt government sarkari community primary phc chc trauma emergency unit laser science sciences diagnostic lab pathology opp near road nagar colony chowk " +
    "city town area ward new old no sri shri shree mp madhya pradesh india hospitl for in at ayurvedic homeopathic critical women mother kidney joint bone brain neuro ortho skin cancer neurology neurological neurologist cardiology orthopedic orthopaedic orthopedics urology nephrology " +
    "oncology gastro gastroenterology dermatology psychiatry pediatric paediatric pediatrics gynecology gynaecology maternal physiotherapy physio dialysis ent endocrinology pulmonology ophthalmology fertility ivf")
    .split(" ")
);

/** Common chat words that must never be read as a hospital name. */
const STOP = new Set(
  ("mujhe mujhay mujhko muje meko mereko mere mera meri main mai me mein hum hume humko hamare hamara apne apna apni aap aapke tum tumhare i my we our you your " +
    "hai hain he h ho hu hun hoon tha thi the raha rahi rahe gaya gayi gaye hua hui hue hota hoti hote hoga hogi honge kya kyu kyun kaun kaunsa kaunsi kaunse konsa konsi konse kon kab kaha kahan kahaan kaise kaisa kaisi kitna kitne kitni " +
    "ka ki ke ko se pe par per tak aur or ya bhi hi to toh na nahi nahin nhi mat ek do teen koi kuch sab bahut bohot bht zyada jyada kam thoda accha acha achha acchi achi best top good better sasta sasti saste mehnga cheap cheapest cheaper affordable " +
    "ilaaj ilaj elaj ilaz ilaag illaj treatment treat operation opration surgery karana karwana karvana krana krwana karwani karani krani karna krna karne karo kro kar kr karwa karva kara karke krke chahiye chaiye chahte chahta chahti chahie chahtay want need get getting have having " +
    "dikhao dikha dikhana dikhani dikhado dikhaiye dikhaye batao bata batana batado bataiye btao bta kholo khol kholdo kholna kholke open show tell find search dhundo dhundho dhund le lo lena leni de do dena dedo jana jaana jao chalo chalna go going take admit bharti bhrti " +
    "please plz pls sir madam bhai bhaiya yaar ji hello hi namaste ok haan ha is are am was the a an this that these those it its of in at on to for from with near nearby paas pass aas nazdeek nazdik nearest around close which what where how much many can could would should will do does " +
    "cost price kharcha kharch kharche rate fees fee charge charges paisa paise rupaye rs lagega lagta lagenge lagte bill estimate asli compare comparison tulna vs versus between ke liye liye lie wala wali wale waha wahan yaha yahan iska iski iske uska uski uske isme usme jo jisme " +
    "papa mummy maa mom dad mata pita father mother dadi dada nani nana beta beti baccha bacche bachcha bachche bhabhi behen wife husband patni pati uncle aunty son daughter brother sister family patient mareez " +
    "disease bimari beemari problem dikkat pareshani takleef taklif dard pain fever bukhar appointment book booking doctor daktar docter dr facility facilities number address contact phone timing timings time details detail info information about bare baare baray page app website kal aaj abhi jaldi turant urgent " +
    "sahi theek thik chal raha milega milta milti available bed beds icu ambulance emergency list name naam jaisa jaise wise side main sheher shehar shahar city gaon village state live rehta rehte rahta rahte samjhao samajh maloom pata help madad checkup check jaanch janch test report scan " +
    "government govt sarkari private trust charitable kis kisi kiski kiska kiske dono unhe unko inhe usko isko usse isse baar bar saal din raat night day mahine dhoondh dhoondho dhoond dhundh suggest suggestion recommend chahiyen men lie phir fir agar magar lekin kyunki kyuki matlab sirf bas car bike bus train bada bade badi chota chhota famous mashhoor jana mana known specialist special speciality best reviews review rating")
    .split(" ")
);

/** Well-known short names that do not look like the full name in the data. */
const HOSPITAL_ALIASES: Array<{ typed: RegExp; name: RegExp; defaultCity?: string }> = [
  { typed: /\b(aiims|aims|aiim|ems)\b|एम्स/i, name: /all india institute|^aiims bhopal/i, defaultCity: "Bhopal" },
  { typed: /\bhamid(?:i|iy)a+\b|हमीदिया|हमिदिया/i, name: /hamidia/i, defaultCity: "Bhopal" },
  { typed: /\bm\.?y\.?\s*h\b|\bm\.?\s*y\.?\s+(?:hospital|aspatal|hosp)|maharaja\s*yesh?want/i, name: /yesh?want ?rao|\bmy (?:hospital|government)/i, defaultCity: "Indore" },
  { typed: /\bj\.?\s*p\.?\s+(?:hospital|aspatal|hosp)/i, name: /\bj\.? ?p\.?\b|jai ?pra?kash/i, defaultCity: "Bhopal" },
];

interface IndexedHospital extends HospitalEntry {
  keyTokens: string[];
}
export interface HospitalIndex {
  list: IndexedHospital[];
  /** How many hospitals carry each name word (rare words identify a hospital better). */
  count: Map<string, number>;
}

const CITY_WORDS = new Set(Object.values(CITY_NAMES).flatMap((l) => l.split("|")));

export function buildHospitalIndex(entries: HospitalEntry[]): HospitalIndex {
  const count = new Map<string, number>();
  const list = entries.map((e) => {
    const keyTokens = Array.from(new Set(words(/[\u0900-\u097F]/.test(e.name) ? romanize(e.name) : e.name)))
      .filter((t) => t.length >= 3 && !GENERIC.has(t) && !CITY_WORDS.has(t));
    keyTokens.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1));
    return { ...e, keyTokens };
  });
  return { list, count };
}

export interface HospitalMention {
  /** What the user typed for the hospital name. */
  typed: string;
  /** Best matches, best first. Empty = the user named a hospital we do not have. */
  matches: HospitalEntry[];
  used: number[];
}

function rankMatches(list: IndexedHospital[], city: string | undefined, nearCity: string | undefined): IndexedHospital[] {
  const inCity = city ? list.filter((h) => h.city.toLowerCase().includes(city.toLowerCase())) : [];
  const pool = inCity.length > 0 ? inCity : list;
  const near = (h: IndexedHospital) => (nearCity && h.city.toLowerCase().includes(nearCity.toLowerCase()) ? 1 : 0);
  const proper = (h: IndexedHospital) => (/hospital|medical|aspatal|अस्पताल/i.test(h.name) ? 1 : 0);
  const sorted = [...pool].sort(
    (a, b) => near(b) - near(a) || b.careLevel - a.careLevel || proper(b) - proper(a) || a.keyTokens.length - b.keyTokens.length || b.specialties.length - a.specialties.length
  );
  // The map data lists some hospitals twice; keep the best entry per name and city.
  const seen = new Set<string>();
  return sorted.filter((h) => {
    const key = `${[...h.keyTokens].sort().join(" ")}|${h.city}`;
    return seen.has(key) ? false : Boolean(seen.add(key));
  });
}

/**
 * Hospitals named in the message. A name counts only when it sits next to a word like
 * "hospital", is a well-known short name, or exactly equals a rare hospital name.
 */
export function findHospitals(
  text: string,
  index: HospitalIndex,
  opts: { city?: string; nearCity?: string; problemWords?: number[] } = {}
): HospitalMention[] {
  const tokens = words(text);
  const cityHits = findCities(tokens);
  const skip = new Set([...(opts.problemWords ?? []), ...cityHits.flatMap((c) => c.used)]);
  const city = opts.city ?? cityHits[0]?.name;
  const mentions: HospitalMention[] = [];

  let rest = text;
  for (const alias of HOSPITAL_ALIASES) {
    const typed = rest.match(alias.typed)?.[0];
    if (!typed) continue;
    const found = index.list.filter((h) => alias.name.test(h.name));
    if (found.length === 0) continue;
    const ranked = rankMatches(found, city ?? alias.defaultCity, opts.nearCity);
    mentions.push({ typed, matches: ranked.slice(0, 1), used: [] });
    rest = rest.replace(alias.typed, " ");
  }

  const isName = (i: number) => {
    const raw = tokens[i];
    const t = raw && /[\u0900-\u097F]/.test(raw) ? romanize(raw) : raw;
    if (raw && HOSPITAL_WORD.test(raw)) return false;
    if (!t || skip.has(i) || STOP.has(t) || GENERIC.has(t) || HOSPITAL_WORD.test(t) || t.length < 3 || /^\d+$/.test(t)) return false;
    return !HOSPITAL_ALIASES.some((a) => a.typed.test(t));
  };

  // Runs of possible name words, each with a flag for "a hospital word is right next to it".
  const runs: Array<{ idx: number[]; anchored: boolean }> = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!isName(i)) continue;
    const idx = [i];
    while (isName(i + 1)) idx.push(++i);
    const around = [idx[0] - 1, idx[idx.length - 1] + 1, idx[idx.length - 1] + 2].map((k) => tokens[k] ?? "");
    runs.push({ idx, anchored: around.some((w, k) => HOSPITAL_WORD.test(w) && (k < 2 || skip.has(idx[idx.length - 1] + 1) || GENERIC.has(tokens[idx[idx.length - 1] + 1] ?? ""))) });
  }

  for (const run of runs) {
    // Only the words closest to "hospital" when a long run was picked up by mistake.
    const idx = run.idx.slice(-3);
    const typedWords = idx.map((i) => (/[\u0900-\u097F]/.test(tokens[i]) ? romanize(tokens[i]) : tokens[i]));
    const scored: Array<{ h: IndexedHospital; s: number }> = [];
    for (const h of index.list) {
      let hit = 0;
      let weight = 0;
      for (const w of typedWords) {
        let bestWord = 0;
        for (const k of h.keyTokens) bestWord = Math.max(bestWord, run.anchored ? wordScore(w, k) : w === k ? 1 : 0);
        if (bestWord) { hit += 1; weight += bestWord; }
      }
      if (hit > 0) scored.push({ h, s: weight / typedWords.length + (hit === h.keyTokens.length ? 0.15 : 0) });
    }
    const top = Math.max(0, ...scored.map((x) => x.s));
    if (top >= 0.6) {
      const best = scored.filter((x) => x.s >= top - 0.1).map((x) => x.h);
      const typed = idx.map((i) => tokens[i]).join(" ");
      if (!run.anchored) {
        // Without the word "hospital", be strict: an exact, fairly rare name of a real hospital.
        const rare = typedWords.every((w) => w.length >= 5 && (index.count.get(w) ?? 0) > 0 && (index.count.get(w) ?? 99) <= 25);
        const next = tokens[idx[idx.length - 1] + 1] ?? "";
        const place = /^(me|mein|mai|main|m|pe|par|aur|and|vs|ya|or|में|पर|और|या)$/.test(next) || skip.has(idx[idx.length - 1] + 1) || mentions.length > 0;
        if (!rare || !place) continue;
      }
      mentions.push({ typed, matches: rankMatches(best, city, opts.nearCity).slice(0, 6), used: idx });
    } else if (run.anchored) {
      mentions.push({ typed: idx.map((i) => tokens[i]).join(" "), matches: [], used: idx });
    }
  }
  return mentions.slice(0, 4);
}

/** Big hospital chains, so a sentence about one keeps its shape even if we have no entry for it. */
const FAMOUS = /^(apollo|appolo|fortis|max|medanta|manipal|kokilaben|narayana|lilavati|artemis|aster|care|kims|yashoda|jaslok|hinduja|chl|shalby|kokila|wockhardt|safdarjung|pgi|kem|cmc)$/;

/** Replaces known names with tags, so the intent model learns sentence shape instead of names. */
export function maskEntities(text: string, index: HospitalIndex | null): string {
  const tokens = words(text);
  const problem = findProblem(text);
  const cities = findCities(tokens);
  const hospitals = index ? findHospitals(text, index, { problemWords: problem?.used }) : [];
  const tag = new Map<number, string>();
  problem?.used.forEach((i) => tag.set(i, "xprob"));
  cities.forEach((c) => c.used.forEach((i) => tag.set(i, "xcity")));
  hospitals.forEach((h) => h.used.forEach((i) => tag.set(i, "xhosp")));
  tokens.forEach((t, i) => {
    if (!tag.has(i) && FAMOUS.test(t)) tag.set(i, "xhosp");
  });
  const out: string[] = [];
  tokens.forEach((t, i) => {
    const v = tag.get(i) ?? (HOSPITAL_ALIASES[0].typed.test(t) || HOSPITAL_ALIASES[1].typed.test(t) ? "xhosp" : /[\u0900-\u097F]/.test(t) ? romanize(t) : t);
    if (out[out.length - 1] !== v) out.push(v);
  });
  // A second hospital gets its own tag: naming two is the clearest sign of a comparison.
  let n = 0;
  return out.map((v) => (v === "xhosp" && ++n > 1 ? "xhosp2" : v)).join(" ");
}
