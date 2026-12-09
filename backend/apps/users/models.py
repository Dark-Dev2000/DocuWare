"""Utilisateur personnalisé, périmètres de modération, avertissements,
codes de vérification email (contrat §4.1, §4.2, §4.12, §4.15)."""

from django.contrib.auth.base_user import AbstractBaseUser
from django.contrib.auth.models import PermissionsMixin
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models

from apps.academic.models import Departement, Promotion
from apps.users.managers import UtilisateurManager

CODE_MATRICULE_ETUDIANT = r"^\d{2}[A-Z]\d{5}$"


class Utilisateur(AbstractBaseUser, PermissionsMixin):
    """Compte DocuWare — un seul rôle par utilisateur (champ, jamais une table).

    Le rôle est DÉDUIT du format du matricule à l'inscription (D19) ;
    MODERATEUR/ADMINISTRATEUR sont attribués uniquement par l'admin (RB2).
    """

    class Role(models.TextChoices):
        ETUDIANT = "ETUDIANT", "Étudiant"
        ENSEIGNANT = "ENSEIGNANT", "Enseignant"
        MODERATEUR = "MODERATEUR", "Modérateur"
        ADMINISTRATEUR = "ADMINISTRATEUR", "Administrateur"

    class StatutCompte(models.TextChoices):
        EN_ATTENTE = "EN_ATTENTE", "En attente de vérification email"
        ACTIF = "ACTIF", "Actif"
        SUSPENDU = "SUSPENDU", "Suspendu"

    matricule = models.CharField(
        "matricule",
        max_length=20,
        unique=True,
        validators=[
            RegexValidator(r"^[A-Za-z0-9\-]+$", "Format de matricule invalide.")
        ],
    )
    email = models.EmailField("email institutionnel", unique=True)
    nom = models.CharField("nom", max_length=100)
    prenom = models.CharField("prénom", max_length=100)
    role = models.CharField("rôle", max_length=15, choices=Role.choices)
    statut_compte = models.CharField(
        "statut du compte",
        max_length=12,
        choices=StatutCompte.choices,
        default=StatutCompte.EN_ATTENTE,
    )
    email_verifie = models.BooleanField("email vérifié", default=False)
    id_promotion = models.ForeignKey(
        Promotion,
        on_delete=models.PROTECT,  # référentiel historique : pas de perte de rattachement
        null=True,
        blank=True,
        related_name="etudiants",
        verbose_name="promotion (étudiants)",
    )
    id_departement = models.ForeignKey(
        Departement,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="membres",
        verbose_name="département (enseignants, admins)",
    )
    nombre_avertissements = models.PositiveSmallIntegerField(
        "compteur d'avertissements (remis à 0 à la réactivation — C4)",
        default=0,
        validators=[MinValueValidator(0)],
    )
    date_creation = models.DateTimeField("date de création", auto_now_add=True)
    is_staff = models.BooleanField("accès admin Django", default=False)

    objects = UtilisateurManager()

    USERNAME_FIELD = "matricule"  # connexion par identifiant email OU matricule
    REQUIRED_FIELDS = ["email", "nom", "prenom"]

    class Meta:
        verbose_name = "Utilisateur"
        ordering = ["-date_creation"]
        constraints = [
            models.CheckConstraint(
                check=models.Q(
                    role__in=["ETUDIANT", "ENSEIGNANT", "MODERATEUR", "ADMINISTRATEUR"]
                ),
                name="chk_utilisateur_role",
            ),
            models.CheckConstraint(
                check=models.Q(statut_compte__in=["EN_ATTENTE", "ACTIF", "SUSPENDU"]),
                name="chk_utilisateur_statut",
            ),
        ]

    def __str__(self):
        return f"{self.prenom} {self.nom} ({self.matricule})"

    def save(self, *args, **kwargs):
        # L'accès à l'admin Django suit le rôle ADMINISTRATEUR (cohérence D19/RB2)
        if self.role == self.Role.ADMINISTRATEUR:
            self.is_staff = True
        elif self.role != "":
            self.is_staff = False
        super().save(*args, **kwargs)

    @property
    def filiere(self):
        return self.id_promotion.filiere if self.id_promotion else None

    @property
    def departement(self):
        if self.id_departement:
            return self.id_departement
        if self.id_promotion:
            return self.id_promotion.filiere.departement
        return None

    def get_full_name(self):
        return f"{self.prenom} {self.nom}"

    def get_short_name(self):
        return self.prenom


