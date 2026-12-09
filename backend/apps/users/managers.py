"""Manager du modèle Utilisateur (createsuperuser documenté — RB2 : le premier
admin est créé hors API par create_superuser + seed documenté)."""

from django.contrib.auth.base_user import BaseUserManager


class UtilisateurManager(BaseUserManager):
    use_in_migrations = True

    def create_user(
        self,
        matricule,
        email,
        nom,
        prenom,
        password=None,
        role="ETUDIANT",
        promotion=None,
        departement=None,
        **champs_supplementaires,
    ):
        if not matricule:
            raise ValueError("Le matricule est obligatoire.")
        if not email:
            raise ValueError("L'email institutionnel est obligatoire.")
        utilisateur = self.model(
            matricule=matricule.strip().upper(),
            email=self.normalize_email(email),
            nom=nom.strip(),
            prenom=prenom.strip(),
            role=role,
            id_promotion=promotion,
            id_departement=departement,
            **champs_supplementaires,
        )
        utilisateur.set_password(password)
        utilisateur.save(using=self._db)
        return utilisateur

    def create_superuser(self, matricule, email, nom, prenom, password=None, **extra):
        extra.setdefault("role", "ADMINISTRATEUR")
        extra.setdefault("statut_compte", "ACTIF")
        extra.setdefault("email_verifie", True)
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        if extra.get("role") != "ADMINISTRATEUR":
            raise ValueError("Le super-utilisateur doit avoir le rôle ADMINISTRATEUR.")
        return self.create_user(matricule, email, nom, prenom, password, **extra)
