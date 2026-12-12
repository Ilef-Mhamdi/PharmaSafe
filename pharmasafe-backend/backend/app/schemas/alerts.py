from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class AlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    analysis_result_id: int | None
    alert_type: str  # interaction | allergy | duplicate | omission
    severity: str
    message: str
    origin: str
    status: str  # open | reviewed | dismissed
    reviewed_by: int | None
    reviewed_at: datetime | None
    created_at: datetime


class AlertUpdate(BaseModel):
    status: Literal["reviewed", "dismissed"]


class AnalysisSummary(BaseModel):
    """A saved run, without the full result."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    analysis_type: str  # safety_check | reconciliation
    created_by: int | None
    alert_count: int  # potential issues found by that run
    created_at: datetime
