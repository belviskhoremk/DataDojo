-- A community makerspace: members, workshops and who attended what.
CREATE TABLE member (
  member_id  INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  city       TEXT,
  joined_on  DATE NOT NULL
);
CREATE TABLE workshop (
  workshop_id INTEGER PRIMARY KEY,
  topic       TEXT NOT NULL,
  level       TEXT NOT NULL CHECK (level IN ('intro', 'intermediate', 'advanced')),
  held_on     DATE NOT NULL,
  fee         NUMERIC(6, 2) NOT NULL DEFAULT 0
);
CREATE TABLE attendance (
  member_id   INTEGER NOT NULL REFERENCES member (member_id),
  workshop_id INTEGER NOT NULL REFERENCES workshop (workshop_id),
  rating      INTEGER CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (member_id, workshop_id)
);
INSERT INTO member VALUES
  (1, 'Ama Mensah', 'Lomé', DATE '2025-01-15'),
  (2, 'Kofi Agbo', 'Kpalimé', DATE '2025-02-03'),
  (3, 'Lena Weber', 'Luxembourg', DATE '2025-02-20'),
  (4, 'Marc Thill', 'Esch-sur-Alzette', DATE '2025-03-11'),
  (5, 'Esi Dossou', 'Lomé', DATE '2025-04-02'),
  (6, 'Yao Kossi', NULL, DATE '2025-05-30');
INSERT INTO workshop VALUES
  (10, 'Soldering basics', 'intro', DATE '2025-03-01', 0),
  (11, '3D printing', 'intro', DATE '2025-03-15', 10),
  (12, 'Laser cutting', 'intermediate', DATE '2025-04-12', 15),
  (13, 'Microcontrollers', 'advanced', DATE '2025-05-10', 25);
INSERT INTO attendance VALUES
  (1, 10, 5), (1, 11, 4), (1, 12, 5), (1, 13, 4),
  (2, 10, 3), (2, 11, NULL),
  (3, 10, 4), (3, 11, 5), (3, 12, 4), (3, 13, 5),
  (4, 12, 2),
  (5, 10, 5), (5, 13, NULL);
