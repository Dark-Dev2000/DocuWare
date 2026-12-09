"""Services du scan OCR (RB16) : assemblage multipage (Pillow), dépôt origine
SCAN, job OCR et mise à jour à la demande (B4)."""

import hashlib
from io import BytesIO

from django.conf import settings
from django.utils import timezone
from PIL import Image

from apps.core.exceptions import ErreurMetier
from apps.core.services import journaliser
from apps.core.stockage import obtenir_stockage
from apps.documents.models import Document, VersionDocument
from apps.documents.services import generer_cle_stockage, verifier_rattachement
from apps.scan.client import MicroserviceIndisponible, interroger_job, soumettre_job
from apps.scan.models import ScanJob


def assembler_pdf(images: list[bytes]) -> bytes:
    """Assemble 1 à 20 photos (une page par photo) en un PDF — P3 tranché."""
    pages = []
    for index, contenu in enumerate(images):
        try:
            image = Image.open(BytesIO(contenu))
            image = image.convert("RGB")
            pages.append(image)
        except Exception as erreur:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                message=f"La page {index + 1} n'est pas une image valide.",
                erreurs={"images": [f"Image {index + 1} invalide."]},
            ) from erreur
    sortie = BytesIO()
    pages[0].save(sortie, format="PDF", save_all=True, append_images=pages[1:])
    return sortie.getvalue()


def valider_images(requete) -> tuple[list[bytes], int]:
    """1 à 20 images, total du corps ≤ 18 Mo (B2) — renvoie (images, pages_total)."""
    fichiers = requete.FILES.getlist("images")
    if not fichiers or len(fichiers) < settings.SCAN_IMAGES_MIN:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Au moins une image (une photo par page) est requise.",
            erreurs={"images": ["Au moins une image requise."]},
        )
    if len(fichiers) > settings.SCAN_IMAGES_MAX:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Maximum 20 images par scan (une photo par page).",
            erreurs={"images": ["Maximum 20 images."]},
        )
    total = 0
    images = []
    for fichier in fichiers:
        contenu = fichier.read()
        total += len(contenu)
        if total > settings.FICHIER_TAILLE_MAX:
            raise ErreurMetier(
                "FICHIER_TROP_GRAND",
                statut=413,
                message="Le total du scan dépasse 18 Mo.",
            )
        images.append(contenu)
    return images, len(fichiers)


def creer_scan(
    utilisateur, donnees: dict, images: list[bytes]
) -> tuple[ScanJob, Document]:
    """POST /scan : PDF assemblé (origine SCAN), document EN_ATTENTE
    (enseignant : VALIDE), SCAN_JOB, soumission au microservice (B4).
    Échec du microservice → job ECHEC SANS casser le dépôt."""
    verifier_rattachement(donnees)

    pdf_bytes = assembler_pdf(images)

    statut_initial = (
        "VALIDE"
        if utilisateur.role in {"ENSEIGNANT", "MODERATEUR", "ADMINISTRATEUR"}
        else "EN_ATTENTE"
    )
    document = Document.objects.create(
        titre=donnees.get("titre") or f"Scan du {utilisateur.prenom} {utilisateur.nom}",
        description=donnees.get("description", ""),
        statut=statut_initial,
        visibilite=donnees["visibilite"],
        origine="SCAN",
        annee_academique=donnees["annee_academique"],
        id_type=donnees.get("id_type"),
        id_promotion=donnees.get("id_promotion"),
        id_module=donnees.get("id_module"),
        id_departement=donnees.get("id_departement"),
        id_auteur=utilisateur,
    )

    cle = generer_cle_stockage(document.id, "pdf")
    obtenir_stockage().enregistrer(pdf_bytes, cle)
    version = VersionDocument.objects.create(
        numero_version=1,
        chemin_fichier=cle,
        hash_sha256=hashlib.sha256(pdf_bytes).hexdigest(),
        taille_octets=len(pdf_bytes),
        commentaire="Scan multipage assemblé par l'API",
        statut=statut_initial,
        id_document=document,
        id_auteur=utilisateur,
    )
    if statut_initial == "VALIDE":
        document.id_version_courante = version
    if donnees["visibilite"] == "RESTREINT":
        from apps.documents.services import enregistrer_destinataires

        enregistrer_destinataires(document, donnees.get("destinataires") or [])
    document.save()

    job = ScanJob.objects.create(
        pages_total=len(images),
        id_document=document,
        id_utilisateur=utilisateur,
    )

    journaliser(
        "SCAN_DEPOT",
        utilisateur=utilisateur,
        cible_type="SCAN_JOB",
        cible_id=job.id,
        details=f"document={document.id} ; pages={len(images)}",
    )

    if statut_initial == "VALIDE":
        from apps.documents.services import publier_document

        publier_document(document, publication_directe=True)
    else:
        from apps.documents.services import notifier_moderateurs_nouveau_depot

        notifier_moderateurs_nouveau_depot(document)

    # Soumission du job OCR — un échec N'ANNULE PAS le dépôt (RB16)
    try:
        job.id_externe = soumettre_job(pdf_bytes)
        job.save(update_fields=["id_externe"])
    except MicroserviceIndisponible as erreur:
        job.statut = ScanJob.Statut.ECHEC
        job.message_erreur = f"Microservice OCR indisponible : {erreur}"
        job.date_fin = timezone.now()
        job.save()
    return job, document


def rafraichir_job(job: ScanJob) -> ScanJob:
    """B4 : à chaque GET /scan/{id}, interroge le microservice à la demande."""
    if job.statut != ScanJob.Statut.EN_COURS or not job.id_externe:
        return job
    try:
        donnees = interroger_job(job.id_externe)
    except MicroserviceIndisponible:
        return job  # reste EN_COURS — réessaie au prochain appel
    statut_micro = donnees.get("statut")
    if statut_micro == "TERMINE":
        job.statut = ScanJob.Statut.TERMINE
        job.texte_extrait = donnees.get("texte") or ""
        job.date_fin = timezone.now()
        suggestions = {}
        if donnees.get("titre_suggere"):
            suggestions["titre_suggere"] = donnees["titre_suggere"]
        if donnees.get("type_suggere_code"):
            from apps.academic.models import TypeDocument

            type_suggere = TypeDocument.objects.filter(
                code=donnees["type_suggere_code"]
            ).first()
            if type_suggere:
                suggestions["type_suggere"] = {
                    "id": type_suggere.id,
                    "code": type_suggere.code,
                    "libelle": type_suggere.libelle,
                }
        job.suggestions = suggestions or None
        journaliser(
            "SCAN_TERMINE",
            cible_type="SCAN_JOB",
            cible_id=job.id,
            details=f"document={job.id_document_id}",
        )
    elif statut_micro == "ECHEC":
        job.statut = ScanJob.Statut.ECHEC
        job.message_erreur = donnees.get("message") or "Échec du microservice OCR."
        job.date_fin = timezone.now()
    job.save()
    return job
