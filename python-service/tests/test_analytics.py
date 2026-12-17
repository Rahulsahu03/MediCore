"""Tests for the MediCore Analytics Service."""

import time

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_root():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "message" in data
    assert data["message"] == "MediCore Analytics Service"


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "analytics"


def test_patient_stats():
    response = client.get("/analytics/patients")
    assert response.status_code == 200
    data = response.json()
    assert data["total_patients"] == 1240
    assert data["active_patients"] == 985
    assert "by_gender" in data
    assert "by_age_group" in data


def test_appointment_stats():
    response = client.get("/analytics/appointments")
    assert response.status_code == 200
    data = response.json()
    assert data["total_appointments"] == 3420
    assert data["scheduled"] == 124
    assert data["completed"] == 2150
    assert "by_provider" in data
    assert "by_department" in data


def test_revenue_stats():
    response = client.get("/analytics/revenue")
    assert response.status_code == 200
    data = response.json()
    assert data["total_revenue"] == 185420.00
    assert data["collected"] == 142500.00
    assert data["pending"] == 28920.00
    assert data["overdue"] == 14000.00
    assert len(data["by_month"]) == 12


def test_overview():
    response = client.get("/analytics/overview")
    assert response.status_code == 200
    data = response.json()
    assert "patients" in data
    assert "appointments" in data
    assert "revenue" in data
    assert "generated_at" in data


def test_trends():
    response = client.get("/analytics/trends?period=6m")
    assert response.status_code == 200
    data = response.json()
    assert data["period"] == "6m"
    assert len(data["data"]) == 6

    response = client.get("/analytics/trends?period=12m")
    assert response.status_code == 200
    data = response.json()
    assert len(data["data"]) == 12


def test_readiness():
    response = client.get("/ready")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ready",
        "ready": True,
        "service": "analytics",
    }


def test_process_datasets_deduplicates_and_reports_bad_records():
    response = client.post("/analytics/process", json={
        "appointments": [
            {"id": "a1", "scheduled_at": "2026-01-01T09:00:00Z", "status": "completed"},
            {"id": "a1", "scheduled_at": "2026-01-01T09:00:00Z", "status": "completed"},
            {"id": "bad", "scheduled_at": "not-a-date", "status": "completed"},
        ],
        "labs": [
            {
                "id": "l1",
                "ordered_at": "2026-01-01T08:00:00Z",
                "completed_at": "2026-01-01T09:30:00Z",
                "unit": "mg/dL",
                "reference_unit": "mg/dL",
            },
            {"id": "l2", "ordered_at": "2026-01-01T08:00:00Z", "unit": "mg/dL"},
        ],
        "population": [
            {"id": "p1", "age": 30, "region": "North"},
            {"id": "p1", "age": 31, "region": "North"},
        ],
    })
    assert response.status_code == 200
    data = response.json()
    assert data["accepted_appointments"] == 1
    assert data["accepted_labs"] == 2
    assert data["accepted_population"] == 1
    assert data["duplicate_records_removed"] == 2
    assert data["rejected_records"] >= 2
    assert any(issue["dataset"] == "labs" for issue in data["issues"])


def test_utilization_wait_lab_and_population_endpoints():
    payload = {
        "capacity": 10,
        "appointments": [
            {
                "id": "a1",
                "scheduled_at": "2026-01-01T09:00:00Z",
                "check_in_at": "2026-01-01T09:10:00Z",
                "started_at": "2026-01-01T09:25:00Z",
                "status": "completed",
            },
            {
                "id": "a2",
                "scheduled_at": "2026-01-01T10:00:00Z",
                "status": "cancelled",
            },
        ],
        "labs": [
            {
                "id": "l1",
                "ordered_at": "2026-01-01T08:00:00Z",
                "completed_at": "2026-01-01T09:30:00Z",
                "test_name": "CBC",
                "unit": "mg/dL",
                "reference_unit": "mg/dL",
            }
        ],
        "population": [
            {"id": "p1", "age": 20, "region": "North"},
            {"id": "p2", "age": 70, "region": "South"},
        ],
    }
    utilization = client.post("/analytics/appointments/utilization", json=payload)
    wait = client.post("/analytics/appointments/wait-time", json=payload)
    turnaround = client.post("/analytics/labs/turnaround", json=payload)
    population = client.post("/analytics/population", json=payload)

    assert utilization.status_code == 200
    assert utilization.json()["utilization_percent"] == 10.0
    assert wait.status_code == 200
    assert wait.json()["average_minutes"] == 15.0
    assert turnaround.status_code == 200
    assert turnaround.json()["average_minutes"] == 90.0
    assert population.status_code == 200
    assert population.json()["total_synthetic_records"] == 2
    assert "diagnosis" in population.json()["notice"]


def test_request_size_limit_and_invalid_payload():
    response = client.post("/analytics/population", json={"population": [{"age": -1}]})
    assert response.status_code == 200
    assert response.json()["total_synthetic_records"] == 0

    response = client.post("/analytics/population", json={"unexpected": []})
    assert response.status_code == 422
    assert response.json()["detail"] == "Invalid request"


def test_large_synthetic_batch_is_deduplicated_deterministically():
    records = [
        {"id": f"a{i}", "scheduled_at": "2026-01-01T09:00:00Z", "status": "completed"}
        for i in range(5000)
    ]
    records += records[:500]

    start = time.perf_counter()
    response = client.post("/analytics/process", json={
        "appointments": records,
        "labs": [],
        "population": [],
    })
    elapsed = time.perf_counter() - start

    assert response.status_code == 200
    data = response.json()
    assert data["accepted_appointments"] == 5000
    assert data["duplicate_records_removed"] == 500
    assert elapsed < 2.0
