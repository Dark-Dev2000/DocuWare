"""Permissions du module modération — réexport des classes transverses
(EstModerateur, EstAdmin) et contrôle de périmètre via services."""

from apps.core.permissions import (  # noqa: F401
    EstAdmin,
    EstAuthentifie,
    EstModerateur,
)
