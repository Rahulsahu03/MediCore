"""Deterministic processing and operational analytics for synthetic datasets."""

from collections import Counter
from datetime import datetime
from typing import Any, Dict, Iterable, List, Optional, Tuple


def parse_datetime(value: Any) -> Optional[datetime]:
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        return datetime.fromisoformat(text)
    except (TypeError, ValueError):
        return None


def minutes_between(start: Any, end: Any) -> Optional[float]:
    start_dt = parse_datetime(start)
    end_dt = parse_datetime(end)
    if start_dt is None or end_dt is None:
        return None
    seconds = (end_dt - start_dt).total_seconds()
    if seconds < 0:
        return None
    return round(seconds / 60.0, 2)


def _issue(index: int, dataset: str, reason: str, record_id: Optional[str] = None) -> Dict[str, Any]:
    item: Dict[str, Any] = {"dataset": dataset, "index": index, "reason": reason}
    if record_id:
        item["record_id"] = record_id
    return item


def process_appointments(records: Iterable[Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], int]:
    accepted: List[Dict[str, Any]] = []
    issues: List[Dict[str, Any]] = []
    seen: set = set()
    duplicate_count = 0

    for index, raw in enumerate(records):
        if not isinstance(raw, dict):
            issues.append(_issue(index, "appointments", "record must be an object"))
            continue
        record_id = str(raw.get("id") or raw.get("appointment_id") or "").strip() or None
        if record_id:
            if record_id in seen:
                duplicate_count += 1
                continue
            seen.add(record_id)

        scheduled = raw.get("scheduled_at") or raw.get("appointment_time") or raw.get("scheduled_time")
        if parse_datetime(scheduled) is None:
            issues.append(_issue(index, "appointments", "missing or malformed scheduled_at", record_id))
            continue
        status = str(raw.get("status") or "scheduled").strip().lower()
        if status not in {"scheduled", "completed", "cancelled", "no_show", "checked_in", "in_progress"}:
            issues.append(_issue(index, "appointments", "unsupported status", record_id))
            continue

        normalized = dict(raw)
        normalized["appointment_id"] = record_id
        normalized["scheduled_at"] = scheduled
        normalized["status"] = status
        accepted.append(normalized)
    return accepted, issues, duplicate_count


def process_labs(records: Iterable[Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], int]:
    accepted: List[Dict[str, Any]] = []
    issues: List[Dict[str, Any]] = []
    seen: set = set()
    duplicate_count = 0

    for index, raw in enumerate(records):
        if not isinstance(raw, dict):
            issues.append(_issue(index, "labs", "record must be an object"))
            continue
        record_id = str(raw.get("id") or raw.get("result_id") or raw.get("lab_id") or "").strip() or None
        if record_id:
            if record_id in seen:
                duplicate_count += 1
                continue
            seen.add(record_id)

        ordered = raw.get("ordered_at") or raw.get("ordered_time")
        completed = raw.get("completed_at") or raw.get("result_at") or raw.get("completed_time")
        if parse_datetime(ordered) is None:
            issues.append(_issue(index, "labs", "missing or malformed ordered_at", record_id))
            continue
        if completed is None:
            issues.append(_issue(index, "labs", "missing completed_at", record_id))
        elif parse_datetime(completed) is None:
            issues.append(_issue(index, "labs", "malformed completed_at", record_id))
            continue

        unit = raw.get("unit")
        reference_unit = raw.get("reference_unit")
        if unit is not None and reference_unit is not None and str(unit).strip() != str(reference_unit).strip():
            issues.append(_issue(index, "labs", "result unit does not match reference unit", record_id))
            continue

        normalized = dict(raw)
        normalized["lab_id"] = record_id
        normalized["ordered_at"] = ordered
        normalized["completed_at"] = completed
        accepted.append(normalized)
    return accepted, issues, duplicate_count


