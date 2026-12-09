"""Services du référentiel : périmètres d'un document (A7), audiences, cibles."""

from apps.academic.models import Departement, Filiere


def perimetres_du_document(document):
    """Rattachement document → périmètres de modération (A7).

    - document avec id_promotion → périmètres FILIERE (filière de la promotion)
      ET DEPARTEMENT (département de la filière) ;
    - filière de type TC1/TC2 → aussi périmètre TRONC_COMMUN (même filière) ;
    - document rattaché par id_departement seul → périmètre DEPARTEMENT.
    Retourne un ensemble de (type_perimetre, id_cible).
    """
    resultats = set()
    if document.id_promotion_id:
        filiere = document.id_promotion.filiere
        resultats.add(("FILIERE", filiere.id))
        resultats.add(("DEPARTEMENT", filiere.departement_id))
        if filiere.type_cursus in {"TC1", "TC2"}:
            resultats.add(("TRONC_COMMUN", filiere.id))
    if document.id_departement_id:
        resultats.add(("DEPARTEMENT", document.id_departement_id))
    return resultats


def cible_perimetre_valide(type_perimetre: str, id_cible: int) -> bool:
    """Vérifie que la cible d'un périmètre existe (FILIERE/DEPARTEMENT/TRONC_COMMUN — A7)."""
    if type_perimetre == "FILIERE":
        return Filiere.objects.filter(id=id_cible).exists()
    if type_perimetre == "DEPARTEMENT":
        return Departement.objects.filter(id=id_cible).exists()
    if type_perimetre == "TRONC_COMMUN":
        return Filiere.objects.filter(
            id=id_cible, type_cursus__in=["TC1", "TC2"]
        ).exists()
    return False


def filiere_de_promotion(promotion):
    return promotion.filiere
