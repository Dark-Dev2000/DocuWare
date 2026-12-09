from django.urls import path

from apps.documents.views import (
    VueDocumentArchivage,
    VueDocumentCommentaires,
    VueDocumentDetail,
    VueDocumentsListe,
    VueDocumentVersions,
)

urlpatterns = [
    path("", VueDocumentsListe.as_view(), name="documents"),
    path("/<int:id_document>", VueDocumentDetail.as_view(), name="document-detail"),
    path(
        "/<int:id_document>/versions",
        VueDocumentVersions.as_view(),
        name="document-versions",
    ),
    path(
        "/<int:id_document>/commentaires",
        VueDocumentCommentaires.as_view(),
        name="document-commentaires",
    ),
    path(
        "/<int:id_document>/archivage",
        VueDocumentArchivage.as_view(),
        name="document-archivage",
    ),
]
