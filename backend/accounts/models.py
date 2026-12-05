from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Roles(models.TextChoices):
        SUPER_ADMIN = "SUPER_ADMIN", "Super Administrator"
        DEPT_ADMIN = "DEPT_ADMIN", "Water Department Administrator"
        ENV_ANALYST = "ENV_ANALYST", "Environmental Analyst"
        QUALITY_INSPECTOR = "QUALITY_INSPECTOR", "Quality Inspector"
        FACILITY_MANAGER = "FACILITY_MANAGER", "Facility Manager"
        FIELD_OPERATOR = "FIELD_OPERATOR", "Field Operator"

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=32, choices=Roles.choices, default=Roles.FIELD_OPERATOR)
    phone = models.CharField(max_length=32, blank=True)
    organization = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date_joined"]

    def save(self, *args, **kwargs):
        if self.is_superuser:
            self.role = self.Roles.SUPER_ADMIN
        super().save(*args, **kwargs)

    @property
    def full_name(self):
        return self.get_full_name() or self.username

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"
