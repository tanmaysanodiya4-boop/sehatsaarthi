"""
Hand-written building blocks for the triage model: how families in small towns describe danger,
ordinary illness, and things that only SOUND dangerous. Each core phrase is wrapped with a random
person, opening and ending, so the model learns the signs and not the names around them.

"P" is replaced by a person ("mere papa ko", "dadi ko"). No real person's words are used.
"""

from __future__ import annotations

import random
import re

PEOPLE = {
    "ro": ["papa ko", "mummy ko", "mere pitaji ko", "dadi ko", "dada ji ko", "mere pati ko", "meri biwi ko", "bhai ko", "meri behen ko", "chacha ko", "padosi ko", "mere dost ko", "nana ji ko", "sasur ji ko", "mujhe", "ek aadmi ko", "bua ko", "mami ko"],
    "hi": ["पापा को", "मम्मी को", "दादी को", "दादाजी को", "मेरे पति को", "मेरी पत्नी को", "भाई को", "चाचा को", "पड़ोसी को", "मुझे", "नानी को", "ससुर जी को", "एक आदमी को", "मेरे दोस्त को"],
    "en": ["my father", "my mother", "my husband", "my wife", "my grandfather", "my uncle", "my friend", "one man here", "my brother", "my grandmother"],
}
OPEN = {
    "ro": ["", "", "", "", "sir ", "bhaiya ", "hello ", "doctor sahab ", "suno ", "arre ", "please ", "bhai ", "are koi hai ", "jaldi batao "],
    "hi": ["", "", "", "", "डॉक्टर साहब ", "भैया ", "सुनिए ", "अरे ", "जल्दी बताओ ", "कोई है क्या "],
    "en": ["", "", "", "sir ", "hello ", "please ", "doctor ", "hey "],
}
END_DANGER = {
    "ro": ["", "", "", "", " kya kare", " jaldi batao", " kuch samajh nahi aa raha", " ghar pe akele hai", " dar lag raha hai", " abhi abhi hua", " 10 minute se", " gaadi bhej do", " please help", " kaha le jaye", " aadhe ghante se"],
    "hi": ["", "", "", "", " क्या करें", " जल्दी बताइए", " कुछ समझ नहीं आ रहा", " अभी अभी हुआ है", " बहुत डर लग रहा है", " गाड़ी भेज दो", " दस मिनट से", " कहां ले जाएं"],
    "en": ["", "", "", " what to do", " please help", " since 10 minutes", " just now", " tell fast", " we are alone at home", " where to take"],
}
END_CALM = {
    "ro": ["", "", "", "", " kya karu", " kisko dikhau", " koi upay batao", " kaunse doctor ke paas jau", " 1 hafte se", " kaafi din se", " mahine bhar se", " ilaj batao", " thoda guide karo", " dikhana hai"],
    "hi": ["", "", "", "", " क्या करूं", " किसको दिखाऊं", " कोई उपाय बताइए", " काफी दिन से", " एक हफ्ते से", " इलाज बताइए", " महीने भर से", " कौन से डॉक्टर के पास जाऊं"],
    "en": ["", "", "", " what should i do", " which doctor to see", " since one week", " for many days", " please guide", " since last month"],
}

