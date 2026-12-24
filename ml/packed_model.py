"""
Trains and packs the small language models that lib/assistant/linearModel.ts runs.
Weights are stored as one signed byte each, so the files stay small enough for a phone.
"""

from __future__ import annotations

import base64
from collections import Counter

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from features import features

STRENGTH = 6.0  # how closely a model follows its training messages


def fit_head(texts: list[str], labels: list[str], weights: np.ndarray, size: int, balance_by: float, first: list[str]):
    """Train on every feature, keep the ones that matter most, train again on those."""
    vec = TfidfVectorizer(analyzer=features, min_df=2, sublinear_tf=True)
    x = vec.fit_transform(texts)
    n = Counter(labels)
    balance = {k: (len(labels) / (len(n) * v)) ** balance_by for k, v in n.items()}
    make = lambda: LogisticRegression(alpha=1 / STRENGTH, max_iter=2000, class_weight=balance)
    full = make().fit(x, labels, sample_weight=weights)
    use = np.asarray((x != 0).mean(axis=0)).ravel()
    worth = np.abs(full.coef_).max(axis=0) * np.sqrt(use)
    names = vec.get_feature_names_out()
    keep = sorted(names[i] for i in np.argsort(-worth)[:size])
    vec = TfidfVectorizer(analyzer=features, vocabulary=keep, sublinear_tf=True)
    model = make().fit(vec.fit_transform(texts), labels, sample_weight=weights)
    order = [list(model.classes_).index(k) for k in first] + [i for i, k in enumerate(model.classes_) if k not in first]
    return pack(vec, model, order)


def pack(vec: TfidfVectorizer, model: LogisticRegression, order: list[int]) -> dict:
    coef = model.coef_[order]
    scale = np.abs(coef).max(axis=1)
    q = np.round(coef / scale[:, None] * 127).astype(np.int8)
    vocab = sorted(vec.vocabulary_, key=vec.vocabulary_.get)
    return {
        "classes": [str(model.classes_[i]) for i in order],
        "vocab": vocab,
        "idf": [int(round(v * 1000)) for v in vec.idf_],
        "intercept": [round(float(v), 4) for v in model.intercept_[order]],
        "scale": [round(float(v), 5) for v in scale],
        "weights": base64.b64encode(q.tobytes()).decode(),
    }


def predict(head: dict, texts: list[str]) -> np.ndarray:
    """The packed model, exactly as TypeScript runs it."""
    index = {v: i for i, v in enumerate(head["vocab"])}
    idf = np.array(head["idf"]) / 1000
    w = np.frombuffer(base64.b64decode(head["weights"]), dtype=np.int8).reshape(len(head["classes"]), -1) / 127 * np.array(head["scale"])[:, None]
    out = []
    for t in texts:
        tf: dict[int, int] = {}
        for f in features(t):
            if f in index:
                tf[index[f]] = tf.get(index[f], 0) + 1
        ids = np.array(list(tf), dtype=int)
        x = (1 + np.log(np.array(list(tf.values()), dtype=float))) * idf[ids] if len(ids) else np.zeros(0)
        s = np.array(head["intercept"]) + (w[:, ids] @ (x / np.linalg.norm(x)) if len(ids) else 0)
        e = np.exp(s - s.max())
        out.append(e / e.sum())
    return np.array(out)
