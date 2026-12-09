"""Routage racine DocuWare — chemins du contrat SANS slash final.

- /api/v1/    : API du contrat v1.1.0.
- /api/v2/    : endpoints réservés (501 NOT_IMPLEMENTED).
- /api/schema/, /api/docs/ : documentation OpenAPI (accès authentifié).
- /admin/     : administration Django.
- /media-prive/ : route d'infrastructure dev (jeton signé 5 min).
"""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.core.views import (
    VueAssistantIA,
    VueMediaPrive,
    VueWebhookTelegram,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("media-prive/<path:chemin>", VueMediaPrive.as_view()),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path("api/v2/ia/assistant", VueAssistantIA.as_view()),
    path("api/v2/telegram/webhook", VueWebhookTelegram.as_view()),
    path(
        "api/v1/",
        include(
            [
                path("auth", include("apps.users.urls_auth")),
                path("utilisateurs", include("apps.users.urls_utilisateurs")),
                path("", include("apps.academic.urls")),
                path("documents", include("apps.documents.urls_documents")),
                path("", include("apps.documents.urls_versions")),
                path("validation", include("apps.moderation.urls_validation")),
                path("", include("apps.moderation.urls_commentaires")),
                path("moderation", include("apps.moderation.urls_moderation")),
                path("", include("apps.moderation.urls_versions")),
                path("notifications", include("apps.notifications.urls")),
                path("annonces", include("apps.announcements.urls")),
                path("scan", include("apps.scan.urls")),
                path("journal", include("apps.core.urls_journal")),
                path("sante", include("apps.core.urls_sante")),
                path("cron", include("apps.core.urls_cron")),
            ]
        ),
    ),
]