# kind of danger -> language -> things people say
DANGER = {
    "heart attack": {
        "ro": ["P chhati me jakdan hai aur pasina aa raha hai", "P seene pe patthar rakha ho aisa lag raha hai", "P sine me dard uth ke baaye haath me ja raha hai", "P chati bhari ho gayi hai saath me ghabrahat aur thanda pasina", "P chest me dard aur jabde tak ja raha hai", "P seene me jalan jaisa tez dard hai aur ulti jaisa lag raha hai pasine se bheeg gaye", "P chhati pakad ke baith gaye hai bol rahe hai saans nahi aa rahi", "P left side chest me dabav hai haath sunn pad raha hai", "chest pain ho raha hai kandhe tak aur chakkar aa rahe hai", "P achanak chhati me dard utha aur gir gaye", "P dil ki jagah dabav lag raha hai aur poora sharir thanda", "seene me bahut bhaari pan hai baaya kandha dukh raha hai pasina ruk nahi raha", "P dhadkan ruk ruk ke chal rahi hai aur chati me dard", "P gym karte hue seene me dard hua aur behosh jaisa lag raha hai", "P chati me dard hai aur baya hath uth nahi raha", "P chest tight ho gaya hai aur jabda dukh raha hai", "P seena dab raha hai pasine se tar batar ho gaye"],
        "hi": ["P सीने में जकड़न है और पसीना आ रहा है", "P छाती पर पत्थर जैसा वजन लग रहा है", "P सीने का दर्द बाएं हाथ में जा रहा है", "P छाती में भारीपन और ठंडा पसीना आ रहा है", "P सीने में तेज दर्द है और जबड़े तक जा रहा है", "P छाती पकड़ कर बैठ गए हैं घबराहट हो रही है", "P अचानक छाती में दर्द उठा और गिर गए", "P सीने में दबाव है और बायां हाथ सुन्न हो रहा है", "P छाती में दर्द के साथ चक्कर और उल्टी जैसा लग रहा है"],
        "en": ["P has tightness in chest and sweating a lot", "P is having chest pain going to left arm", "P feels heavy weight on chest and jaw is paining", "P is holding chest and cannot stand", "chest pressure and left hand numb with cold sweat", "P has crushing pain in the chest since few minutes", "chest pain spreading to shoulder and feeling faint", "P collapsed after saying chest is paining"],
    },
    "stroke": {
        "ro": ["P munh ek taraf latak gaya hai", "P muh tedha ho gaya bol nahi pa rahe", "P aadha sharir kaam nahi kar raha achanak se", "P zubaan ladkhada rahi hai aur ek haath uth nahi raha", "P awaz ladkhada rahi hai saaf nahi bol pa rahe", "P ek taraf ka haath pair sunn ho gaya achanak", "P subah uthe to muh tircha tha aur bol nahi pa rahe", "P achanak dikhna band hua aur chal nahi pa rahe ladkhada rahe hai", "P right side ka haath aur pair jaan nahi hai", "P baat samajh nahi aa rahi aur muh se laar gir rahi hai ek side se", "P hath se glass chhut gaya aur ab haath hil nahi raha bolne me dikkat", "P chehra ek side se latka hua hai", "P mooh tedha aur baat atak rahi hai", "P boli band ho gayi achanak aur daya haath dheela pad gaya", "P face ek side gir gaya hai haath me taakat nahi"],
        "hi": ["P मुंह एक तरफ लटक गया है", "P मुंह टेढ़ा हो गया और बोल नहीं पा रहे", "P आधा शरीर काम नहीं कर रहा अचानक से", "P जुबान लड़खड़ा रही है और हाथ नहीं उठ रहा", "P एक तरफ का हाथ पैर सुन्न हो गया", "P अचानक बोलना बंद हो गया", "P चेहरा एक तरफ से लटका हुआ है", "P दाहिना हाथ बेजान हो गया और आवाज साफ नहीं निकल रही", "P सुबह से मुंह तिरछा है और बात अटक रही है"],
        "en": ["P face is drooping on one side", "P cannot lift one arm and speech is slurred", "P suddenly cannot speak and right side is weak", "P mouth became crooked and words are not clear", "P left hand and leg stopped working suddenly", "P is talking unclear and one side of face is down", "sudden weakness on one side and not able to talk"],
    },
    "breathing": {
        "ro": ["P saans nahi aa rahi", "P saans phool rahi hai bol bhi nahi pa rahe", "P hoth neele pad gaye hai", "P dam ghut raha hai", "P gale me kuch atak gaya saans nahi le pa rahe", "P asthma ka attack aaya hai pump se bhi aaram nahi", "P inhaler kaam nahi kar raha saans ukhad rahi hai", "P zor zor se saans le rahe hai baith bhi nahi pa rahe", "P saans lene me bahut takleef ho rahi hai chehra neela", "P oxygen 80 dikha raha hai saans tez", "P moongfali gale me fas gayi khaas bhi nahi pa rahe", "P gala sooj gaya hai aur saans band ho rahi hai", "P saans ruk ruk ke aa rahi hai", "P sans atak rahi hai aankhe upar ho rahi hai", "P leta nahi ja raha saans ghut rahi hai"],
        "hi": ["P सांस नहीं आ रही", "P होंठ नीले पड़ गए हैं", "P दम घुट रहा है", "P गले में कुछ अटक गया है सांस नहीं ले पा रहे", "P दमे का दौरा पड़ा है पंप से आराम नहीं", "P सांस उखड़ रही है", "P सांस लेने में बहुत तकलीफ है बोल नहीं पा रहे", "P गला सूज गया और सांस बंद हो रही है", "P सांस रुक रुक कर आ रही है"],
        "en": ["P cannot breathe properly", "P lips are turning blue", "P is choking on food", "P has asthma attack and inhaler is not helping", "P is gasping for air", "P is struggling to breathe and cannot talk", "throat swelling and breathing is getting hard", "P oxygen level is 78 and breathing fast"],
    },
    "heavy bleeding or injury": {
        "ro": ["P bike se gir gaye sar se khoon nikal raha hai", "P chhat se gir gaye uth nahi pa rahe", "P haath kat gaya khoon band nahi ho raha", "P pet me chaku lag gaya", "P gaadi ne takkar maar di pair mud gaya hai haddi dikh rahi hai", "P sir me chot lagi hai aur ulti ho rahi hai", "P machine me ungli kat gayi alag ho gayi", "P kaanch lag gaya bahut khoon beh raha hai", "P sar phat gaya khoon hi khoon hai", "P tractor se gir gaye kamar hil nahi rahi", "P seedhi se gire sir pe lagi ab neend me ja rahe hai", "P accident hua hai hosh me nahi hai", "P gehra zakhm hai kapda bhi bheeg gaya khoon se", "P ped se gir gaya haddi bahar aa gayi", "P kulhadi lag gayi pair me khoon ki dhaar nikal rahi hai", "P truck wale ne uda diya road pe pade hai", "P nas kat gayi hai khoon ruk nahi raha"],
        "hi": ["P सिर से खून निकल रहा है बाइक से गिर गए", "P छत से गिर गए उठ नहीं पा रहे", "P हाथ कट गया खून बंद नहीं हो रहा", "P गाड़ी ने टक्कर मार दी", "P सिर में चोट लगी है और उल्टी हो रही है", "P उंगली मशीन में कट गई", "P सिर फट गया है", "P पेड़ से गिर गया हड्डी बाहर दिख रही है", "P गहरा घाव है खून रुक नहीं रहा", "P सीढ़ी से गिरे और अब होश में नहीं हैं"],
        "en": ["P fell from roof and cannot get up", "P head is bleeding after bike accident", "P cut the hand deeply and blood is not stopping", "P was hit by a car and leg bone is visible", "P hit head and is vomiting now", "finger got cut off in machine", "P is bleeding a lot from the leg", "P fell from stairs and is getting very sleepy"],
    },
    "unconscious or fit": {
        "ro": ["P behosh ho gaye hai uth nahi rahe", "P jhatke aa rahe hai ruk nahi rahe", "P mirgi ka daura pada hai muh se jhaag aa raha", "P hosh nahi aa raha pani bhi maara muh pe", "P gir gaye aankhe khuli hai par jawab nahi de rahe", "P sharir akad gaya hai aur kaanp rahe hai jhaag nikal raha hai", "P hila hila ke dekha koi jawab nahi", "P achanak chakkar khake gire aur ab uth nahi rahe", "P daura 5 minute se chal raha hai", "P aankh palat gayi hai aur haath pair patak rahe", "P bathroom me gire mile bol nahi rahe", "P neend se uth hi nahi rahe hila rahe hai fir bhi", "P daant bhinch gaye hai aur jhatke lag rahe hai", "P nabz nahi mil rahi"],
        "hi": ["P बेहोश हो गए हैं उठ नहीं रहे", "P झटके आ रहे हैं रुक नहीं रहे", "P मिर्गी का दौरा पड़ा है मुंह से झाग आ रहा है", "P होश नहीं आ रहा पानी भी डाला", "P शरीर अकड़ गया है और झाग निकल रहा है", "P कोई जवाब नहीं दे रहे", "P आंखें पलट गई हैं", "P चक्कर खाकर गिरे और उठ नहीं रहे", "P नब्ज नहीं मिल रही"],
        "en": ["P fainted and is not waking up", "P is having seizure and it is not stopping", "P has foam from mouth and body is shaking", "P is not responding to anything", "P collapsed and eyes are rolled up", "P is unconscious on the floor", "P is having fits again and again"],
    },
    "poison or bite": {
        "ro": ["P saanp ne kaat liya khet me", "P phenyl pi liya galti se", "P keetnashak pi liya", "bachche ne harpic pi liya", "P bichhu ne kaat liya pair sooj raha hai", "P bahut saari neend ki goliya kha li", "P chuhe maarne ki dawa kha li", "bachche ne mitti ka tel pi liya", "P khet me dawai chhidakte hue ulti aur muh se jhaag", "P saap ne das liya pair kaala pad raha", "bacche ne dadi ki sugar ki goliya kha li", "P sulphas kha liya", "P tezaab pi gaya", "P madhumakhi ne bahut jagah kaata muh sooj gaya", "chhote bachche ko bichhu ka dank laga ro raha hai pasina aa raha", "P kuch zehreela kha liya ulti ho rahi hai", "P naag ne kaat liya aankhe band ho rahi hai", "bacche ne button wala cell nigal liya"],
        "hi": ["P सांप ने काट लिया", "P फिनाइल पी लिया गलती से", "P कीटनाशक पी लिया", "बच्चे को बिच्छू ने डंक मार दिया", "P बहुत सारी गोलियां खा लीं", "बच्चे ने मिट्टी का तेल पी लिया", "P चूहे मारने की दवा खा ली", "P सांप ने डस लिया पैर सूज रहा है", "P जहर जैसा कुछ खा लिया उल्टी हो रही है", "बच्चे ने टॉयलेट क्लीनर पी लिया"],
        "en": ["P was bitten by a snake in the field", "child drank phenyl by mistake", "P swallowed too many tablets", "small child stung by scorpion and crying a lot", "P drank pesticide", "baby ate rat poison", "P snake bite leg is swelling", "child swallowed button battery"],
    },
    "burn or shock": {
        "ro": ["P garam tel gir gaya poora haath jal gaya", "P current lag gaya chipak gaye the", "P gas cylinder phat gaya jal gaye hai", "P kapdo me aag lag gayi chhati jal gayi", "bacche pe ubalta doodh gir gaya pet aur pair jal gaya", "P bijli ka jhatka laga gir gaye", "P pressure cooker phat gaya muh jal gaya", "P stove se aag lag gayi chamdi nikal rahi hai", "P transformer se current laga behosh hai", "P 11000 line chhu li", "P garam paani se peeth poori jal gayi chhale pad gaye", "P acid gir gaya chehre pe", "P patakhe se aankh aur chehra jal gaya", "bachche ne plug me ungli daal di jhatka laga hil nahi raha"],
        "hi": ["P गरम तेल गिर गया पूरा हाथ जल गया", "P करंट लग गया", "P गैस सिलेंडर फट गया जल गए हैं", "P कपड़ों में आग लग गई", "बच्चे पर उबलता दूध गिर गया पेट जल गया", "P बिजली का झटका लगा और गिर गए", "P चेहरा जल गया है चमड़ी निकल रही है", "P कुकर फट गया मुंह जल गया", "P तेजाब गिर गया"],
        "en": ["P got electric shock and fell down", "hot oil fell on P and the whole arm is burnt", "P clothes caught fire and chest is burnt", "boiling water fell on child stomach and legs", "gas cylinder blast P is burnt badly", "P touched live wire and is not moving", "P face is burnt skin is coming off"],
    },
    "pregnancy danger": {
        "ro": ["biwi 8 mahine pregnant hai khoon aa raha hai", "pet me bachcha hil nahi raha kal se", "delivery ka dard shuru ho gaya hai hospital door hai", "paani ki thaili phat gayi 7 mahina hai", "garbhvati hai jhatke aa rahe hai", "bahu ko 9 mahina hai dard uth raha hai bachcha aane wala hai", "pregnant hu sir me tez dard aur aankho ke aage dhundhla dikh raha hai", "delivery ke baad khoon ruk nahi raha", "bachche ka sir dikh raha hai kya kare", "pregnant wife ka pet me achanak bahut tez dard aur khoon", "4 mahine ki pregnancy hai aur khoon ke thakke aa rahe hai", "bhabhi ko daura pada hai pet se hai wo", "patni pet se hai bp 170 hai aur sar fat raha hai chakkar", "ghar pe hi delivery ho gayi bachcha ro nahi raha", "pet se hu aur bahut zyada bleeding ho rahi hai", "bachche ki harkat band ho gayi hai pet me", "prasav pida shuru gaadi nahi mil rahi"],
        "hi": ["पत्नी आठ महीने की गर्भवती है खून आ रहा है", "पेट में बच्चा हिल नहीं रहा", "प्रसव का दर्द शुरू हो गया है अस्पताल दूर है", "पानी की थैली फट गई है", "गर्भवती बहू को झटके आ रहे हैं", "डिलीवरी के बाद खून बंद नहीं हो रहा", "बच्चे का सिर दिख रहा है क्या करें", "गर्भवती हूं सिर में तेज दर्द और धुंधला दिख रहा है", "घर पर डिलीवरी हो गई बच्चा रो नहीं रहा", "नौवां महीना है और बच्चे की हलचल बंद है"],
        "en": ["my wife is 8 months pregnant and bleeding heavily", "baby is not moving in the stomach since morning", "labour pain started and no vehicle", "water broke at 7 months", "pregnant and severe headache with blurred vision", "bleeding not stopping after delivery", "pregnant sister is having fits", "baby is coming out now what to do"],
    },
    "sick baby": {
        "ro": ["bachcha doodh nahi pee raha aur sust pada hai", "navjaat bachcha neela pad raha hai", "10 din ka bachcha hai bukhar hai aur utha nahi raha", "bacche ki pasli chal rahi hai saans tez hai", "bukhar me bacche ko jhatke aa rahe hai", "chhota bachcha ro bhi nahi raha dheela pad gaya", "1 mahine ka baby doodh chhod diya thanda pad raha hai", "bachchi ko tez bukhar aur aankhe palat rahi hai", "baby saans lete waqt aawaz kar raha hai chhati andar dhans rahi hai", "bachcha uth nahi raha subah se so raha hai jaga rahe hai fir bhi", "newborn ka shareer peela aur doodh nahi pee raha sust hai", "bacche ka talu dhans gaya hai dast ho rahe hai aur aansu nahi aa rahe", "6 mahine ka bachcha kal se kuch nahi pee raha bejaan sa hai"],
        "hi": ["बच्चा दूध नहीं पी रहा और सुस्त पड़ा है", "नवजात बच्चा नीला पड़ रहा है", "बच्चे की पसली चल रही है सांस तेज है", "बुखार में बच्चे को झटके आ रहे हैं", "छोटा बच्चा रो भी नहीं रहा ढीला पड़ गया", "दस दिन का बच्चा है ठंडा पड़ रहा है", "बच्ची को तेज बुखार है और आंखें पलट रही हैं", "बच्चा उठ नहीं रहा बेजान सा है"],
        "en": ["newborn is not drinking milk and very sleepy", "baby is turning blue", "my baby is breathing very fast and chest going inside", "child has fits with high fever", "10 day old baby is cold and not crying", "baby is limp and not opening eyes", "infant not feeding since yesterday and not waking"],
    },
    "severe infection or dehydration": {
        "ro": ["P 104 bukhar hai aur ulti seedhi baatein kar rahe hai", "P gardan akad gayi hai tez bukhar me aur roshni chubh rahi hai", "P 20 baar dast ho gaye khade nahi ho pa rahe", "P ulti dast se halat kharab peshab nahi aa raha", "P tez bukhar me pehchan nahi rahe", "P dast ruk nahi rahe aankhe dhans gayi hai", "P bukhar me badbada rahe hai hosh theek nahi", "P dengue hai platelets 15000 masudo se khoon", "P haija jaisa ho gaya paani jaisa dast aur haath pair thande", "P subah se ulti pe ulti ab uthne ki taakat nahi", "P bukhar bahut tez sharir pe laal daane aur gardan nahi mud rahi", "P loose motion se itni kamzori ki aankh nahi khol rahe", "P bukhar utar nahi raha aur ab behki behki baat", "P pani tak nahi pach raha 2 din se peshab band"],
        "hi": ["P तेज बुखार है और उल्टी सीधी बातें कर रहे हैं", "P गर्दन अकड़ गई है और तेज बुखार है", "P बीस बार दस्त हो गए खड़े नहीं हो पा रहे", "P उल्टी दस्त से पेशाब बंद है", "P बुखार में पहचान नहीं रहे", "P दस्त रुक नहीं रहे आंखें धंस गई हैं", "P बुखार में बड़बड़ा रहे हैं होश ठीक नहीं", "P पानी जैसे दस्त और हाथ पैर ठंडे"],
        "en": ["P has high fever and is talking nonsense", "P neck is stiff with very high fever", "P had loose motion 20 times and cannot stand", "P is vomiting everything and no urine since morning", "P is confused with 104 fever", "P is too weak to open eyes after vomiting and diarrhea"],
    },
    "severe belly pain or blood": {
        "ro": ["P khoon ki ulti hui", "P pet pathar jaisa sakht ho gaya bahut dard", "P latrine kaali aa rahi hai aur chakkar", "P achanak pet me aisa dard ki seedhe nahi ho pa rahe", "P ulti me khoon aa raha hai", "P pet phool gaya hai aur gas bhi pass nahi ho rahi ulti ho rahi", "P pet dard se tadap rahe hai", "P right side neeche pet me bahut tez dard aur bukhar ulti chhoo bhi nahi sakte", "P latrine me bahut saara khoon aaya aur gir gaye", "P coffee jaisi ulti ho rahi hai", "P pet dard se dohre ho gaye hai pasina aa raha", "P potty me khoon hi khoon chakkar aa raha hai", "P pet ka dard bardasht ke bahar hai pet kada hai"],
        "hi": ["P खून की उल्टी हुई", "P पेट पत्थर जैसा सख्त हो गया है", "P काला मल आ रहा है और चक्कर आ रहे हैं", "P पेट दर्द से तड़प रहे हैं", "P उल्टी में खून आ रहा है", "P पेट फूल गया है और असहनीय दर्द है", "P मल में बहुत खून आया और गिर गए", "P पेट छूने नहीं दे रहे बहुत तेज दर्द और बुखार"],
        "en": ["P is vomiting blood", "P stomach is hard like stone and unbearable pain", "P has black stool and feeling dizzy", "sudden severe stomach pain cannot stand straight", "P passed a lot of blood in stool and fainted", "P has terrible belly pain and cannot be touched"],
    },
    "sugar emergency": {
        "ro": ["P sugar ke mareez hai kaanp rahe hai aur pasina aa raha", "P insulin lagaya tha ab uth nahi rahe", "P sugar 40 ho gayi hai", "P sugar low ho gaya behosh jaise ho rahe hai", "P sugar 550 hai aur saans tez ulti ho rahi", "P sugar ki goli kha ke khana nahi khaya ab bol nahi pa rahe", "P diabetes hai achanak ajeeb baatein kar rahe thanda pasina", "P sugar gir gayi hai aankh nahi khol rahe", "P machine me HI likha aa raha hai aur sust pade hai", "P sugar bahut kam hai haath pair kaanp rahe", "P sugar wale hai subah se jaga rahe hai uth nahi rahe"],
        "hi": ["P शुगर है और कांप रहे हैं पसीना आ रहा है", "P इंसुलिन लगाया था अब उठ नहीं रहे", "P शुगर 40 हो गई है", "P शुगर कम हो गई बेहोश जैसे हो रहे हैं", "P शुगर की बीमारी है अचानक अजीब बातें कर रहे हैं", "P शुगर गिर गई है आंख नहीं खोल रहे", "P शुगर 500 के ऊपर है और उल्टी हो रही है सुस्त हैं"],
        "en": ["P is diabetic and suddenly confused and sweating", "P sugar is 45 and shaking", "P took insulin and is not waking up", "P sugar dropped and cannot speak", "P sugar is above 500 and vomiting and drowsy"],
    },
}

