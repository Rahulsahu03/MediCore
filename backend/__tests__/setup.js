// Jest setup file for MediCore backend tests
// Mocks pg.Pool so tests run without a live PostgreSQL database

const pg = require('pg');

const mockQuery = jest.fn();
const mockClient = {
  query: mockQuery,
  release: jest.fn(),
  on: jest.fn(),
};

const mockPool = {
  query: mockQuery,
  connect: jest.fn().mockResolvedValue(mockClient),
  end: jest.fn(),
  on: jest.fn(),
};

pg.Pool = jest.fn().mockImplementation(() => mockPool);

module.exports = { mockPool, mockClient, mockQuery };
