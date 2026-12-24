"""Hand-written phrases for the intent model. Printed as JSON for ml/intent/mask.ts, which cleans them like every other sentence."""

import json
import sys
from itertools import product

# Hand-written phrases for things only this app has.
EXTRA = {
    "open_page": ["scan my bill", "bill scan karo", "mera bill check karo", "report scan karni hai", "lab report dekho", "emergency page kholo",
                  "premium dikhao", "premium lena hai", "compare page kholo", "health book kholo", "city insights dikhao", "mera appointment page kholo",
                  "asli kharcha page kholo", "bill upload karna hai", "report upload karna hai"],
    "chat": ["2+2 kitna hota hai", "5 plus 7 kitna", "india ka pm kaun hai", "ek chutkula sunao", "kya haal hai bhai", "tum kaun ho", "tumhe kisne banaya",
             "tu bekar hai", "thank you", "shukriya", "ok", "accha", "asdfgh", "qwerty", "aaj mausam kaisa hai", "cricket score batao", "bore ho raha hu",
             "good morning", "hello", "namaste", "bye", "i love you", "gaana sunao", "kya tum insaan ho", "who won the match", "capital of france"],
    "scheme": ["mere paas paise nahi hai operation ke liye", "ilaaj ke paise nahi hai", "garib hu ilaaj kaise karau", "ayushman card kaise banega",
               "ayushman card se kya fayda hai", "free me ilaaj kaise hoga"],
}


def templates() -> dict[str, list[str]]:
    """Sentence frames with tags, so the model learns shape: two hospitals = compare, one = go there."""
    end = ["", " kaun sa accha hai", " kaunsa sasta hai", " me se kaunsa better", " which is better", " konsa thik rahega", " compare karo"]
    ask = ["best hospital batao", "accha doctor batao", "ka hospital dikhao", "ke liye hospital chahiye", "ka doctor kahan milega", "specialist near me", "ke liye konsa hospital best hai", "doctor dikhana hai"]
    want = ["me ilaaj karana hai", "me xprob ka ilaaj karwana hai", "me operation karana hai", "kholo", "dikhao", "open karo", "jana hai", "me xprob dikhana hai", "ki details", "men ilaj karana hai"]
    good = ["accha hai", "theek hai", "sahi rahega", "better hai", "sasta hai", "acha rahega", "behtar hai"]
    other = ["xhosp2", "private hospital", "sarkari hospital", "medical college", "district hospital", "koi aur hospital"]
    page = ["cost page", "compare page", "city insights", "my appointments", "premium page", "emergency page", "health book"]
    return {
        "compare": [f"{p}xhosp {g} ya {o}" for p, g, o in product(["", "xprob ke liye ", "xcity me "], good, other)]
        + [f"{p}{a} {g} ya {b}" for p, a, g, b in product(["", "xprob ke liye "], ["private hospital", "sarkari hospital", "medical college", "shanti hospital", "city care hospital"], good[:4], ["xhosp", "sunrise hospital", "sarkari", "private"])]
        + [f"xhosp me {w} ya xhosp2 me" for w in ["kharcha kam aayega", "kam paisa lagega", "ilaaj accha hoga", "jaldi number aayega", "dikhau", "bharti karau", "operation karau"]]
        + [f"xhosp {j} xhosp2 {w}" for j, w in product(["vs", "aur", "and"], ["cost comparison", "charges difference", "me kya fark hai", "ka rate compare karo", "me kiska bill kam aata hai", "dono me kaun behtar", "rating compare"])]
        + [f"dono hospital me se {w}" for w in ["kaun sa accha hai", "sasta kaunsa hai", "kiska rating zyada hai"]]
        + [f"{p}xhosp {j} xhosp2{e}" for p, j, e in product(["", "xcity me ", "xprob ke liye "], ["ya", "aur", "vs", "or"], end)]
        + [f"xhosp hospital {j} xhosp2 hospital{e}" for j, e in product(["ya", "aur"], end)],
        "find_care": [f"{p}{a}" for p, a in product(["xprob ", "xcity me xprob ", "mujhe xprob hai ", "xprob ke liye xcity me ", "xprob xcity "], ask)],
        "hospital_care": [f"{p}xhosp {w}" for p, w in product(["", "mujhe xprob hai ", "mujhe ", "xcity ke ", "mummy ko "], want)]
        + [f"{p}xhosp hospital {w}" for p, w in product(["", "mujhe xprob hai aur ", "meko "], want)],
        "cost": [f"{p}{a}" for p, a in product(["xprob ", "xhosp me xprob ", "xcity me xprob "], ["ka kharcha", "kitne ka hota hai", "ka kharcha kitna", "cost", "price", "ka rate batao", "kitna lagega"])],
        "open_page": [f"{p} {v}" for p, v in product([*page, "bill scan", "report scan"], ["kholo", "open karo", "dikhao", "pe jana hai"])]
        + [f"{p} me {v}" for p, v in product(page, ["xprob ka kharcha batao", "xcity dikhao", "best hospital batao", "mera record dalo", "report kahan hai", "xprob ka rate dekhna hai", "time badalna hai", "cancel karna hai", "kya kya hai"])]
        + [f"premium {w}" for w in ["ka price kya hai", "kitne ka hai", "ke fayde kya hai", "me kya milta hai", "kaise lu", "cancel kaise karu"]]
        + [f"{o} {d} scan karna hai" for o, d in product(["mera", "xprob ka", "papa ka", "purana"], ["bill", "report", "lab report", "dawai ka bill", "parcha"])],
    }


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps([{"intent": i, "text": p, "by": "hand-written"} for bank in (EXTRA, templates()) for i, phrases in bank.items() for p in phrases], ensure_ascii=False))
