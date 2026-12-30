"""Compact unit tests for the Thirumanthiram ingestion pipeline."""

from __future__ import annotations

import json
import tempfile
import unicodedata
import unittest
from pathlib import Path
from unittest.mock import MagicMock

from jsonschema import Draft202012Validator

from pipeline.http_cache import HttpCache, decode_strict
from pipeline.parse_pm import RawVerse, parse_pm_html
from pipeline.parse_shaivam import parse_shaivam_chapter
from pipeline.parse_wikisource import parse_wikisource_wikitext
from pipeline.reconcile import prefixes_match, reconcile_dataset
from pipeline.schema import THIRUMANTHIRAM_SCHEMA
from pipeline.validate import build_validation_report


class TestParsersAndReconcile(unittest.TestCase):
    def test_pm_styles_and_payiram(self) -> None:
        html_pm4 = """<html><body><pre>
        பாயிரம்
        1. கடவுள் வாழ்த்து
        1.
        ஒன்றவன் தானே இரண்டவன் இன்னருள்
        நின்றனன் மூன்றினுள் நான்குணர்ந் தான்ஐந்து
        வென்றனன் ஆறு விரிந்தனன் ஏழும்பர்ச்
        சென்றனன் தான்இருந் தான்உணர்ந் தெட்டே.       1
        (1). ஞாலத்துள்
        பாயிரம் முற்றிற்று
        முதல் தந்திரம்
        1. உபதேசம்
        113.
        விண்ணின்று இழிந்து வினைக்கீடாய் மெய்கொண்டு
        தண்ணின்ற தாளைத் தலைக்காவல் முன்வைத்து
        உண்ணின்று உருக்கியோர் ஒப்பிலா ஆனந்தக்
        கண்ணின்று காட்டிக் களிம்பறுத் தானே.       1
        </pre></body></html>"""
        verses = parse_pm_html(html_pm4, "pmuni0004.html", 0)
        self.assertEqual(len(verses), 2)
        self.assertEqual(verses[0].tantram_number, 0)
        self.assertEqual(verses[0].chapter_verse_number, 1)
        self.assertEqual(len(verses[0].lines), 4)
        self.assertEqual(verses[0].variant_readings, ["(1). ஞாலத்துள்"])
        self.assertEqual(verses[1].tantram_number, 1)
        self.assertEqual(verses[1].verse_number, 113)

    def test_pm_dot_and_bare_numbering(self) -> None:
        html_pm91 = """<html><body><pre>
        மூன்றாம் தந்திரம்
        .2.. இயமம்
        .553..
        எழுந்துநீர் பெய்யினும் எட்டுத் திசையுஞ்f
        செழுந்த ணியமங்கள் செய்மினென் றண்ணல்
        கொழுந்தண் பவளக் குளிர்fசடை யோடே
        அழுந்திய நால்வர்க் கருள்புரிந் தானே
        </pre></body></html>"""
        v91 = parse_pm_html(html_pm91, "pmuni0009_01.html", 3)
        self.assertEqual(len(v91), 1)
        self.assertEqual(v91[0].verse_number, 553)
        self.assertEqual(v91[0].chapter_number, 2)
        self.assertEqual(v91[0].chapter_title, "இயமம்")

        html_pm93 = """<html><body><pre>
        ஐந்தாம் தந்திரம்
        2.  அசுத்த சைவம்
        1421
        கற்பன கற்றுக் கலைமன்னு மெய்யோகம்
        முற்பத ஞான முறைமுறை நண்ணியே
        சொற்பத மேவித் துரிசற்று மேலான
        தற்பரங் கண்டுளோர் சைவசித் தாந்தரே.             3
        </pre></body></html>"""
        v93 = parse_pm_html(html_pm93, "pmuni0009_03.html", 5)
        self.assertEqual(len(v93), 1)
        self.assertEqual(v93[0].verse_number, 1421)
        self.assertEqual(v93[0].chapter_verse_number, 3)

    def test_shaivam_filters_non_tamil_scripts(self) -> None:
        payload = {
            "props": {
                "pageProps": {
                    "initialTitle": "10.04.04 - நான்காம் தந்திரம் - நவகுண்டம்",
                    "initialThirumuraiSongs": [
                        {
                            "attributes": {
                                "songNo": "1",
                                "title": "10.083 நவகுண்டம்",
                                "rawSong": "நவகுண்டம் ஆனவை நான்உரை செய்யின்\nநவகுண்டத்து உள்ளெழும் நற்றீபந் தன்னை\nநவகுண்டம் ஆகிய நன்மை அறிந்தால்\nநவகுண்டம் ஆகிய நாதன் அதுவே.",
                                "thirumurai": {"data": {"attributes": {"Thirumurai_title": "10.04.04 - நவகுண்டம்"}}},
                            }
                        },
                        {
                            "attributes": {
                                "songNo": "1",
                                "title": "10.083 नवकुंडम्",
                                "rawSong": "नवकुंडम् आनवै नानुरै सेय्यिन्",
                                "thirumurai": {"data": {"attributes": {"Thirumurai_title": "10.04.04 - நவகுண்டம்"}}},
                            }
                        },
                    ],
                }
            }
        }
        html = f'<html><body><script id="__NEXT_DATA__" type="application/json">{json.dumps(payload)}</script></body></html>'
        verses, meta = parse_shaivam_chapter(html, "navaguntam")
        self.assertEqual(len(verses), 1)
        self.assertEqual(verses[0].thirumurai_ref, "10.04.04")
        self.assertEqual(meta["tamil_entries"], 1)

    def test_wikisource_parser(self) -> None:
        wt = """===4.நவகுண்டம்===
1155.<br />நவகுண்டம் ஆனவை நான்உரை செய்யின் <br />வரி இரண்டு <br />வரி மூன்று <br />வரி நான்கு.
"""
        verses = parse_wikisource_wikitext(wt, 4, "wikisource/tantram_4.json")
        self.assertEqual(len(verses), 1)
        self.assertEqual(verses[0].verse_number, 1155)
        self.assertEqual(verses[0].chapter_number, 4)
        self.assertEqual(len(verses[0].lines), 4)

    def test_strict_utf8_decoding_raises(self) -> None:
        with self.assertRaises(UnicodeDecodeError):
            decode_strict(b"\xff\xfe\xfa\xfb", "text/html; charset=utf-8")

    def test_prefix_alignment_rejects_off_by_one(self) -> None:
        self.assertTrue(prefixes_match("நவகுண்டம் ஆனவை நான்உரை", "நவகுண்டம் ஆனவை நான்உரை செய்யின்"))
        self.assertFalse(prefixes_match("நவகுண்டம் ஆனவை நான்உரை", "வேறொரு பாடல் முதல் வரி"))

    def test_reconcile_and_schema_validation(self) -> None:
        pm = [
            RawVerse(1, 0, "பாயிரம்", 1, "கடவுள் வாழ்த்து", 1, ["அ", "ஆ", "இ", "ஈ"], "project_madurai", "pmuni0004.html"),
            RawVerse(3, 0, "பாயிரம்", 1, "கடவுள் வாழ்த்து", 3, ["உ", "ஊ", "எ", "ஏ"], "project_madurai", "pmuni0004.html"),
        ]
        ws = [
            RawVerse(2, 0, "பாயிரம்", 1, "கடவுள் வாழ்த்து", 2, ["க", "ங", "ச", "ஞ"], "tamil_wikisource", "wikisource/payiram.json"),
        ]
        ds, audit = reconcile_dataset(
            pm_verses=pm,
            shaivam_verses=[],
            wikisource_verses=ws,
            generated_at="2026-01-01T00:00:00Z",
            sources_used=[
                {"id": "project_madurai", "name": "PM", "base_url": "https://www.projectmadurai.org"},
                {"id": "tamil_wikisource", "name": "WS", "base_url": "https://ta.wikisource.org"},
            ],
        )
        Draft202012Validator(THIRUMANTHIRAM_SCHEMA).validate(ds)
        self.assertEqual(ds["total_verses"], 3)
        self.assertEqual(audit["filled_from_wikisource_count"], 1)
        report = build_validation_report(ds, THIRUMANTHIRAM_SCHEMA, {}, audit, expected_max_verse=3)
        self.assertTrue(report["schema_valid"])
        self.assertEqual(report["nfc_violations_count"], 0)
        self.assertEqual(report["text_mismatch_count"], 0)
        self.assertEqual(ds["tantrams"][0]["title"], unicodedata.normalize("NFC", "பாயிரம்"))

    def test_http_cache_retry_on_429(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            sess = MagicMock()
            r429 = MagicMock(status_code=429, headers={"Retry-After": "0"})
            r200 = MagicMock(
                status_code=200,
                content="திருமந்திரம்".encode("utf-8"),
                headers={"Content-Type": "text/html; charset=utf-8"},
                url="https://example.org/test.html",
            )
            r200.raise_for_status = MagicMock()
            sess.get.side_effect = [r429, r200]
            cache = HttpCache(Path(tmp), min_delay=1.0, max_retries=2, session=sess)
            text, path = cache.fetch_text("https://example.org/test.html", "test.html")
            self.assertEqual(text, "திருமந்திரம்")
            self.assertTrue(path.exists())
            self.assertEqual(sess.get.call_count, 2)


if __name__ == "__main__":
    unittest.main()
