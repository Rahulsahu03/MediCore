"""MediCore Analytics Service - FastAPI

Provides analytics endpoints for the MediCore hospital management platform.
"""

from fastapi import FastAPI, HTTPException, Query, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta
import uuid
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="MediCore Analytics Service",
    description="Analytics and reporting service for MediCore hospital management platform",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Models ──────────────────────────────────────────────────────────────────

class PatientStats(BaseModel):
    total_patients: int
    new_patients_this_month: int
    active_patients: int
    by_gender: Dict[str, int]
    by_age_group: Dict[str, int]


class AppointmentStats(BaseModel):
    total_appointments: int
    scheduled: int
    completed: int
    cancelled: int
    no_show: int
    by_provider: Dict[str, int]
    by_department: Dict[str, int]


class RevenueStats(BaseModel):
    total_revenue: float
    collected: float
    pending: float
    overdue: float
    by_month: List[Dict[str, Any]]


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str


# ── In-memory demo store (replaced by DB calls in production) ───────────────

_mock_patient_stats = PatientStats(
    total_patients=1240,
    new_patients_this_month=87,
    active_patients=985,
    by_gender={"male": 580, "female": 660},
    by_age_group={"0-18": 120, "19-35": 310, "36-50": 420, "51-65": 240, "66+": 150},
)

_mock_appointment_stats = AppointmentStats(
    total_appointments=3420,
    scheduled=124,
    completed=2150,
    cancelled=340,
    no_show=80,
    by_provider={
        "Dr. Sarah Chen": 450,
        "Dr. Michael Roberts": 380,
        "Dr. Emily Watson": 420,
        "Dr. James Wilson": 310,
    },
    by_department={
        "Cardiology": 950,
        "Neurology": 720,
        "Pediatrics": 860,
        "Oncology": 540,
        "Emergency": 350,
    },
)

_mock_revenue_stats = RevenueStats(
    total_revenue=185420.00,
    collected=142500.00,
    pending=28920.00,
    overdue=14000.00,
    by_month=[
        {"month": "2026-01", "revenue": 14500.00, "collected": 11200.00},
        {"month": "2026-02", "revenue": 15200.00, "collected": 12100.00},
        {"month": "2026-03", "revenue": 16800.00, "collected": 13400.00},
        {"month": "2026-04", "revenue": 17300.00, "collected": 14200.00},
        {"month": "2026-05", "revenue": 19100.00, "collected": 15600.00},
        {"month": "2026-06", "revenue": 20500.00, "collected": 17200.00},
        {"month": "2026-07", "revenue": 21200.00, "collected": 18100.00},
        {"month": "2026-08", "revenue": 19800.00, "collected": 16900.00},
        {"month": "2026-09", "revenue": 22100.00, "collected": 19400.00},
        {"month": "2026-10", "revenue": 23400.00, "collected": 20800.00},
        {"month": "2026-11", "revenue": 24700.00, "collected": 21900.00},
        {"month": "2026-12", "revenue": 24300.00, "collected": 22600.00},
    ],
)


# ── Routes ──────────────────────────────────────────────────────────────────

@app.get("/", response_model=Dict[str, str])
async def root():
    return {"message": "MediCore Analytics Service", "version": "1.0.0"}


@app.get("/health", response_model=HealthResponse)
async def health():
    return HealthResponse(
        status="healthy",
        service="analytics",
        timestamp=datetime.utcnow().isoformat() + "Z",
    )


@app.get("/analytics/patients", response_model=PatientStats)
async def get_patient_stats():
    """Get patient demographic and count statistics."""
    return _mock_patient_stats


@app.get("/analytics/appointments", response_model=AppointmentStats)
async def get_appointment_stats():
    """Get appointment statistics aggregated by provider and department."""
    return _mock_appointment_stats


@app.get("/analytics/revenue", response_model=RevenueStats)
async def get_revenue_stats():
    """Get revenue statistics including monthly breakdown."""
    return _mock_revenue_stats


@app.get("/analytics/overview")
async def get_overview():
    """Get combined overview statistics for dashboard."""
    return {
        "patients": _mock_patient_stats,
        "appointments": _mock_appointment_stats,
        "revenue": {
            "total_revenue": _mock_revenue_stats.total_revenue,
            "collected": _mock_revenue_stats.collected,
            "pending": _mock_revenue_stats.pending,
            "overdue": _mock_revenue_stats.overdue,
        },
        "generated_at": datetime.utcnow().isoformat() + "Z",
    }


@app.get("/analytics/trends")
async def get_trends(
    period: str = Query("12m", description="Time period: 6m, 12m, 24m"),
):
    """Get trend data for appointments and revenue over time."""
    months = 12
    if period == "6m":
        months = 6
    elif period == "24m":
        months = 24

    data = []
    for i in range(months):
        month_date = datetime.utcnow() - timedelta(days=30 * (months - 1 - i))
        month_key = month_date.strftime("%Y-%m")
        data.append(
            {
                "month": month_key,
                "appointments": 250 + (i * 15) + (i % 3) * 20,
                "revenue": 15000.00 + (i * 800.00) + (i % 2) * 500.00,
                "new_patients": 40 + (i * 3) + (i % 4) * 5,
            }
        )

    return {"period": period, "data": data}


# ── Error handlers ──────────────────────────────────────────────────────────

@app.exception_handler(Exception)
async def generic_exception_handler(request, exc):
    logger.error(f"Unhandled error: {exc}", exc_info=True)
    raise HTTPException(status_code=500, detail="Internal server error")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
