"""Role based access control helpers.

Roles are stored on ``accounts.User.role``. Superusers always pass. The role
sets below are the single source of truth used by the API views.
"""
from rest_framework.permissions import BasePermission, SAFE_METHODS

SUPER_ADMIN = "SUPER_ADMIN"
DEPT_ADMIN = "DEPT_ADMIN"
ENV_ANALYST = "ENV_ANALYST"
QUALITY_INSPECTOR = "QUALITY_INSPECTOR"
FACILITY_MANAGER = "FACILITY_MANAGER"
FIELD_OPERATOR = "FIELD_OPERATOR"

ADMIN_ROLES = frozenset({SUPER_ADMIN, DEPT_ADMIN})
ANALYST_ROLES = ADMIN_ROLES | {ENV_ANALYST}
INSPECTOR_ROLES = ADMIN_ROLES | {QUALITY_INSPECTOR}
OPERATIONS_ROLES = ADMIN_ROLES | {FACILITY_MANAGER}
FIELD_ROLES = ADMIN_ROLES | {FIELD_OPERATOR, QUALITY_INSPECTOR}
ALL_ROLES = ANALYST_ROLES | INSPECTOR_ROLES | OPERATIONS_ROLES | {FIELD_OPERATOR}


def user_has_role(user, roles):
    return bool(
        user
        and user.is_authenticated
        and (user.is_superuser or getattr(user, "role", None) in roles)
    )


class RolePermission(BasePermission):
    allowed_roles = ADMIN_ROLES
    message = "You do not have permission to perform this action."

    def has_permission(self, request, view):
        return user_has_role(request.user, self.allowed_roles)


class IsAdministrator(RolePermission):
    allowed_roles = ADMIN_ROLES


class IsAnalystOrAbove(RolePermission):
    allowed_roles = ANALYST_ROLES


class IsInspectorOrAbove(RolePermission):
    allowed_roles = INSPECTOR_ROLES


class IsOperationsOrAbove(RolePermission):
    allowed_roles = OPERATIONS_ROLES


class IsFieldOrAbove(RolePermission):
    allowed_roles = FIELD_ROLES


class ReadOnly(BasePermission):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return user_has_role(request.user, ADMIN_ROLES)


class IsAdminAnalystOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return user_has_role(request.user, ANALYST_ROLES)


class IsOperationsOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return user_has_role(request.user, OPERATIONS_ROLES | {FIELD_OPERATOR})


class IsOwnerOrAdmin(BasePermission):
    def has_object_permission(self, request, view, obj):
        if user_has_role(request.user, ADMIN_ROLES):
            return True
        owner = getattr(obj, "created_by", None) or getattr(obj, "sampled_by", None)
        return owner == request.user
