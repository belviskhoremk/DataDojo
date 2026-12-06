# MongoDB sandbox

A small mongosh-like shell (`shell.ts`) over [mingo](https://github.com/kofrasa/mingo) (MIT), which evaluates
query operators, update operators and aggregation stages in JavaScript. Statements are read with a relaxed
JavaScript literal parser (`literal.ts`): bare keys, single or double quotes, regular expressions, comments,
trailing commas, `ISODate(...)`, `new Date(...)`, `ObjectId(...)`, `NumberInt(...)` and similar. Fixtures are JSON
files with `collections` in Extended JSON (`$date`, `$oid`).

Supported:

- `show collections`, `use`, `db.<coll>` and `db.getCollection(name)`.
- Reads: `find` and `findOne` with projection, chained `.sort()`, `.limit()`, `.skip()`, `.count()`;
  `countDocuments`, `estimatedDocumentCount`, `distinct`, `aggregate`.
- Writes: `insertOne`, `insertMany`, `updateOne`, `updateMany` (update operators, pipeline updates, `upsert` with
  `$setOnInsert`), `replaceOne`, `deleteOne`, `deleteMany`, `drop`.
- Indexes: `createIndex` (with `unique`, enforced with E11000 errors, rolled back on violation), `getIndexes`,
  `dropIndex`. Indexes are metadata: they do not change how queries run.
- `$lookup` reads other collections of the same database; `$out` writes one.

Grading (`index.ts`): `mongo_result` compares the last statement's result with the reference solution's (order
is ignored unless the solution sorts), optionally after running a `query` on both databases; `mongo_state`
compares a collection; `mongo_index` checks that an index with a given key (and uniqueness) exists.

Not supported: `explain()`, cursors beyond the chained methods above, `bulkWrite`, `findOneAndUpdate` and
other find-and-modify methods, transactions and sessions, change streams, text and geospatial indexes, `$where`
with functions, collation, schema validation, replica sets and sharding. ObjectIds are kept as their hex strings.