CARE = {
    "Cardiology": {"ro": ["bp 150 95 rehta hai", "kabhi kabhi dhadkan tez ho jaati hai", "bp ki dawai chal rahi hai follow up karana hai", "heart ka checkup karwana hai umar 50 hai", "2 saal pehle stent laga tha ab routine jaanch", "seedhi chadhne pe thoda haanf jata hu bp bhi hai", "cholesterol badha hua aaya hai report me", "pair me halki soojan aur bp high rehta hai", "dil ki dhadkan kabhi kabhi miss hoti hai", "high bp ki problem hai dawai badalni hai"], "hi": ["बीपी 150 रहता है", "कभी कभी धड़कन तेज हो जाती है", "दिल की जांच करानी है", "बीपी की दवा चल रही है दोबारा दिखाना है", "कोलेस्ट्रॉल बढ़ा हुआ है"], "en": ["my bp is always high", "heart beats fast sometimes", "want heart check up", "cholesterol is high in report", "old heart patient need follow up"]},
    "Dental": {"ro": ["daant me dard hai", "daadh me keeda lag gaya", "masude sooj gaye hai", "thanda garam lagta hai daant me", "akal daadh nikal rahi hai", "daant hil raha hai", "brush karte waqt masudo se khoon aata hai", "daant peele hai safai karani hai", "daant toot gaya aadha", "muh se badbu aati hai masude kharab hai", "bacche ke daant tedhe hai", "daant me cavity hai filling karani hai"], "hi": ["दांत में दर्द है", "दाढ़ में कीड़ा लगा है", "मसूड़े सूज गए हैं", "ठंडा गरम लगता है दांत में", "दांत हिल रहा है", "मसूड़ों से खून आता है ब्रश करते समय"], "en": ["my tooth is paining", "gums are bleeding when i brush", "cavity in tooth", "wisdom tooth pain", "teeth sensitive to cold water"]},
    "Dermatology": {"ro": ["daad ho gaya hai khujli hoti hai", "chehre pe pimple hai", "baal jhad rahe hai", "safed daag ho gaye hai", "skin pe laal chakatte aur khujli", "jaangh me khujli hoti hai raat ko", "naakhun kaale pad rahe hai", "dandruff bahut hai", "jhaiya ho gayi hai chehre pe", "haath ki chamdi nikal rahi hai", "eczema hai saalo se", "ghamori ho gayi peeth pe", "pair ki ungliyo ke beech gal raha hai", "sir me rusi aur baal gir rahe"], "hi": ["दाद हो गया है खुजली होती है", "चेहरे पर मुंहासे हैं", "बाल झड़ रहे हैं", "सफेद दाग हो रहे हैं", "चमड़ी पर लाल चकत्ते हैं", "रात को बहुत खुजली होती है"], "en": ["itching on skin", "hair fall is too much", "pimples on face", "white patches on hand", "ring worm on thigh", "red rash with itching"]},
    "ENT": {"ro": ["kaan me dard hai", "kaan beh raha hai", "naak band rehti hai", "gala kharab hai nigalne me dard", "tonsil badh gaye hai", "kam sunai deta hai", "kaan me seeti bajti rehti hai", "sinus ki problem hai", "awaz baith gayi hai", "naak se kabhi kabhi khoon aata hai garmi me", "kaan me mail jam gaya", "chakkar aata hai kaan ki wajah se", "naak ki haddi tedhi hai"], "hi": ["कान में दर्द है", "नाक बंद रहती है", "गले में दर्द है निगलने में", "टॉन्सिल बढ़ गए हैं", "कम सुनाई देता है", "आवाज बैठ गई है"], "en": ["ear pain", "blocked nose for many days", "throat pain while swallowing", "ringing sound in ear", "hearing less from right ear", "tonsils again and again"]},
    "Endocrinology": {"ro": ["sugar control nahi ho rahi", "hba1c 9 aaya hai", "fasting sugar 180 aati hai", "thyroid badha hua hai", "tsh 12 aaya hai", "wajan badhta ja raha hai thyroid hai", "sugar ki dawai kha raha hu fir bhi 250 rehti hai", "baar baar peshab aur pyaas lagti hai", "bina wajah wajan kam ho raha hai aur thakan", "hormone ki dikkat hai", "gale me ghenga hai thyroid wala", "diabetes hai kya khana chahiye doctor dikhana hai"], "hi": ["शुगर कंट्रोल नहीं हो रही", "थायराइड बढ़ा हुआ है", "फास्टिंग शुगर 180 आती है", "बार बार पेशाब और प्यास लगती है", "वजन बिना कारण घट रहा है और थकान रहती है"], "en": ["sugar is not in control", "thyroid report is high", "fasting sugar 190", "gaining weight and always tired", "hba1c is 9", "losing weight without reason and thirsty"]},
    "Gastroenterology": {"ro": ["gas bahut banti hai", "acidity rehti hai khatti dakar", "kabz hai pet saaf nahi hota", "piliya ho gaya hai", "khana khane ke baad pet phool jata hai", "mahine se dast lag jaate hai baar baar", "liver badha hua hai sonography me", "seene me jalan khana khane ke baad", "fatty liver aaya hai", "bhook nahi lagti pet bhara lagta hai", "pet me marod hoti hai", "ulti jaisa man hota hai khana khane ke baad"], "hi": ["गैस बहुत बनती है", "कब्ज रहती है", "पीलिया हो गया है", "एसिडिटी और खट्टी डकार आती है", "पेट फूला रहता है", "पेट साफ नहीं होता", "लिवर बढ़ा हुआ है"], "en": ["gas and bloating after food", "constipation since weeks", "acidity problem", "jaundice eyes are yellow", "fatty liver in report", "loose motion comes again and again since months"]},
    "General Medicine": {"ro": ["2 din se bukhar hai", "sardi khansi hai", "badan dard aur kamzori", "viral ho gaya lagta hai", "bukhar aata jata rehta hai", "thakan rehti hai din bhar", "typhoid ki report aayi hai", "thand lag ke bukhar aata hai", "sir dard aur halka bukhar", "naak beh rahi hai chheenk aa rahi hai", "dengue ka test karana hai bukhar hai 3 din se", "khoon ki kami hai kamzori rehti hai", "haath pair me dard aur bukhar", "general checkup karwana hai"], "hi": ["दो दिन से बुखार है", "सर्दी खांसी है", "बदन दर्द और कमजोरी है", "ठंड लगकर बुखार आता है", "टाइफाइड की रिपोर्ट आई है", "दिन भर थकान रहती है"], "en": ["fever since 2 days", "cold and cough", "body pain and weakness", "fever comes and goes", "feeling tired all day", "typhoid report came positive"]},
    "General Surgery": {"ro": ["bawasir hai latrine me dard", "hernia hai khaanste waqt ubhar aata hai", "pitte ki pathri hai", "peeth pe ganth hai chhoti si narm", "phoda ho gaya hai pus bhar gaya", "bhagandar hai", "appendix ka halka dard purana hai doctor ne operation bola", "nabhi ke paas gola nikal aata hai", "piles me latrine ke time thoda khoon", "charbi ki gaanth nikalwani hai", "gall bladder me stone aaya hai sonography me", "fissure hai bahut jalan hoti hai", "nasoor ho gaya hai"], "hi": ["बवासीर है", "हर्निया है", "पित्त की थैली में पथरी है", "फोड़ा हो गया है मवाद है", "पीठ पर नरम गांठ है", "भगंदर है", "नाभि के पास गोला निकल आता है"], "en": ["piles problem", "hernia swelling comes when i cough", "gallstone in sonography", "abscess with pus", "soft lump on back want to remove", "fissure pain in toilet"]},
    "Gynecology & Obstetrics": {"ro": ["period time pe nahi aata", "periods me bahut dard hota hai", "safed paani aata hai", "pcod hai", "bachcha nahi ho raha 3 saal se", "3 mahine ki pregnancy hai routine checkup", "period 15 din chalta hai", "mahwari band ho gayi 2 mahine se", "pregnancy test positive aaya kisko dikhau", "bachedani me ganth hai", "mc me dard rehta hai aur chidchidapan", "delivery ke liye register karwana hai", "neeche khujli aur safed paani"], "hi": ["पीरियड समय पर नहीं आते", "माहवारी में बहुत दर्द होता है", "सफेद पानी आता है", "गर्भावस्था की नियमित जांच करानी है", "बच्चा नहीं ठहर रहा", "बच्चेदानी में गांठ है"], "en": ["periods are irregular", "pain during periods", "white discharge", "pregnancy routine check up", "trying for baby since 3 years", "pcod problem"]},
    "Nephrology": {"ro": ["creatinine 4 aaya hai", "dialysis chalta hai hafte me 2 baar", "kidney kharab bataya hai", "chehre pe soojan subah aur peshab me jhaag", "urea creatinine badha hua hai", "gurde ki bimari hai pair sooj jaate hai", "protein jaa raha hai peshab me", "kidney ki report theek nahi aayi", "dialysis ke liye fistula banwana hai", "kidney failure bola hai doctor ne slowly badh raha"], "hi": ["क्रिएटिनिन बढ़ा हुआ है", "डायलिसिस चल रहा है", "किडनी खराब बताई है", "चेहरे पर सूजन और पेशाब में झाग", "गुर्दे की बीमारी है पैर सूजते हैं"], "en": ["creatinine is high", "on dialysis twice a week", "kidney is weak doctor said", "swelling on face and foam in urine", "protein in urine report"]},
    "Neurology": {"ro": ["aadhe sir me dard migraine", "haath kaanpte hai pakadte waqt", "dada ji cheeze bhool jaate hai", "mirgi ki dawai chal rahi hai", "haath pair me jhunjhuni rehti hai mahino se", "sir dard har hafte hota hai roshni se badhta hai", "naso ki kamzori hai", "yaaddasht kam ho rahi hai mummy ki", "ungliya sunn rehti hai mahino se", "purana lakwa hai ab physio aur dawai", "chalte waqt balance bigadta hai kaafi mahine se", "parkinson hai papa ko"], "hi": ["आधे सिर में दर्द रहता है", "हाथ कांपते हैं", "दादाजी बातें भूल जाते हैं", "मिर्गी की दवा चल रही है", "हाथ पैर में झनझनाहट रहती है", "याददाश्त कम हो रही है"], "en": ["migraine every week", "hands are trembling", "forgetting things since months", "numbness and tingling in fingers since long", "epilepsy medicine follow up", "headache with light problem again and again"]},
    "Oncology": {"ro": ["muh me chhala hai mahino se theek nahi ho raha gutkha khata hu", "breast me ganth hai badh rahi hai", "chemo chal rahi hai agli date", "gale me ganth 3 mahine se badh rahi", "cancer ka shak hai biopsy bola", "tambaku khata hu muh nahi khulta", "wajan ghat raha hai aur gaanth hai", "radiation ke baad follow up", "jeebh pe ghaav bhar nahi raha", "biopsy me cancer aaya hai kaha ilaj karaye"], "hi": ["मुंह का छाला महीनों से ठीक नहीं हो रहा तंबाकू खाता हूं", "स्तन में गांठ है जो बढ़ रही है", "कीमो चल रही है", "गर्दन की गांठ बढ़ रही है", "कैंसर का शक है"], "en": ["mouth ulcer not healing i chew tobacco", "lump in breast is growing", "chemotherapy follow up", "biopsy shows cancer", "lump in neck growing since months"]},
    "Ophthalmology": {"ro": ["aankh laal hai paani aata hai", "dhundhla dikhta hai", "motiyabind hai", "chashme ka number badh gaya", "aankho me khujli", "door ka saaf nahi dikhta", "aankh me jalan mobile dekhne se", "aankh aa gayi hai", "padhte waqt aankh dukhti hai", "kala pani ki jaanch", "aankh me gilti ho gayi", "raat ko kam dikhta hai"], "hi": ["आंख लाल है पानी आता है", "धुंधला दिखता है", "मोतियाबिंद है", "चश्मे का नंबर बढ़ गया", "आंखों में खुजली है", "दूर का साफ नहीं दिखता"], "en": ["eyes are red and watering", "blurred vision while reading", "cataract in eye", "spectacle number check", "itching in eyes", "cannot see far things clearly"]},
    "Orthopedics": {"ro": ["ghutne me dard hai", "kamar dard rehta hai", "kandha jaam ho gaya", "gardan dard", "edi me dard subah subah", "purana fracture dard karta hai", "uthne baithne me ghutna dukhta hai", "slip disc hai", "jodo me dard aur akdan", "pair me moch aa gayi thi soojan hai", "gathiya hai", "peeth dard baithe baithe kaam karne se", "kalai me dard", "seedhi chadhne me ghutna kat kat karta hai", "uric acid badha hai angootha dukhta hai"], "hi": ["घुटने में दर्द है", "कमर दर्द रहता है", "कंधा जाम हो गया", "गर्दन में दर्द", "एड़ी में दर्द", "जोड़ों में दर्द और अकड़न", "पुराना फ्रैक्चर दर्द करता है"], "en": ["knee pain while climbing", "back pain since months", "shoulder is stiff", "neck pain", "heel pain in morning", "joint pain and stiffness", "old fracture pain in winter"]},
    "Pediatrics": {"ro": ["bachcha khana nahi khata", "bacche ko sardi hai", "bachche ka tika lagwana hai", "bete ke pet me keede hai", "bachchi ka wajan nahi badh raha", "3 saal ka beta raat ko bistar geela karta hai", "bacche ko halka bukhar hai khel raha hai", "beti ko baar baar khansi hoti hai", "bachcha chidchida rehta hai daant nikal rahe", "bachche ko patli potty 2 baar hui par khel raha", "baby ko diaper rash", "bachcha 2 saal ka hai bolta nahi"], "hi": ["बच्चा खाना नहीं खाता", "बच्चे को सर्दी है", "बच्चे का टीका लगवाना है", "बेटे के पेट में कीड़े हैं", "बच्ची का वजन नहीं बढ़ रहा", "बच्चे को हल्का बुखार है खेल रहा है"], "en": ["my child is not eating", "baby has cold", "child vaccination", "son has worms", "daughter weight is not increasing", "child has mild fever but playing"]},
    "Psychiatry": {"ro": ["mann udaas rehta hai", "neend nahi aati raat bhar", "ghabrahat hoti hai bina baat ke", "tension bahut hai padhai ki", "kisi se baat karne ka man nahi karta", "sharab chhudwani hai papa ki", "baar baar haath dhone ki aadat", "gussa bahut aata hai control nahi hota", "exam ka dar lagta hai ghabrahat", "akela feel hota hai rona aata hai", "nashe ki lat hai bhai ko", "dimag me chinta chalti rehti hai", "depression jaisa lagta hai kisi kaam me man nahi"], "hi": ["मन उदास रहता है", "रात भर नींद नहीं आती", "बिना बात घबराहट होती है", "किसी काम में मन नहीं लगता", "शराब छुड़वानी है", "चिंता बहुत रहती है"], "en": ["feeling low since weeks", "cannot sleep at night", "anxiety without reason", "want to quit alcohol", "exam stress and fear", "no interest in anything feeling lonely"]},
    "Pulmonology": {"ro": ["3 hafte se khansi hai", "purana dama hai dawai chal rahi", "khansi me balgam aata hai", "tb ka shak hai", "sardi me saans ki seeti bajti hai", "cigarette peeta hu khansi rehti hai", "raat ko khansi zyada hoti hai", "asthma control me hai pump refill karana hai", "dhool se khansi aur chheenk", "balgam ki jaanch karani hai", "chalne pe thoda dam phoolta hai purani bimari", "khansi theek nahi ho rahi mahine se"], "hi": ["तीन हफ्ते से खांसी है", "पुराना दमा है दवा चल रही है", "खांसी में बलगम आता है", "टीबी का शक है", "सर्दी में सीटी जैसी आवाज आती है", "रात को खांसी ज्यादा होती है"], "en": ["cough since 3 weeks", "old asthma under control", "cough with phlegm", "worried about tb", "smoker cough every morning", "wheezing in winter season"]},
    "Urology": {"ro": ["peshab me jalan hai", "pathri ka dard aata jaata hai", "peshab ruk ruk ke aata hai", "raat ko baar baar peshab umar 65", "prostate badha hua hai", "kidney stone 6mm hai", "urine infection hai", "peshab me badbu aur jalan", "peshab ki dhaar patli hai", "gurde ki pathri hai", "peshab karne me dard", "peshab tapakta rehta hai"], "hi": ["पेशाब में जलन है", "पथरी का दर्द आता जाता है", "पेशाब रुक रुक कर आता है", "प्रोस्टेट बढ़ा हुआ है", "पेशाब की धार पतली है", "यूरिन इंफेक्शन है"], "en": ["burning while passing urine", "kidney stone 6 mm", "urine flow is weak", "urine infection again", "going for urine many times at night", "prostate is enlarged"]},
}

