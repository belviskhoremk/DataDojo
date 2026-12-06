# Redis sandbox

An in-house Redis emulator (`emulator.ts`). Commands are typed one per line, with redis-cli quoting (double
quotes with `\xNN` escapes, single quotes). Values are byte strings, so bit operations and lengths behave as in
Redis. The fixture is itself a command script, run once into a base database.

Supported: keys (`DEL`, `EXISTS`, `TYPE`, `RENAME`, `KEYS`, `SCAN` with `MATCH`, `EXPIRE` family with
`NX/XX/GT/LT`, `TTL`, `PTTL`, `PERSIST`), strings and counters, bitmaps (`SETBIT`, `GETBIT`, `BITCOUNT` with
`BYTE/BIT`, `BITOP`, `BITPOS`), lists, sets, sorted sets (`ZRANGE` with `BYSCORE`, `BYLEX`, `REV`, `LIMIT`,
`WITHSCORES`; `ZADD` flags; `ZUNIONSTORE`/`ZINTERSTORE` with `WEIGHTS` and `AGGREGATE`), hashes, HyperLogLog
(`PFADD`, `PFCOUNT`, `PFMERGE`), geo (`GEOADD`, `GEOPOS`, `GEODIST`, `GEOSEARCH`), `MULTI`/`EXEC`/`DISCARD`,
`CLUSTER KEYSLOT`, `PING`, `ECHO`, `TIME`, `DBSIZE`, `FLUSHDB`.

Differences from Redis, on purpose:

- A simulated clock starts at 2026-01-05 09:00 UTC; `CLOCK.ADVANCE seconds` (not a Redis command) moves it so
  expiry can be observed.
- `PFCOUNT` is exact, where real HyperLogLogs have about 0.81% standard error.
- Set members, `KEYS` and `SCAN` replies are sorted, so answers are reproducible. `SCAN` returns everything in one
  call (cursor 0).
- `WATCH` is accepted and does nothing: there is only one client. For the same reason blocking commands
  (`BLPOP`, `BRPOP`) never wait: they pop if they can and otherwise return nil at once.

The emulator was compared with Redis 7.4 on 258 commands (`scripts/redis-diff.ts`, script in
`tests/fixtures/redis-diff.txt`); the 11 differences are the intended ones: `KEYS` and `SCAN` order, `PTTL` timing, and `CLUSTER KEYSLOT`, which
the plain test server refuses (slots are checked against known values in the unit tests).

Not supported (each answers with an explanation): Lua scripting and functions, pub/sub, streams, replication
(`WAIT`), persistence commands, `CONFIG`, `SELECT`.
