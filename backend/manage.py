#!/usr/bin/env python
"""Utilitaire en ligne de commande Django de DocuWare (backend)."""

import os
import sys


def main() -> None:
    """Point d'entrée manage.py — environnement dev par défaut, prod via DJANGO_ENV."""
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Django est introuvable. Activez votre environnement virtuel et "
            "exécutez « pip install -r requirements.txt »."
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
