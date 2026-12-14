"""
Saves a safety check / reconciliation and turns its potential issues into alerts.

Rules that keep the list from getting noisy:
- an identical alert that is still open is not created twice for the same patient;
- lines or drugs that could not be identified never create an alert;
- omissions are only flagged when the later list has at least one identified medication.
A reviewed or dismissed alert is created again if a later run still finds the issue.
"""
from sqlalchemy.orm import Session

from app.models.analysis import Alert, AnalysisResult
from app.schemas.reconciliation import ReconcileResult
from app.schemas.safety import InteractionAlert, SafetyCheckResult

APPROX_NOTE = " The name was only an approximate match."
UNRESOLVED_NOTE = " Some lines of the later list could not be identified, so this drug may be among them."
# Only these interaction severities create an alert. Minor and unrated pairs stay in the saved analysis.
ALERT_SEVERITIES = {"major", "moderate"}

def _issue(alert_type: str, severity: str, message: str, note: str = "") -> dict:
    # `message` identifies the issue; `note` is extra context and is ignored when looking for repeats.
    return {"alert_type": alert_type, "severity": severity, "message": message, "note": note}


def _interaction(item: InteractionAlert) -> dict:
    first, second = sorted([item.drug_a.name, item.drug_b.name], key=str.lower)
    return _issue(
        "interaction",
        item.severity,
        f"Potential interaction between {first} and {second}: pharmacist verification recommended.",
    )
def _interaction_issues(items: list[InteractionAlert]) -> list[dict]:
    return [_interaction(i) for i in items if i.severity in ALERT_SEVERITIES]



def safety_issues(result: SafetyCheckResult) -> list[dict]:
    issues = [
        _issue(
            "allergy",
            a.allergy_severity,
            f"Potential allergy conflict: recorded allergy to {a.substance}, current medication contains "
            f"{a.drug.name}: pharmacist verification recommended.",
            APPROX_NOTE if a.needs_review else "",
        )
        for a in result.allergy_alerts
    ]
    issues += _interaction_issues(result.interactions)
    return issues


def reconciliation_issues(result: ReconcileResult) -> list[dict]:
    issues = _interaction_issues(result.interactions_in_b)

    for dup in result.duplicates:
        issues.append(
            _issue(
                "duplicate",
                "unknown",
                f"Potential duplicate therapy: {dup.drug.name} appears on more than one line: "
                "pharmacist verification recommended.",
                APPROX_NOTE if dup.needs_review else "",
            )
        )

    # "added" or "dose_changed" or "continued" means the later list has an identified drug.
    later_list_identified = any(item.status != "omitted" for item in result.items)
    if later_list_identified:
        note = UNRESOLVED_NOTE if any(u.list == "B" for u in result.unresolved) else ""
        for item in result.items:
            if item.status == "omitted":
                issues.append(
                    _issue(
                        "omission",
                        "unknown",
                        f"Potential omission: {item.drug.name} is in the earlier list but not in the later one: "
                        "pharmacist verification recommended.",
                        (APPROX_NOTE if item.needs_review else "") + note,
                    )
                )
    return issues


def save_analysis(
    db: Session,
    *,
    patient_id: int,
    analysis_type: str,
    user_id: int,
    result: SafetyCheckResult | ReconcileResult,
    issues: list[dict],
) -> AnalysisResult:
    """Stores the run, then creates an alert for each issue that has no identical open alert."""
    unique: dict[str, dict] = {}
    for issue in issues:
        unique.setdefault(issue["message"], issue)

    analysis = AnalysisResult(
        patient_id=patient_id,
        analysis_type=analysis_type,
        created_by=user_id,
        result=result.model_dump(mode="json"),
        alert_count=len(unique),  # potential issues found by this run, new or already open
    )
    db.add(analysis)
    db.flush()

    open_messages = [
        row.message
        for row in db.query(Alert.message).filter(Alert.patient_id == patient_id, Alert.status == "open").all()
    ]
    for message, issue in unique.items():
        if any(existing.startswith(message) for existing in open_messages):
            continue
        db.add(
            Alert(
                patient_id=patient_id,
                analysis_result_id=analysis.id,
                alert_type=issue["alert_type"],
                severity=issue["severity"],
                message=message + issue["note"],
                origin="deterministic_rule",
            )
        )
    db.commit()
    return analysis