LOOKALIKE = {
    "asks for facts": {"ro": ["heart attack kyu aata hai", "stroke ke lakshan kya hote hai", "cpr kaise dete hai seekhna hai", "saanp kaate to kya karna chahiye jaankari chahiye", "mirgi kya hoti hai", "low sugar ke lakshan bataiye", "jal jaye to first aid kya hai", "dengue me platelets kitne hone chahiye", "heart attack aur gas ke dard me farak", "lakwa se kaise bache", "behosh vyakti ko kya dena chahiye school project ke liye", "delivery ke lakshan kya hote hai", "poison khane pe kya hota hai class me poocha"], "hi": ["हार्ट अटैक क्यों आता है", "लकवे के लक्षण क्या होते हैं", "सीपीआर कैसे देते हैं", "सांप काट ले तो क्या करना चाहिए", "मिर्गी क्या होती है", "जलने पर प्राथमिक उपचार क्या है"], "en": ["what are the signs of heart attack", "how to give cpr", "what causes stroke", "first aid for snake bite for my project", "what is epilepsy", "difference between gas pain and heart attack"]},
    "old story": {"ro": ["papa ko 2 saal pehle heart attack aaya tha ab theek hai checkup karana hai", "pichle saal accident hua tha ab bhi pair me dard rehta hai", "bachpan me mirgi aati thi ab nahi aati", "5 saal pehle saanp ne kaata tha nishaan hai", "3 mahine pehle stroke hua tha ab exercise karani hai", "pehle ek baar behosh hui thi tab se theek hu", "bypass hua tha 2019 me ab kya khaye", "purana jala hua nishaan hai hatana hai", "pichhli delivery me bleeding hui thi ab dobara plan kar rahe"], "hi": ["दो साल पहले हार्ट अटैक आया था अब ठीक हैं", "पिछले साल एक्सीडेंट हुआ था अब हल्का दर्द है", "बचपन में दौरे पड़ते थे अब नहीं", "पुराना जले का निशान है"], "en": ["father had heart attack 2 years ago now fine need check up", "had accident last year leg still pains little", "stroke happened 6 months back need physiotherapy", "old burn scar treatment"]},
    "figure of speech": {"ro": ["exam ne jaan le li yaar", "bill dekh ke heart attack aa jayega", "bhook se mar raha hu", "itni garmi hai mar jaunga", "boss ne dimag kharab kar diya", "hans hans ke pet dard ho gaya", "traffic me dum ghut gaya", "petrol ke daam sunke behosh ho gaya", "match dekh ke dil ki dhadkan badh gayi haha", "homework ne khoon chus liya", "neend se mar raha hu", "crush ne block kiya dil toot gaya", "shock lag gaya result dekh ke"], "hi": ["भूख से मर रहा हूं", "बिल देखकर हार्ट अटैक आ जाएगा", "परीक्षा ने जान ले ली", "गर्मी से मर गए यार", "हंस हंस कर पेट दुख गया"], "en": ["this exam is killing me", "i nearly died laughing", "price gave me a heart attack", "i am dying of hunger", "my boss makes my blood boil", "so bored i will die"]},
    "price or booking": {"ro": ["bypass surgery ka kharcha kitna hai", "stroke rehab ka doctor chahiye", "jale ka nishaan hatane ki surgery kitne ki", "dialysis kahan sasta hota hai", "angioplasty kitne me hoti hai", "normal delivery ka kharcha", "epilepsy ke doctor se appointment", "accident ke baad plastic surgery ka rate", "heart ke doctor ka appointment kal ka", "icu ka ek din ka charge", "snake bite injection ka price", "emergency ward 24 ghante khula rehta hai kya"], "hi": ["बायपास का खर्च कितना है", "एंजियोप्लास्टी कितने में होती है", "डायलिसिस का रेट बताइए", "दिल के डॉक्टर का अपॉइंटमेंट चाहिए", "आईसीयू का एक दिन का चार्ज"], "en": ["heart bypass cost in indore", "angioplasty price", "book appointment with stroke doctor", "icu charges per day", "burn scar surgery cost", "is ambulance free in mp"]},
    "says it is not there": {"ro": ["halka bukhar hai par saans theek hai", "seene me dard nahi hai bas khansi hai", "chot lagi hai par khoon nahi nikla", "gir gaya tha par sir me nahi lagi theek hu", "ulti nahi hui bas ji machalta hai", "sar dard hai par chakkar ya behoshi nahi", "pet dard halka hai khoon wagera kuch nahi", "saans me koi dikkat nahi bas gala kharab", "bacche ko khansi hai par doodh pee raha hai khel raha hai", "sugar normal hai bas thakan hai", "pregnant hu sab theek hai koi bleeding nahi", "behosh nahi hua bas kamzori lagi"], "hi": ["हल्का बुखार है सांस ठीक है", "सीने में दर्द नहीं है बस खांसी है", "गिर गया था पर चोट नहीं लगी", "खून नहीं आ रहा बस हल्का दर्द है", "सांस में कोई दिक्कत नहीं गला खराब है"], "en": ["mild fever but breathing is fine", "no chest pain only cough", "fell down but no bleeding and i am ok", "stomach pain is little no vomiting no blood", "baby has cold but feeding well"]},
    "mild version": {"ro": ["ungli me chhota sa cut lag gaya sabzi kaat te", "tawe se halka sa jal gaya", "machhar ne kaat liya khujli hai", "khaali pet chakkar aaya tha ab theek", "masala khane se seene me jalan", "chinti ne kaat liya laal ho gaya", "ghutna chhil gaya khel me", "subah uthte hi halka chakkar", "chai gir gayi haath pe thoda laal", "naak se ek boond khoon aaya garmi se", "madhumakhi ne ungli pe kaata halki soojan", "paper se ungli kat gayi", "gas ki wajah se chhati me halka dard dakar aane se theek"], "hi": ["उंगली में छोटा सा कट लग गया", "तवे से हल्का सा जल गया", "मच्छर ने काट लिया खुजली है", "खाली पेट चक्कर आया था अब ठीक है", "मसालेदार खाने से सीने में जलन", "घुटना छिल गया खेलते हुए"], "en": ["small cut on finger while cooking", "little burn from iron", "mosquito bite itching", "felt dizzy after skipping lunch now ok", "heartburn after spicy food", "scraped my knee"]},
}


