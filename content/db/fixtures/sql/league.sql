-- An amateur football league. Scores in match agree with the goal table. Original fixture for DataDojo.
CREATE TABLE team (
  team_id INTEGER PRIMARY KEY,
  name    TEXT NOT NULL UNIQUE,
  city    TEXT NOT NULL,
  founded INTEGER
);
CREATE TABLE player (
  player_id  INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  team_id    INTEGER REFERENCES team (team_id),
  position   TEXT NOT NULL CHECK (position IN ('GK', 'DF', 'MF', 'FW')),
  birth_year INTEGER NOT NULL
);
CREATE TABLE match (
  match_id   INTEGER PRIMARY KEY,
  home_id    INTEGER NOT NULL REFERENCES team (team_id),
  away_id    INTEGER NOT NULL REFERENCES team (team_id),
  played_on  DATE NOT NULL,
  home_goals INTEGER,
  away_goals INTEGER,
  CHECK (home_id <> away_id)
);
CREATE TABLE goal (
  match_id  INTEGER NOT NULL REFERENCES match (match_id),
  minute    INTEGER NOT NULL CHECK (minute BETWEEN 1 AND 120),
  player_id INTEGER NOT NULL REFERENCES player (player_id),
  own_goal  BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (match_id, minute)
);
INSERT INTO team VALUES
  (1, 'FC Alzette', 'Luxembourg', 1921), (2, 'Racing Moselle', 'Remich', 1934),
  (3, 'Sporting Sûre', 'Diekirch', 1952), (4, 'Union Nord', 'Clervaux', NULL);
INSERT INTO player VALUES
  (1, 'Bram Peeters', 1, 'GK', 1995), (2, 'Joao Silva', 1, 'DF', 1998), (3, 'Elias Kremer', 1, 'FW', 2001),
  (4, 'Noah Weis', 1, 'MF', 1999), (5, 'Ali Benali', 2, 'GK', 1993), (6, 'Tim Schmitz', 2, 'FW', 2000),
  (7, 'Marco Rossi', 2, 'MF', 1997), (8, 'Yannick Hoffmann', 3, 'FW', 2002), (9, 'Paul Muller', 3, 'DF', 1996),
  (10, 'Ken Adjei', 3, 'MF', 1999), (11, 'Leo Thill', 4, 'FW', 1998), (12, 'Sam Weber', 4, 'GK', 2003),
  (13, 'Dan Faber', NULL, 'FW', 2004);
INSERT INTO match VALUES
  (1, 1, 2, DATE '2025-08-10', 2, 1), (2, 3, 4, DATE '2025-08-10', 0, 0),
  (3, 2, 3, DATE '2025-08-17', 1, 1), (4, 4, 1, DATE '2025-08-17', 1, 3),
  (5, 1, 3, DATE '2025-08-24', 0, 2), (6, 2, 4, DATE '2025-08-24', 3, 0),
  (7, 3, 1, DATE '2025-09-07', NULL, NULL), (8, 4, 2, DATE '2025-09-07', NULL, NULL);
INSERT INTO goal VALUES
  (1, 12, 3, FALSE), (1, 55, 4, FALSE), (1, 70, 6, FALSE),
  (3, 30, 6, FALSE), (3, 88, 8, FALSE),
  (4, 5, 3, FALSE), (4, 40, 11, FALSE), (4, 61, 3, FALSE), (4, 90, 2, FALSE),
  (5, 15, 8, FALSE), (5, 77, 2, TRUE),
  (6, 20, 6, FALSE), (6, 44, 7, FALSE), (6, 81, 6, FALSE);
