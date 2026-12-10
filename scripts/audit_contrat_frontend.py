#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Audit de conformité FRONTEND ↔ CONTRAT API (DocuWare ENSPD).

Sources de vérité : docs/api/openapi.yaml + docs/api/CONTRAT_API.md
Cibles contrôlées  : frontend/src/api/*.js (appels Axios réels)
                     frontend/src/mocks/handlers/*.js (routes MSW)

Règles :
  - tout endpoint appelé par le front doit exister dans le contrat
    (méthode + chemin, paramètres normalisés) ;
  - tout handler MSW doit reproduire un endpoint du contrat ;
  - tout appel front doit être couvert par un handler MSW (mode démo) ;
  - les codes d'erreur manipulés par le front doivent figurer au contrat ;
  - l'enveloppe MSW doit respecter §2 (succes/donnees/meta, code/message/erreurs).
Sortie : tableau lisible + code de sortie 1 si une violation est détectée.
"""
import re
import sys
import glob
from pathlib import Path

# Racine du dépôt = deux niveaux au-dessus de ce script (scripts/…)
RACINE = Path(__file__).resolve().parents[1]
FRONT = RACINE / "frontend" / "src"
CONTRAT = RACINE / "docs" / "api"
PREFIXE_API = "/api/v1"

# ---------------------------------------------------------------- contrat --
def endpoints_openapi():
    """Extrait {(methode, chemin)} de openapi.yaml."""
    texte = (CONTRAT / "openapi.yaml").read_text(encoding="utf-8")
    chemins = {}
    courant = None
    for ligne in texte.splitlines():
        m = re.match(r"^  (/[^:]+):\s*$", ligne)
        if m:
            courant = m.group(1).strip()
            continue
        if courant:
            m2 = re.match(r"^    (get|post|patch|delete|put):\s*$", ligne)
            if m2:
                chemins[(m2.group(1), courant)] = True
    return set(chemins)


def normaliser_contrat(chemin):
    """ /documents/{id}/versions -> /documents/{p}/versions """
    return re.sub(r"\{[^}]+\}", "{p}", chemin)


# ------------------------------------------------------------------ front --
def endpoints_services():
    """Extrait les appels client.METHODE('...') de src/api/*.js."""
    trouves = set()
    origine = {}
    for fichier in sorted(glob.glob(str(FRONT / "api" / "*.js"))):
        texte = Path(fichier).read_text(encoding="utf-8")
        motif = re.compile(
            r"client\s*\.\s*(get|post|patch|delete|put)\s*\(\s*[`'\"]([^`'\"]+)[`'\"]",
            re.S,
        )
        for m in motif.finditer(texte):
            methode, chemin = m.group(1), m.group(2)
            chemin = chemin.split("?")[0]
            chemin = re.sub(r"\$\{[^}]+\}", "{p}", chemin)
            chemin = chemin.replace("${URL_BASE}", "").strip()
            if not chemin.startswith("/"):
                chemin = "/" + chemin
            cle = (methode, normaliser_contrat(chemin))
            trouves.add(cle)
            origine[cle] = f"src/api/{Path(fichier).name}"
    return trouves, origine


def endpoints_msw():
    """Extrait http.METHODE(`${BASE}/...`) des handlers MSW.
    Seules les routes déclarées sous ${BASE} (= /api/v1) sont auditées :
    les autres (ex. /mock-fichiers/*) sont des actifs de démonstration,
    pas des endpoints du contrat."""
    trouves = set()
    origine = {}
    motif = re.compile(
        r"http\s*\.\s*(get|post|patch|delete|put)\s*\(\s*[`'\"]([^`'\"]+)[`'\"]"
    )
    for fichier in sorted(glob.glob(str(FRONT / "mocks" / "handlers" / "*.js"))):
        texte = Path(fichier).read_text(encoding="utf-8")
        for m in motif.finditer(texte):
            methode, chemin = m.group(1), m.group(2)
            if "${BASE}" not in chemin:
                continue  # actif statique de démo, hors périmètre du contrat
            chemin = chemin.replace("${BASE}", PREFIXE_API)
            chemin = re.sub(r"\$\{[^}]+\}", "{p}", chemin)
            chemin = re.sub(r":([a-zA-Z0-9_]+)", "{p}", chemin)
            chemin = chemin.split("?")[0]
            chemin = chemin.replace(PREFIXE_API, "", 1)
            if not chemin.startswith("/"):
                chemin = "/" + chemin
            cle = (methode, normaliser_contrat(chemin))
            trouves.add(cle)
            origine[cle] = f"src/mocks/handlers/{Path(fichier).name}"
    return trouves, origine


# ------------------------------------------------------------ codes erreurs --
def codes_contrat():
    texte = (CONTRAT / "CONTRAT_API.md").read_text(encoding="utf-8")
    motif = re.compile(r"\b([A-Z][A-Z0-9_]{5,})\b")
    resultats = set()
    zone = False
    for ligne in texte.splitlines():
        if re.search(r"code[s]?\s*d[’']?erreur|codes normalisés|codes normalises", ligne, re.I):
            zone = True
        if zone:
            for m in motif.finditer(ligne):
                resultats.add(m.group(1))
    # filet : tous les codes cités explicitement dans openapi (examples/desc)
    openapi = (CONTRAT / "openapi.yaml").read_text(encoding="utf-8")
    for m in motif.finditer(openapi):
        if "ERREUR" in m.group(1) or m.group(1) in {
            "AUTHENTIFICATION_REQUISE", "PERMISSION_REFUSEE", "INTROUVABLE",
            "CONFLIT", "FICHIER_TROP_GRAND", "EXTENSION_REFUSEE", "QUOTA_ATTEINT",
            "COMPTE_SUSPENDU", "EMAIL_NON_VERIFIE", "RATE_LIMIT",
        }:
            resultats.add(m.group(1))
    return resultats


def codes_front():
    """Codes littéraux cités dans le front (i18n, pages, handlers MSW)."""
    motif = re.compile(r"[`'\"]([A-Z][A-Z0-9_]{5,})[`'\"]")
    codes = set()
    for fichier in glob.glob(str(FRONT / "**" / "*.js*"), recursive=True):
        texte = Path(fichier).read_text(encoding="utf-8")
        for m in motif.finditer(texte):
            c = m.group(1)
            if c.endswith("_ERREUR") or c in {
                "AUTHENTIFICATION_REQUISE", "PERMISSION_REFUSEE", "INTROUVABLE",
                "CONFLIT", "FICHIER_TROP_GRAND", "EXTENSION_REFUSEE", "QUOTA_ATTEINT",
                "COMPTE_SUSPENDU", "EMAIL_NON_VERIFIE", "RATE_LIMIT",
            }:
                codes.add(c)
    return codes


def enveloppe_msw():
    """Vérifie les clés d'enveloppe dans utiles.js (§2).
    Les clés sont écrites en notation JS (succes:, donnees, meta) —
    on détecte donc les identifiants, pas les chaînes quotées."""
    texte = (FRONT / "mocks" / "utiles.js").read_text(encoding="utf-8")
    resultats = {}
    resultats["succes"] = bool(re.search(r"\bsucces\s*:", texte))
    resultats["donnees"] = bool(re.search(r"\bdonnees\b", texte))
    resultats["meta"] = bool(re.search(r"\bmeta\b", texte))
    resultats["code"] = bool(re.search(r"\bcode\b", texte))
    resultats["erreurs"] = bool(re.search(r"\berreurs\b", texte))
    return resultats


# ------------------------------------------------------------------- main --
def main():
    contrat = { (m, normaliser_contrat(p)) for (m, p) in endpoints_openapi() }
    services, origine_s = endpoints_services()
    msw, origine_m = endpoints_msw()

    viol_s = sorted(s for s in services if s not in contrat)
    viol_m = sorted(s for s in msw if s not in contrat)
    non_couverts = sorted(s for s in services if s not in msw)
    inutilises = sorted(c for c in contrat if c not in services and c not in msw)

    codes_c = codes_contrat()
    codes_f = codes_front()
    codes_inconnus = sorted(c for c in codes_f if c not in codes_c)

    env = enveloppe_msw()

    print("=" * 74)
    print("AUDIT DE CONFORMITÉ FRONTEND ↔ CONTRAT API (DocuWare ENSPD)")
    print("=" * 74)
    print(f"Endpoints du contrat (openapi.yaml)      : {len(contrat)}")
    print(f"Endpoints appelés par src/api/services   : {len(services)}")
    print(f"Endpoints montés par les handlers MSW    : {len(msw)}")
    print()

    ok = True

    print("— Appels Axios hors contrat :", "AUCUN ✔" if not viol_s else f"{len(viol_s)} VIOLATION(S) ✘")
    for m, p in viol_s:
        ok = False
        print(f"    ✘ {m.upper():6s} {p}   [{origine_s[(m,p)]}]")

    print("— Handlers MSW hors contrat :", "AUCUN ✔" if not viol_m else f"{len(viol_m)} VIOLATION(S) ✘")
    for m, p in viol_m:
        ok = False
        print(f"    ✘ {m.upper():6s} {p}   [{origine_m[(m,p)]}]")

    print("— Appels front sans handler MSW (mode démo) :",
          "AUCUN ✔" if not non_couverts else f"{len(non_couverts)}")
    for m, p in non_couverts:
        ok = False
        print(f"    ! {m.upper():6s} {p}   [{origine_s[(m,p)]}]")

    print("— Endpoints du contrat non consommés par le front (info) :",
          len(inutilises))
    for m, p in inutilises:
        print(f"    · {m.upper():6s} {p}")

    print("— Codes d'erreur front absents du contrat :",
          "AUCUN ✔" if not codes_inconnus else ", ".join(codes_inconnus))
    for c in codes_inconnus:
        ok = False
        print(f"    ✘ {c}")

    manques_env = [k for k, v in env.items() if not v]
    print("— Enveloppe MSW §2 (succes/donnees/meta/code/erreurs) :",
          "CONFORME ✔" if not manques_env else f"manque {manques_env} ✘")
    if manques_env:
        ok = False

    print()
    if ok:
        print(f"RÉSULTAT : CONFORME ✔ — {len(services)} appels front et {len(msw)} "
              f"handlers MSW tous tracés au contrat v1.2.0.")
    else:
        print("RÉSULTAT : NON CONFORME ✘ — corrections requises avant merge.")
    print("=" * 74)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