def process_population(records: Iterable[Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], int]:
    accepted: List[Dict[str, Any]] = []
    issues: List[Dict[str, Any]] = []
    seen: set = set()
    duplicate_count = 0
    for index, raw in enumerate(records):
        if not isinstance(raw, dict):
            issues.append(_issue(index, "population", "record must be an object"))
            continue
        record_id = str(raw.get("id") or raw.get("cohort_id") or "").strip() or None
        if record_id:
            if record_id in seen:
                duplicate_count += 1
                continue
            seen.add(record_id)
        age = raw.get("age")
        if age is not None:
            try:
                age_int = int(age)
            except (TypeError, ValueError):
                age_int = -1
            if age_int < 0 or age_int > 120:
                issues.append(_issue(index, "population", "malformed age", record_id))
                continue
        normalized = dict(raw)
        normalized["population_id"] = record_id
        accepted.append(normalized)
    return accepted, issues, duplicate_count


def appointment_utilization(records: Iterable[Dict[str, Any]], capacity: Optional[int] = None) -> Dict[str, Any]:
    appointments = list(records)
    total = len(appointments)
    completed = sum(1 for r in appointments if r.get("status") == "completed")
    cancelled = sum(1 for r in appointments if r.get("status") == "cancelled")
    no_show = sum(1 for r in appointments if r.get("status") == "no_show")
    available = capacity if capacity is not None else total
    utilization = round((completed / available) * 100.0, 2) if available > 0 else 0.0
    return {
        "total_appointments": total,
        "completed": completed,
        "cancelled": cancelled,
        "no_show": no_show,
        "capacity": available,
        "utilization_percent": utilization,
    }


def wait_times(records: Iterable[Dict[str, Any]]) -> Dict[str, Any]:
    values: List[float] = []
    for r in records:
        scheduled = r.get("scheduled_at") or r.get("appointment_time")
        check_in = r.get("check_in_at")
        start = r.get("started_at") or r.get("actual_start")
        if check_in is not None and start is not None:
            value = minutes_between(check_in, start)
        else:
            value = minutes_between(scheduled, start or check_in)
        if value is not None:
            values.append(value)
    values.sort()
    average = round(sum(values) / len(values), 2) if values else None
    p95 = values[int(len(values) * 0.95)] if values else None
    if values and int(len(values) * 0.95) >= len(values):
        p95 = values[-1]
    return {"sample_count": len(values), "average_minutes": average, "p95_minutes": p95}


def lab_turnaround(records: Iterable[Dict[str, Any]]) -> Dict[str, Any]:
    values: List[float] = []
    by_test: Dict[str, List[float]] = {}
    for r in records:
        ordered = r.get("ordered_at") or r.get("ordered_time")
        completed = r.get("completed_at") or r.get("result_at")
        value = minutes_between(ordered, completed)
        if value is not None:
            values.append(value)
            test = str(r.get("test_name") or r.get("test_code") or "unknown")
            by_test.setdefault(test, []).append(value)
    values.sort()
    p95 = values[int(len(values) * 0.95)] if values else None
    if values and int(len(values) * 0.95) >= len(values):
        p95 = values[-1]
    breakdown = {
        test: {
            "sample_count": len(test_values),
            "average_minutes": round(sum(test_values) / len(test_values), 2),
        }
        for test, test_values in sorted(by_test.items())
    }
    return {
        "sample_count": len(values),
        "average_minutes": round(sum(values) / len(values), 2) if values else None,
        "p95_minutes": p95,
        "by_test": breakdown,
    }


def synthetic_population_report(records: Iterable[Dict[str, Any]]) -> Dict[str, Any]:
    rows = list(records)
    age_bands: Counter = Counter()
    by_region: Counter = Counter()
    for r in rows:
        age = r.get("age")
        try:
            age_int = int(age)
            if age_int < 18:
                band = "0-17"
            elif age_int < 35:
                band = "18-34"
            elif age_int < 50:
                band = "35-49"
            elif age_int < 65:
                band = "50-64"
            else:
                band = "65+"
        except (TypeError, ValueError):
            band = "unknown"
        age_bands[band] += 1
        by_region[str(r.get("region") or "unknown")] += 1
    return {
        "total_synthetic_records": len(rows),
        "age_bands": dict(sorted(age_bands.items())),
        "region_counts": dict(sorted(by_region.items())),
        "notice": "Synthetic aggregate reporting only; no diagnosis or treatment inference.",
    }
