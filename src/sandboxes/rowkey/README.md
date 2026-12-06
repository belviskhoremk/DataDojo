# Row-key sandbox

A sorted key-value store simulator in the style of HBase (`index.ts`). The fixture describes a table: fields,
rows, a number of regions, the share of recent writes, and the target queries (equality on some fields, an
optional range, order and limit). The learner writes a row-key **template**, for example
`{station}#{pollutant}#{rev(ts, 10)}`.

Template parts: `{field}`, `{pad(field, n)}` (zero-padded number), `{rev(field, n)}` (10^n - 1 minus the value,
padded: a reverse timestamp), `{salt(field, n)}` (bucket 0 to n-1 from a hash of the field),
`{hash(field, n)}` (first n hex characters of a hash), and any literal separators.

For each query the planner builds the key prefix fixed by the query, turns salt buckets into one scan each, and
lets one range component bound the scan when its encoding preserves order (padded or reversed numbers). It counts
rows read and returned, stops early when a LIMIT query's order matches the key order, and explains full scans,
unpadded numbers and unordered limits. Regions split the sorted keys evenly; the newest writes show where load
lands.

Grading: every row must get its own key (duplicates overwrite cells), then `rowkey_scans` (scans per query and rows
read beyond rows returned) and `rowkey_spread` (recent writes spread over at least n regions).

Not modelled: column families and qualifiers, versions, region split policies, Bloom filters and block caches,
reverse scans, filters, secondary indexes, and byte-level binary encodings (keys are text).
