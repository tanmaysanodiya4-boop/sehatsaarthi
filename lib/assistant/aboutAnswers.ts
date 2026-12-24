/**
 * Straight answers about SehatSaarthi itself: is the data real, how good is the AI, who pays, and
 * what makes it different. Used by Saarthi chat and by the questions on /trust, so both always agree.
 */
import { MODEL_FACTS } from "../modelFacts";
import { PARTNER_PLANS, PREMIUM_PRICE_INR } from "../business";
import type { AssistantLang } from "./types";

type Text = Record<AssistantLang, string>;

export interface AboutAnswer {
  id: string;
  match: RegExp;
  question: { en: string; hi: string };
  answer: Text;
  link: { href: string; labelEn: string; labelHi: string };
}

const rows = MODEL_FACTS.totalRows.toLocaleString("en-IN");
const fee = PARTNER_PLANS[0].monthlyFeeInr.toLocaleString("en-IN");
const TRUST = { href: "/trust", labelEn: "How we work", labelHi: "हम कैसे काम करते हैं" };

export const ABOUT_ANSWERS: AboutAnswer[] = [
  {
    id: "about_doctor",
    match: /\b(are\s+(you|u)\s+(a\s+)?(real\s+)?doctor|replace\s+(a\s+|my\s+)?doctors?|instead\s+of\s+(a\s+)?doctor|(tum|aap|kya\s+ye)\s+doctor\s+(ho|hain|hai)|doctor\s+ki\s+jagah)\b|(तुम|आप)\s+डॉक्टर\s+(हो|हैं)|डॉक्टर की जगह/i,
    question: { en: "Does this replace a doctor?", hi: "क्या यह डॉक्टर की जगह ले सकता है?" },
    answer: {
      en: "No. I am an AI guide, not a doctor. I do not diagnose or suggest medicines. I help you choose the right doctor, know how soon to go, and see the likely cost. In an emergency I send you to 108 first.",
      hinglish: "Nahi. Main AI guide hoon, doctor nahi. Main bimari pakki nahi karta aur dawai nahi batata. Main sahi doctor chunne, kitni jaldi jaana hai, aur kharcha samajhne mein madad karta hoon. Emergency mein sabse pehle 108 batata hoon.",
      hi: "नहीं। मैं AI गाइड हूँ, डॉक्टर नहीं। मैं बीमारी पक्की नहीं करता और दवा नहीं बताता। मैं सही डॉक्टर चुनने, कितनी जल्दी जाना है, और खर्च समझने में मदद करता हूँ। आपातकाल में सबसे पहले 108 बताता हूँ।",
    },
    link: TRUST,
  },
  {
    id: "about_data",
    match: /\b((is|are)\s+(your|the|this|these)\s+(\w+\s+)?(data|prices?|hospitals?|doctors?|information)\s+(real|fake|true|correct|genuine)|(fake|real|asli|nakli|sach)\s+data|data\s+(asli|nakli|real|fake|sahi|sach)|where\s+(do|does|did)\s+(you|your|this|the)\s+.{0,20}(data|information|prices?)|data\s+(kahan|kaha|kidhar)\s+se)\b|डेटा\s+(असली|नकली|सही|कहां|कहाँ)/i,
    question: { en: "Is the data real?", hi: "क्या यह डेटा असली है?" },
    answer: {
      en: "Partly, and we label it. Hospital names and locations in Madhya Pradesh are real map data from OpenStreetMap. Prices, doctors and ratings are estimates or demo entries for now, not quotes or real people. When a hospital joins, its own prices replace our estimates.",
      hinglish: "Kuch asli hai, kuch nahi, aur hum dono saaf likhte hain. Madhya Pradesh ke hospital ke naam aur jagah OpenStreetMap ka asli data hai. Kharcha, doctor aur rating abhi anumaan ya demo hain. Jab hospital judta hai, to uske apne rate hamare anumaan ki jagah aa jaate hain.",
      hi: "कुछ असली है, कुछ नहीं, और हम दोनों साफ लिखते हैं। मध्य प्रदेश के अस्पतालों के नाम और जगह OpenStreetMap का असली डेटा है। खर्च, डॉक्टर और रेटिंग अभी अनुमान या डेमो हैं। जब अस्पताल जुड़ता है, तो उसके अपने रेट हमारे अनुमान की जगह आ जाते हैं।",
    },
    link: { href: "/trust#data-sources", labelEn: "See every data source", labelHi: "सभी डेटा स्रोत देखें" },
  },
  {
    id: "about_accuracy",
    match: /\b((are|is)\s+(you|u|this|it|the\s+(ai|app))\s+(accurate|reliable|correct|always\s+right)|how\s+accurate|can\s+i\s+trust\s+(you|u|this)|what\s+if\s+(you|u|it|the\s+ai)\s+(are|is|r)\s+wrong|(bharosa|yakeen)\s+(kar|karu|kaise)\w*|galat\s+(hua|bataya|ho\s+gaya)\s+to|kitna\s+sahi)\b|भरोसा कर|गलत (हुआ|बताया) तो|कितना सही/i,
    question: { en: "What if the AI is wrong?", hi: "अगर AI गलत हो तो?" },
    answer: {
      en: "I can be wrong, so I am built to be careful. Danger signs are caught by fixed safety rules, not by the AI's guess, and lead to 108. I never confirm a disease or name a medicine. Costs are shown as a range, not one number. Always confirm with a doctor and the hospital.",
      hinglish: "Main galat ho sakta hoon, isliye savdhaani rakhi gayi hai. Khatre ke lakshan pakke safety rules pakadte hain, AI ka andaaza nahi, aur 108 batate hain. Main bimari pakki nahi karta, dawai ka naam nahi deta. Kharcha ek number nahi, range mein dikhta hai. Doctor aur hospital se zaroor pakka kijiye.",
      hi: "मैं गलत हो सकता हूँ, इसलिए सावधानी रखी गई है। खतरे के लक्षण पक्के सुरक्षा नियम पकड़ते हैं, AI का अंदाज़ा नहीं, और 108 बताते हैं। मैं बीमारी पक्की नहीं करता, दवा का नाम नहीं देता। खर्च एक नंबर नहीं, सीमा में दिखता है। डॉक्टर और अस्पताल से ज़रूर पक्का कीजिए।",
    },
    link: TRUST,
  },
  {
    id: "about_model",
    match: /\b(which|what|konsa|kaunsa|kon\s*sa)\s+(ai|model|llm|algorithm)\b|\b(ai\s+model|machine\s+learning|(are\s+you|kya\s+tum|you\s+use)\s+(chat\s*gpt|gemini|gpt))\b|कौन सा (AI|एआई|मॉडल)/i,
    question: { en: "Which AI do you use, and did you build it?", hi: "आप कौन सा AI इस्तेमाल करते हैं?" },
    answer: {
      en: `Three parts. Fixed safety rules check every message first. Our own small model, which we trained, understands what you want and runs without any outside AI. Google Gemini only makes replies sound natural, and only if you turn on Smart replies. Our cost model was trained on ${rows} simulated bills, not real ones, so we show its error openly.`,
      hinglish: `Teen hisse hain. Pehle pakke safety rules har message dekhte hain. Phir hamara apna trained chhota model samajhta hai ki aapko kya chahiye, bina bahar ke AI ke. Google Gemini sirf jawab ko natural banata hai, wo bhi jab aap Smart replies on karein. Kharche wala model ${rows} simulated bill par trained hai, asli bill par nahi, isliye uski galti bhi khul kar dikhate hain.`,
      hi: `तीन हिस्से हैं। पहले पक्के सुरक्षा नियम हर संदेश देखते हैं। फिर हमारा अपना छोटा मॉडल समझता है कि आपको क्या चाहिए, बिना बाहर के AI के। Google Gemini सिर्फ जवाब को सहज बनाता है, वह भी जब आप Smart replies चालू करें। खर्च वाला मॉडल ${rows} बनाए गए बिलों पर सीखा है, असली बिलों पर नहीं, इसलिए उसकी गलती भी खुलकर दिखाते हैं।`,
    },
    link: { href: "/trust#model-card", labelEn: "See the model's test results", labelHi: "मॉडल के नतीजे देखें" },
  },
  {
    id: "about_different",
    match: /\b(practo|apollo\s*(24|247)|1mg|pharmeasy|google\s+maps|chat\s*gpt\s+se)\b|\b(different|better|alag|behtar)\s+(from|than|kaise|kya)\b.{0,30}\b(app|apps|others?|website|google)?|प्रैक्टो|अलग कैसे/i,
    question: { en: "How is this different from a doctor-booking app?", hi: "यह डॉक्टर बुकिंग ऐप से अलग कैसे है?" },
    answer: {
      en: "Booking apps help once you know which doctor you want. We help one step earlier: which doctor, how soon, and what it will really cost with travel, food, stay and Ayushman counted. It works in Hindi, Hinglish and English, and is made for small towns.",
      hinglish: "Booking app tab kaam aati hai jab aapko pata ho kaunsa doctor chahiye. Hum usse pehle madad karte hain: kaunsa doctor, kitni jaldi, aur asal kharcha kitna, jisme aana-jaana, khana, rukna aur Ayushman sab juda ho. Hindi, Hinglish aur English mein, chhote shehron ke liye.",
      hi: "बुकिंग ऐप तब काम आता है जब आपको पता हो कौन सा डॉक्टर चाहिए। हम उससे पहले मदद करते हैं: कौन सा डॉक्टर, कितनी जल्दी, और असल खर्च कितना, जिसमें आना-जाना, खाना, रुकना और आयुष्मान सब जुड़ा हो। हिंदी, हिंग्लिश और अंग्रेज़ी में, छोटे शहरों के लिए।",
    },
    link: { href: "/cost?view=real", labelEn: "See Asli Kharcha", labelHi: "असली खर्च देखें" },
  },
  {
    id: "about_money",
    match: /\b(how\s+(do|does|will)\s+(you|this|the\s+app|sehat\s*saarthi)\s+(make|earn)|business\s+model|revenue|(paise|paisa)\s+(kaise|kahan\s+se)\s+(kama|aat)\w*|kamai|commission|paid\s+rank\w*|(pay|paise\s+de)\w*\s+.{0,25}(rank|top|upar)\w*|sponsored)\b|पैसे कैसे कमा|कमीशन|कमाई/i,
    question: { en: "How do you earn? Can a hospital pay to rank higher?", hi: "आप कमाते कैसे हैं? क्या अस्पताल पैसे देकर ऊपर आ सकता है?" },
    answer: {
      en: `Patients use it free. Hospitals pay a fixed monthly fee, from ₹${fee}, for software to manage appointment requests. We take no commission per patient. Trusted partners get a small boost in the list, always labelled, never in an emergency, and they lose it if patients rate them badly. Families can add Premium for ₹${PREMIUM_PRICE_INR} a month. Billing is not live yet.`,
      hinglish: `Mareez ke liye free hai. Hospital appointment sambhalne ke software ke liye har mahine tay fee dete hain, ₹${fee} se shuru. Mareez par koi commission nahi. Trusted partner list mein thoda upar dikhte hain, par unpar hamesha partner likha hota hai, emergency mein aisa kabhi nahi hota, aur mareez kharab rating dein to ye fayda hat jaata hai. Parivar chahe to ₹${PREMIUM_PRICE_INR} mahine mein Premium le sakta hai. Abhi billing shuru nahi hui hai.`,
      hi: `मरीज़ के लिए मुफ़्त है। अस्पताल अपॉइंटमेंट संभालने के सॉफ्टवेयर के लिए हर महीने तय शुल्क देते हैं, ₹${fee} से शुरू। मरीज़ पर कोई कमीशन नहीं। भरोसेमंद पार्टनर सूची में थोड़ा ऊपर दिखते हैं, पर उन पर हमेशा पार्टनर लिखा होता है, इमरजेंसी में ऐसा कभी नहीं होता, और मरीज़ ख़राब रेटिंग दें तो यह फ़ायदा हट जाता है। परिवार चाहे तो ₹${PREMIUM_PRICE_INR} महीने में Premium ले सकता है। अभी बिलिंग शुरू नहीं हुई है।`,
    },
    link: { href: "/partners", labelEn: "Plans for hospitals", labelHi: "अस्पतालों के प्लान" },
  },
  {
    id: "about_sell",
    match: /\b(sell\w*\s+(my|our|the|user|patient)?\s*(data|information|details)|data\s+.{0,25}(bech\w*|sell\w*|sold)|(share|give)\s+(my|our)\s+(data|details)\s+(with|to)\s+hospitals?)\b|डेटा.{0,20}बेच/i,
    question: { en: "Do you sell or share my data?", hi: "क्या आप मेरा डेटा बेचते हैं?" },
    answer: {
      en: "No, we never sell it. A hospital gets your name, phone and request only when you tick the consent box for that request. The bill or report you scan never leaves your phone. If you tap the button for a simpler summary, only totals or test names go to the AI, never your name. You can delete your data at any time.",
      hinglish: "Nahi, hum data kabhi nahi bechte. Hospital ko aapka naam, phone aur request tabhi milta hai jab aap us request par sehmati ka box tick karte hain. Scan kiya bill ya report aapke phone se bahar nahi jaata. Aasan summary ka button dabane par sirf total ya test ke naam AI ko jaate hain, aapka naam nahi. Aap apna data kabhi bhi hata sakte hain.",
      hi: "नहीं, हम डेटा कभी नहीं बेचते। अस्पताल को आपका नाम, फ़ोन और अनुरोध तभी मिलता है जब आप उस अनुरोध पर सहमति का बॉक्स टिक करते हैं। स्कैन किया बिल या रिपोर्ट आपके फ़ोन से बाहर नहीं जाता। आसान सारांश का बटन दबाने पर सिर्फ कुल रकम या टेस्ट के नाम AI को जाते हैं, आपका नाम नहीं। आप अपना डेटा कभी भी हटा सकते हैं।",
    },
    link: TRUST,
  },
];

