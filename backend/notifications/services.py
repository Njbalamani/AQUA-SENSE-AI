"""Notification creation with optional email delivery.

A notification with ``user=None`` is fanned out to every active user so that
read state is per-user. If there are no active users, a single broadcast row is
kept for consistency.
"""
from __future__ import annotations

import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import send_mail

from notifications.models import Notification

logger = logging.getLogger(__name__)


def notify(
    *,
    title: str,
    message: str,
    notification_type: str,
    severity: str = Notification.Severity.INFO,
    user=None,
    channel: str = Notification.Channel.IN_APP,
    related_app: str = "",
    related_object_id: str = "",
    metadata: dict | None = None,
    force_email: bool = False,
):
    common = dict(
        title=title,
        message=message,
        notification_type=notification_type,
        severity=severity,
        channel=channel,
        related_app=related_app,
        related_object_id=str(related_object_id or ""),
        metadata=metadata or {},
    )
    if user is not None:
        notification = Notification.objects.create(user=user, **common)
        if force_email or channel in {Notification.Channel.EMAIL, Notification.Channel.BOTH}:
            _send_email(notification)
        return notification

    User = get_user_model()
    recipients = list(User.objects.filter(is_active=True))
    if not recipients:
        return Notification.objects.create(user=None, **common)

    created = []
    for recipient in recipients:
        notification = Notification.objects.create(user=recipient, **common)
        if force_email or channel in {Notification.Channel.EMAIL, Notification.Channel.BOTH}:
            _send_email(notification)
        created.append(notification)
    return created[0]


def _send_email(notification: Notification) -> None:
    recipients = []
    if notification.user and notification.user.email:
        wants = True
        profile = getattr(notification.user, "profile", None)
        if profile is not None:
            wants = profile.notify_email
        if wants:
            recipients = [notification.user.email]
    else:
        alert_address = getattr(settings, "ALERT_EMAIL", "") or ""
        if alert_address:
            recipients = [alert_address]
    if not recipients:
        notification.email_sent = False
        notification.save(update_fields=["email_sent", "updated_at"])
        return
    try:
        send_mail(
            subject=f"[AquaSense AI][{notification.severity}] {notification.title}",
            message=notification.message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=recipients,
            fail_silently=False,
        )
        notification.email_sent = True
    except Exception:  # noqa: BLE001
        logger.exception("Email notification failed")
        notification.email_sent = False
    notification.save(update_fields=["email_sent", "updated_at"])


def broadcast_notification(
    *, title: str, message: str, notification_type: str, severity: str = "INFO",
    related_app: str = "", related_object_id: str = "", metadata: dict | None = None,
):
    return notify(
        title=title,
        message=message,
        notification_type=notification_type,
        severity=severity,
        related_app=related_app,
        related_object_id=related_object_id,
        metadata=metadata,
    )
