"""MediCore Analytics Service - FastAPI

Provides analytics endpoints for the MediCore hospital management platform.
"""

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta, timezone
import logging

from app.analytics import (
    appointment_utilization,
    lab_turnaround,
    process_appointments,
    process_labs,
    process_population,
    synthetic_population_report,
    wait_times,
)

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


class ReadinessResponse(BaseModel):
    status: str
    ready: bool
    service: str


class DatasetRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    appointments: List[Dict[str, Any]] = Field(default_factory=list, max_length=10000)
    labs: List[Dict[str, Any]] = Field(default_factory=list, max_length=10000)
    population: List[Dict[str, Any]] = Field(default_factory=list, max_length=10000)
    capacity: Optional[int] = Field(default=None, ge=1, le=1000000)


class ProcessingIssue(BaseModel):
    dataset: str
    index: int
    reason: str
    record_id: Optional[str] = None


class ProcessingResponse(BaseModel):
    accepted_appointments: int
    accepted_labs: int
    accepted_population: int
    rejected_records: int
    duplicate_records_removed: int
    issues: List[ProcessingIssue]
    notice: str = "Synthetic operational data only; no diagnosis or treatment output."


class UtilizationResponse(BaseModel):
    total_appointments: int
    completed: int
    cancelled: int
    no_show: int
    capacity: int
    utilization_percent: float


class WaitTimeResponse(BaseModel):
    sample_count: int
    average_minutes: Optional[float]
    p95_minutes: Optional[float]


class LabTurnaroundResponse(BaseModel):
    sample_count: int
    average_minutes: Optional[float]
    p95_minutes: Optional[float]
    by_test: Dict[str, Dict[str, Any]]


class PopulationResponse(BaseModel):
    total_synthetic_records: int
    age_bands: Dict[str, int]
    region_counts: Dict[str, int]
    notice: str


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
        timestamp=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    )


@app.get("/ready", response_model=ReadinessResponse)
@app.get("/health/ready", response_model=ReadinessResponse)
async def readiness():
    """Readiness probe. This service has no external dependencies."""
    return ReadinessResponse(status="ready", ready=True, service="analytics")


@app.post("/analytics/process", response_model=ProcessingResponse)
async def process_datasets(payload: DatasetRequest):
    """Validate, normalize, and deduplicate synthetic lab and appointment records."""
    appointments, appointment_issues, appointment_duplicates = process_appointments(payload.appointments)
    labs, lab_issues, lab_duplicates = process_labs(payload.labs)
    population, population_issues, population_duplicates = process_population(payload.population)
    issues = appointment_issues + lab_issues + population_issues
    return ProcessingResponse(
        accepted_appointments=len(appointments),
        accepted_labs=len(labs),
        accepted_population=len(population),
        rejected_records=len(issues),
        duplicate_records_removed=(
            appointment_duplicates + lab_duplicates + population_duplicates
        ),
        issues=[ProcessingIssue(**issue) for issue in issues],
    )


def _process_payload(payload: DatasetRequest):
    appointments, _, _ = process_appointments(payload.appointments)
    labs, _, _ = process_labs(payload.labs)
    population, _, _ = process_population(payload.population)
    return appointments, labs, population


@app.post("/analytics/appointments/utilization", response_model=UtilizationResponse)
@app.post("/analytics/utilization", response_model=UtilizationResponse)
@app.post("/analytics/appointment-utilization", response_model=UtilizationResponse)
async def appointment_utilization_endpoint(payload: DatasetRequest):
    appointments, _, _ = _process_payload(payload)
    return UtilizationResponse(**appointment_utilization(appointments, payload.capacity))


@app.post("/analytics/appointments/wait-time", response_model=WaitTimeResponse)
@app.post("/analytics/wait-time", response_model=WaitTimeResponse)
async def appointment_wait_time(payload: DatasetRequest):
    appointments, _, _ = _process_payload(payload)
    return WaitTimeResponse(**wait_times(appointments))


@app.post("/analytics/labs/turnaround", response_model=LabTurnaroundResponse)
@app.post("/analytics/lab-turnaround", response_model=LabTurnaroundResponse)
async def lab_turnaround_endpoint(payload: DatasetRequest):
    _, labs, _ = _process_payload(payload)
    return LabTurnaroundResponse(**lab_turnaround(labs))


@app.post("/analytics/population", response_model=PopulationResponse)
@app.post("/analytics/synthetic-population", response_model=PopulationResponse)
async def population_endpoint(payload: DatasetRequest):
    _, _, population = _process_payload(payload)
    return PopulationResponse(**synthetic_population_report(population))


@app.get("/analytics/appointments/utilization", response_model=UtilizationResponse)
@app.get("/analytics/utilization", response_model=UtilizationResponse)
@app.get("/analytics/appointment-utilization", response_model=UtilizationResponse)
async def appointment_utilization_demo():
    return UtilizationResponse(**appointment_utilization([
        {"appointment_id": "a-1", "status": "completed"},
        {"appointment_id": "a-2", "status": "completed"},
        {"appointment_id": "a-3", "status": "cancelled"},
    ], 5))


@app.get("/analytics/appointments/wait-time", response_model=WaitTimeResponse)
@app.get("/analytics/wait-time", response_model=WaitTimeResponse)
async def appointment_wait_time_demo():
    return WaitTimeResponse(**wait_times([
        {"scheduled_at": "2026-01-01T09:00:00Z", "check_in_at": "2026-01-01T09:10:00Z"},
        {"scheduled_at": "2026-01-01T10:00:00Z", "check_in_at": "2026-01-01T10:30:00Z"},
    ]))


@app.get("/analytics/labs/turnaround", response_model=LabTurnaroundResponse)
@app.get("/analytics/lab-turnaround", response_model=LabTurnaroundResponse)
async def lab_turnaround_demo():
    return LabTurnaroundResponse(**lab_turnaround([
        {"ordered_at": "2026-01-01T08:00:00Z", "completed_at": "2026-01-01T09:30:00Z", "test_name": "CBC"},
        {"ordered_at": "2026-01-01T08:00:00Z", "completed_at": "2026-01-01T10:00:00Z", "test_name": "CBC"},
    ]))


@app.get("/analytics/population", response_model=PopulationResponse)
@app.get("/analytics/synthetic-population", response_model=PopulationResponse)
async def population_demo():
    return PopulationResponse(**synthetic_population_report([
        {"id": "p-1", "age": 28, "region": "North"},
        {"id": "p-2", "age": 72, "region": "South"},
    ]))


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
        "generated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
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
        month_date = datetime.now(timezone.utc) - timedelta(days=30 * (months - 1 - i))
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

@app.exception_handler(RequestValidationError)
async def request_validation_handler(request, exc):
    safe_errors = [
        {
            "location": [str(part) for part in error["loc"]],
            "message": error["msg"],
            "type": error["type"],
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"detail": "Invalid request", "errors": safe_errors},
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request, exc):
    logger.error(f"Unhandled error: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
