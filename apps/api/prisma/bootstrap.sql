-- Run as PostgreSQL superuser (e.g. postgres) to provision the local Krikbuzz Live database.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'krikbuzz') THEN
    CREATE ROLE krikbuzz WITH LOGIN PASSWORD 'krikbuzz_dev' CREATEDB;
  END IF;
END
$$;

SELECT 'CREATE DATABASE krikbuzz_live OWNER krikbuzz'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'krikbuzz_live')\gexec

GRANT ALL PRIVILEGES ON DATABASE krikbuzz_live TO krikbuzz;