class PerimetreModerateur(models.Model):
    """Périmètre de supervision d'un modérateur (FILIERE / DEPARTEMENT /
    TRONC_COMMUN — A7 : TRONC_COMMUN cible une filière de type TC1/TC2)."""

    class TypePerimetre(models.TextChoices):
        FILIERE = "FILIERE", "Filière"
        DEPARTEMENT = "DEPARTEMENT", "Département"
        TRONC_COMMUN = "TRONC_COMMUN", "Tronc commun"

    utilisateur = models.ForeignKey(
        Utilisateur, on_delete=models.CASCADE, related_name="perimetres"
    )
    type_perimetre = models.CharField(max_length=14, choices=TypePerimetre.choices)
    id_cible = models.PositiveBigIntegerField("identifiant de la cible")
    date_designation = models.DateTimeField("date de désignation", auto_now_add=True)

    class Meta:
        verbose_name = "Périmètre de modérateur"
        ordering = ["-date_designation"]
        constraints = [
            models.UniqueConstraint(
                fields=["utilisateur", "type_perimetre", "id_cible"],
                name="uniq_perimetre_utilisateur_cible",
            ),
            models.CheckConstraint(
                check=models.Q(
                    type_perimetre__in=["FILIERE", "DEPARTEMENT", "TRONC_COMMUN"]
                ),
                name="chk_perimetre_type",
            ),
        ]

    def __str__(self):
        return f"{self.utilisateur_id}:{self.type_perimetre}#{self.id_cible}"


class Avertissement(models.Model):
    """Avertissement disciplinaire (RB11) — au 3e : suspension automatique."""

    motif = models.TextField("motif")
    date_avertissement = models.DateTimeField("date", auto_now_add=True)
    utilisateur = models.ForeignKey(
        Utilisateur, on_delete=models.CASCADE, related_name="avertissements"
    )
    emetteur = models.ForeignKey(
        Utilisateur,
        on_delete=models.SET_NULL,  # l'historique survit à la suppression du modérateur
        null=True,
        blank=True,
        related_name="avertissements_emis",
    )

    class Meta:
        verbose_name = "Avertissement"
        ordering = ["-date_avertissement"]

    def __str__(self):
        return f"Avertissement #{self.id} → {self.utilisateur_id}"


class CodeVerification(models.Model):
    """Code à 6 chiffres de vérification email (I3) — schéma interne, jamais exposé.

    Durée de vie 15 min, 5 tentatives maximum, consommé à l'activation.
    """

    email = models.EmailField("email", db_index=True)
    code = models.CharField("code", max_length=6)
    expiration = models.DateTimeField("expiration (15 min)")
    tentatives = models.PositiveSmallIntegerField("tentatives", default=0)
    consomme = models.BooleanField("consommé", default=False)
    date_creation = models.DateTimeField("créé le", auto_now_add=True)

    class Meta:
        verbose_name = "Code de vérification"
        ordering = ["-date_creation"]
        indexes = [models.Index(fields=["email", "consomme"])]

    def __str__(self):
        return f"Code {self.code} → {self.email}"


class EnseignantModule(models.Model):
    """Table interne ENSEIGNANT_MODULE (v1.2.0, §4.18 — P5 tranché).

    Associe chaque enseignant aux modules où il enseigne ; JAMAIS exposée par
    l'API (gestion via l'admin Django en MVP). Sert à dériver le périmètre
    d'annonces d'un enseignant : promotions et filières de ses modules.
    """

    id_enseignant = models.ForeignKey(
        Utilisateur,
        on_delete=models.CASCADE,  # l'enseignement suit le compte
        related_name="modules_enseignes",
        limit_choices_to={"role": Utilisateur.Role.ENSEIGNANT},
    )
    id_module = models.ForeignKey(
        "academic.Module",
        on_delete=models.CASCADE,  # un module supprimé retire l'association
        related_name="enseignants",
    )

    class Meta:
        verbose_name = "Module enseigné"
        verbose_name_plural = "Modules enseignés"
        ordering = ["id_module__code"]
        constraints = [
            models.UniqueConstraint(
                fields=["id_enseignant", "id_module"], name="uniq_enseignant_module"
            ),
        ]

    def __str__(self):
        return f"{self.id_enseignant_id}:{self.id_module_id}"
