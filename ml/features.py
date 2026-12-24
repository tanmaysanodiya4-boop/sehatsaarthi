"""Same features as textFeatures() in lib/assistant/linearModel.ts."""


def features(prepared: str) -> list[str]:
    out: list[str] = []
    toks = [t for t in prepared.split(" ") if t]
    for i, t in enumerate(toks):
        out.append(f"={t}")
        w = f" {t} "
        for n in range(3, 6):
            out.extend(w[k:k + n] for k in range(len(w) - n + 1))
        if i + 1 < len(toks):
            out.append(f"{t}+{toks[i + 1]}")
        if i + 2 < len(toks):
            out.append(f"{t}~{toks[i + 2]}")
    return out
