"""Commande de seed : référentiel ENSPD + comptes de démonstration.

Mots de passe de démo UNIQUEMENT pour l'environnement local (jamais en prod) :
    administrateur : DocuWare2026!
    moderateur     : DocuWare2026!
    enseignant     : DocuWare2026!
    etudiant       : DocuWare2026!
Usage : python manage.py seed_demo [--avec-comptes]
"""

from django.core.management.base import BaseCommand

from apps.academic.models import (
    Departement,
    Extension,
    Filiere,
    Module,
    Promotion,
    RegleTypeExtension,
    TypeDocument,
)
from apps.core.services import journaliser
from apps.users.models import PerimetreModerateur, Utilisateur

MOT_DE_PASSE_DEMO = "DocuWare2026!"
ANNEE_COURANTE = "2026-2027"
ANNEE_PRECEDENTE = "2025-2026"

DEPARTEMENTS = [
    ("GIT", "Génie Informatique et Télécommunications"),
    ("GMSI", "Génie des Matériaux et des Systèmes Industriels"),
    ("QHSEI", "Qualité, Hygiène, Sécurité et Environnement Industriels"),
    ("GI-SI", "Génie Industriel et Systèmes d'Information"),
    ("TC", "Tronc Commun"),
]

FILIERES = [
    (
        "GIT-ING",
        "Cycle ingénieur Génie Informatique et Télécommunications",
        "INGENIEUR",
        "GIT",
    ),
    ("GMSI-ING", "Cycle ingénieur GMSI", "INGENIEUR", "GMSI"),
    ("QHSEI-ING", "Cycle ingénieur QHSEI", "INGENIEUR", "QHSEI"),
    ("GISI-ING", "Cycle ingénieur GI-SI", "INGENIEUR", "GI-SI"),
    ("TC1", "Tronc commun — année 1", "TC1", "TC"),
    ("TC2", "Tronc commun — année 2", "TC2", "TC"),
]

MODULES = [
    ("AN1", "Algorithmique et programmation", 1, "TC1"),
    ("MA1", "Mathématiques 1", 1, "TC1"),
    ("AN2", "Algorithmique avancée", 2, "TC2"),
    ("RE2", "Réseaux — notions de base", 2, "TC2"),
    ("BD3", "Bases de données", 3, "GIT-ING"),
    ("RS3", "Réseaux et sécurité", 3, "GIT-ING"),
    ("ME3", "Mécanique des matériaux", 3, "GMSI-ING"),
    ("QH3", "Management QHSE", 3, "QHSEI-ING"),
    ("SI3", "Systèmes d'information", 3, "GISI-ING"),
]

TYPES_DOCUMENTS = [
    ("COURS", "Cours", "PROMOTION"),
    ("FICHE_TD", "Fiche de TD", "PROMOTION"),
    ("ANCIEN_SUJET", "Ancien sujet d'examen", "FILIERE"),
    ("CORRIGE", "Corrigé", "FILIERE"),
    ("RAPPORT_STAGE", "Rapport de stage", "DEPARTEMENT"),
    ("MEMOIRE", "Mémoire de fin d'études", "DEPARTEMENT"),
    ("DOCUMENT_ADMINISTRATIF", "Document administratif", "PUBLIC"),
    ("AUTRE", "Autre", "PUBLIC"),
]

