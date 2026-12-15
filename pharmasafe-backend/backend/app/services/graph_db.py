"""
Shared Neo4j connection for the knowledge graph (used by scripts and API endpoints).
Credentials come from .env through app.core.config; nothing secret is written in the code.
"""
from neo4j import Driver, GraphDatabase

from app.core.config import settings

_driver: Driver | None = None


class GraphUnavailable(Exception):
    """Neo4j is not configured or cannot be reached."""


def get_driver() -> Driver:
    global _driver
    if _driver is None:
        if not settings.neo4j_password:
            raise GraphUnavailable("NEO4J_PASSWORD is not set in .env")
        _driver = GraphDatabase.driver(
            settings.neo4j_uri, auth=(settings.neo4j_user, settings.neo4j_password)
        )
    return _driver


def close_driver() -> None:
    global _driver
    if _driver is not None:
        _driver.close()
        _driver = None