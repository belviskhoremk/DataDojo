-- A small online shop for bicycle parts. Original fixture for DataDojo.
CREATE TABLE category (
  category_id INTEGER PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  parent_id   INTEGER REFERENCES category (category_id)
);
CREATE TABLE supplier (
  supplier_id INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  country     TEXT NOT NULL
);
CREATE TABLE product (
  product_id   INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  category_id  INTEGER NOT NULL REFERENCES category (category_id),
  supplier_id  INTEGER REFERENCES supplier (supplier_id),
  price        NUMERIC(8, 2) NOT NULL CHECK (price > 0),
  stock        INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  discontinued BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE customer (
  customer_id INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  country     TEXT NOT NULL,
  signed_up   DATE NOT NULL,
  referred_by INTEGER REFERENCES customer (customer_id)
);
CREATE TABLE orders (
  order_id    INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customer (customer_id),
  ordered_on  DATE NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('pending', 'shipped', 'delivered', 'cancelled')),
  shipped_on  DATE,
  CHECK (shipped_on IS NULL OR shipped_on >= ordered_on)
);
CREATE TABLE order_line (
  order_id   INTEGER NOT NULL REFERENCES orders (order_id) ON DELETE CASCADE,
  line_no    INTEGER NOT NULL,
  product_id INTEGER NOT NULL REFERENCES product (product_id),
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(8, 2) NOT NULL,
  PRIMARY KEY (order_id, line_no)
);
INSERT INTO category VALUES
  (1, 'Drivetrain', NULL), (2, 'Brakes', NULL), (3, 'Wheels', NULL), (4, 'Chains', 1),
  (5, 'Cassettes', 1), (6, 'Disc brakes', 2), (7, 'Rim brakes', 2), (8, 'Lights', NULL), (9, 'Tyres', 3);
INSERT INTO supplier VALUES
  (1, 'Velotech', 'Germany'), (2, 'Rapido', 'Italy'), (3, 'NordCycle', 'Denmark'), (4, 'Atlas Parts', 'Taiwan');
INSERT INTO product VALUES
  (101, 'Chain 11-speed', 4, 1, 32.50, 40, FALSE),
  (102, 'Chain 12-speed', 4, 1, 45.00, 12, FALSE),
  (103, 'Cassette 11-32', 5, 2, 79.90, 8, FALSE),
  (104, 'Cassette 10-51', 5, 2, 129.00, 0, FALSE),
  (105, 'Disc pads (resin)', 6, 3, 14.90, 120, FALSE),
  (106, 'Hydraulic caliper', 6, 3, 89.00, 6, FALSE),
  (107, 'Rim brake shoes', 7, 2, 9.50, 60, TRUE),
  (108, 'Wheelset 29in', 3, 1, 420.00, 3, FALSE),
  (109, 'Inner tube 29in', 3, NULL, 6.90, 200, FALSE),
  (110, 'Chain checker', 4, NULL, 11.00, 25, FALSE),
  (111, 'Front light 800 lm', 8, 3, 59.00, 15, FALSE);
INSERT INTO customer VALUES
  (1, 'Anouk Muller', 'Luxembourg', DATE '2024-11-02', NULL),
  (2, 'Tomas Novak', 'Czechia', DATE '2024-12-15', 1),
  (3, 'Ines Duarte', 'Portugal', DATE '2025-01-20', 1),
  (4, 'Kwame Owusu', 'Ghana', DATE '2025-02-11', NULL),
  (5, 'Sofie Jensen', 'Denmark', DATE '2025-03-05', 3),
  (6, 'Luca Bianchi', 'Italy', DATE '2025-04-18', NULL),
  (7, 'Mia Schmit', 'Luxembourg', DATE '2025-06-01', 5);
INSERT INTO orders VALUES
  (1001, 1, DATE '2025-01-10', 'delivered', DATE '2025-01-12'),
  (1002, 2, DATE '2025-01-22', 'delivered', DATE '2025-01-25'),
  (1003, 1, DATE '2025-02-14', 'delivered', DATE '2025-02-15'),
  (1004, 3, DATE '2025-03-02', 'cancelled', NULL),
  (1005, 4, DATE '2025-03-20', 'shipped', DATE '2025-03-24'),
  (1006, 5, DATE '2025-04-07', 'delivered', DATE '2025-04-09'),
  (1007, 3, DATE '2025-04-28', 'delivered', DATE '2025-05-02'),
  (1008, 1, DATE '2025-05-30', 'pending', NULL),
  (1009, 2, DATE '2025-06-03', 'shipped', DATE '2025-06-05'),
  (1010, 5, DATE '2025-06-21', 'pending', NULL);
INSERT INTO order_line VALUES
  (1001, 1, 101, 2, 32.50), (1001, 2, 105, 4, 14.90),
  (1002, 1, 108, 1, 420.00),
  (1003, 1, 103, 1, 79.90), (1003, 2, 101, 1, 32.50),
  (1004, 1, 106, 2, 89.00),
  (1005, 1, 109, 6, 6.90), (1005, 2, 105, 2, 14.90),
  (1006, 1, 104, 1, 129.00), (1006, 2, 102, 1, 45.00), (1006, 3, 110, 1, 11.00),
  (1007, 1, 105, 8, 13.50),
  (1008, 1, 102, 2, 45.00),
  (1009, 1, 107, 4, 9.50), (1009, 2, 109, 2, 6.90),
  (1010, 1, 106, 1, 89.00), (1010, 2, 105, 2, 14.90);
