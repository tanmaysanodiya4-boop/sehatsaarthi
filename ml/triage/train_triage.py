"""
Trains Saarthi's triage model: is someone in danger right now, and which department fits?

Two small logistic-regression models over letter groups, words and word pairs (features.py),
exported as JSON and run in TypeScript on the phone and on our server. No cloud AI at run time.

  npx tsx ml/triage/prepare.ts           clean the text exactly as the app does
  python ml/triage/train_triage.py       train, score on dev
  npx tsx ml/triage/evaluate.ts test     once, at the end: score the closed test set inside the app

Learning messages: hand-written phrases (phrases.py), messages written by language models, and
ordinary chat (ml/intent). Dev and test were written by two OTHER language models. Thresholds and
sizes were chosen on dev only. No real person's message is used anywhere.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE.parent))
from packed_model import fit_head, predict  # noqa: E402

PHONE = ROOT / "public" / "model" / "triage_phone.json"
SERVER = ROOT / "lib" / "assistant" / "triageDepartments.json"
SAMPLES = HERE / "samples.json"
VERSION = ROOT / "lib" / "assistant" / "triageVersion.json"

DANGER_SIZE, DEPARTMENT_SIZE = 5000, 9000
MAX_FALSE_ALARM = 0.02  # of dev messages where nobody is in danger
MAX_FALSE_CARE = 0.06


def situation(r: dict) -> str:
    return r["label"] if r["kind"] == "danger" else {"lookalike": "sounds dangerous"}.get(r["kind"], r["kind"])


def main() -> None:
    data = json.loads((HERE / "prepared.json").read_text("utf-8"))
    train, dev = data["train"], data["dev"]
    held = {r["t"] for r in dev} | {r["t"] for r in data["test"]}
    train = [r for r in {(r["t"], situation(r)): r for r in train}.values() if r["t"] and r["t"] not in held]
    # Messages written by others are closer to real typing than our own phrases, so they count more.
    weight = np.array([1.0 if r.get("by") == "hand-written" else 1.5 for r in train])

    kinds = sorted({r["label"] for r in train if r["kind"] == "danger"})
    # Rare kinds count more (1.0 = fully). Danger gets half of that, so calm messages keep their say.
    danger = fit_head([r["t"] for r in train], [situation(r) for r in train], weight, DANGER_SIZE, 0.5, kinds)

    care = [(r["t"], r["label"], w) for r, w in zip(train, weight) if r["kind"] == "care"]
    care += [(r["t"], "none", w) for r, w in zip(train, weight) if r["kind"] == "other" and r["label"] in ("chat", "open_page", "scheme")]
    dept = fit_head([c[0] for c in care], [c[1] for c in care], np.array([c[2] for c in care]), DEPARTMENT_SIZE, 1.0, [])

    p_dev = predict(danger, [r["t"] for r in dev])[:, : len(kinds)].sum(axis=1)
    safe = np.sort(p_dev[[r["kind"] != "danger" for r in dev]])[::-1]
    alarm = round(float(max(0.4, safe[int(MAX_FALSE_ALARM * len(safe))] + 0.005)), 3)
    care_at = round(float(max(0.25, safe[int(MAX_FALSE_CARE * len(safe))] + 0.005)), 3)

    # Changes whenever the model does. The app asks for this version by name, so phones never keep an old model.
    version = hashlib.sha256((danger["weights"] + dept["weights"]).encode()).hexdigest()[:10]
    phone = {"version": version, "danger": {**danger, "dangerClasses": len(kinds), "alarmAt": alarm, "careAt": min(care_at, alarm)}}
    server = {"version": version, "department": dept}
    PHONE.write_text(json.dumps(phone, ensure_ascii=False, separators=(",", ":")), "utf-8")
    VERSION.write_text(json.dumps({"version": version}) + "\n", "utf-8")
    SERVER.write_text(json.dumps(server, ensure_ascii=False, separators=(",", ":")), "utf-8")

    show = train[:: max(1, len(train) // 60)]
    a, b = predict(danger, [r["t"] for r in show]), predict(dept, [r["t"] for r in show])
    SAMPLES.write_text(json.dumps([
        {"t": r["t"], "danger": round(float(x[: len(kinds)].sum()), 4), "department": dept["classes"][int(y.argmax())], "share": round(float(y.max()), 4)}
        for r, x, y in zip(show, a, b)
    ], ensure_ascii=False, indent=0), "utf-8")

    def score(rows: list[dict]) -> dict:
        p = predict(danger, [r["t"] for r in rows])[:, : len(kinds)].sum(axis=1)
        k = np.array([r["kind"] for r in rows])
        cr = [r for r in rows if r["kind"] == "care"]
        got = predict(dept, [r["t"] for r in cr])
        top = np.argsort(-got, axis=1)
        names = np.array(dept["classes"])
        y = np.array([r["label"] for r in cr])
        return {
            "dangerFound": round(float(np.mean(p[k == "danger"] >= alarm)), 4),
            "falseAlarmIllness": round(float(np.mean(p[k == "care"] >= alarm)), 4),
            "falseAlarmSoundsDangerous": round(float(np.mean(p[k == "lookalike"] >= alarm)), 4),
            "falseAlarmChat": round(float(np.mean(p[k == "other"] >= alarm)), 4),
            "departmentRight": round(float(np.mean(names[top[:, 0]] == y)), 4),
            "departmentInTopTwo": round(float(np.mean((names[top[:, :2]] == y[:, None]).any(axis=1))), 4),
        }

    print(f"train {len(train)} | alarm at {alarm}, see a doctor at {care_at} | phone {PHONE.stat().st_size / 1024:.0f} KB, server {SERVER.stat().st_size / 1024:.0f} KB")
    print("dev  (model alone)", score(dev))


if __name__ == "__main__":
    main()
