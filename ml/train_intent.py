"""
Trains Saarthi's intent model: what does the user want to do?

Small on purpose: character n-grams + logistic regression, exported as JSON and run in
TypeScript on our own server. It works without any cloud AI, so it needs no consent.

Input sentences are first masked by ml/intent/mask.ts (names become xprob / xcity / xhosp).
Training, dev and test sentences were written by different language models with different
prompts. Dev is what we looked at while improving; test is only for the reported score.
"""

from __future__ import annotations

import json
from collections import Counter
from itertools import product
from pathlib import Path
import sys

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "lib" / "assistant" / "intentModel.json"
METRICS = HERE.parent / "public" / "model" / "intent_metrics.json"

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
    return {
        "compare": [f"{p}xhosp {j} xhosp2{e}" for p, j, e in product(["", "xcity me ", "xprob ke liye "], ["ya", "aur", "vs", "or"], end)]
        + [f"xhosp hospital {j} xhosp2 hospital{e}" for j, e in product(["ya", "aur"], end)],
        "find_care": [f"{p}{a}" for p, a in product(["xprob ", "xcity me xprob ", "mujhe xprob hai ", "xprob ke liye xcity me ", "xprob xcity "], ask)],
        "hospital_care": [f"{p}xhosp {w}" for p, w in product(["", "mujhe xprob hai ", "mujhe ", "xcity ke ", "mummy ko "], want)]
        + [f"{p}xhosp hospital {w}" for p, w in product(["", "mujhe xprob hai aur ", "meko "], want)],
        "cost": [f"{p}{a}" for p, a in product(["xprob ", "xhosp me xprob ", "xcity me xprob "], ["ka kharcha", "kitne ka hota hai", "ka kharcha kitna", "cost", "price", "ka rate batao", "kitna lagega"])],
        "open_page": [f"{p} {v}" for p, v in product(["cost page", "compare page", "city insights", "my appointments", "premium page", "emergency page", "health book", "bill scan", "report scan"], ["kholo", "open karo", "dikhao", "pe jana hai"])],
    }


def rows(split: str) -> tuple[list[str], list[str]]:
    data = json.loads((HERE / "intent" / f"{split}.masked.json").read_text("utf-8"))
    return [d["masked"] for d in data], [d["intent"] for d in data]


def main() -> None:
    x_train, y_train = rows("train")
    split = "test" if "--final" in sys.argv else "dev"
    x_test, y_test = rows(split)
    seen = set(x_train)
    overlap = sum(x in seen for x in x_test)
    keep = [i for i, x in enumerate(x_test) if x not in seen]  # never score a sentence it was trained on
    x_test, y_test = [x_test[i] for i in keep], [y_test[i] for i in keep]
    for intent, phrases in EXTRA.items():
        x_train += phrases
        y_train += [intent] * len(phrases)
    for intent, frames in templates().items():
        x_train += frames
        y_train += [intent] * len(frames)

    def pipe(c: float):
        return make_pipeline(
            TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), min_df=3, sublinear_tf=True, max_features=6000),
            LogisticRegression(alpha=1 / c, max_iter=2000, class_weight="balanced"),
        )

    cv = {c: float(np.mean(cross_val_score(pipe(c), x_train, y_train, cv=5, scoring="f1_macro", n_jobs=5))) for c in (2, 5, 10, 20)}
    best_c = max(cv, key=cv.get)
    model = pipe(best_c).fit(x_train, y_train)
    vec, lr = model[0], model[1]
    pred, prob = model.predict(x_test), model.predict_proba(x_test).max(axis=1)
    acc = float(np.mean(pred == np.array(y_test)))
    f1 = float(f1_score(y_test, pred, average="macro"))
    majority = Counter(y_test).most_common(1)[0][1] / len(y_test)
    sure = prob >= 0.5

    print("cv f1 by C", {k: round(v, 3) for k, v in cv.items()}, "| overlap removed", overlap)
    print(classification_report(y_test, pred, digits=2))
    print(list(lr.classes_)); print(confusion_matrix(y_test, pred, labels=lr.classes_))
    print(f"accuracy {acc:.3f} | when sure (p>=0.5): {np.mean(pred[sure] == np.array(y_test)[sure]):.3f} on {sure.mean():.0%} of messages")
    for t, y, p, q in zip(x_test, y_test, pred, prob):
        if y != p:
            print("  MISS", y, "->", p, f"{q:.2f}", t[:110].encode("ascii", "replace").decode())

    vocab = sorted(vec.vocabulary_, key=vec.vocabulary_.get)
    OUT.write_text(json.dumps({
        "classes": list(lr.classes_), "ngram": [2, 4], "vocab": vocab,
        "idf": [round(float(v), 3) for v in vec.idf_],
        "coef": [[round(float(v), 2) for v in row] for row in lr.coef_],
        "intercept": [round(float(v), 4) for v in lr.intercept_],
        "samples": [{"text": t, "probs": [round(float(p), 4) for p in ps]} for t, ps in zip(x_test[::25], model.predict_proba(x_test[::25]))],
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    if split == "test":
      METRICS.write_text(json.dumps({
        "modelType": "TF-IDF character n-grams + logistic regression", "intents": list(lr.classes_),
        "trainSentences": len(x_train), "testSentences": len(x_test),
        "accuracy": round(acc, 4), "macroF1": round(f1, 4), "guessBaseline": round(majority, 4),
        "note": "Sentences were written by language models, not collected from real users.",
    }, indent=2), encoding="utf-8")
    print(f"exported {OUT.stat().st_size / 1024:.0f} KB, {len(vocab)} features")


if __name__ == "__main__":
    main()
