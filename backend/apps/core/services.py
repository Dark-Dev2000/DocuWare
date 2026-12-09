"""Services transverses : écriture du journal (RB14) et heuristiques temps (D2)."""

from zoneinfo import ZoneInfo

from django.utils import timezone

from apps.core.models import JournalActivite

FUSEAU_DOUALA = ZoneInfo("Africa/Douala")


def journaliser(action, *, utilisateur=None, cible_type="", cible_id=None, details=""):
    """Écrit une entrée du journal d'activité (RB14 — service central unique).

    Aucune suppression du journal n'existe par l'API.
    """
    return JournalActivite.objects.create(
        action=action,
        cible_type=cible_type,
        cible_id=cible_id,
        utilisateur=utilisateur if getattr(utilisateur, "pk", None) else None,
        details=details,
    )


def formater_heure_douala(date_heure):
    """D2/D18 : présentation d'une date UTC en heure de Douala pour les textes
    (notifications, emails) — ex. « 11/12/2026 à 17:40 (heure de Douala) »."""
    if date_heure is None:
        return ""
    locale = date_heure.astimezone(FUSEAU_DOUALA)
    return locale.strftime("%d/%m/%Y à %H:%M") + " (heure de Douala)"


def maintenant():
    """Datetime UTC conscient du fuseau — source unique pour les fenêtres 48 h."""
    return timezone.now()
