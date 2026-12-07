# Make DataDojo yours

DataDojo was built for one learner: a Master in Data Science student at the University of Luxembourg
(MADS programme), with four personal goals (pass the courses, land a data science internship, do research
on speech and NLP for West African languages, and build data products). The default goal tracks, course
mappings and some use cases reflect those objectives.

The exercises, cards, labs, sandboxes and the planner are general. You can use the app as it is, change a
few settings, or fork it and replace the personal parts with your own. This guide goes from the smallest
change to the largest.

## 1. In the app (no code)

Everything here is stored in your browser and included in the JSON export (Settings).

| What | Where |
|---|---|
| Turn goal tracks on or off, and change how much each one weighs in the daily plan | Settings, "Active goal tracks" |
| Your starting point: modules you already know, so the daily plan starts after them | Settings, "Starting point" (also asked on first launch) |
| Session length, new cards per day, weekly targets | Settings |
| Weeks when you want extra practice on some modules (a course, an interview, your own plan) | Settings, "Focus weeks". Optional and empty by default |
| Exam dates, deadlines and their modules (sessions focus on them in the two weeks before) | Goals and plan, semester view |
| Target dates, your own milestones and notes per track | Goals and plan |
| Your own cards | Cards, "Your cards" |

If none of the four tracks fit you, keep all of them active: the planner still follows your reviews and
progress, and every module stays available in Learn.

## 2. In a fork: replace the personal parts

Fork the repository, then edit these files. Run `npm run validate:content` after each change: it tells you
exactly what is inconsistent.

### Goals: `content/goals.yaml`

The four tracks (A to D), why each matters, which modules feed it, its milestones and the weekly targets.
Rewrite the titles, the `why` text, the module lists and the milestones to match your objectives. For
example, track B could become "Get a data analyst job" with SQL, dashboards and A/B testing modules.

Keep the ids `A`, `B`, `C` and `D`: content files refer to them in their `tracks:` field. To use a
different number of tracks, change `TrackId` in `src/content/schemas.ts` and the `tracks:` fields of the
content.

Also update the short track list at the top of `content/curriculum.yaml`, and section 2 of `README.md`.

### Courses: `content/curriculum.yaml`

`course` (one main course) and `other_courses` list courses and their lectures, each mapped to modules.
They feed the "Fill from a course" shortcut in Focus weeks, the per-lecture progress on the Progress page,
and the course list on the Databases page. Replace them with your own courses. If you follow none, give
`course` a title of your choice with `lectures: []` and set `other_courses: []`.

The `books` section and the `sources:` fields of content items link to reference material. Keep them if
they suit you; they only add links.

### Your own content

```bash
npm run new:exercise -- --id py-my-topic-001 --language python --module D3
npm run new:lab -- --id lab-my-question --usecase <usecase-id>
npm run new:project -- --id proj-my-project --usecase <usecase-id>
```

The schema reference and the authoring rules (original text, real data, specific check messages) are in
`CLAUDE.md`. Cards live in `content/cards/<module>.yaml`, use cases in `content/usecases/`.

### Datasets

Each bundled dataset has a script in `scripts/data/` and an entry in `public/data/manifest.json` with its
licence. Add a dataset the same way, and check its licence allows redistribution before bundling it.

## 3. Checks before you publish your version

```bash
npm run lint && npm run typecheck && npm test
npm run validate:content
npm run test:e2e
```

Code is MIT and the learning content CC BY 4.0, so you can adapt both if you credit "DataDojo
contributors" (see `LICENSE` and `content/LICENSE.md`).