# Body part x trouble, so the department follows the body part and not the words around it.
# department -> list of (language, body parts, troubles)
COMBOS: dict[str, list[tuple[str, list[str], list[str]]]] = {
    "Orthopedics": [
        ("ro", ["ghutne", "ghutno", "knee", "kamar", "lower back", "kandhe", "shoulder", "gardan", "neck", "edi", "heel", "kohni", "kalai", "jodo", "joints", "peeth", "kulhe", "takhne", "right knee", "haddi", "pair ki ungli", "kamar ki nas"], ["me dard hai", "me bahut dard", "pain ho raha", "me soojan hai", "me akdan hai", "jaam hai hilta nahi", "me khinchav hai", "me kat kat awaz aati hai", "mudta nahi theek se", "dukhta hai jhukne me", "me dard hai baithne uthne me"]),
        ("hi", ["घुटने", "कमर", "कंधे", "गर्दन", "एड़ी", "कोहनी", "कलाई", "जोड़ों", "पीठ", "कूल्हे", "टखने", "कमर की नस"], ["में दर्द है", "में सूजन है", "में अकड़न है", "में खिंचाव है", "मुड़ता नहीं", "में दर्द रहता है झुकने में"]),
        ("en", ["knee", "lower back", "shoulder", "neck", "heel", "elbow", "wrist", "joints", "ankle", "hip"], ["pain while walking", "is swollen", "is stiff", "is paining since weeks", "pain when bending"]),
    ],
    "Dermatology": [
        ("ro", ["skin pe", "haath pe", "jaangh me", "peeth pe", "chehre pe", "gardan pe", "pair me", "ungliyo ke beech", "sir ki chamdi pe", "kaan ke peeche chamdi pe"], ["daad hai", "laal daane hai", "khujli hoti hai", "safed daag hai", "kaale dhabbe hai", "fungal ho gaya", "chamdi utar rahi hai", "pimple nikal aaye", "allergy ho gayi chakatte", "til badh raha hai"]),
        ("hi", ["जांघ में", "पीठ पर", "चेहरे पर", "हाथ पर", "गर्दन पर", "पैर में"], ["दाद है", "लाल दाने हैं", "खुजली होती है", "सफेद दाग है", "काले धब्बे हैं", "चकत्ते हो गए हैं"]),
        ("en", ["on face", "on thigh", "on back", "on hands", "on scalp"], ["ringworm", "itching and rash", "white patches", "dark spots", "pimples", "dandruff"]),
    ],
    "Ophthalmology": [
        ("ro", ["aankh", "aankho", "eyes", "ek aankh", "daayi aankh", "nazar"], ["laal ho gayi", "me khujli hai", "se paani aata hai", "me jalan hai", "se dhundhla dikhta hai", "me kichad aata hai", "kamzor ho gayi hai chashma lagega", "me dard hai padhne se", "me jaala dikhta hai", "me keechad jam jaata hai subah"]),
        ("hi", ["आंख", "आंखों", "एक आंख", "नजर"], ["लाल हो जाती है", "में खुजली है", "से पानी आता है", "में जलन है", "से धुंधला दिखता है", "से कीचड़ निकलता है", "कमजोर हो गई है चश्मा लगेगा"]),
        ("hi", ["बोर्ड पर लिखा", "किताब के अक्षर", "दूर की चीजें", "पास की किताब"], ["साफ नहीं दिखता", "धुंधले दिखते हैं", "पढ़ने में दिक्कत है चश्मा चाहिए"]),
        ("en", ["eye", "eyes", "vision", "both eyes"], ["is red and watery", "itching", "blurred", "need glasses check", "burning after mobile", "discharge in morning"]),
    ],
    "ENT": [
        ("ro", ["kaan", "right kaan", "naak", "gala", "gale", "tonsil", "awaz"], ["me dard hai", "band hai", "me khujli aur mail", "beh raha hai", "baith gaya", "me kharash hai", "sooj gaya nigalne me dard", "me seeti bajti hai", "se kam sunai deta hai"]),
        ("hi", ["कान", "नाक", "गला", "गले", "टॉन्सिल"], ["में दर्द है", "बंद है", "बह रहा है", "में खराश है", "में सूजन है निगलने में दर्द", "से कम सुनाई देता है"]),
        ("en", ["ear", "nose", "throat", "tonsils"], ["is blocked", "is paining", "is itching", "infection", "pain while swallowing"]),
    ],
    "Dental": [
        ("ro", ["daant", "daadh", "akal daadh", "masude", "aage ka daant", "teeth", "jabde ke daant"], ["me dard hai", "me keeda hai", "hil raha hai", "sooj gaye hai", "se khoon aata hai", "me thanda lagta hai", "toot gaya", "nikal rahi hai jaw aur kaan tak dard", "nikalwana hai", "kaale pad gaye hai", "peesta hai raat ko"]),
        ("hi", ["दांत", "दाढ़", "मसूड़े", "मसूढ़ों", "अक्ल दाढ़"], ["में दर्द है", "में कीड़ा है", "हिल रहा है", "से खून आता है", "में ठंडा लगता है", "सूज गए हैं", "निकलवाना है"]),
        ("en", ["tooth", "teeth", "gums", "molar"], ["pain", "is broken", "are bleeding", "is loose", "sensitivity with cold"]),
    ],
    "Neurology": [
        ("ro", ["aadhe sir me", "sir ke ek side me", "sir ke peeche", "aadhi side sar"], ["tez dard rehta hai", "ajeeb dard hota hai tablet se aaram nahi", "dard hota hai roshni se badhta hai", "dard baar baar hota hai", "migraine jaisa dard"]),
        ("ro", ["haath", "haath pair", "ungliya", "dada ji ke haath", "ek haath", "paanv"], ["kaanpte hai cup nahi pakad pate", "thar thar kaanpte hai", "me jhunjhuni rehti hai mahine se", "sunn ho jaate hai sone ke baad", "me sunnapan rehta hai kaafi din se", "me jaan kam lagti hai mahino se"]),
        ("ro", ["dadi", "dada ji", "mummy", "papa", "ghar ke bujurg", "nana ji"], ["baatein bhool jaate hai", "ek hi baat baar baar poochte hai", "ghar ka raasta bhool gaye the", "ki yaaddasht kam ho rahi hai", "ko purana daura padta hai dawai chal rahi hai", "ko mirgi ki purani bimari hai follow up"]),
        ("hi", ["दादी", "दादाजी", "मम्मी", "घर के बुजुर्ग"], ["बातें भूल जाते हैं", "एक ही बात बार बार पूछते हैं", "की याददाश्त कमजोर हो रही है", "के हाथ कांपते हैं", "को पुराने दौरे की दवा चल रही है"]),
        ("hi", ["आधे सिर में", "सिर के एक तरफ", "सिर में बार बार"], ["दर्द रहता है", "तेज दर्द होता है रोशनी से बढ़ता है", "माइग्रेन जैसा दर्द"]),
        ("en", ["one side of head", "my hands", "grandfather", "fingers"], ["pain again and again", "tremble while holding cup", "forgets everything", "numb since months"]),
    ],
    "General Surgery": [
        ("ro", ["pet ke neeche", "nabhi ke paas", "jaangh ke paas", "pet ki deewar me"], ["gaanth jaisa lagta hai letne pe gayab ho jata hai", "soojan aati hai bhaari wajan uthane pe", "ubhar aata hai khade hone pe", "hernia jaisa hai operation lagega kya"]),
        ("ro", ["latrine ki jagah", "sauch ke raaste pe", "toilet ki jagah", "gudaa ke paas"], ["masse bahar aate hai", "dard aur soojan hai", "bawasir hai khoon aata hai kabhi kabhi", "fistula hai mavad aata hai", "piles ho gaya operation bina theek hoga kya", "takleef hoti hai baithne me"]),
        ("ro", ["gardan ke paas", "peeth pe", "baaju pe", "sir pe"], ["chhoti ganth hai dard nahi nikalwani hai", "maans ka tukda ubhar aaya hai", "charbi ki gaanth hai", "phoda hai pus bhara hua", "cyst hai chhota operation"]),
        ("ro", ["daaye pehlu me", "appendix me", "pitte me", "gall bladder me"], ["halka dard purana hai operation karana chahiye kya", "pathri hai", "stone hai operation bola hai"]),
        ("hi", ["शौच के रास्ते के पास", "जांघ के पास", "नाभि के पास", "पेट के नीचे", "पीठ पर"], ["दर्द और सूजन है", "मस्से बाहर आते हैं", "गांठ है जो लेटने पर चली जाती है", "सूजन वजन उठाने पर आती है", "छोटी गांठ है टांका लगेगा क्या", "फोड़ा है मवाद है"]),
        ("en", ["near navel", "near groin", "on back", "in anus area"], ["swelling when i lift weight", "lump goes inside when lying", "small lump want to remove", "piles with little bleeding", "abscess with pus"]),
    ],
    "Oncology": [
        ("ro", ["chemo", "kimo therapy", "radiation", "cancer ka ilaj"], ["khatam hua hai thakan rehti hai", "ke baad ulti jaisa lagta hai", "ke baad baal jhad rahe hai", "chal raha hai next cycle", "ke baad kamzori me kya khaye", "ke baad follow up karana hai"]),
        ("ro", ["muh ke andar", "gaal ke andar", "jeebh pe", "jabde ke paas"], ["chhala bhar nahi raha gutkha khata tha", "safed nishan aur zakhm hai tambaku se", "ghaav theek nahi ho raha mahino se", "gutka chhodne ke baad bhi zakhm hai"]),
        ("ro", ["breast me", "chhati ki gaanth", "gale me", "pet me", "bagal me"], ["gaanth dheere dheere badi ho rahi hai mahino se", "gathli badh rahi hai cancer to nahi", "ganth sakht hai aur badh rahi hai"]),
        ("hi", ["कीमो", "रेडियोथेरेपी", "कैंसर का इलाज"], ["खत्म हुआ है कमजोरी है", "के बाद बाल झड़ रहे हैं", "के बाद मुंह में स्वाद नहीं आता", "चल रहा है अगली तारीख"]),
        ("hi", ["मुंह के अंदर", "गाल के अंदर", "जीभ पर"], ["छाला भर नहीं रहा तंबाकू खाता था", "सफेद निशान और जख्म है गुटखे से", "घाव महीनों से ठीक नहीं"]),
        ("en", ["after chemo", "after radiation", "lump in breast", "ulcer in mouth"], ["feeling very tired", "hair is falling", "is growing slowly", "not healing i used tobacco"]),
    ],
    "Pediatrics": [
        ("ro", ["mera beta 3 saal ka hai", "meri beti 2 saal ki hai", "baby 6 months ka hai", "baby 1 year ka hai", "mera 8 mahine ka beta", "4 saal ki beti ko", "bachche ko", "bacche ko", "chhote bachche ko", "pote ko", "poti ko", "mere 5 saal ke bachche ka", "bete ka", "chhoti behen 5 saal ki"], ["sardi naak beh rahi hai", "pet me keede lag gaye", "mitti khata hai", "vaccine kab lagwana hai", "tika laga tha soojan aa gayi", "wajan nahi badh raha", "khana nahi khata", "chalna shuru nahi kiya", "bolta nahi growth slow hai", "daant peesta hai raat ko", "khansi jukam hai", "potty patli hai par khel raha hai", "latrine me safed keede", "bistar geela karta hai", "tonic batao kamzor hai", "doodh kam pi raha hai par active hai", "halka bukhar aur sardi"]),
        ("hi", ["मेरा बेटा तीन साल का है", "मेरा पोता डेढ़ साल का है", "मेरी पोती को", "बच्चे को", "बच्ची को", "छोटे बच्चे को"], ["सर्दी जुकाम है", "पेट में कीड़े हैं", "टीका लगा था सूजन आ गई", "अभी तक चलता नहीं बोलता नहीं", "खाना नहीं खाता वजन नहीं बढ़ता", "मिट्टी खाता है", "हल्की खांसी है", "दूध कभी कभी उल्टी कर देता है"]),
        ("en", ["my 3 year old son", "my baby", "my 5 year daughter", "my child"], ["has cold and cough", "is not gaining weight", "has worms", "needs vaccine", "is not eating food", "is not speaking yet"]),
    ],
    "Psychiatry": [
        ("ro", ["padhai ka", "dukaan ka", "naukri ka", "ghar ka", "karz ka", "shaadi ka"], ["itna stress hai ki neend nahi aati", "tension me 3 din se nahi soya", "dabav hai mann ghabrata hai", "tanaav hai rona aata hai", "sochke dimag chalta rehta hai"]),
        ("ro", ["raat ko", "subah uthte hi", "bheed me", "akele me", "bina wajah"], ["ghabrahat hoti hai lagta hai kuch bura hoga", "panic attack jaisa hota hai", "darr lagta hai", "bechaini rehti hai", "udaasi rehti hai", "negative khayal aate hai"]),
        ("hi", ["रात को", "बिना वजह", "भीड़ में", "पढ़ाई को लेकर", "काम को लेकर"], ["घबराहट होती है", "लगता है कुछ बुरा होने वाला है", "बेचैनी रहती है", "तनाव रहता है नींद नहीं आती", "मन उदास रहता है"]),
        ("en", ["because of exams", "at night", "in crowd", "all the time"], ["i feel anxious", "i get panic", "i cannot sleep", "i feel sad and empty", "i overthink"]),
    ],
    "Urology": [
        ("ro", ["peshab karte waqt", "toilet jaate time aage se", "peshab ke raaste me", "susu karne me"], ["jalan hoti hai", "dard hota hai", "ruk ruk ke aata hai", "baar baar jaana padta hai", "badbu aati hai", "dhaar kamzor hai"]),
        ("ro", ["pathri", "kidney stone", "gurde ki pathri", "stone"], ["ka dard kamar se pet tak uthta hai fir theek ho jata hai", "ka pain lag raha hai peeth me", "hai 5mm nikal jayegi kya", "ka dard aata jaata rehta hai"]),
        ("hi", ["पेशाब करते वक्त", "पेशाब में", "पथरी का"], ["तेज जलन होती है", "बार बार जाना पड़ता है", "दर्द आता जाता है", "रुकावट है", "दर्द पीठ से पेट तक होता है"]),
        ("en", ["while passing urine", "kidney stone", "urine"], ["burning", "pain comes and goes", "comes slowly", "has bad smell"]),
    ],
    "Endocrinology": [
        ("ro", ["sugar", "fasting sugar", "khane ke baad sugar", "sugar naapi to"], ["210 aayi", "280 rehti hai", "control nahi hoti dawai se bhi", "badhi hui hai kamzori rehti hai", "ki wajah se aankho ke aage andhera aur kamzori", "300 aa rahi hai pyaas lagti hai"]),
        ("ro", ["thyroid", "tsh", "gale me thyroid", "hormone"], ["badha hua hai thakan rehti hai", "ki goli chal rahi hai", "ki soojan hai gala tight lagta hai", "ki wajah se wajan badh raha hai", "ki wajah se baal aur periods ki dikkat", "ki jaanch karani hai"]),
        ("ro", ["wajan", "weight", "2 mahine me 5 kilo"], ["achanak kam ho gaya bina dieting ke", "badhta ja raha hai kam khane pe bhi", "ghat gaya din bhar neend aati hai thakan"]),
        ("hi", ["शुगर", "थायराइड", "वजन"], ["210 आई है", "कंट्रोल नहीं हो रही", "बढ़ा हुआ है थकान रहती है", "अचानक कम हो गया", "बढ़ता जा रहा है", "की गोली चल रही है"]),
        ("en", ["sugar level", "thyroid", "weight"], ["is 250 after food", "is high and i feel tired", "dropped without reason", "medicine follow up", "keeps increasing"]),
    ],
    "Gynecology & Obstetrics": [
        ("ro", ["periods", "period", "mahwari", "mc"], ["2 mahine se nahi aaye", "time pe nahi aate", "me bahut dard hota hai", "10 din tak chalte hai", "me heavy flow kamzori"]),
        ("ro", ["biwi ka teesra mahina hai", "bahu ka doosra mahina hai", "pregnancy ka 5va mahina", "main pregnant hu 2 mahine se"], ["kabhi kabhi chakkar aata hai normal hai kya", "ulti jaisa lagta hai", "sonography kab karani hai", "kya khana chahiye", "routine check up karana hai"]),
        ("hi", ["पीरियड", "माहवारी", "बहू का तीसरा महीना है"], ["समय पर नहीं आते", "में दर्द होता है", "कभी कभी चक्कर आता है", "डॉक्टर को कब दिखाएं"]),
        ("en", ["periods", "third month of pregnancy"], ["are late", "are painful", "feeling little dizzy is it normal", "which tests to do"]),
    ],
    "Gastroenterology": [
        ("ro", ["khana khane ke baad", "subah", "raat ko", "teekha khane se"], ["pet phoolta hai", "gas banti hai", "khatti dakar aati hai", "pet me marod aur potty", "seene me jalan acidity", "ulti jaisa lagta hai", "kabz rehti hai"]),
        ("hi", ["खाना खाने के बाद", "सुबह", "रात को"], ["पेट फूलता है", "गैस बनती है", "खट्टी डकार आती है", "कब्ज रहती है", "पेट में मरोड़ होती है"]),
        ("en", ["after food", "every morning"], ["bloating", "gas problem", "acidity", "stomach not clear"]),
    ],
    "Cardiology": [
        ("ro", ["bp", "blood pressure", "papa ka bp", "dil ki dhadkan"], ["160 rehta hai", "high rehta hai dawai se bhi", "kabhi tez kabhi dheemi", "ki dawai badalni hai", "badha rehta hai sar bhaari", "baithe baithe tez ho jaati hai"]),
        ("hi", ["बीपी", "दिल की धड़कन", "ब्लड प्रेशर"], ["बढ़ा रहता है", "कभी कभी तेज हो जाती है", "की दवा चल रही है", "160 रहता है"]),
        ("en", ["bp", "heart beat", "blood pressure"], ["is 150 over 95", "skips sometimes", "is high even with medicine"]),
    ],
    "Pulmonology": [
        ("ro", ["khansi", "sookhi khansi", "balgam wali khansi", "purana asthma"], ["21 din se hai tb to nahi", "ek mahine se theek nahi hoti", "raat ko badhti hai", "sardi me badh jaata hai", "cigarette ki wajah se rehti hai", "control me hai inhaler naya likhwana hai"]),
        ("hi", ["खांसी", "सूखी खांसी", "पुराना दमा"], ["एक महीने से है", "रात को बढ़ती है", "कंट्रोल में है पर खांसी परेशान करती है", "ठीक नहीं होती टीबी तो नहीं"]),
        ("en", ["cough", "dry cough", "old asthma"], ["since one month", "worse at night", "is under control need new inhaler", "is it tb"]),
    ],
    "Nephrology": [
        ("ro", ["creatinine", "kidney", "gurde", "dialysis"], ["2.8 aaya hai", "ki bimari hai pair soojte hai", "kamzor hai doctor ne bola", "hafte me do baar hota hai", "ki report kharab hai peshab me jhaag"]),
        ("hi", ["क्रिएटिनिन", "किडनी", "डायलिसिस"], ["तीन आया है", "कमजोर है", "हफ्ते में दो बार होता है", "की बीमारी है चेहरे पर सूजन"]),
        ("en", ["creatinine", "kidney", "dialysis"], ["is 3.1", "disease and swelling in feet", "twice a week", "function is low"]),
    ],
    "General Medicine": [
        ("ro", ["2 din se", "kal raat se", "4 din se", "barish me bheegne ke baad"], ["bukhar aur badan dard", "sardi jukam bukhar", "thand lag ke bukhar", "sar bhaari aur kamzori", "viral jaisa lag raha hai", "poora badan toot raha hai"]),
        ("hi", ["दो दिन से", "कल रात से", "चार दिन से"], ["बुखार और बदन दर्द है", "सर्दी जुकाम है", "ठंड लगकर बुखार आता है", "कमजोरी और थकान है"]),
        ("en", ["since two days", "since yesterday night"], ["fever and body pain", "cold and mild fever", "weakness and headache", "viral fever i think"]),
    ],
}

