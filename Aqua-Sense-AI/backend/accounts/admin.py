from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from accounts.models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "role", "organization", "is_active", "is_staff")
    list_filter = ("role", "is_active", "is_staff", "is_superuser")
    search_fields = ("username", "email", "first_name", "last_name", "organization")
    fieldsets = BaseUserAdmin.fieldsets + (
        (
            "AquaSense profile",
            {"fields": ("role", "phone", "organization")},
        ),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ("AquaSense profile", {"fields": ("email", "role", "phone", "organization")}),
    )
