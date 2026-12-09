"""Vues Scan (§3.6) : POST /scan (dépôt multipage) et GET /scan/{id} (auteur,
mise à jour B4 avant de répondre)."""

from rest_framework.views import APIView

from apps.core.exceptions import ErreurMetier
from apps.core.permissions import EstEtudiant
from apps.core.reponses import reponse_succes
from apps.documents.serializers import DocumentDetailSerialiseur
from apps.scan.models import ScanJob
from apps.scan.serializers import ScanCreationSerialiseur, ScanJobSerialiseur
from apps.scan.services import creer_scan, rafraichir_job, valider_images


class VueScan(APIView):
    """POST /scan — Étudiant+ : multipart `images` (1 à 20, ≤ 18 Mo total)
    + métadonnées partielles. Retourne le document + l'id du job."""

    permission_classes = [EstEtudiant]

    def post(self, request):
        images, pages_total = valider_images(request)
        donnees = {
            "titre": request.data.get("titre"),
            "description": request.data.get("description", ""),
            "id_type": request.data.get("id_type"),
            "id_promotion": request.data.get("id_promotion"),
            "id_module": request.data.get("id_module"),
            "id_departement": request.data.get("id_departement"),
            "visibilite": request.data.get("visibilite"),
            "annee_academique": request.data.get("annee_academique"),
        }
        serialiseur = ScanCreationSerialiseur(data=donnees)
        serialiseur.is_valid(raise_exception=True)
        job, document = creer_scan(request.user, serialiseur.validated_data, images)
        return reponse_succes(
            {
                "id_job": job.id,
                "statut_job": job.statut,
                "pages_total": job.pages_total,
                "document": DocumentDetailSerialiseur(document).data,
            },
            statut=201,
        )


class VueScanDetail(APIView):
    """GET /scan/{id} — auteur uniquement ; interroge le microservice à la
    demande (B4) puis renvoie statut, texte extrait et suggestions (A5)."""

    permission_classes = [EstEtudiant]

    def get(self, request, id_job):
        job = (
            ScanJob.objects.select_related("id_document", "id_document__id_type")
            .filter(id=id_job, id_utilisateur=request.user)
            .first()
        )
        if job is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        job = rafraichir_job(job)
        return reponse_succes(ScanJobSerialiseur(job).data)
