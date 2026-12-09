"""Stockage privé des fichiers (contrat §9, D4, B3).

Les fichiers ne vivent JAMAIS en base et JAMAIS derrière une URL publique
permanente. Deux backends :
- StockageLocal : développement — disque privé (media_prive/), servi
  uniquement par la route d'infrastructure /media-prive/ protégée par un
  jeton signé valable 5 minutes (jamais exposé en production).
- StockageS3 : production — bucket privé S3-compatible (Cloudflare R2),
  accès par URL présignée valable 5 minutes (B3).
"""

from datetime import timedelta
from urllib.parse import quote

import boto3
from botocore.config import Config as BotoConfig
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner

from apps.core.exceptions import ErreurMetier
from apps.core.services import maintenant

SALT_JETON_FICHIER = "docuware.fichier.prive"


def nom_disposition(nom_fichier):
    """Construit l'en-tête Content-Disposition (attachement ou inline)."""
    nom = (
        (nom_fichier or "document").replace('"', "").replace("\r", "").replace("\n", "")
    )
    return nom


class ServiceStockage:
    """Interface commune des backends de stockage privé."""

    def enregistrer(self, contenu: bytes, cle: str) -> str:
        raise NotImplementedError

    def url_signee(
        self, chemin: str, *, inline: bool = False, nom_fichier: str | None = None
    ) -> tuple[str, "object"]:
        """Retourne (url, expire_le) — URL valable URL_SIGNEE_SECONDES (5 min)."""
        raise NotImplementedError

    def supprimer(self, chemin: str) -> None:
        raise NotImplementedError

    def verifier(self) -> bool:
        raise NotImplementedError


class StockageLocal(ServiceStockage):
    """Développement : FileSystemStorage privé (media_prive/, hors Git)."""

    def __init__(self):
        self.storage = FileSystemStorage(location=settings.MEDIA_PRIVE_ROOT)

    def enregistrer(self, contenu, cle):
        self.storage.save(cle, ContentFile(contenu))
        return cle

    def url_signee(self, chemin, *, inline=False, nom_fichier=None):
        valeur = f"{chemin}|{'inline' if inline else 'telechargement'}"
        jeton = TimestampSigner(salt=SALT_JETON_FICHIER).sign(valeur)
        url = f"{settings.URL_API_LOCALE}/media-prive/{quote(chemin)}?jeton={quote(jeton)}"
        return url, maintenant() + timedelta(seconds=settings.URL_SIGNEE_SECONDES)

    def supprimer(self, chemin):
        self.storage.delete(chemin)

    def verifier(self):
        try:
            cle = "verification-sante/probe.txt"
            self.enregistrer(b"ok", cle)
            self.supprimer(cle)
            return True
        except Exception:
            return False


class StockageS3(ServiceStockage):
    """Production : bucket privé S3-compatible (R2/MinIO) + URL présignée B3."""

    def __init__(self):
        self.bucket = settings.AWS_STORAGE_BUCKET_NAME
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.AWS_S3_ENDPOINT_URL or None,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            config=BotoConfig(
                s3={"addressing_style": settings.AWS_S3_ADDRESSING_STYLE}
            ),
        )

    def enregistrer(self, contenu, cle):
        self.client.put_object(Bucket=self.bucket, Key=chemin_s3(cle), Body=contenu)
        return cle

    def url_signee(self, chemin, *, inline=False, nom_fichier=None):
        disposition = '{0}; filename="{1}"'.format(
            "inline" if inline else "attachment", nom_disposition(nom_fichier)
        )
        url = self.client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self.bucket,
                "Key": chemin_s3(chemin),
                "ResponseContentDisposition": disposition,
            },
            ExpiresIn=settings.URL_SIGNEE_SECONDES,
        )
        return url, maintenant() + timedelta(seconds=settings.URL_SIGNEE_SECONDES)

    def supprimer(self, chemin):
        self.client.delete_object(Bucket=self.bucket, Key=chemin_s3(chemin))

    def verifier(self):
        try:
            self.client.head_bucket(Bucket=self.bucket)
            return True
        except Exception:
            return False


def chemin_s3(cle):
    """Clé de stockage normalisée (préfixe docuware/versions/…)."""
    return f"docuware/{cle.lstrip('/')}" if not cle.startswith("docuware/") else cle


def obtenir_stockage() -> ServiceStockage:
    """Fabrique du backend selon STOCKAGE_MODE (local | s3)."""
    if settings.STOCKAGE_MODE == "s3":
        return StockageS3()
    return StockageLocal()


def verifier_stockage() -> bool:
    try:
        return obtenir_stockage().verifier()
    except Exception:
        return False


def verifier_jeton_fichier(jeton: str) -> tuple[str, bool]:
    """Valide le jeton signé de la route d'infrastructure /media-prive/ (dev).

    Jeton invalide → PERMISSION_REFUSEE ; expiré → AUTHENTIFICATION_REQUISE.
    """
    signataire = TimestampSigner(salt=SALT_JETON_FICHIER)
    try:
        valeur = signataire.unsign(jeton, max_age=settings.URL_SIGNEE_SECONDES)
    except SignatureExpired:
        raise ErreurMetier(
            "AUTHENTIFICATION_REQUISE",
            statut=401,
            message="Le lien d'accès au fichier a expiré. Demandez un nouveau lien.",
        )
    except BadSignature:
        raise ErreurMetier(
            "PERMISSION_REFUSEE",
            statut=403,
            message="Jeton d'accès au fichier invalide.",
        )
    chemin, mode = valeur.rsplit("|", 1)
    if mode not in {"inline", "telechargement"}:
        raise ValidationError("Jeton de fichier mal formé.")
    return chemin, mode == "inline"
