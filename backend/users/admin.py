from django.contrib import admin

from users.models import Profile


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "job_title", "department", "notify_email")
    search_fields = ("user__username", "user__email", "job_title", "department")
