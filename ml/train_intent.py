"""
Trains Saarthi's intent model: what does the user want to do?

Small on purpose: logistic regression over letter groups, words and word pairs, exported as JSON
and run in TypeScript on our own server. It works without any cloud AI, so it needs no consent.

Input sentences are first masked by ml/intent/mask.ts (names become xprob / xcity / xhosp).
Training, dev and test sentences were written by different language models with different
prompts. Dev is what we looked at while improving; test is only for the reported score.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
import sys

import numpy as np
from sklearn.metrics import classification_report, f1_score

from packed_model import fit_head, predict

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "lib" / "assistant" / "intentModel.json"
METRICS = HERE.parent / "public" / "model" / "intent_metrics.json"
SIZE = 7000  # features kept

def rows(split: str) -> list[dict]:
    return json.loads((HERE / "intent" / f"{split}.masked.json").read_text("utf-8"))


def main() -> None:
    written = rows("train")
    split = "test" if "--final" in sys.argv else "dev"
    seen = {r["clean"] for r in written}
    test = [r for r in rows(split) if r["clean"] not in seen]  # never score a sentence it was trained on
    y_test = np.array([r["intent"] for r in test])

    texts, labels = [r["clean"] for r in written], [r["intent"] for r in written]
    # Our own phrases teach shape; full sentences are closer to real typing, so they count more.
    weights = np.array([0.5 if r.get("by") == "hand-written" else 1.0 for r in written])
    model = fit_head(texts, labels, weights, SIZE, 1.0, [])

    shares = predict(model, [r["clean"] for r in test])
    names = np.array(model["classes"])
    pred, prob = names[shares.argmax(axis=1)], shares.max(axis=1)
    acc, f1 = float(np.mean(pred == y_test)), float(f1_score(y_test, pred, average="macro"))
    majority = Counter(y_test).most_common(1)[0][1] / len(y_test)
    sure = prob >= 0.5
    print(classification_report(y_test, pred, digits=2))
    print(f"{split}: accuracy {acc:.3f}, f1 {f1:.3f} | when sure (p>=0.5): {np.mean(pred[sure] == y_test[sure]):.3f} on {sure.mean():.0%} of messages")
    if split == "dev":
        for r, y, p, q in zip(test, y_test, pred, prob):
            if y != p:
                print("  MISS", y, "->", p, f"{q:.2f}", r["masked"][:110])

    model["samples"] = [{"text": r["masked"], "probs": [round(float(v), 4) for v in ps]} for r, ps in zip(test[::25], shares[::25])]
    OUT.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    if split == "test":
        METRICS.write_text(json.dumps({
            "modelType": "Logistic regression over letter groups, words and word pairs", "intents": model["classes"],
            "trainSentences": len(texts), "testSentences": len(test),
            "accuracy": round(acc, 4), "macroF1": round(f1, 4), "guessBaseline": round(majority, 4),
            "note": "Sentences were written by language models, not collected from real users.",
        }, indent=2), encoding="utf-8")
    print(f"exported {OUT.stat().st_size / 1024:.0f} KB, {len(model['vocab'])} features, {len(texts)} training sentences")


if __name__ == "__main__":
    main()
