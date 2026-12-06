# A spam filter that protects real messages

**Use case:** SMS spam (DataDojo use case `sms-spam`). **Tracks:** A (data scientist), C (research).
**Estimated time:** 8 to 10 hours.

## Context

A small mobile operator wants to filter spam text messages. The product owner's rule: a blocked real
message is far worse than a spam message that gets through. You will build a text classifier, choose its
decision threshold on validation data according to that rule, and report its errors honestly on a test set
used once.

## Questions

1. How much spam is there, and how many messages are exact repeats? What does that mean for the split?
2. How well does a TF-IDF and logistic regression pipeline separate spam from ham?
3. Which threshold blocks no real message on validation data, and what does it cost in missed spam?
4. Which words drive the decisions, and how would spammers get around them?

## Data

`data/fetch_data.py` downloads the SMS Spam Collection (UCI Machine Learning Repository, CC BY 4.0;
Almeida and Hidalgo, 2011, https://doi.org/10.24432/C5CC84) into `data/raw/SMSSpamCollection`
(tab-separated: label, text). The test fixture in `tests/fixtures/` is a sample of the collection in which
phone numbers and codes were replaced by `<NUM>`.

```bash
uv sync
uv run python data/fetch_data.py
uv run pytest
uv run python -m spamfilter.pipeline   # writes outputs/
quarto render report.qmd
```

## What to implement

- `src/spamfilter/data.py`: `load_messages`, `deduplicate`.
- `src/spamfilter/model.py`: `build_pipeline`, `error_counts`, `choose_threshold`.
- `src/spamfilter/pipeline.py`: `run` (60/20/20 stratified split after deduplication; threshold on
  validation; test used once).

## Deliverables

- All tests pass (`uv run pytest`).
- `outputs/metrics.json` and `outputs/top_features.csv` from one command.
- `report.qmd` rendered: a one-page recommendation to the product owner with one figure (errors by
  threshold) and the honest test result.

## Milestones

1. Data: load, count classes and duplicates, deduplicate.
2. Model: pipeline, cross-validated baseline, error counts.
3. Threshold: chosen on validation, evaluated once on test.
4. Report: recommendation, limits (spammers adapt, language drift), monitoring plan.

## Rubric

Correctness (no leakage from duplicates or threshold tuning on test), code quality (tests pass, one command),
figures (titles that state the finding), reasoning (costs of the two errors), written conclusion (a clear
recommendation with uncertainty).

## Beyond the course

Try a character n-gram model, calibrate the probabilities, or estimate how many false blocks per million
messages your test result is still compatible with (a binomial upper bound).