ABOUT_ANSWERS.push(
  {
    id: "about_cost",
    match: /\b(how\s+(do|did|does)\s+(you|this|it|the\s+app)\s+(calculate|work\s+out|estimate|get|know|predict)\s+.{0,25}(cost|price|kharcha|bill)\w*|(kharcha|cost|price)\s+(kaise|kese)\s+(nikal|pata|calculate|batat|nikaal)\w*)\b|खर्च कैसे (निकाल|पता|बता)/i,
    question: { en: "How do you work out the cost?", hi: "खर्च कैसे निकालते हैं?" },
    answer: {
      en: "We start with a usual price for the treatment, then adjust it for the city, hospital type, room and days of stay. Then we add travel, food and stay for the family, and subtract Ayushman cover if you have it. It is an estimate, so ask the hospital for a written quote before admission.",
      hinglish: "Pehle ilaaj ka aam kharcha lete hain, phir use shehar, hospital ke type, room aur kitne din rukna hai, uske hisaab se badalte hain. Uske baad parivar ka aana-jaana, khana aur rukna jodte hain, aur Ayushman ho to wo ghatate hain. Ye anumaan hai, isliye bharti se pehle hospital se likhit kharcha zaroor maangiye.",
      hi: "पहले इलाज का आम खर्च लेते हैं, फिर उसे शहर, अस्पताल के प्रकार, कमरे और रुकने के दिनों के हिसाब से बदलते हैं। उसके बाद परिवार का आना-जाना, खाना और रुकना जोड़ते हैं, और आयुष्मान हो तो घटाते हैं। यह अनुमान है, इसलिए भर्ती से पहले अस्पताल से लिखित खर्च ज़रूर मांगिए।",
    },
    link: { href: "/cost?view=real", labelEn: "See Asli Kharcha", labelHi: "असली खर्च देखें" },
  },
  {
    id: "about_missing",
    match: /\b((what|which).{0,25}(not\s+(ready|working|done)|missing|limitations?|weakness\w*|drawbacks?)|(your|app)\s+(limitations?|weakness\w*)|kya\s+kami\w*|kamzori|kya\s+nahi\s+kar\s+sakt\w*)\b|कमज़ोरी|क्या कमी/i,
    question: { en: "What is not ready yet?", hi: "अभी क्या तैयार नहीं है?" },
    answer: {
      en: "No real hospital has joined yet, so partner hospitals and doctor calls are a demo. Prices are estimates. We have not confirmed which hospitals accept Ayushman, so call before you go. Bed status shows only when a hospital updates it. We cover Madhya Pradesh only.",
      hinglish: "Abhi koi asli hospital nahi juda hai, isliye partner hospital aur doctor call demo hain. Kharcha anumaan hai. Kaunsa hospital Ayushman leta hai ye hamne pakka nahi kiya, isliye jaane se pehle call kijiye. Bed ki jaankari tabhi dikhti hai jab hospital update kare. Abhi sirf Madhya Pradesh hai.",
      hi: "अभी कोई असली अस्पताल नहीं जुड़ा है, इसलिए पार्टनर अस्पताल और डॉक्टर कॉल डेमो हैं। खर्च अनुमान है। कौन सा अस्पताल आयुष्मान लेता है यह हमने पक्का नहीं किया, इसलिए जाने से पहले कॉल कीजिए। बेड की जानकारी तभी दिखती है जब अस्पताल अपडेट करे। अभी सिर्फ मध्य प्रदेश है।",
    },
    link: TRUST,
  }
);

export function findAboutAnswer(text: string): AboutAnswer | undefined {
  // Selling data must win over the general money question.
  const order = ["about_sell", "about_doctor", "about_model", "about_data", "about_cost", "about_accuracy", "about_missing", "about_money", "about_different"];
  return order.map((id) => ABOUT_ANSWERS.find((a) => a.id === id)!).find((a) => a.match.test(text));
}
