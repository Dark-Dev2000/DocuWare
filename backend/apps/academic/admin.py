from django.contrib import admin

from apps.academic.models import (
    Departement,
    Extension,
    Filiere,
    Module,
    Promotion,
    RegleTypeExtension,
    TypeDocument,
)

admin.site.register(Departement)
admin.site.register(Filiere)
admin.site.register(Promotion)
admin.site.register(Module)
admin.site.register(TypeDocument)
admin.site.register(Extension)
admin.site.register(RegleTypeExtension)