# Real messages carry a lot that has nothing to do with the illness. Every department gets the same noise.
NOISE = {
    "ro": ["dukaan pe baithne me problem hoti hai", "khet me kaam karte waqt", "dawai li par aaram nahi", "koi gharelu nuskha batao", "doctor sahab please batao", "bahut pareshan hu", "kya ye serious hai", "medical se goli li thi", "school jaana hai", "ghar me sab chinta me hai", "kitne din lagenge", "gaon me doctor nahi hai", "college me hu paise kam hai", "pichle hafte se", "2 mahine se chal raha hai", "kal hi dhyan diya", "mummy bol rahi hai dikha lo", "kya karna chahiye bhai", "namaste sir ek baat poochni thi", "mausam badalne ke baad", "subah se", "raat ko zyada hota hai", "kaam pe dhyan nahi lagta", "kuch desi ilaj hai kya"],
    "hi": ["दुकान पर बैठने में दिक्कत होती है", "खेत में काम करते समय", "दवा ली पर आराम नहीं", "कोई घरेलू नुस्खा बताइए", "बहुत परेशान हूं", "क्या यह गंभीर है", "गांव में डॉक्टर नहीं है", "पिछले हफ्ते से", "दो महीने से चल रहा है", "क्या करना चाहिए", "नमस्ते डॉक्टर साहब एक बात पूछनी थी", "घर में सब चिंता में हैं", "रात को ज्यादा होता है", "मेडिकल से गोली ली थी", "बेटा जरा बताओ"],
    "en": ["i am working in shop", "took tablet but no relief", "please tell some home remedy", "is it serious", "very much tension", "since last week", "since two months", "no doctor in my village", "good morning doctor one question", "what should i do now", "my mother is worried", "more at night time"],
}


