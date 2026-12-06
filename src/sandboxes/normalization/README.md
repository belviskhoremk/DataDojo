# Normalization sandbox

Pure TypeScript over attribute bitmasks (`fd.ts`): attribute closure, implication, equivalence, minimal cover,
all candidate keys, highest normal form (2NF, 3NF, BCNF; 1NF assumed), lossless-join test by the chase,
dependency preservation, 3NF synthesis and BCNF decomposition.

`generator.ts` builds seeded problems (mulberry32) from a spec or one of six presets (`warmup`, `keys`,
`cover`, `decomp`, `bcnf`, `exam`). The seed also picks the target normal form so that every level appears.
`grade.ts` parses learner answers and accepts any correct minimal cover, BCNF decomposition or 3NF synthesis,
not only the model answer.

`brute.ts` recomputes closures, keys and normal forms directly from the definitions (enumerating attribute
subsets). `selfcheck.ts` compares both for 1,000 seeds; the content validator runs it for every preset and
every generator item.

Not supported: multivalued dependencies, 4NF, 5NF; at most 10 attributes in items.
