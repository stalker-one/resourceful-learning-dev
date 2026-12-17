"""Prometheus metrics for the engine (internal ``/metrics``).

Names are fixed here and referenced by the pipeline (#46), the provider (#44) and the tools, so
dashboards do not break when a tool is added:

* ``llm_calls_total{tool,model,status}`` — every model invocation
* ``llm_tokens_total{direction}`` — ``input`` / ``output`` tokens
* ``llm_latency_seconds{tool,model}`` — round-trip time per model call
* ``tool_latency_seconds{tool,stage}`` — per-stage histogram (``context``, ``generate``,
  ``validate``, ``repair``, ``render`` …)
* ``engine_requests_total{method,path,status}`` and ``engine_request_seconds`` — HTTP layer

A dedicated registry keeps tests isolated from the process-global default registry.
"""

from __future__ import annotations

import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)

_LATENCY_BUCKETS = (0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30, 60, 120)


class Metrics:
    """All engine collectors, bound to one registry."""

    def __init__(self, registry: CollectorRegistry | None = None) -> None:
        self.registry = registry or CollectorRegistry()
        self.up = Gauge("engine_up", "1 while the engine is serving", registry=self.registry)
        self.llm_calls = Counter(
            "llm_calls_total",
            "Model invocations",
            labelnames=("tool", "model", "status"),
            registry=self.registry,
        )
        self.llm_tokens = Counter(
            "llm_tokens_total",
            "Tokens exchanged with the model",
            labelnames=("direction",),
            registry=self.registry,
        )
        self.llm_latency = Histogram(
            "llm_latency_seconds",
            "Round-trip time of one model call",
            labelnames=("tool", "model"),
            buckets=_LATENCY_BUCKETS,
            registry=self.registry,
        )
        self.tool_latency = Histogram(
            "tool_latency_seconds",
            "Time spent per tool stage",
            labelnames=("tool", "stage"),
            buckets=_LATENCY_BUCKETS,
            registry=self.registry,
        )
        self.requests = Counter(
            "engine_requests_total",
            "HTTP requests handled",
            labelnames=("method", "path", "status"),
            registry=self.registry,
        )
        self.request_seconds = Histogram(
            "engine_request_seconds",
            "HTTP request duration",
            labelnames=("method", "path"),
            buckets=_LATENCY_BUCKETS,
            registry=self.registry,
        )
        self.up.set(1)

    def record_llm_call(
        self,
        *,
        tool: str,
        model: str,
        status: str,
        input_tokens: int,
        output_tokens: int,
        latency_seconds: float | None = None,
    ) -> None:
        self.llm_calls.labels(tool=tool, model=model, status=status).inc()
        if input_tokens:
            self.llm_tokens.labels(direction="input").inc(input_tokens)
        if output_tokens:
            self.llm_tokens.labels(direction="output").inc(output_tokens)
        if latency_seconds is not None:
            self.llm_latency.labels(tool=tool, model=model).observe(latency_seconds)

    def exposition(self) -> bytes:
        return generate_latest(self.registry)


def _route_template(request: Request) -> str:
    """The matched route pattern, not the concrete path, so label cardinality stays bounded."""
    route = request.scope.get("route")
    path = getattr(route, "path", None)
    return path if isinstance(path, str) else "unmatched"


def install_http_metrics(app: FastAPI, metrics: Metrics) -> None:
    @app.middleware("http")
    async def http_metrics_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        started = time.perf_counter()
        status = "500"
        try:
            response = await call_next(request)
            status = str(response.status_code)
            return response
        finally:
            path = _route_template(request)
            if path != "/metrics":
                metrics.requests.labels(request.method, path, status).inc()
                metrics.request_seconds.labels(request.method, path).observe(
                    time.perf_counter() - started
                )


def metrics_response(metrics: Metrics) -> Response:
    return Response(content=metrics.exposition(), media_type=CONTENT_TYPE_LATEST)
