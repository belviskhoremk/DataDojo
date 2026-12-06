def test_load_messages(raw_path):
    from spamfilter.data import load_messages

    df = load_messages(raw_path)
    assert list(df.columns[:2]) == ["label", "text"]
    assert len(df) == 1525
    assert set(df["label"]) == {"ham", "spam"}
    assert df["y"].sum() == (df["label"] == "spam").sum() == 210
    assert df["text"].str.len().min() > 0


def test_deduplicate_keeps_first_copy(raw_path):
    from spamfilter.data import deduplicate, load_messages

    df = deduplicate(load_messages(raw_path))
    assert df["text"].is_unique
    assert len(df) <= 1500
    assert list(df.index) == list(range(len(df)))
