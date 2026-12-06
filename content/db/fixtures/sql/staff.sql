-- Staff, departments and projects of a software company. Original fixture for DataDojo.
CREATE TABLE department (
  dept_id INTEGER PRIMARY KEY,
  name    TEXT NOT NULL UNIQUE,
  budget  NUMERIC(10, 2) NOT NULL
);
CREATE TABLE employee (
  emp_id     INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  dept_id    INTEGER REFERENCES department (dept_id),
  manager_id INTEGER REFERENCES employee (emp_id),
  hired_on   DATE NOT NULL,
  salary     NUMERIC(8, 2) NOT NULL CHECK (salary > 0)
);
CREATE TABLE project (
  project_id TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  dept_id    INTEGER NOT NULL REFERENCES department (dept_id),
  started_on DATE NOT NULL,
  ended_on   DATE
);
CREATE TABLE assignment (
  emp_id     INTEGER NOT NULL REFERENCES employee (emp_id),
  project_id TEXT NOT NULL REFERENCES project (project_id),
  hours      INTEGER NOT NULL CHECK (hours > 0),
  PRIMARY KEY (emp_id, project_id)
);
INSERT INTO department VALUES
  (10, 'Research', 900000), (20, 'Platform', 600000), (30, 'Sales', 400000), (40, 'Legal', 150000);
INSERT INTO employee VALUES
  (1, 'Hana Ito', 10, NULL, DATE '2018-03-01', 9800),
  (2, 'Omar Haddad', 10, 1, DATE '2019-06-15', 7200),
  (3, 'Julie Klein', 10, 2, DATE '2021-09-01', 5600),
  (4, 'Rui Costa', 10, 2, DATE '2022-01-10', 5600),
  (5, 'Ada Mensah', 20, 1, DATE '2019-11-04', 7600),
  (6, 'Felix Braun', 20, 5, DATE '2023-02-20', 5100),
  (7, 'Nora Lind', 20, 5, DATE '2020-05-12', 7700),
  (8, 'Victor Petit', 30, 1, DATE '2017-08-30', 6900),
  (9, 'Zoe Martin', 30, 8, DATE '2024-04-01', 4200),
  (10, 'Ivo Horvat', NULL, 9, DATE '2025-01-15', 3900);
INSERT INTO project VALUES
  ('P1', 'Search ranking', 10, DATE '2024-01-01', NULL),
  ('P2', 'Billing rewrite', 20, DATE '2024-06-01', DATE '2025-03-31'),
  ('P3', 'Partner portal', 30, DATE '2025-02-01', NULL),
  ('P4', 'Data catalog', 10, DATE '2025-05-01', NULL);
INSERT INTO assignment VALUES
  (2, 'P1', 120), (3, 'P1', 300), (4, 'P1', 250), (3, 'P4', 80), (5, 'P2', 60), (6, 'P2', 400),
  (7, 'P2', 350), (7, 'P1', 40), (8, 'P3', 90), (9, 'P3', 200), (1, 'P4', 20);
