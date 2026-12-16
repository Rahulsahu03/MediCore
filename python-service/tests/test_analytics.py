"""Tests for the MediCore Analytics Service."""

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
