"""Cross-app business helpers."""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def log_activity(*, user=None, action: str, entity_type: str = "", entity_id: str = "",
                 description: str = "", request=None, metadata: dict | None = None):
    """Persist an audit entry. Failures must never break the business action."""
    try:
        from audit.models import ActivityLog

        return ActivityLog.objects.create(
            user=user if getattr(user, "is_authenticated", False) else None,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id or ""),
            description=description,
            ip_address=client_ip(request),
            metadata=metadata or {},
        )
    except Exception:  # pragma: no cover - audit must be best effort
        logger.exception("Could not write activity log")
        return None
