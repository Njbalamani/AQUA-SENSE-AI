import logging

from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def api_exception_handler(exc, context):
    """Return DRF's standard error payload and log unexpected failures."""
    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API exception", exc_info=exc)
        return Response(
            {"detail": "An unexpected server error occurred.", "code": "server_error"},
            status=500,
        )
    if isinstance(response.data, dict) and "detail" not in response.data:
        response.data.setdefault("detail", "Request could not be processed.")
    return response
