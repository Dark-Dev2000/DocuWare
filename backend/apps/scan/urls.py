from django.urls import path

from apps.scan.views import VueScan, VueScanDetail

urlpatterns = [
    path("", VueScan.as_view(), name="scan"),
    path("/<int:id_job>", VueScanDetail.as_view(), name="scan-detail"),
]
