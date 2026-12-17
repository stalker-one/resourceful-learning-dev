"""Resourceful Learning AI engine.

Internal FastAPI service. The Express server is its only caller (ADR-0003); every non-health
request must carry the shared service secret.
"""

__version__ = "0.1.0"