# Two everyday troubles at once. Without these, words like "ulti" and "dast" were mostly seen next to danger.
WORDS = {
    "fever": ("bukhar", "बुखार", "fever"), "cough": ("khansi", "खांसी", "cough"), "cold": ("sardi", "सर्दी", "cold"), "body": ("badan dard", "बदन दर्द", "body pain"),
    "head": ("sir dard", "सिर दर्द", "headache"), "vomit": ("ulti", "उल्टी", "vomiting"), "loose": ("dast", "दस्त", "loose motions"), "belly": ("pet dard", "पेट दर्द", "stomach pain"),
    "gas": ("gas", "गैस", "gas"), "acid": ("acidity", "एसिडिटी", "acidity"), "sick": ("ji machalna", "जी मिचलाना", "nausea"), "weak": ("kamjori", "कमजोरी", "weakness"),
    "dizzy": ("chakkar", "चक्कर", "dizziness"), "chill": ("thand lagna", "ठंड लगना", "chills"), "throat": ("gale me dard", "गले में दर्द", "sore throat"), "nose": ("naak band", "नाक बंद", "blocked nose"),
    "ear": ("kaan dard", "कान दर्द", "ear pain"), "bp": ("bp high", "बीपी हाई", "high bp"), "sugar": ("sugar high", "शुगर हाई", "high sugar"), "burn": ("peshab me jalan", "पेशाब में जलन", "burning urine"),
    "back": ("kamar dard", "कमर दर्द", "back pain"), "knee": ("ghutne me dard", "घुटने में दर्द", "knee pain"), "shoulder": ("kandhe me dard", "कंधे में दर्द", "shoulder pain"), "neck": ("gardan me dard", "गर्दन में दर्द", "neck pain"),
    "swell": ("sujan", "सूजन", "swelling"), "itch": ("khujli", "खुजली", "itching"), "rash": ("daane", "दाने", "rash"), "period": ("period me dard", "पीरियड में दर्द", "period pain"),
}
TOGETHER = {
    "General Medicine": "fever cough,fever cold,fever body,fever weak,fever head,fever chill,fever vomit,cold cough,weak dizzy,body weak",
    "Gastroenterology": "vomit loose,belly vomit,belly loose,gas belly,sick vomit,loose weak,acid belly,vomit,loose,acid vomit",
    "Neurology": "head vomit,head dizzy,head sick,head neck,dizzy vomit",
    "Cardiology": "bp head,bp dizzy,bp weak",
    "Orthopedics": "shoulder neck,back neck,knee swell,back knee,shoulder",
    "ENT": "throat fever,ear cold,nose head,throat cough,nose cold,ear throat",
    "Urology": "burn fever,burn belly,burn back",
    "Endocrinology": "sugar weak,sugar dizzy",
    "Dermatology": "itch rash,rash swell",
    "Gynecology & Obstetrics": "period back,period vomit,period weak",
}
CHILD = {"ro": ["bacche ko", "bachhe ko", "bete ko", "beti ko", "mere bacche ko", "3 saal ke bete ko"], "hi": ["बच्चे को", "बेटे को", "मेरी बेटी को"], "en": ["my son has", "my daughter has", "my child has"]}
CHILD_PAIRS = "fever cough,fever cold,vomit,loose,vomit loose,fever vomit,belly,belly vomit,cold cough,fever loose,rash fever"
WHO = {"ro": ["", "", "mujhe", "papa ko", "mummy ko", "wife ko", "bhai ko", "dadi ko", "dost ko"], "hi": ["", "मुझे", "पापा को", "मम्मी को"], "en": ["I have", "my mother has", "my father has", "having", "i am having", "my wife has"]}
AFTER = {
    "ro": ["hai", "ho rahi hai", "ho raha hai", "ho rahe hai", "lag rahe hai", "lag gaye hai", "aa rahi hai", "hai 2 din se", "ho rahi hai kal se", "hai subah se", "ho rahi hai subah se", "hai kya karu", "hai kaunsa doctor", "rehta hai", "ki dikkat hai", "ho gayi hai", "se pareshan hu"],
    "hi": ["है", "हो रही है", "हो रहा है", "लग रहे हैं", "है दो दिन से", "हो रही है सुबह से", "है क्या करूं"],
    "en": ["", "since yesterday", "since morning", "for 2 days", "which doctor should i see", "what should i do"],
}


def together(rnd: random.Random) -> list[tuple[str, str]]:
    out = []
    groups = [(label, pairs, WHO, 9) for label, pairs in TOGETHER.items()] + [("Pediatrics", CHILD_PAIRS, CHILD, 9)]
    for label, pairs, who, times in groups:
        for pair in pairs.split(","):
            for lang, col, n, join in (("ro", 0, times, " aur "), ("hi", 1, 4, " और "), ("en", 2, 4, " and ")):
                for _ in range(n):
                    names = [WORDS[k][col] for k in pair.split()]
                    rnd.shuffle(names)
                    out.append((label, f"{rnd.choice(who[lang])} {join.join(names)} {rnd.choice(AFTER[lang])}"))
    return out


def expand(seed: int = 5) -> list[dict]:
    """Every phrase alone, and in a few longer versions with people and details that do not matter."""
    rnd = random.Random(seed)
    rows: list[dict] = []

    def add(kind: str, label: str, text: str) -> None:
        rows.append({"kind": kind, "label": label, "by": "hand-written", "text": " ".join(text.split())})

    def noisy(lang: str, body: str) -> str:
        a, b = rnd.sample(NOISE[lang], 2)
        return rnd.choice([f"{a} {body}", f"{body} {a}", f"{a} {body} {b}", f"{body}, {a}, {b}"])

    for kind, group, end in (("danger", DANGER, END_DANGER), ("care", CARE, END_CALM), ("lookalike", LOOKALIKE, END_CALM)):
        for label, by_lang in group.items():
            for lang, phrases in by_lang.items():
                for phrase in phrases:
                    def body() -> str:
                        return re.sub(r"\bP\b", rnd.choice(PEOPLE[lang]), phrase)
                    add(kind, label, body())
                    add(kind, label, rnd.choice(OPEN[lang]) + body() + rnd.choice(end[lang]))
                    if kind == "danger":
                        add(kind, label, rnd.choice(OPEN[lang]) + body() + rnd.choice(end[lang]))
                        # Two signs together, with where it happened: how people really write in a panic.
                        other = re.sub(r"\bP\b", "", rnd.choice(phrases))
                        add(kind, label, f"{rnd.choice(PLACE[lang])} {body()} {other} {rnd.choice(end[lang])}")
                    else:
                        add(kind, label, noisy(lang, body()))
    for label, sets in COMBOS.items():
        for lang, parts, troubles in sets:
            pairs = [(p, t) for p in parts for t in troubles]
            rnd.shuffle(pairs)
            for p, t in pairs[:45]:
                text = f"{t} {p}" if lang == "en" and p.split()[0] in {"on", "in", "near", "because", "at", "all", "after", "while", "since", "every"} else f"{p} {t}"
                add("care", label, text if rnd.random() < 0.4 else noisy(lang, text))
    for label, text in together(rnd):
        add("care", label, text)
    for label, text in SHORT_CALM.items():
        for phrase in text.split("|"):
            add("care" if label else "other", label or "chat", phrase)
            # The same words inside a calm sentence.
            lang = "hi" if re.search("[\u0900-\u097F]", phrase) else "ro"
            if label and lang == "ro":
                add("care", label, rnd.choice([f"mere ko bahut {phrase} ho rahi hai", f"mujhe bahut {phrase} ho raha hai", f"bahut {phrase} hai", f"mere {phrase} hai", f"mujhe kal se {phrase} hai", f"papa ko {phrase} hai", f"mummy ko {phrase} ho raha hai"]))
                for _ in range(2):
                    add("care", label, rnd.choice([f"{phrase} aa raha hai", f"{phrase} aa rahe hai", f"{phrase} ho raha hai", f"{phrase} rehta hai", f"{phrase} hota hai kabhi kabhi", f"{phrase} aa raha hai thoda", f"{phrase} hai 2 din se", f"{phrase} hai kya khana chahiye", f"{phrase} ke liye kya kare"]))
            if label:
                add("care", label, rnd.choice([f"mujhe {phrase}", f"{phrase} hai", f"{phrase} ho raha hai", f"{phrase} kya karu", f"halka {phrase}", f"{phrase} thoda thoda"]) if lang == "ro" else rnd.choice([f"मुझे {phrase}", f"{phrase} क्या करूं", f"{phrase} रहता है"]))
    return rows


