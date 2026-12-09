"""Hook de postprocessing drf-spectacular : injecte l'enveloppe du contrat (D6).

Sans ce hook, la spec générée ne coïncide pas avec openapi.yaml (réponses
toutes enveloppées succes/donnees ou succes/code/message/erreurs).
"""


def hook_enveloppe(result, generator, request, public):
    """Enveloppe chaque réponse JSON : 2xx → {succes, donnees} ; 4xx/5xx → échec."""
    chemins = result.get("paths", {})
    for operations in chemins.values():
        if not isinstance(operations, dict):
            continue
        for operation in operations.values():
            if not isinstance(operation, dict) or "responses" not in operation:
                continue
            for statut, reponse in operation["responses"].items():
                contenu = (
                    reponse.get("content", {}) if isinstance(reponse, dict) else {}
                )
                media = contenu.get("application/json")
                if not media or "schema" not in media:
                    continue
                schema = media["schema"]
                if str(statut).startswith("2"):
                    media["schema"] = {
                        "type": "object",
                        "properties": {
                            "succes": {"type": "boolean", "const": True},
                            "donnees": schema,
                            "meta": {"type": "object"},
                        },
                        "required": ["succes", "donnees"],
                    }
                else:
                    media["schema"] = {
                        "type": "object",
                        "properties": {
                            "succes": {"type": "boolean", "const": False},
                            "code": {"type": "string"},
                            "sous_code": {"type": "string"},
                            "message": {"type": "string"},
                            "erreurs": {"type": "object", "additionalProperties": True},
                        },
                        "required": ["succes", "code", "message", "erreurs"],
                    }
    return result
