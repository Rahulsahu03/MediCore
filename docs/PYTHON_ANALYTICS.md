# Python Synthetic Analytics

## Scope

The Python service validates synthetic appointment and laboratory datasets and
produces operational aggregates. It does not generate diagnoses or treatment
recommendations. It is not a medical device or a source of clinical decisions.

## Run

```powershell
cd python-service
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
python -m pytest -q
```

Health and readiness:

- `GET /health`
- `GET /ready`
- `GET /health/ready`

All analytics data endpoints accept a JSON `DatasetRequest`:

- `appointments`: list of synthetic appointment objects
- `labs`: list of synthetic laboratory objects
- `population`: list of synthetic demographic/cohort objects
- `capacity`: optional positive utilization denominator

Each list is limited to 10,000 records. Known appointment statuses are
`scheduled`, `completed`, `cancelled`, `no_show`, `checked_in`, and
`in_progress`.

## Endpoints

- `POST /analytics/process` - validation, normalization, deduplication, and issue reporting
- `POST /analytics/appointments/utilization` - completed/cancelled/no-show counts and utilization
- `POST /analytics/appointments/wait-time` - check-in-to-start, or scheduled-to-arrival minutes
- `POST /analytics/labs/turnaround` - sample count, average and p95 turnaround minutes
- `POST /analytics/population` - synthetic age-band and region aggregates only

Short aliases are also available: `/analytics/utilization`,
`/analytics/appointment-utilization`, `/analytics/wait-time`,
`/analytics/lab-turnaround`, and `/analytics/synthetic-population`.
The canonical endpoints also have deterministic GET examples.

Malformed or missing fields are reported as structured issues. Duplicate records
are removed by `id`, `appointment_id`, `result_id`/`lab_id`, or `cohort_id`.
Unit mismatches between a result and reference metadata are rejected. Request
limits and Pydantic contract errors return safe HTTP 422 responses; operational
failures return HTTP 500 without stack traces or credentials.

## Processing contract

Example:

```json
{
  "capacity": 20,
  "appointments": [
    {
      "id": "a-1",
      "scheduled_at": "2026-01-01T09:00:00Z",
      "check_in_at": "2026-01-01T09:10:00Z",
      "started_at": "2026-01-01T09:25:00Z",
      "status": "completed"
    }
  ],
  "labs": [
    {
      "id": "l-1",
      "ordered_at": "2026-01-01T08:00:00Z",
      "completed_at": "2026-01-01T09:30:00Z",
      "test_name": "CBC",
      "unit": "mg/dL",
      "reference_unit": "mg/dL"
    }
  ],
  "population": [
    {"id": "p-1", "age": 30, "region": "North"}
  ]
}
```

## Correctness and performance check

The pytest suite includes a deterministic 5,000-record plus 500-duplicate batch
check and asserts that deduplication produces exactly 5,000 accepted records.
It is a local correctness/performance guard, not a production benchmark:

```powershell
cd python-service
python -m pytest tests/test_analytics.py -q
```