EXTENSIONS = [
    ("pdf", "application/pdf"),
    ("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ("doc", "application/msword"),
    (
        "pptx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ),
    ("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ("txt", "text/plain"),
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
]

REGLES_PAR_TYPE = {
    "COURS": {"pdf", "docx", "pptx", "txt", "png", "jpg", "jpeg"},
    "FICHE_TD": {"pdf", "docx", "png", "jpg", "jpeg"},
    "ANCIEN_SUJET": {"pdf", "png", "jpg", "jpeg"},
    "CORRIGE": {"pdf", "docx", "png", "jpg", "jpeg"},
    "RAPPORT_STAGE": {"pdf", "docx", "doc"},
    "MEMOIRE": {"pdf", "docx", "doc"},
    "DOCUMENT_ADMINISTRATIF": {"pdf", "docx", "doc"},
    "AUTRE": {"pdf", "docx", "doc", "pptx", "xlsx", "txt", "png", "jpg", "jpeg"},
}


class Command(BaseCommand):
    help = "Précharge le référentiel ENSPD (départements, filières, promotions, modules, types, extensions) et, avec --avec-comptes, des comptes de démonstration par rôle."

    def add_arguments(self, parser):
        parser.add_argument(
            "--avec-comptes",
            action="store_true",
            help="Crée aussi un compte de démonstration par rôle (mots de passe de démo, LOCAL uniquement).",
        )

    def handle(self, *args, **options):
        departements = {}
        for code, nom in DEPARTEMENTS:
            departements[code], _ = Departement.objects.get_or_create(
                code=code, defaults={"nom": nom}
            )
        self.stdout.write(f"Départements : {len(departements)}")

        filieres = {}
        for code, nom, type_cursus, code_dept in FILIERES:
            filieres[code], _ = Filiere.objects.get_or_create(
                code=code,
                defaults={
                    "nom": nom,
                    "type_cursus": type_cursus,
                    "departement": departements[code_dept],
                },
            )
        self.stdout.write(f"Filières : {len(filieres)}")

        promotions = 0
        for code_filiere, niveau, annee in (
            ("TC1", 1, ANNEE_COURANTE),
            ("TC2", 2, ANNEE_COURANTE),
            ("TC1", 1, ANNEE_PRECEDENTE),
            ("TC2", 2, ANNEE_PRECEDENTE),
            ("GIT-ING", 3, ANNEE_COURANTE),
            ("GMSI-ING", 3, ANNEE_COURANTE),
            ("QHSEI-ING", 3, ANNEE_COURANTE),
            ("GISI-ING", 3, ANNEE_COURANTE),
        ):
            _, cree = Promotion.objects.get_or_create(
                filiere=filieres[code_filiere], niveau=niveau, annee_academique=annee
            )
            promotions += int(cree)
        self.stdout.write(f"Promotions créées : {promotions}")

        modules = 0
        for code, nom, niveau, code_filiere in MODULES:
            _, cree = Module.objects.get_or_create(
                filiere=filieres[code_filiere],
                code=code,
                defaults={"nom": nom, "niveau": niveau},
            )
            modules += int(cree)
        self.stdout.write(f"Modules créés : {modules}")

        types = {}
        for code, libelle, visibilite in TYPES_DOCUMENTS:
            types[code], _ = TypeDocument.objects.get_or_create(
                code=code,
                defaults={"libelle": libelle, "visibilite_defaut": visibilite},
            )
        self.stdout.write(f"Types de documents : {len(types)}")

        extensions = {}
        for code, mime in EXTENSIONS:
            extensions[code], _ = Extension.objects.get_or_create(
                code=code, defaults={"mime_type": mime}
            )
        self.stdout.write(f"Extensions : {len(extensions)}")

        regles = 0
        for code_type, codes_extensions in REGLES_PAR_TYPE.items():
            for code_extension in codes_extensions:
                _, cree = RegleTypeExtension.objects.get_or_create(
                    type_document=types[code_type], extension=extensions[code_extension]
                )
                regles += int(cree)
        self.stdout.write(f"Nouvelles règles type/extension : {regles}")

        if options["avec_comptes"]:
            self._creer_comptes_demo(filieres, departements)

        self.stdout.write(self.style.SUCCESS("Seed terminé."))

    def _creer_comptes_demo(self, filieres, departements):
        promotion_tc1 = Promotion.objects.filter(
            filiere=filieres["TC1"], annee_academique=ANNEE_COURANTE
        ).first()
        comptes = [
            (
                "admin.demo@univ-douala.cm",
                "1000001",
                "ADMIN",
                "ADMINISTRATEUR",
                departements["GIT"],
                None,
            ),
            (
                "moderateur.demo@univ-douala.cm",
                "1000002",
                "MODERATEUR",
                "MODERATEUR",
                departements["GIT"],
                None,
            ),
            (
                "enseignant.demo@univ-douala.cm",
                "0987654",
                "TCHOUPO",
                "ENSEIGNANT",
                departements["GIT"],
                None,
            ),
            (
                "etudiant.demo@univ-douala.cm",
                "24G00333",
                "MEKONTSO",
                "ETUDIANT",
                None,
                promotion_tc1,
            ),
        ]
        for email, matricule, nom, role, dept, promo in comptes:
            if Utilisateur.objects.filter(email=email).exists():
                self.stdout.write(f"Compte déjà présent : {email}")
                continue
            prenom = "Demo"
            utilisateur = Utilisateur.objects.create_user(
                matricule=matricule,
                email=email,
                nom=nom if role != "ADMIN" else "ADMIN",
                prenom=prenom,
                password=MOT_DE_PASSE_DEMO,
                role=role,
                promotion=promo,
                departement=dept,
            )
            utilisateur.statut_compte = Utilisateur.StatutCompte.ACTIF
            utilisateur.email_verifie = True
            utilisateur.save(update_fields=["statut_compte", "email_verifie"])
            journaliser(
                "SEED_DEMO",
                utilisateur=utilisateur,
                cible_type="UTILISATEUR",
                cible_id=utilisateur.id,
            )
            if role == "ENSEIGNANT":
                from apps.users.models import EnseignantModule

                module_bd = Module.objects.filter(
                    code="BD3", filiere=filieres["GIT-ING"]
                ).first()
                if module_bd:
                    EnseignantModule.objects.get_or_create(
                        id_enseignant=utilisateur, id_module=module_bd
                    )
            if role == "MODERATEUR":
                PerimetreModerateur.objects.get_or_create(
                    utilisateur=utilisateur,
                    type_perimetre="DEPARTEMENT",
                    id_cible=departements["GIT"].id,
                )
                PerimetreModerateur.objects.get_or_create(
                    utilisateur=utilisateur,
                    type_perimetre="TRONC_COMMUN",
                    id_cible=filieres["TC1"].id,
                )
            self.stdout.write(
                f"Compte créé : {email} / {matricule} ({role}) — mot de passe de démo LOCAL uniquement"
            )
        self.stdout.write(
            self.style.WARNING(
                "Rappel : les mots de passe de démonstration ne sont valables que pour l'environnement local."
            )
        )