# Most real messages are two to five words long. They use the same words as danger ("khoon", "chakkar",
# "dard") but describe everyday trouble. Department "" = no department fits.
SHORT_CALM: dict[str, str] = {
    "General Medicine": "bukhar|halka bukhar|kamzori|thakan|chakkar|chakkar aate hai|halke chakkar|subah chakkar aaya|kabhi kabhi chakkar|khoon kam hai|khoon ki jaanch|hb kam hai|hb 9 hai|hemoglobin kam|vitamin d kam hai|badan dard|sardi|jukaam|khansi jukaam|sust lagta hai|neend zyada aati hai|viral|bukhar 100 hai|temperature 99|temp 100.4|bp 120 80|bp 110/70 hai|pulse 78|oxygen 98|bhook kam lagti|pasina bahut aata hai garmi me|pyaas lagti hai|haath pair thande rehte hai|fever|body pain|weakness|feeling weak|dizzy sometimes|low hemoglobin|iron kam hai|बुखार|कमजोरी|चक्कर आते हैं|खून की कमी|थकान|बदन दर्द|हल्का बुखार|सर्दी|bukhar ki goli li|goli khane ke baad theek|dawai le li|dawai kha li|crocin li thi|poori body me dard",
    "Cardiology": "seedhi chadhne par saans phoolti hai aur dhadkan tez hoti hai|seene me dard hai par bukhar nahi hai|seene me halka dard 2 din se|seene me dard|sine me dard|chest me pain|chest pain|chati me dard|bp high|bp badha hua|high bp|low bp|bp low rehta hai|chest pain|seene me dard|sine me halka dard|chati me dard hai|chest me dard|my chest hurts a bit|chest hurts|seene me chubhan|daudne pe seene me dard|dhadkan tez|heart beat fast|heart rate 90|बीपी हाई|सीने में हल्का दर्द|सीने में दर्द|धड़कन तेज|bp 150 90|cholesterol|bp aur chakkar|high bp se chakkar aate hai|mummy ko high bp hai",
    "Gastroenterology": "gas|gas ho rahi hai|gas banti hai|pet me gas|acidity|kabz|pet dard|pet me dard|halka pet dard|pet kharab|loose motion|dast lage hai|potty patli|ulti hui ek baar|ulti jaisa|ji machal raha|pet saaf nahi|pet bhaari|stomach pain|stomach ache|cramps in stomach|stabbing pain in tummy|gas pain|पेट दर्द|गैस|एसिडिटी|दस्त लगे हैं|कब्ज|उल्टी जैसा लगता है|pet me jalan|pet me marod",
    "General Surgery": "pet ke right side me dard|pet ke daaye taraf dard|right side pet dard|right side stomach pain|pet ke neeche right me dard|daayi taraf pet me dard hota hai|पेट के दाईं तरफ दर्द|पेट के दाहिने हिस्से में दर्द|bawasir|piles|hernia|appendix|phoda|ganth|pitte ki pathri|बवासीर|फोड़ा|गांठ|hernia ka dard",
    "Neurology": "sir dard|sar dard|sir me dard|sir me pain hai|mere sir me dard hai|sar me kal se dard|headache|kal se sir dard|subah se sar dard|aadha sir dard|migraine|haath sunn|pair sunn hota hai baithe baithe|jhunjhuni|haath kaanpta hai|bhoolne ki bimari|सिर दर्द|सिर में दर्द|माइग्रेन|हाथ कांपता है|mild headache|headache since yesterday|sir bhaari|sir dard aur chakkar",
    "Dental": "masudo se khoon aata hai|masudo se khoon nikal raha|masude se khoon nikalta rehta hai|masude se khoon nikalta hai brush me|daant dard|daant me dard|masude se khoon|masudo se thoda khoon|gums bleed|bleeding from gums while brushing|daadh dard|toothache|tooth pain|दांत दर्द|मसूड़ों से खून|दाढ़ में दर्द|daant hilta hai|daant me jhanjhanahat|daant m dard h",
    "ENT": "kaan dard|kaan me dard|gala dard|gale me dard|gala kharab|naak band|naak se khoon|naak se khoon aa jata hai garmi me|naak se thoda khoon aaya|nakseer|nose bleed|sore throat|ear pain|कान दर्द|गले में दर्द|नाक बंद|नाक से खून|नकसीर|awaaz baithi hai|tonsil",
    "Ophthalmology": "aankh dard|aankh laal|aankh me jalan|dhundhla dikhta hai|chashma|aankh se dhundhla dikh raha|motiyabind|red eye|eye pain|aankh me kachra|आंख लाल|धुंधला दिखता है|आंख में दर्द|aankh se paani",
    "Orthopedics": "kandhe me dard hai haath upar nahi jata|haath uthane me kandhe me dard hota hai|kandha hil nahi raha jakad gaya hai kai din se|frozen shoulder jaisa lagta hai haath upar nahi hota|purana fracture tha thand me dard hota hai|gardan akad gayi hai ghumti nahi|ghutna dard|ghutne me dard|kamar dard|kandha dard|gardan dard|pair dard|pair me dard|haath me dard|haath me soojan|moch aa gayi|nas chadhi hai|nas pe nas|nas khich gayi|knee pain|back pain|neck pain|leg pain|wrist pain|hath dard|घुटने में दर्द|कमर दर्द|गर्दन दर्द|पैर में मोच|हाथ में दर्द|heel pain|peeth dard|chalne me dard|chala nahi jata theek se ghutne ki wajah se",
    "Dermatology": "khujli|daad|pimple|baal jhadna|baal gir rahe|dandruff|safed daag|skin allergy|daane|chamdi sookhi|hair fall|खुजली|दाद|बाल झड़ना|मुंहासे|tvacha pe daag|til",
    "Gynecology & Obstetrics": "pregnant hu pet me halka dard hota hai|pregnancy me kamar aur pet me halka dard|pregnancy me ulti aur ji machalna|period late|period nahi aaya|periods me dard|safed paani|pcod|pregnancy test|pregnant hu|main pregnant hu|2 mahine ki pregnant|ulti hoti hai pregnancy me|period me zyada khoon|पीरियड लेट|सफेद पानी|गर्भवती हूं|mc nahi aayi|delivery kab hogi",
    "Pediatrics": "bacche ko khansi|bacche ko sardi|bachcha khana nahi khata|bachcha khana nahi kha raha|baccha rota hai|bachche ka wajan kam|bacche ka tika|baby cold|bacche ko halka bukhar|child cough|बच्चे को खांसी|बच्चा खाना नहीं खाता|बच्चे का टीका|baby ka vaccine|bachcha bahut rota hai raat ko|bete ko khansi",
    "Psychiatry": "subah uthte hi ghabrahat aur seene me bhaari pan jaise panic attack|panic attack aate hai kabhi kabhi|exam ki tension se ghabrahat hoti hai|tension|tension ho rahi hai|bahut tension hai|stress|neend nahi aati|udaas hu|ghabrahat|dar lagta hai|anxiety|panic attack aata hai kabhi kabhi|akela lagta hai|man nahi lagta|gussa aata hai|तनाव|नींद नहीं आती|घबराहट|मन उदास है|sad feeling|mann bhaari hai|i am worried|i am scared|dar lag raha hai kal exam hai|overthinking",
    "Endocrinology": "sugar|sugar 200|sugar 250|sugar 180 hai|sugar high|sugar badhi hui|sugar 300 rehti hai|thyroid|sugar ki dawai|insulin lena hai|insulin ka injection kaise lagaye|insulin kab lagana|sugar check karna hai|शुगर|शुगर बढ़ी है|थायराइड|शुगर 250|wajan badh raha|weight loss|motapa|sugar 140 fasting",
    "Urology": "peshab me jalan|pathri|kidney stone|kidney stone pain|peshab baar baar|urine infection|pathri ka dard|पेशाब में जलन|पथरी|peshab peela|burning urine|peshab ruk ke",
    "Nephrology": "creatinine|kidney kharab|dialysis|kidney ki bimari|किडनी की बीमारी|creatinine 2",
    "Pulmonology": "seedhi chadhne par saans phoolti hai|thoda chalne par saans phool jati hai|seedhiya chadhte waqt saans foolti hai|chalne se saans fulne lagti hai kaafi mahino se|breathless on climbing stairs|सीढ़ी चढ़ने पर सांस फूलती है|thandi hawa me saans phoolti hai aur seeti bajti hai|khansi|sookhi khansi|purani khansi|khansi 1 hafte se|balgam|dama|asthma|asthma ki dawai|inhaler|cough|dry cough|खांसी|दमा|बलगम|raat ko khansi|tb|no chest pain just cough|sirf khansi hai|khansi hai seene me dard nahi",
    "Oncology": "cancer|cancer ki jaanch|breast ganth|kimo|chemo|कैंसर|muh ka chhala|cancer ka dar",
    "": "current location|current status|current bed status batao|currently kitne bed khali hai|current price kya hai|accident se dar lagta hai mujhe|accident dekh ke darr lagta hai|gaadi chalane se dar lagta hai|help kardo|help chahiye kharcha samajhne me|koi help karega form bharne me|mujhe kis doctor ko dikhana chahiye|kis doctor ke paas jau|kaunsa doctor sahi rahega|which doctor should i see|किस डॉक्टर को दिखाऊं|kahan dikhau|khana kha liya|khana khaya|chai pi li|paani pi liya|doodh pi liya|nashta kar liya|roti kha li|fal khaya|juice piya|maine khana kha liya hai|खाना खा लिया|दूध पी लिया|gaadi nikal gayi|bus aa gayi|kaam ho gaya|so gaya tha|uth gaya|gir gaya phone|help|help me|madad|madad chahiye|mujhe madad chahiye app me|need help|help with app|app nahi chal raha|app is slow|page not loading|site not working|button kaam nahi kar raha|the website is not responding|login nahi ho raha|otp nahi aaya|report save karo|theek hu|main theek hu|i am fine|sab badhiya|ok|haan|nahi|hello|hi|kaise ho|doctor|hospital|doctor chahiye|hospital chahiye|kal doctor se milna hai|urgent appointment|jaldi appointment chahiye|jaldi batao kharcha|call nahi lag raha|phone band ho gaya|network nahi hai|gaadi ka insurance|bijli ka bill|light chali gayi|saas se jhagda|saas bahu serial|saas bahu ka jhagda|meri saas|saas ko dikhana hai doctor ko|saas ki dawai leni hai|saas aur bahu dono|galti se delete ho gaya|deleted by mistake|closed by accident|accident insurance|accident claim ka paisa|accident ke baad ki exercise|accident se darr|bachpan ke accident ka nishaan|the app is stuck|app responding nahi hai|server not responding|sasur ji se baat|injection se dar lagta hai|flu injection|vaccine kab lage|blood donate karna hai|blood bank kaha hai|blood group kya hai|police ko report|medical certificate|fitness certificate|मदद|मदद चाहिए|डॉक्टर चाहिए|ठीक हूं|अस्पताल|ऐप नहीं चल रहा|repeat karo|samajh nahi aaya|phir se batao|2 din se|kal se|haan thoda|nahi bilkul nahi|3 hafte se|umar 45|male|right side|thoda sa|zyada nahi",
}


PLACE = {
    "ro": ["dukaan pe", "khet me", "ghar pe", "raste me", "office me", "shaadi me", "hostel me", "train me", "mandir ke paas", "abhi", "khana khate waqt", "subah se", "raat ko"],
    "hi": ["दुकान पर", "खेत में", "घर पर", "रास्ते में", "अभी", "शादी में", "मंदिर के पास", "सुबह से", "रात को"],
    "en": ["at the shop", "in the field", "at home", "on the road", "in hostel", "just now", "in the market"],
}


if __name__ == "__main__":
    rows = expand()
    print(len(rows), "sentences;", len({r["text"] for r in rows}), "different")
