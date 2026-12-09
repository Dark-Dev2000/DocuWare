from django.urls import path

from apps.moderation.views import VueDecisionCommentaire

urlpatterns = [
    path(
        "commentaires/<int:id_commentaire>/decision",
        VueDecisionCommentaire.as_view(),
        name="commentaire-decision",
    ),
]
