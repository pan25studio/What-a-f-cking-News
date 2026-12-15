#!/usr/bin/env python3
"""Valide les éditions, supprime celles de plus de 30 jours et régénère data/index.json.

Usage : python3 scripts/update_index.py            (depuis la racine du dépôt)
        python3 scripts/update_index.py --selftest
"""
import json, re, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

DATA = Path(__file__).resolve().parent.parent / "data"
KEEP_DAYS = 30
CATALOG = json.loads((DATA.parent / "categories.json").read_text(encoding="utf-8"))
THEMES = {c["id"] for g in CATALOG["groups"] for c in g["cats"]}
NAME = re.compile(r"^(\d{4}-\d{2}-\d{2})-(matin|soir)\.json$")


def check_edition(d: dict, fname: str) -> None:
    """Lève une erreur si l'édition est mal formée (le site casserait sinon)."""
    assert d.get("date") and d.get("edition") in ("matin", "soir"), f"{fname}: date/edition"
    items = d.get("items") or []
    themes = [i.get("theme") for i in items]
    assert items, f"{fname}: aucune news"
    assert set(themes) <= THEMES, f"{fname}: catégories inconnues {set(themes) - THEMES}"
    assert len(themes) == len(set(themes)), f"{fname}: une seule news par catégorie"
    for i in items:
        for k in ("title", "subtitle", "body", "figure", "sources", "media_url", "image"):
            assert i.get(k), f"{fname}/{i['theme']}: champ '{k}' manquant"
        assert i["figure"].get("source", {}).get("url", "").startswith("https://"), f"{fname}/{i['theme']}: source du chiffre"
        assert len(i["body"]) >= 2, f"{fname}/{i['theme']}: il faut une accroche + la suite"
        if i.get("image"):
            assert i["image"].get("credit") and i["image"].get("source_url"), f"{fname}/{i['theme']}: crédit photo"
        if i.get("bullets"):
            assert len(i["bullets"]) == 3 and all(len(b) <= 90 for b in i["bullets"]), f"{fname}/{i['theme']}: 3 puces courtes"
        if i.get("views"):
            assert len(i["views"]) == 2 and all(v.get("who") and v.get("text") for v in i["views"]), f"{fname}/{i['theme']}: deux points de vue"
        if i.get("chart"):
            assert i["chart"]["kind"] in ("hbars", "columns", "lines"), f"{fname}/{i['theme']}: type de graphique"
    if d.get("bet"):  # pari du jour : 2 réponses, un identifiant = la date, une date de résultat
        b = d["bet"]
        assert b.get("id") == d["date"] and b.get("question") and len(b.get("options", [])) == 2 and b.get("resolves"), f"{fname}: pari mal formé"
    for r in d.get("bet_results", []):
        assert r.get("id") and r.get("answer") in (0, 1) and r.get("explain"), f"{fname}: résultat de pari mal formé"
    if d.get("talk"):  # « À en parler ce dimanche »
        t = d["talk"]
        assert t.get("d") and t.get("theme") and t.get("title") and len(t.get("questions", [])) == 3, f"{fname}: sujet du dimanche mal formé"


def run(data_dir: Path, today) -> list:
    cutoff = today - timedelta(days=KEEP_DAYS)
    editions = []
    for f in data_dir.glob("*.json"):
        m = NAME.match(f.name)
        if not m:
            continue
        day = datetime.strptime(m[1], "%Y-%m-%d").date()
        if day < cutoff:
            f.unlink()
            continue
        check_edition(json.loads(f.read_text(encoding="utf-8")), f.name)
        editions.append({"date": m[1], "edition": m[2]})
    order = {"soir": 1, "matin": 0}
    editions.sort(key=lambda e: (e["date"], order[e["edition"]]), reverse=True)
    (data_dir / "index.json").write_text(
        json.dumps({"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "editions": editions},
                   ensure_ascii=False, indent=2), encoding="utf-8")
    return editions


def selftest() -> None:
    import tempfile
    sample = json.loads(next(DATA.glob("*-*.json")).read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        for name in ("2026-10-01-soir.json", "2026-12-13-matin.json", "2026-12-13-soir.json", "2026-12-14-matin.json"):
            (t / name).write_text(json.dumps(sample), encoding="utf-8")
        eds = run(t, datetime(2026, 12, 14).date())
        assert not (t / "2026-10-01-soir.json").exists(), "l'édition de plus de 30 jours doit être supprimée"
        assert [e["date"] + e["edition"] for e in eds] == ["2026-12-14matin", "2026-12-13soir", "2026-12-13matin"], eds
    print("selftest ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    else:
        eds = run(DATA, datetime.now(ZoneInfo("Europe/Paris")).date())
        print(f"{len(eds)} édition(s) en ligne ; la plus récente : {eds[0] if eds else 'aucune'}")
