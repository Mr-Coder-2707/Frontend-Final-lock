import json
import logging
import os
import time
import uuid
from logging.handlers import RotatingFileHandler

from fastapi import Request
from opentelemetry import trace
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger("carbo_guard")
tracer = trace.get_tracer("carbo_guard.http")

SERVICE_NAME = "carbo-guard"
SERVICE_VERSION = "1.0.0"
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        try:
            payload = {
                "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "level": record.levelname,
                "logger": record.name,
                "message": record.getMessage(),
                "service_name": SERVICE_NAME,
                "service_version": SERVICE_VERSION,
                "environment": ENVIRONMENT,
            }
            for field in (
                "request_id",
                "trace_id",
                "method",
                "path",
                "status_code",
                "duration_ms",
                "company_id",
                "upload_id",
                "user_id",
                "target_user_id",
                "remote_addr",
                "user_agent",
            ):
                value = getattr(record, field, None)
                if value is not None:
                    payload[field] = value
            if record.exc_info:
                payload["exception"] = {
                    "type": record.exc_info[0].__name__ if record.exc_info[0] else None,
                    "message": str(record.exc_info[1]) if record.exc_info[1] else None,
                    "traceback": self.formatException(record.exc_info),
                }
            return json.dumps(payload, separators=(",", ":"))
        except Exception:
            # Never let logging break the application
            return json.dumps(
                {
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "level": "ERROR",
                    "logger": "carbo_guard",
                    "message": "log formatting failed",
                }
            )


class RequestObservabilityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        started = time.perf_counter()
        with tracer.start_as_current_span(f"{request.method} {request.url.path}") as span:
            span.set_attribute("http.request_id", request_id)
            span.set_attribute("http.method", request.method)
            span.set_attribute("http.route", request.url.path)
            response = await call_next(request)
            span.set_attribute("http.status_code", response.status_code)
            trace_id = format(span.get_span_context().trace_id, "032x")
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "request completed",
            extra={
                "request_id": request_id,
                "trace_id": trace_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": round((time.perf_counter() - started) * 1000, 2),
                "remote_addr": request.client.host if request.client else None,
                "user_agent": request.headers.get("user-agent"),
            },
        )
        return response


def configure_logging() -> None:
    formatter = JsonFormatter()
    logger.handlers.clear()

    # Console handler (stdout — read by container platforms like Docker/K8s)
    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)
    logger.addHandler(console_handler)

    # File handler for persistent, searchable logs (production)
    log_file = os.getenv("LOG_FILE")
    if log_file:
        file_handler = RotatingFileHandler(
            log_file,
            maxBytes=10 * 1024 * 1024,  # 10 MB per file
            backupCount=5,               # keep 5 rotated files
        )
        file_handler.setFormatter(formatter)
        logger.addHandler(file_handler)

    log_level = os.getenv("LOG_LEVEL", "INFO").upper()
    try:
        logger.setLevel(log_level)
    except ValueError:
        logger.setLevel(logging.INFO)
        logger.warning("Invalid LOG_LEVEL %r, falling back to INFO", log_level)
    logger.propagate = False
