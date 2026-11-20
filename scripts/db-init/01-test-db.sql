-- Runs once, when the Docker volume is first created. The integration suite
-- uses its own database so it can truncate tables without touching dev data.
CREATE DATABASE novahill_test;
