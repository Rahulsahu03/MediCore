describe('Appointments Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('POST /api/v1/appointments (create)', () => {
    it('should create an appointment with idempotency', async () => {
      // Idempotency check - no existing
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Idempotency check - no existing
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Advisory lock
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Patient/provider must belong to this hospital
      mockQuery.mockResolvedValueOnce({ rows: [{ patient_id: 'p1', provider_id: 'pr1', user_id: 'u1' }] });
      // No configured schedule, preserving existing manual booking behavior
      mockQuery.mockResolvedValueOnce({ rows: [{ has_schedule: false }] });
      // Overlap check - no overlap
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Insert appointment
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'appt-1', patient_id: 'p1', provider_id: 'pr1', status: 'scheduled' }]
      });
      // Audit insert
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30,
          reason: 'General checkup',
          idempotency_key: 'idem-123'
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await appointmentsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.patient_id).toBe('p1');
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining('pg_advisory_xact_lock'),
        ['pr1']
      );
    });

    it('should return idempotent response for duplicate key', async () => {
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Idempotency check - existing found
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'appt-existing' }]
      });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30,
          idempotency_key: 'idem-duplicate'
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await appointmentsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0][0];
      expect(body.message).toContain('idempotent');
    });

    it('should return 409 on appointment overlap', async () => {
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Idempotency check - no existing
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Advisory lock
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Patient/provider relationship
      mockQuery.mockResolvedValueOnce({ rows: [{ patient_id: 'p1', provider_id: 'pr1', user_id: 'u1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ has_schedule: false }] });
      // Overlap check - overlap found
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'appt-conflict' }] });
      // ROLLBACK
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30,
          idempotency_key: 'idem-overlap'
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await appointmentsController.create(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('APPOINTMENT_CONFLICT');
    });

    it('should use pg_advisory_xact_lock for concurrency safety', async () => {
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Advisory lock
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Patient/provider relationship
      mockQuery.mockResolvedValueOnce({ rows: [{ patient_id: 'p1', provider_id: 'pr1', user_id: 'u1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ has_schedule: false }] });
      // Overlap check
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Insert
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'appt-1' }] });
      // Audit insert
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await appointmentsController.create(req, res);

      const lockCall = mockQuery.mock.calls.find((call) =>
        call[0] && call[0].includes('pg_advisory_xact_lock')
      );
      expect(lockCall).toBeDefined();
    });
  });

  describe('GET /api/v1/appointments (list)', () => {
    it('should return paginated appointments', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '3' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { query: { page: '1', limit: '10' }, user: { id: 'u1', role: 'hospital_administrator', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await appointmentsController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(3);
      expect(body.meta.total).toBe(3);
    });

    describe('Provider availability', () => {
      it('returns only free future slots with the provider timezone', async () => {
        mockQuery.mockResolvedValueOnce({
          rows: [{ starts_at: '2026-12-20T15:00:00.000Z', local_time: '10:00', timezone: 'America/New_York' }],
        });

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          query: { provider_id: 'provider-1', date: '2026-12-20', duration_minutes: '30' },
          user: { tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const res = { json: jest.fn() };

        await appointmentsController.availability(req, res);

        expect(mockQuery.mock.calls[0][0]).toContain('generate_series');
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
          data: [{ starts_at: '2026-12-20T15:00:00.000Z', local_time: '10:00', timezone: 'America/New_York' }],
        }));
      });

      it('creates a weekly schedule only for a provider in the same tenant', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [{ id: 'provider-1' }] }) // active provider
          .mockResolvedValueOnce({ rows: [] }) // no overlapping schedule
          .mockResolvedValueOnce({ rows: [{ id: 'availability-1', timezone: 'America/New_York' }] }) // insert
          .mockResolvedValueOnce({ rows: [] }) // enable schedule enforcement
          .mockResolvedValueOnce({ rows: [] }) // audit
          .mockResolvedValueOnce({ rows: [] }); // COMMIT

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          body: { provider_id: 'provider-1', day_of_week: 1, start_time: '09:00', end_time: '17:00', timezone: 'America/New_York' },
          user: { id: 'admin-1', role: 'hospital_administrator', tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        await appointmentsController.createAvailability(req, res);

        expect(res.status).toHaveBeenCalledWith(201);
        expect(mockQuery.mock.calls[1][1]).toEqual(['provider-1', 'tenant-1']);
        expect(mockQuery.mock.calls[4][0]).toContain('availability_required = true');
      });

      it('rejects overlapping weekly provider hours', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [{ id: 'provider-1' }] })
          .mockResolvedValueOnce({ rows: [{ id: 'existing-hours' }] })
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          body: { provider_id: 'provider-1', day_of_week: 1, start_time: '10:00', end_time: '18:00', timezone: 'UTC' },
          user: { id: 'admin-1', role: 'hospital_administrator', tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const next = jest.fn();

        await appointmentsController.createAvailability(req, {}, next);

        expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 409, code: 'SCHEDULE_CONFLICT' }));
      });

      it('deletes only an availability record in the caller tenant and audits the change', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [{ id: 'schedule-1', provider_id: 'provider-1', day_of_week: 1 }] })
          .mockResolvedValueOnce({ rows: [] }) // audit
          .mockResolvedValueOnce({ rows: [] }); // COMMIT

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          params: { id: 'schedule-1' },
          user: { id: 'admin-1', role: 'hospital_administrator', tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const res = { json: jest.fn() };

        await appointmentsController.deleteAvailability(req, res);

        expect(mockQuery.mock.calls[1][1]).toEqual(['schedule-1', 'tenant-1']);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { id: 'schedule-1', provider_id: 'provider-1', day_of_week: 1 } }));
      });

      it('rejects bookings outside configured provider hours', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [] }) // advisory lock
          .mockResolvedValueOnce({ rows: [{ patient_id: 'p1', provider_id: 'pr1', user_id: 'u1' }] })
          .mockResolvedValueOnce({ rows: [{ has_schedule: true }] })
          .mockResolvedValueOnce({ rows: [] }) // schedule does not contain requested time
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          body: {
            patient_id: 'p1',
            provider_id: 'pr1',
            appointment_type: 'consultation',
            scheduled_at: '2026-12-20T10:00:00Z',
            duration_minutes: 30,
          },
          user: { id: 'u1', role: 'receptionist', tenant_id: 't1' },
          request_id: 'req-1',
        };
        const next = jest.fn();

        await appointmentsController.create(req, { status: jest.fn().mockReturnThis(), json: jest.fn() }, next);

        expect(next).toHaveBeenCalledWith(expect.objectContaining({
          statusCode: 409,
          code: 'OUTSIDE_PROVIDER_AVAILABILITY',
        }));
      });
    });

    describe('Appointment waitlist', () => {
      it('uses the authenticated patient profile instead of a caller-supplied patient id', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [{ id: 'linked-patient' }] }) // linked patient lookup
          .mockResolvedValueOnce({ rows: [{ id: 'waitlist-1', patient_id: 'linked-patient', status: 'waiting' }] }) // insert
          .mockResolvedValueOnce({ rows: [] }) // audit
          .mockResolvedValueOnce({ rows: [] }); // COMMIT

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          body: {
            patient_id: 'another-patient',
            provider_id: 'provider-1',
            appointment_type: 'consultation',
            requested_date: '2026-12-20',
            time_preference: 'morning',
          },
          user: { id: 'patient-user', role: 'patient', tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        await appointmentsController.joinWaitlist(req, res);

        expect(mockQuery.mock.calls[2][1]).toEqual([
          'tenant-1', 'linked-patient', 'provider-1', 'consultation', '2026-12-20', 'morning', 'patient-user',
        ]);
        expect(res.status).toHaveBeenCalledWith(201);
      });

      it('lists waitlist entries using the caller tenant and record scope', async () => {
        mockQuery.mockResolvedValueOnce({ rows: [{ id: 'waitlist-1' }] });
        const { appointmentsController } = require('../src/controllers/appointments');
        const req = { user: { id: 'admin-1', role: 'hospital_administrator', tenant_id: 'tenant-1' }, request_id: 'req-1' };
        const res = { json: jest.fn() };

        await appointmentsController.listWaitlist(req, res);

        expect(mockQuery.mock.calls[0][0]).toContain('FROM appointment_waitlist waitlist');
        expect(mockQuery.mock.calls[0][1]).toEqual(['tenant-1']);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: [{ id: 'waitlist-1' }] }));
      });

      it('cancels only an active tenant-scoped waitlist entry', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [{ status: 'waiting' }] }) // lock entry
          .mockResolvedValueOnce({ rows: [{ id: 'waitlist-1', status: 'cancelled' }] }) // update
          .mockResolvedValueOnce({ rows: [] }) // audit
          .mockResolvedValueOnce({ rows: [] }); // COMMIT

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          params: { id: 'waitlist-1' },
          user: { id: 'admin-1', role: 'hospital_administrator', tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const res = { json: jest.fn() };

        await appointmentsController.cancelWaitlist(req, res);

        expect(mockQuery.mock.calls[1][1]).toEqual(['tenant-1', 'waitlist-1']);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { id: 'waitlist-1', status: 'cancelled' } }));
      });

      it('marks a waiting request contacted', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [{ status: 'waiting', patient_id: 'p1', provider_id: 'pr1' }] })
          .mockResolvedValueOnce({ rows: [{ id: 'waitlist-1', status: 'contacted' }] })
          .mockResolvedValueOnce({ rows: [] }) // audit
          .mockResolvedValueOnce({ rows: [] }); // COMMIT

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          params: { id: 'waitlist-1' },
          body: { status: 'contacted' },
          user: { id: 'staff-1', role: 'receptionist', tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const res = { json: jest.fn() };

        await appointmentsController.updateWaitlist(req, res);

        expect(mockQuery.mock.calls[2][1]).toEqual(['tenant-1', 'waitlist-1', 'contacted', null]);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { id: 'waitlist-1', status: 'contacted' } }));
      });

      it('only books a waitlist request against a matching scheduled appointment', async () => {
        mockQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [{ status: 'contacted', patient_id: 'p1', provider_id: 'pr1' }] })
          .mockResolvedValueOnce({ rows: [{ id: 'appointment-1' }] }) // appointment matches tenant/patient/provider
          .mockResolvedValueOnce({ rows: [{ id: 'waitlist-1', status: 'booked', appointment_id: 'appointment-1' }] })
          .mockResolvedValueOnce({ rows: [] }) // audit
          .mockResolvedValueOnce({ rows: [] }); // COMMIT

        const { appointmentsController } = require('../src/controllers/appointments');
        const req = {
          params: { id: 'waitlist-1' },
          body: { status: 'booked', appointment_id: 'appointment-1' },
          user: { id: 'staff-1', role: 'receptionist', tenant_id: 'tenant-1' },
          request_id: 'req-1',
        };
        const res = { json: jest.fn() };

        await appointmentsController.updateWaitlist(req, res);

        expect(mockQuery.mock.calls[2][1]).toEqual(['appointment-1', 'tenant-1', 'p1', 'pr1']);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
          data: { id: 'waitlist-1', status: 'booked', appointment_id: 'appointment-1' },
        }));
      });
    });
  });

  describe('PUT /api/v1/appointments/:id', () => {
    it('should update appointment status', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // begin
      mockQuery.mockResolvedValueOnce({ rows: [{ status: 'scheduled' }] }); // lock current status
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'a1', status: 'checked_in' }]
      }); // update
      mockQuery.mockResolvedValueOnce({ rows: [] }); // audit
      mockQuery.mockResolvedValueOnce({ rows: [] }); // commit

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { params: { id: 'a1' }, body: { status: 'checked_in' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await appointmentsController.update(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('checked_in');
    });

    it('should return 404 for non-existent appointment', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // begin
      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockQuery.mockResolvedValueOnce({ rows: [] }); // rollback

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { params: { id: 'missing' }, body: { status: 'cancelled' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await appointmentsController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
    });

    it('rejects skipping appointment workflow states', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // begin
      mockQuery.mockResolvedValueOnce({ rows: [{ status: 'scheduled' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] }); // rollback

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { params: { id: 'a1' }, body: { status: 'completed' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const next = jest.fn();

      await appointmentsController.update(req, {}, next);

      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' }));
    });
  });

  describe('DELETE /api/v1/appointments/:id (cancel)', () => {
    it('should cancel an appointment', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // begin
      mockQuery.mockResolvedValueOnce({ rows: [{ status: 'scheduled' }] }); // lock current status
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'a1', status: 'cancelled' }]
      }); // update
      mockQuery.mockResolvedValueOnce({ rows: [] }); // audit
      mockQuery.mockResolvedValueOnce({ rows: [] }); // commit

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { params: { id: 'a1' }, user: { id: 'u1', role: 'receptionist', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await appointmentsController.cancel(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('cancelled');
    });
  });
});
